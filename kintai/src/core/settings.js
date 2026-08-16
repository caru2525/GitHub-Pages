/* =========================================================
 * core/settings.js — 割増率・36協定閾値・締め日・店舗設定（B-2 / B-3 / B-4）
 * ========================================================= */
import { uid } from '../utils/id.js';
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

/** 店舗名の変更。値が空/未変更なら何もしない。 */
export function renameStore(db, now, storeId, newName, operatedBy) {
  const store = getStore(db, storeId);
  const trimmed = (newName || '').trim();
  if (!trimmed || trimmed === store.name) return;
  addAudit(db, now, 'stores', store.id, '店舗名変更', { name: store.name }, { name: trimmed }, operatedBy, '');
  store.name = trimmed;
}

/** 店舗の追加（複数店舗運用向け）。営業時間・休業日は追加後にシフト作成画面から設定する想定。 */
export function addStore(db, now, name, closingDay, operatedBy) {
  const trimmed = (name || '').trim();
  if (!trimmed) throw new Error('店舗名を入力してください');
  const cd = parseInt(closingDay, 10);
  if (!cd || cd < 1 || cd > 28) throw new Error('締め日は1〜28で指定してください');
  const store = {
    id: uid(), name: trimmed, closing_day: cd, holidays: [],
    default_hours: { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null }
  };
  db.stores.push(store);
  addAudit(db, now, 'stores', store.id, '店舗追加', null, { name: trimmed, closing_day: cd }, operatedBy, '');
  return store;
}
