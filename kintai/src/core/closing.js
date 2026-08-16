/* =========================================================
 * core/closing.js — 月次締めフロー（要件 B-5）
 * 一次承認（店長）→ 最終確定（オーナー）→ 確定取消 の3操作。
 * ========================================================= */
import { uid } from '../utils/id.js';
import { addAudit } from './audit.js';

export function closeFirst(db, now, storeId, periodStart, periodEnd, operatedBy) {
  const c = { id: uid(), store_id: storeId, period_start: periodStart, period_end: periodEnd, status: '店長承認済', confirmed_by: null, confirmed_at: null };
  db.closing_periods.push(c);
  addAudit(db, now, 'closing_periods', c.id, '一次承認', null, { status: '店長承認済' }, operatedBy, '');
  return c;
}

/** 最終確定。CSVの自動生成・ダウンロードはUI層の責務（core は状態遷移のみ）。 */
export function closeFinal(db, now, storeId, periodStart, operatorId, operatedBy) {
  const c = db.closing_periods.find((x) => x.store_id === storeId && x.period_start === periodStart);
  addAudit(db, now, 'closing_periods', c.id, '最終確定', { status: c.status }, { status: '確定済' }, operatedBy, '');
  c.status = '確定済';
  c.confirmed_by = operatorId;
  c.confirmed_at = now;
  return c;
}

export function reopenClosing(db, now, storeId, periodStart, reason, operatedBy) {
  if (!reason) throw new Error('理由は必須です');
  const c = db.closing_periods.find((x) => x.store_id === storeId && x.period_start === periodStart);
  addAudit(db, now, 'closing_periods', c.id, '確定取消', { status: '確定済' }, { status: '未処理' }, operatedBy, reason);
  c.status = '未処理';
  c.confirmed_by = null;
  c.confirmed_at = null;
  return c;
}
