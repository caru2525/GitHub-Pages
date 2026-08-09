/* =========================================================
 * core/shift.js — シフト作成カレンダー・CSV取込（要件 B-8、追加要望のシフト作成カレンダー）
 *
 * ダイアログ（prompt/confirm）はUIの責務のため、ここには置かない。
 * UI側は「値を集める・確認する」だけを担当し、実際の判定・保存はここに集約する。
 * ========================================================= */
import { uid } from '../utils/id.js';
import { addAudit } from './audit.js';
import { isLocked } from './period.js';
import { getEmployee, getStore } from './permission.js';

/** "19:00-0:00" のようなフリー入力を {start,end} にパース。不正な形式は例外。 */
export function parseHoursInput(input) {
  const m = (input || '').match(/^(\d{1,2}:\d{2})\s*[-〜~]\s*(\d{1,2}:\d{2})$/);
  if (!m) throw new Error('形式が正しくありません（例: 19:00-0:00）');
  return { start: m[1].padStart(5, '0'), end: m[2].padStart(5, '0') };
}

/** その日に割り当てる時間の解決順: 同日の既存シフト → 曜日の既定時間 → null（UI側でユーザーに聞く） */
export function resolveShiftHours(db, storeId, ds) {
  const store = getStore(db, storeId);
  const sameDay = db.shifts.find((s) => s.date === ds && getEmployee(db, s.employee_id)?.store_id === storeId && !s.is_holiday);
  if (sameDay) return { start: sameDay.start_time, end: sameDay.end_time };
  const wd = new Date(ds + 'T00:00:00').getDay();
  return (store.default_hours || {})[wd] || null;
}

export function assignShift(db, now, empId, ds, storeId, hours, operatedBy) {
  if (isLocked(db, storeId, ds)) throw new Error('締め確定済みの期間です');
  const emp = getEmployee(db, empId);
  const shift = { id: uid(), employee_id: empId, date: ds, start_time: hours.start, end_time: hours.end, break_minutes: 0, is_holiday: false };
  db.shifts.push(shift);
  addAudit(db, now, 'shifts', shift.id, 'シフト登録', null, shift, operatedBy, `カレンダー操作(${emp.name})`);
  return shift;
}

export function removeShift(db, now, shiftId, operatedBy) {
  const shift = db.shifts.find((s) => s.id === shiftId);
  if (isLocked(db, shift ? getEmployee(db, shift.employee_id)?.store_id : null, shift?.date)) {
    throw new Error('締め確定済みの期間です');
  }
  addAudit(db, now, 'shifts', shift.id, 'シフト削除', shift, null, operatedBy, 'カレンダー操作');
  db.shifts = db.shifts.filter((s) => s.id !== shiftId);
}

export function findShift(db, empId, ds) {
  return db.shifts.find((s) => s.employee_id === empId && s.date === ds);
}

/** その日の勤務時間を一括変更（対象日にシフトを持つ全員に適用） */
export function setDayTime(db, now, storeId, ds, hours, operatedBy) {
  if (isLocked(db, storeId, ds)) throw new Error('締め確定済みの期間です');
  const dayShifts = db.shifts.filter((s) => s.date === ds && getEmployee(db, s.employee_id)?.store_id === storeId && !s.is_holiday);
  if (!dayShifts.length) throw new Error('この日はまだ誰も割り当てられていません。先にスタッフをタップしてください');
  for (const s of dayShifts) {
    addAudit(db, now, 'shifts', s.id, 'シフト時刻変更', { start_time: s.start_time, end_time: s.end_time }, { start_time: hours.start, end_time: hours.end }, operatedBy, 'カレンダー操作');
    s.start_time = hours.start;
    s.end_time = hours.end;
  }
  return dayShifts;
}

export function countShiftsOnDate(db, storeId, ds) {
  return db.shifts.filter((s) => s.date === ds && getEmployee(db, s.employee_id)?.store_id === storeId).length;
}

/** 店舗休業日のON/OFF。ONにする場合はその日の既存シフトを削除する。 */
export function setStoreHoliday(db, now, storeId, ds, on, operatedBy) {
  if (isLocked(db, storeId, ds)) throw new Error('締め確定済みの期間です');
  const store = getStore(db, storeId);
  if (!on) {
    store.holidays = store.holidays.filter((d) => d !== ds);
    addAudit(db, now, 'stores', store.id, '休業日解除', { date: ds }, null, operatedBy, '');
    return;
  }
  const dayShifts = db.shifts.filter((s) => s.date === ds && getEmployee(db, s.employee_id)?.store_id === storeId);
  for (const s of dayShifts) {
    addAudit(db, now, 'shifts', s.id, 'シフト削除', s, null, operatedBy, '休業日設定に伴う削除');
  }
  db.shifts = db.shifts.filter((s) => !dayShifts.includes(s));
  store.holidays.push(ds);
  addAudit(db, now, 'stores', store.id, '休業日設定', null, { date: ds }, operatedBy, '');
}

/** 曜日ごとの既定営業時間を保存。個々の曜日は形式が不正/未入力なら「既定なし」として黙って無効化する（原仕様どおり）。 */
export function setDefaultHours(db, now, storeId, rawPairsByWeekday, operatedBy) {
  const store = getStore(db, storeId);
  const before = JSON.parse(JSON.stringify(store.default_hours || {}));
  const dh = {};
  for (let wd = 0; wd < 7; wd++) {
    const [s, e] = rawPairsByWeekday[wd] || ['', ''];
    dh[wd] = (/^\d{1,2}:\d{2}$/.test(s) && /^\d{1,2}:\d{2}$/.test(e))
      ? { start: s.padStart(5, '0'), end: e.padStart(5, '0') } : null;
  }
  store.default_hours = dh;
  addAudit(db, now, 'stores', store.id, '既定シフト時間変更', before, dh, operatedBy, '');
  return dh;
}

/** シフトCSVのパース（形式検証のみ。保存は applyImportedShifts で行う） */
export function parseShiftCsv(db, allowedStoreIds, text) {
  const errors = [];
  const rows = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const cols = line.split(',').map((c) => c.trim());
    const [date, name, start, end, brk, holiday] = cols;
    const isHoliday = holiday === '休日';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { errors.push(`${i + 1}行目: 日付形式エラー（${date}）`); return; }
    const emp = db.employees.find((e) => e.name === name && e.is_active);
    if (!emp) { errors.push(`${i + 1}行目: 未登録の氏名「${name}」`); return; }
    if (!allowedStoreIds.includes(emp.store_id)) { errors.push(`${i + 1}行目: 「${name}」は管理対象外の店舗です`); return; }
    if (!isHoliday && (!/^\d{1,2}:\d{2}$/.test(start) || !/^\d{1,2}:\d{2}$/.test(end))) {
      errors.push(`${i + 1}行目: 時刻形式エラー（${start} / ${end}）`); return;
    }
    rows.push({ date, emp, start, end, brk: parseInt(brk || '0', 10) || 0, isHoliday });
  });
  return { ok: errors.length === 0, errors, rows };
}

/** パース済み行を実際に保存（同一人物・同一日の既存シフトは置換） */
export function applyImportedShifts(db, now, rows, operatedBy) {
  for (const r of rows) {
    db.shifts = db.shifts.filter((s) => !(s.employee_id === r.emp.id && s.date === r.date));
    const shift = {
      id: uid(), employee_id: r.emp.id, date: r.date,
      start_time: r.isHoliday ? null : r.start.padStart(5, '0'),
      end_time: r.isHoliday ? null : r.end.padStart(5, '0'),
      break_minutes: r.brk, is_holiday: r.isHoliday
    };
    db.shifts.push(shift);
    addAudit(db, now, 'shifts', shift.id, 'シフト登録', null, shift, operatedBy, 'CSV取込');
  }
  return rows.length;
}
