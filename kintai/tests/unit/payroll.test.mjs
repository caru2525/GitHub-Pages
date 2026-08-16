// core/payroll.js ほかの単体テスト（ESM importで直接読み込み。DOM/localStorage不要）
// 要件 6.5 の日またぎ勤務例 ほか、旧 test_calc.js の全31アサーションを移植。
import { calcDay, aggregatePeriod, estimateWage, drinkPay } from '../../src/core/payroll.js';
import { periodFor } from '../../src/core/period.js';
import { changeDrinkCount, getDrinkRecord } from '../../src/core/drink.js';
import { seedDb } from '../../src/data/dal.js';

let fails = 0;
function eq(name, actual, expected) {
  const ok = actual === expected;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: got ${actual}, expected ${expected}`);
}

// --- 6.5 日またぎ勤務例: 22:00出勤→翌6:00退勤、休憩1h（0:30-1:30とする） ---
const att = { id: 'a1', clock_in_at: '2026-07-20T22:00:00+09:00', clock_out_at: '2026-07-21T06:00:00+09:00' };
const brs = [{ id: 'b1', attendance_id: 'a1', break_start_at: '2026-07-21T00:30:00+09:00', break_end_at: '2026-07-21T01:30:00+09:00' }];
const r = calcDay(att, brs, null);
eq('6.5 実労働時間(分)', r.workMin, 7 * 60);
eq('6.5 深夜時間(分) 22:00-5:00のうち休憩1h除く=6h', r.nightMin, 6 * 60);
eq('6.5 法定外残業なし', r.dailyLegalOt, 0);

// --- 10時間勤務 → 法定外2h ---
const att2 = { id: 'a2', clock_in_at: '2026-07-20T09:00:00+09:00', clock_out_at: '2026-07-20T20:00:00+09:00' };
const brs2 = [{ id: 'b2', attendance_id: 'a2', break_start_at: '2026-07-20T12:00:00+09:00', break_end_at: '2026-07-20T13:00:00+09:00' }];
const r2 = calcDay(att2, brs2, { start_time: '09:00', end_time: '18:00', break_minutes: 60, is_holiday: false });
eq('10h勤務 実労働', r2.workMin, 10 * 60);
eq('10h勤務 法定外残業2h', r2.dailyLegalOt, 2 * 60);
eq('10h勤務 深夜0', r2.nightMin, 0);

// --- 所定7hシフトで8h働いた → 法定内残業1h ---
const att3 = { id: 'a3', clock_in_at: '2026-07-20T09:00:00+09:00', clock_out_at: '2026-07-20T17:00:00+09:00' };
const r3 = calcDay(att3, [], { start_time: '09:00', end_time: '16:00', break_minutes: 0, is_holiday: false });
eq('所定7h実8h 法定内残業1h', r3.withinLegalOt, 60);
eq('所定7h実8h 法定外0', r3.dailyLegalOt, 0);

// --- 休日フラグ日 → 全て休日労働 ---
const r4 = calcDay(att3, [], { start_time: null, end_time: null, break_minutes: 0, is_holiday: true });
eq('休日労働 8h', r4.holidayMin, 8 * 60);
eq('休日労働は残業計算外', r4.dailyLegalOt, 0);

// --- 週40h超: 月〜土 各8h(休憩なし) = 48h → 週超過8h、日次超過0 ---
const db = seedDb();
db.attendance_records = [];
db.break_records = [];
db.shifts = [];
const week = ['2026-07-06', '2026-07-07', '2026-07-08', '2026-07-09', '2026-07-10', '2026-07-11']; // 月〜土
for (const d of week) {
  db.attendance_records.push({
    id: 'w' + d, employee_id: 'e5', work_date: d,
    clock_in_at: `${d}T09:00:00+09:00`, clock_out_at: `${d}T17:00:00+09:00`,
    status: '打刻済', deleted: false
  });
}
const agg = aggregatePeriod(db, 'e5', { start: '2026-07-01', end: '2026-07-31' });
eq('週48h 実労働合計', agg.workMin, 48 * 60);
eq('週48h 法定外残業=週超過8h', agg.legalOt, 8 * 60);

// --- 二重計上しない: 月〜金 各10h(休憩なし) = 50h → 日次2h×5=10h、週capped40h→週超過0 ---
db.attendance_records = week.slice(0, 5).map((d) => ({
  id: 'x' + d, employee_id: 'e5', work_date: d,
  clock_in_at: `${d}T09:00:00+09:00`, clock_out_at: `${d}T19:00:00+09:00`,
  status: '打刻済', deleted: false
}));
const agg2 = aggregatePeriod(db, 'e5', { start: '2026-07-01', end: '2026-07-31' });
eq('5日×10h 法定外残業=10h(二重計上なし)', agg2.legalOt, 10 * 60);

// --- 給与試算: 時給1200円、週48hケース (法定外8h) ---
db.attendance_records = week.map((d) => ({
  id: 'w' + d, employee_id: 'e5', work_date: d,
  clock_in_at: `${d}T09:00:00+09:00`, clock_out_at: `${d}T17:00:00+09:00`,
  status: '打刻済', deleted: false
}));
const agg3 = aggregatePeriod(db, 'e5', { start: '2026-07-01', end: '2026-07-31' });
const wage = estimateWage(db, db.employees.find((e) => e.id === 'e5'), agg3);
eq('給与試算 基本 48h×1200', wage.base, 48 * 1200);
eq('給与試算 残業割増 8h×1200×0.25', wage.otPay, 8 * 1200 * 0.25);
eq('給与試算 合計', wage.total, 48 * 1200 + 8 * 1200 * 0.25);

// --- 30分丸めオプション ---
db.overtime_settings.monthly_rounding_30min = true;
db.attendance_records = [{
  id: 'r1', employee_id: 'e5', work_date: '2026-07-06',
  clock_in_at: '2026-07-06T09:00:00+09:00', clock_out_at: '2026-07-06T18:40:00+09:00', // 9h40m → 残業1h40m
  status: '打刻済', deleted: false
}];
const agg4 = aggregatePeriod(db, 'e5', { start: '2026-07-01', end: '2026-07-31' });
eq('30分丸め: 1h40m→1h30m', agg4.legalOt, 90);

// --- 締め期間 (15日締め) ---
db.overtime_settings.monthly_rounding_30min = false;
const p = periodFor(db, 'st1', new Date('2026-07-24T12:00:00+09:00'));
eq('15日締め period start', p.start, '2026-07-16');
eq('15日締め period end', p.end, '2026-08-15');
const p2 = periodFor(db, 'st1', new Date('2026-07-10T12:00:00+09:00'));
eq('15日締め(前半) period start', p2.start, '2026-06-16');
eq('15日締め(前半) period end', p2.end, '2026-07-15');

// --- ドリンク歩合 ---
db.drink_records = [
  { id: 'd1', employee_id: 'e5', work_date: '2026-07-06', count: 3 },
  { id: 'd2', employee_id: 'e5', work_date: '2026-07-08', count: 2 },
  { id: 'd3', employee_id: 'e5', work_date: '2026-08-01', count: 9 }, // 期間外
  { id: 'd4', employee_id: 'e6', work_date: '2026-07-06', count: 7 }  // 他人（e6は存在しないがdrink_recordsとして混入していても集計に影響しないことを確認）
];
db.attendance_records = week.map((d) => ({
  id: 'w' + d, employee_id: 'e5', work_date: d,
  clock_in_at: `${d}T09:00:00+09:00`, clock_out_at: `${d}T17:00:00+09:00`,
  status: '打刻済', deleted: false
}));
const emp5 = db.employees.find((e) => e.id === 'e5');
emp5.drink_commission = 500;
const agg5 = aggregatePeriod(db, 'e5', { start: '2026-07-01', end: '2026-07-31' });
eq('ドリンク杯数(期間内のみ・本人のみ)', agg5.drinks, 5);
eq('ドリンク歩合額 5杯×500', drinkPay(emp5, agg5), 2500);
const wage5 = estimateWage(db, emp5, agg5);
eq('給与試算にドリンク歩合を加算', wage5.total, 48 * 1200 + 8 * 1200 * 0.25 + 2500);
emp5.drink_commission = null;
eq('単価未設定なら歩合null', drinkPay(emp5, agg5), null);
const wage5b = estimateWage(db, emp5, agg5);
eq('単価未設定なら給与試算に含めない', wage5b.total, 48 * 1200 + 8 * 1200 * 0.25);

// changeDrinkCount: 0未満にならない + 監査ログ記録
const before = db.audit_logs.length;
const NOW = () => new Date().toISOString();
changeDrinkCount(db, NOW(), 'e5', '2026-07-09', 1, 'テスト');
changeDrinkCount(db, NOW(), 'e5', '2026-07-09', -1, 'テスト');
changeDrinkCount(db, NOW(), 'e5', '2026-07-09', -1, 'テスト');
const rec9 = getDrinkRecord(db, 'e5', '2026-07-09');
eq('杯数は0未満にならない', rec9.count, 0);
eq('杯数変更は監査ログに記録(2件: -1で0のときは変化なし)', db.audit_logs.length - before, 2);

// --- 店舗休業日の労働 = 休日労働 ---
const st1 = db.stores.find((s) => s.id === 'st1');
st1.holidays = ['2026-07-06'];
db.drink_records = [];
db.attendance_records = [{
  id: 'h1', employee_id: 'e5', work_date: '2026-07-06',
  clock_in_at: '2026-07-06T09:00:00+09:00', clock_out_at: '2026-07-06T15:00:00+09:00',
  status: '打刻済', deleted: false
}];
db.shifts = [];
const aggH = aggregatePeriod(db, 'e5', { start: '2026-07-01', end: '2026-07-31' });
eq('店舗休業日の労働は休日労働(6h)', aggH.holidayMin, 6 * 60);
eq('店舗休業日の労働は残業計算外', aggH.legalOt, 0);
st1.holidays = [];

console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
