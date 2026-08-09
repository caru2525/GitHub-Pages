/* =========================================================
 * core/settings.js — 割増率・36協定閾値・締め日設定（B-2 / B-3 / B-4）
 * ========================================================= */
import { addAudit } from './audit.js';
import { getStore } from './permission.js';

export function saveOvertimeSettings(db, now, updates, operatedBy) {
  const st = db.overtime_settings;
  const before = JSON.parse(JSON.stringify(st));
  Object.assign(st, updates);
  addAudit(db, now, 'overtime_settings', 'global', '割増・36協定設定変更', before, st, operatedBy, '');
}

/** 締め日の変更（B-2）。給与計算期間に影響するため監査ログに記録。値が空/未変更なら何もしない。 */
export function setClosingDay(db, now, storeId, newClosingDay, operatedBy) {
  const store = getStore(db, storeId);
  if (!newClosingDay || newClosingDay === store.closing_day) return;
  addAudit(db, now, 'stores', store.id, '締め日変更', { closing_day: store.closing_day }, { closing_day: newClosingDay }, operatedBy, '');
  store.closing_day = newClosingDay;
}
