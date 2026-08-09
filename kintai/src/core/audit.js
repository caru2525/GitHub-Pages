/* =========================================================
 * core/audit.js — 監査ログ（要件 C-6: 削除不可・改変不可）
 *
 * "いつ" を表す now は呼び出し元（UI層）が DAL.now() 経由で取得して渡す。
 * 「サーバー受信時刻を正とする」（C-1）の窓口を DAL 側に一本化するため、
 * core 層は時刻の取得元を知らず、常に受け取った now をそのまま記録する。
 * ========================================================= */
import { uid } from '../utils/id.js';

export function addAudit(db, now, targetTable, targetId, action, beforeValue, afterValue, operatedBy, reason) {
  db.audit_logs.push({
    id: uid(),
    target_table: targetTable,
    target_id: targetId,
    action,
    before_value: beforeValue == null ? null : JSON.stringify(beforeValue),
    after_value: afterValue == null ? null : JSON.stringify(afterValue),
    operated_by: operatedBy,
    operated_at: now,
    reason: reason || ''
  });
}
