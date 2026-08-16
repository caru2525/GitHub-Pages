/* =========================================================
 * utils/format.js — 表示用フォーマッタ（純粋関数のみ）
 * ========================================================= */

/** 分 → "H:MM" */
export function fmtMin(min) {
  const sign = min < 0 ? '-' : '';
  min = Math.abs(Math.round(min));
  return `${sign}${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
}

/** ISO文字列 → "HH:MM"（ローカル時刻表示） */
export function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 金額 → "¥12,345" */
export function fmtYen(n) {
  return n == null ? '—' : '¥' + n.toLocaleString('ja-JP');
}

/** Date/ISO → "YYYY-MM-DD"（ローカル日付） */
export function dateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayStr() {
  return dateStr(new Date());
}
