/* =========================================================
 * core/permission.js — 役職・権限・閲覧範囲（要件 B-1）
 *
 * 改善案での「店長＋オーナー＝admin」統合は採用していない。
 * 理由: 現行要件は「店長=自店舗のみ閲覧、オーナー=全店舗+退職者閲覧」を
 * 明確に区別しており（B-1）、役職を1つに統合するとその区別が失われ退行になる。
 * 代わりに、admin.html へのアクセス可否は isAdminUser() で判定しつつ、
 * 閲覧・操作範囲は role ごとに visibleEmployees()/myStores() で絞り込む。
 * ========================================================= */

export const ROLE = { PART: 'バイト', STAFF: '社員', MANAGER: '店長', OWNER: 'オーナー' };

export function getEmployee(db, id) {
  return db.employees.find((e) => e.id === id);
}

export function getStore(db, id) {
  return db.stores.find((s) => s.id === id);
}

/** カレンダー等に表示する略称（例: こうき→こ、ゆうしん→ゆ。未設定なら氏名の1文字目） */
export function shortName(emp) {
  return emp.short_name || emp.name[0];
}

export function isOwner(u) {
  return u.role === ROLE.OWNER;
}

export function isManager(u) {
  return u.role === ROLE.MANAGER;
}

/** admin.html を開ける役職か（店長・オーナー） */
export function isAdminUser(u) {
  return isOwner(u) || isManager(u);
}

/** B-1: バイト・社員=自分のみ / 店長=自店舗(在籍者のみ) / オーナー=全店舗(退職者含む) */
export function visibleEmployees(db, viewer) {
  if (isOwner(viewer)) return db.employees;
  if (isManager(viewer)) return db.employees.filter((e) => e.store_id === viewer.store_id && e.is_active);
  return db.employees.filter((e) => e.id === viewer.id);
}

/** 管理者が扱える店舗（B-1: 店長=自店舗 / オーナー=全店舗） */
export function myStores(db, u) {
  return isOwner(u) ? db.stores : db.stores.filter((s) => s.id === u.store_id);
}

/**
 * UIのボタン・メニュー表示制御用の権限チェック。
 * 改善案の permissionService.can() 相当。役職の意味は上記のとおり店長/オーナーで区別する。
 */
export function can(u, action) {
  switch (action) {
    case 'editShift':      // シフト作成カレンダーの編集
    case 'approveFix':     // 修正申請の承認
    case 'closeFirst':     // 月次締めの一次承認
      return isAdminUser(u);
    case 'closeFinal':     // 月次締めの最終確定
    case 'manageEmployees':// 従業員管理
    case 'manageSettings': // 割増・36協定設定
    case 'manageBackup':   // バックアップ・復元・パスワード変更
    case 'viewAllStores':  // 全店舗・退職者データの閲覧
      return isOwner(u);
    default:
      return false;
  }
}
