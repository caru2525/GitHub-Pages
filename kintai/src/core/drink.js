/* =========================================================
 * core/drink.js — ドリンク歩合の記録（追加要望: 一杯もらったら歩合）
 * ========================================================= */
import { uid } from '../utils/id.js';
import { addAudit } from './audit.js';

/** ドリンク記録（歩合制）: 1日1レコードで杯数を保持 */
export function getDrinkRecord(db, employeeId, workDate) {
  return db.drink_records.find((d) => d.employee_id === employeeId && d.work_date === workDate);
}

export function changeDrinkCount(db, now, employeeId, workDate, delta, operatedBy) {
  let rec = getDrinkRecord(db, employeeId, workDate);
  const before = rec ? rec.count : 0;
  const after = Math.max(0, before + delta);
  if (before === after) return before;
  if (!rec) {
    rec = { id: uid(), employee_id: employeeId, work_date: workDate, count: 0 };
    db.drink_records.push(rec);
  }
  addAudit(db, now, 'drink_records', rec.id, 'ドリンク杯数変更', { count: before }, { count: after }, operatedBy, '');
  rec.count = after;
  return after;
}
