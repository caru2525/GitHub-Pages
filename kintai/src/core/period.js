/* =========================================================
 * core/period.js — 締め期間の算出（要件 B-2）・確定ロック判定（B-5）
 * ========================================================= */
import { getStore } from './permission.js';

/** 締め期間の算出（B-2: 締め日=月の起算日） */
export function periodFor(db, storeId, refDate) {
  const store = getStore(db, storeId);
  const cd = store ? store.closing_day : 1;
  const d = new Date(refDate);
  let start;
  if (cd === 1) {
    start = new Date(d.getFullYear(), d.getMonth(), 1);
  } else if (d.getDate() >= cd + 1) {
    start = new Date(d.getFullYear(), d.getMonth(), cd + 1);
  } else {
    start = new Date(d.getFullYear(), d.getMonth() - 1, cd + 1);
  }
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  end.setDate(end.getDate() - 1);
  const f = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  return { start: f(start), end: f(end) };
}

export function shiftPeriod(period, months) {
  const s = new Date(period.start + 'T00:00:00');
  s.setMonth(s.getMonth() + months);
  return s;
}

/** 週の起点（日曜）キー */
export function weekKey(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() - d.getDay());
  return d.toISOString().slice(0, 10);
}

/** 期間が確定済かどうか（B-5: 確定後は編集不可） */
export function isLocked(db, storeId, workDate) {
  return db.closing_periods.some(
    (c) => c.store_id === storeId && c.status === '確定済' && c.period_start <= workDate && workDate <= c.period_end
  );
}
