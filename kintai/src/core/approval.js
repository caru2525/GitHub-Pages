/* =========================================================
 * core/approval.js — 打刻修正申請・承認フロー（要件 A-6）
 * ========================================================= */
import { uid } from '../utils/id.js';
import { addAudit } from './audit.js';
import { isLocked } from './period.js';
import { getEmployee } from './permission.js';

export function fixFieldLabel(r) {
  const base = { clock_in_at: '出勤', clock_out_at: '退勤', break_start_at: '休憩開始', break_end_at: '休憩終了' }[r.target_field] || r.target_field;
  return r.target_break_no ? `休憩${r.target_break_no} ${base.replace('休憩', '')}` : base;
}

/**
 * 修正申請の作成。rawField は "clock_in_at" | "clock_out_at" | "break_start_at:<breakId>" | "break_end_at:<breakId>"。
 * time は "HH:MM"。日またぎ勤務では出勤時刻より前の時刻指定を翌日として解釈する（出勤時刻の修正自体は除く）。
 */
export function submitFix(db, now, emp, attId, rawField, time, reason) {
  if (!attId || !time) throw new Error('対象日と時刻を入力してください');
  if (!reason) throw new Error('修正理由は必須です');
  const att = db.attendance_records.find((a) => a.id === attId);
  if (isLocked(db, emp.store_id, att.work_date)) throw new Error('この期間は締め確定済みのため申請できません');

  const [field, breakId] = rawField.split(':');
  let oldValue = att[field];
  let breakNo = null;
  if (breakId) {
    const brks = db.break_records.filter((b) => b.attendance_id === attId);
    const brk = brks.find((b) => b.id === breakId);
    if (!brk) throw new Error('対象の休憩が見つかりません');
    oldValue = brk[field];
    breakNo = brks.indexOf(brk) + 1;
  }

  const newDate = new Date(`${att.work_date}T${time}:00`);
  if (field !== 'clock_in_at' && att.clock_in_at && newDate < new Date(att.clock_in_at)) {
    newDate.setDate(newDate.getDate() + 1);
  }
  const newIso = newDate.toISOString();
  const req = {
    id: uid(), attendance_id: attId, requested_by: emp.id,
    target_field: field, target_break_id: breakId || null, target_break_no: breakNo,
    old_value: oldValue, new_value: newIso, new_value_display: time,
    reason, status: '承認待ち',
    approved_by: null, approved_at: null,
    created_at: now
  };
  db.correction_requests.push(req);
  addAudit(db, now, 'correction_requests', req.id, '修正申請', null, req, emp.name, reason);
  return req;
}

/** 修正申請の承認・却下 */
export function decideReq(db, now, reqId, approve, operatedBy) {
  const r = db.correction_requests.find((x) => x.id === reqId);
  const att = db.attendance_records.find((a) => a.id === r.attendance_id);
  const emp = getEmployee(db, r.requested_by);
  if (approve && isLocked(db, emp.store_id, att.work_date)) throw new Error('確定済み期間のため反映できません');

  r.status = approve ? '承認' : '却下';
  r.approved_by = operatedBy;
  r.approved_at = now;
  addAudit(db, now, 'correction_requests', r.id, approve ? '申請承認' : '申請却下', { status: '承認待ち' }, { status: r.status }, operatedBy, r.reason);

  if (approve) {
    if (r.target_break_id) {
      // 休憩打刻への反映（A-6: 休憩開始／休憩終了も修正対象）
      const brk = db.break_records.find((b) => b.id === r.target_break_id);
      if (!brk) throw new Error('対象の休憩記録が見つかりません');
      addAudit(db, now, 'break_records', brk.id, `申請反映(${r.target_field})`, { [r.target_field]: brk[r.target_field] }, { [r.target_field]: r.new_value }, operatedBy, r.reason);
      brk[r.target_field] = r.new_value;
    } else {
      addAudit(db, now, 'attendance_records', att.id, `申請反映(${r.target_field})`, { [r.target_field]: att[r.target_field] }, { [r.target_field]: r.new_value }, operatedBy, r.reason);
      att[r.target_field] = r.new_value;
    }
  }
  return r;
}
