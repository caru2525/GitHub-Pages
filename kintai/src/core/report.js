/* =========================================================
 * core/report.js — 乖離レポート（B-6）・賃金台帳CSV（B-7 / C-3）
 * すべて純粋関数。DOM生成・ダウンロードはUI層の責務。
 * ========================================================= */
import { aggregatePeriod, estimateWage, drinkPay } from './payroll.js';
import { fmtTime } from '../utils/format.js';

/** シフト×実績の乖離行を算出（無断欠勤・遅刻・早退・シフト外勤務・修正申請頻発） */
export function buildDeviationReport(db, storeId, period, today) {
  const emps = db.employees.filter((e) => e.store_id === storeId);
  const rows = [];
  for (const emp of emps) {
    const shifts = db.shifts.filter((s) => s.employee_id === emp.id && period.start <= s.date && s.date <= period.end);
    for (const s of shifts) {
      if (s.is_holiday) continue;
      const att = db.attendance_records.find((a) => a.employee_id === emp.id && a.work_date === s.date && !a.deleted);
      if (!att || !att.clock_in_at) {
        if (s.date < today) rows.push({ date: s.date, name: emp.name, type: '無断欠勤', detail: `シフト ${s.start_time}〜${s.end_time}／打刻なし`, badge: 'danger' });
        continue;
      }
      const planIn = new Date(`${s.date}T${s.start_time}:00`);
      const cin = new Date(att.clock_in_at);
      if (cin - planIn > 5 * 60000) rows.push({ date: s.date, name: emp.name, type: '遅刻', detail: `予定${s.start_time} → 実績${fmtTime(att.clock_in_at)}（+${Math.round((cin - planIn) / 60000)}分）`, badge: 'warn' });
      if (att.clock_out_at) {
        let planOut = new Date(`${s.date}T${s.end_time}:00`);
        if (planOut <= planIn) planOut.setDate(planOut.getDate() + 1);
        const cout = new Date(att.clock_out_at);
        if (planOut - cout > 5 * 60000) rows.push({ date: s.date, name: emp.name, type: '早退', detail: `予定${s.end_time} → 実績${fmtTime(att.clock_out_at)}（-${Math.round((planOut - cout) / 60000)}分）`, badge: 'warn' });
      }
    }
    const atts = db.attendance_records.filter((a) => a.employee_id === emp.id && !a.deleted && period.start <= a.work_date && a.work_date <= period.end);
    for (const a of atts) {
      if (!shifts.some((s) => s.date === a.work_date)) {
        rows.push({ date: a.work_date, name: emp.name, type: 'シフト外勤務', detail: `${fmtTime(a.clock_in_at)}〜${fmtTime(a.clock_out_at)}`, badge: 'blue' });
      }
    }
    // 修正申請頻発（B-6: 不正打刻の兆候チェック）
    const reqCount = db.correction_requests.filter((r) => r.requested_by === emp.id && period.start <= r.created_at.slice(0, 10) && r.created_at.slice(0, 10) <= period.end).length;
    if (reqCount >= 3) rows.push({ date: '—', name: emp.name, type: '修正申請頻発', detail: `期間内 ${reqCount}件`, badge: 'danger' });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  return rows;
}

export function deviationRowsToCsv(rows) {
  let csv = '日付,氏名,種別,詳細\n';
  for (const r of rows) {
    csv += [r.date, r.name, r.type, r.detail].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',') + '\n';
  }
  return csv;
}

/** B-7 / C-3: 賃金台帳CSV（氏名・労働日数・時間内訳・杯数・歩合・給与試算） */
export function buildPayrollCsv(db, employees, period) {
  let csv = '氏名,期間開始,期間終了,労働日数,労働時間(分),法定内残業(分),法定外残業60h以内(分),法定外残業60h超(分),深夜労働(分),休日労働(分),遅刻早退回数,ドリンク杯数,ドリンク歩合(円),給与試算(円)\n';
  for (const emp of employees) {
    const agg = aggregatePeriod(db, emp.id, period);
    const wage = estimateWage(db, emp, agg);
    const dPay = drinkPay(emp, agg);
    let lateCount = 0;
    for (const d of agg.days) {
      if (d.shift && !d.shift.is_holiday) {
        const planIn = new Date(`${d.att.work_date}T${d.shift.start_time}:00`);
        if (new Date(d.att.clock_in_at) - planIn > 5 * 60000) lateCount++;
      }
    }
    csv += [`"${emp.name}"`, period.start, period.end, agg.workDays, agg.workMin, agg.withinOt,
      agg.under60, agg.over60, agg.nightMin, agg.holidayMin, lateCount,
      agg.drinks, dPay != null ? dPay : '', wage ? wage.total : ''].join(',') + '\n';
  }
  return csv;
}

/** 印刷用の集計データ（氏名・役職ごとの1行分） */
export function buildPayrollRows(db, employees, period) {
  return employees.map((emp) => {
    const agg = aggregatePeriod(db, emp.id, period);
    const wage = estimateWage(db, emp, agg);
    return { emp, agg, wage };
  });
}
