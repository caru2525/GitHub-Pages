/* =========================================================
 * core/employee.js — 従業員の登録・属性変更（要件 A-1 / B-1）
 * ========================================================= */
import { uid } from '../utils/id.js';
import { addAudit } from './audit.js';
import { ROLE, getEmployee, shortName } from './permission.js';

/** 在籍者に同姓同名がいるか（UI側で確認ダイアログを出すための事前チェック） */
export function findActiveDuplicateName(db, name) {
  return db.employees.find((e) => e.name === name && e.is_active) || null;
}

/** 店長・オーナーは管理画面ログイン用のID/パスワードが必要（B-1） */
function needsAdminLogin(role) {
  return role === ROLE.MANAGER || role === ROLE.OWNER;
}

export function addEmployee(db, now, fields, operatedBy) {
  const { name, shortName: shortNameInput, pin, role, storeId, wageType, hourlyWage, drinkCommission, loginId, password } = fields;
  if (!name || !/^\d{4}$/.test(pin)) throw new Error('氏名と4桁コードを入力してください');
  if (db.employees.some((e) => e.pin_code === pin && e.is_active)) throw new Error('この4桁コードは使用中です');
  let finalLoginId = null, finalPassword = null;
  if (needsAdminLogin(role)) {
    finalLoginId = (loginId || '').trim();
    finalPassword = password || '';
    if (!finalLoginId || !finalPassword) throw new Error('店長・オーナーはログインID・パスワードの入力が必須です');
    if (finalPassword.length < 8) throw new Error('パスワードは8文字以上にしてください');
    if (db.employees.some((e) => e.login_id === finalLoginId && e.is_active)) throw new Error('このログインIDは使用中です');
  }
  const emp = {
    id: uid(), line_user_id: null, name,
    short_name: (shortNameInput || '').trim() || null,
    pin_code: pin,
    role, store_id: storeId, wage_type: wageType,
    hourly_wage: wageType === '時給制' ? (hourlyWage || null) : null,
    drink_commission: drinkCommission || null,
    is_active: true, login_id: finalLoginId, password: finalPassword || null
  };
  db.employees.push(emp);
  addAudit(db, now, 'employees', emp.id, '従業員登録', null, { name, role: emp.role }, operatedBy, '');
  return emp;
}

/**
 * 略称（シフト表の表示文字）の設定・変更。
 * 戻り値: 変更なしなら undefined、変更ありなら新しい値（null=氏名の1文字目に戻す、を含む）。
 * ※ null は「未設定に戻す」という正当な値であり、"変更なし" の番兵には使えないため undefined を用いる。
 */
export function setShortName(db, now, empId, rawInput, operatedBy) {
  const e = getEmployee(db, empId);
  const val = (rawInput || '').trim().slice(0, 3) || null;
  if (val === e.short_name) return undefined;
  addAudit(db, now, 'employees', e.id, '略称変更', { short_name: e.short_name }, { short_name: val }, operatedBy, '');
  e.short_name = val;
  return val;
}

/** ドリンク歩合単価の設定・変更。戻り値: 変更なしなら undefined、変更ありなら新しい値（null=歩合なし、を含む）。 */
export function setDrinkCommission(db, now, empId, rawInput, operatedBy) {
  const e = getEmployee(db, empId);
  const val = parseInt(rawInput, 10) || null;
  if (val === e.drink_commission) return undefined;
  addAudit(db, now, 'employees', e.id, 'ドリンク歩合単価変更', { drink_commission: e.drink_commission }, { drink_commission: val }, operatedBy, '');
  e.drink_commission = val;
  return val;
}

export function unlinkLine(db, now, empId, operatedBy) {
  const e = getEmployee(db, empId);
  addAudit(db, now, 'employees', e.id, '端末連携解除', { line_user_id: e.line_user_id }, { line_user_id: null }, operatedBy, '誤登録の是正');
  e.line_user_id = null;
}

export function retire(db, now, empId, operatedBy) {
  const e = getEmployee(db, empId);
  addAudit(db, now, 'employees', e.id, '退職処理', { is_active: true }, { is_active: false }, operatedBy, '');
  e.is_active = false;
}

/** C-7: 初期パスワードのまま運用しないための変更機能 */
export function changePassword(db, now, targetId, newPassword, operatedBy) {
  if (!newPassword || newPassword.length < 8) throw new Error('パスワードは8文字以上にしてください');
  const target = getEmployee(db, targetId);
  addAudit(db, now, 'employees', target.id, 'パスワード変更', { login_id: target.login_id }, { login_id: target.login_id }, operatedBy, '');
  target.password = newPassword;
}

/** A-1: 氏名+4桁コードでの初回登録（端末IDとの紐付け） */
export function registerByCode(db, now, name, pin, lineUserId) {
  const emp = db.employees.find((e) => e.name === name && e.pin_code === pin && e.is_active);
  if (!emp) throw new Error('氏名またはコードが一致しません。店長・オーナーにご確認ください。');
  if (emp.line_user_id && emp.line_user_id !== lineUserId) {
    throw new Error('この従業員は既に別の端末で登録されています。管理者にお問い合わせください。');
  }
  emp.line_user_id = lineUserId;
  addAudit(db, now, 'employees', emp.id, '端末連携登録', null, { line_user_id: emp.line_user_id }, emp.name, '初回登録');
  return emp;
}

export { shortName };
