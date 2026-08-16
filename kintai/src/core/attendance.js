/* =========================================================
 * core/attendance.js — 出退勤・休憩打刻（要件 A-2 / A-3 / A-4）
 *
 * 検証エラーは Error を投げる方式に統一。UI層は try/catch して
 * e.message をそのまま toast すればよく、UI側はバリデーションルールを
 * 知らなくてよい（「UI: イベントだけ」を徹底するための方針）。
 * ========================================================= */
import { uid } from '../utils/id.js';
import { addAudit } from './audit.js';
import { isLocked } from './period.js';

/** 進行中の実績（退勤未打刻）を取得 — 日またぎ勤務(A-4)は出勤日に紐付くため日付を跨いで検索 */
export function openAttendance(db, emp) {
  return db.attendance_records.find((a) => a.employee_id === emp.id && !a.deleted && a.clock_in_at && !a.clock_out_at);
}

export function openBreak(db, att) {
  return db.break_records.find((b) => b.attendance_id === att.id && b.break_start_at && !b.break_end_at);
}

export function clockIn(db, now, emp, workDate) {
  if (openAttendance(db, emp)) return null; // 既に出勤中（ボタンは無効化されるため通常到達しない）
  const att = {
    id: uid(), employee_id: emp.id, work_date: workDate,
    clock_in_at: now, clock_out_at: null,
    status: '打刻済', late_reason: '', early_leave_reason: '', absence_reason: '', deleted: false
  };
  db.attendance_records.push(att);
  addAudit(db, now, 'attendance_records', att.id, '出勤打刻', null, { clock_in_at: now }, emp.name, '');
  return att;
}

export function clockOut(db, now, emp) {
  const att = openAttendance(db, emp);
  if (!att) return null;
  if (openBreak(db, att)) throw new Error('休憩終了を先に打刻してください');
  addAudit(db, now, 'attendance_records', att.id, '退勤打刻', { clock_out_at: null }, { clock_out_at: now }, emp.name, '');
  att.clock_out_at = now;
  return att;
}

export function breakStart(db, now, emp) {
  const att = openAttendance(db, emp);
  if (!att || openBreak(db, att)) return null;
  const b = { id: uid(), attendance_id: att.id, break_start_at: now, break_end_at: null };
  db.break_records.push(b);
  addAudit(db, now, 'break_records', b.id, '休憩開始', null, { break_start_at: now }, emp.name, '');
  return b;
}

export function breakEnd(db, now, emp) {
  const att = openAttendance(db, emp);
  const brk = att && openBreak(db, att);
  if (!brk) return null;
  addAudit(db, now, 'break_records', brk.id, '休憩終了', { break_end_at: null }, { break_end_at: now }, emp.name, '');
  brk.break_end_at = now;
  return brk;
}

/** A-7: 遅刻・早退・欠勤等の理由入力（本人）。入力は任意 */
export function employeeInputReason(db, now, emp, attId, reason) {
  const att = db.attendance_records.find((a) => a.id === attId);
  if (isLocked(db, emp.store_id, att.work_date)) throw new Error('確定済み期間のため入力できません');
  addAudit(db, now, 'attendance_records', att.id, '理由入力', { late_reason: att.late_reason }, { late_reason: reason }, emp.name, '本人入力');
  att.late_reason = reason.trim();
  return att;
}

/** 管理者による直接修正（C-6: 監査ログ必須） */
export function adminEditAttendance(db, now, attId, field, timeStr, reason, operatedBy) {
  const att = db.attendance_records.find((a) => a.id === attId);
  const emp = db.employees.find((e) => e.id === att.employee_id);
  if (isLocked(db, emp.store_id, att.work_date)) throw new Error('確定済み期間のため編集できません');
  if (!/^\d{1,2}:\d{2}$/.test(timeStr)) throw new Error('時刻の形式が正しくありません（例: 18:30）');
  if (!reason) throw new Error('修正理由は必須です');
  const newIso = new Date(`${att.work_date}T${timeStr.padStart(5, '0')}:00`).toISOString();
  addAudit(db, now, 'attendance_records', att.id, `管理者修正(${field})`, { [field]: att[field] }, { [field]: newIso }, operatedBy, reason);
  att[field] = newIso; // 論理修正: 元値は監査ログに保持（C-6）
  return att;
}

/** A-7: 遅刻・早退・欠勤等の理由入力（上長） */
export function adminInputReason(db, now, attId, reason, operatedBy) {
  const att = db.attendance_records.find((a) => a.id === attId);
  addAudit(db, now, 'attendance_records', att.id, '理由入力', { late_reason: att.late_reason }, { late_reason: reason }, operatedBy, '上長入力');
  att.late_reason = reason.trim();
  return att;
}
