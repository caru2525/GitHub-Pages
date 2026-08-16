/* =========================================================
 * data/dal.js — データアクセス層（現在: localStorage 実装）
 *
 * このファイルだけが localStorage / セッションストレージに触れる。
 * 本番移行時は loadAll()/persist()/resetAll()/importAll() の中身を
 * Supabase呼び出しに差し替えれば、core/ui 層は一切変更不要（のはず）。
 *
 * now() は「打刻時刻はサーバー受信時刻を正とする」（要件 C-1）の窓口。
 * 現状は端末時刻を返すのみだが、本番ではサーバーへの往復に置き換える。
 * ========================================================= */
import { uid } from '../utils/id.js';
import { ROLE } from '../core/permission.js';

const DB_KEY = 'kintai_db_v1';
const LINE_USER_KEY = 'kintai_line_user';
const ADMIN_SESSION_KEY = 'kintai_admin_session';

/* ---------- 時刻 ---------- */
export function now() {
  // 要件 C-1: 本番ではサーバー受信時刻を正とする。静的デモのため端末時刻を使用。
  return new Date().toISOString();
}

/* ---------- 曜日別の既定営業時間（0=日〜6=土。nullは定休日扱い） ---------- */
function defaultHoursSeed() {
  return {
    0: null,
    1: { start: '19:00', end: '00:00' },
    2: { start: '19:00', end: '00:00' },
    3: { start: '19:00', end: '00:00' },
    4: null,
    5: { start: '20:00', end: '01:00' },
    6: { start: '20:00', end: '01:00' }
  };
}

/* ---------- 初期データ ----------
 * 純粋関数（I/Oなし）のため export し、単体テストから直接呼べるようにする。
 */
export function seedDb() {
  const today = new Date();
  const y = today.getFullYear();
  const m = today.getMonth();
  const d2 = (n) => String(n).padStart(2, '0');
  const dateStr = (dt) => `${dt.getFullYear()}-${d2(dt.getMonth() + 1)}-${d2(dt.getDate())}`;

  // 店舗は現状1店舗のみ（複数店舗にも対応可能な構造は維持）
  const stores = [
    { id: 'st1', name: '本店', closing_day: 15, holidays: [], default_hours: defaultHoursSeed() }
  ];

  const employees = [
    { id: 'e1', line_user_id: null, name: '大場 一郎', short_name: '大', pin_code: '0001', role: ROLE.OWNER,   store_id: 'st1', wage_type: '月給制', hourly_wage: null, drink_commission: null, is_active: true, login_id: 'owner',   password: 'owner123' },
    { id: 'e2', line_user_id: null, name: '店田 花子', short_name: '店', pin_code: '0002', role: ROLE.MANAGER, store_id: 'st1', wage_type: '月給制', hourly_wage: null, drink_commission: null, is_active: true, login_id: 'manager1', password: 'manager123' },
    { id: 'e4', line_user_id: null, name: '社井 次郎', short_name: '社', pin_code: '0004', role: ROLE.STAFF,   store_id: 'st1', wage_type: '月給制', hourly_wage: null, drink_commission: null, is_active: true, login_id: null, password: null },
    { id: 'e5', line_user_id: null, name: 'アルバ 実',  short_name: 'ア', pin_code: '0005', role: ROLE.PART,    store_id: 'st1', wage_type: '時給制', hourly_wage: 1200, drink_commission: 500, is_active: true, login_id: null, password: null },
    { id: 'e7', line_user_id: null, name: '退職 済美', short_name: '退', pin_code: '0007', role: ROLE.PART,    store_id: 'st1', wage_type: '時給制', hourly_wage: 1100, drink_commission: null, is_active: false, login_id: null, password: null }
  ];

  // 今月のシフトと打刻実績サンプル（過去5営業日分）
  const shifts = [];
  const attendance = [];
  const breaks = [];
  let day = new Date(y, m, today.getDate());
  let made = 0;
  while (made < 5) {
    day.setDate(day.getDate() - 1);
    if (day.getDay() === 0) continue; // 日曜はシフトなしとする
    const ds = dateStr(day);
    for (const emp of ['e4', 'e5']) {
      shifts.push({ id: uid(), employee_id: emp, date: ds, start_time: '09:00', end_time: '18:00', break_minutes: 60, is_holiday: false });
      const cin = new Date(`${ds}T09:0${Math.floor(Math.random() * 9)}:00`);
      const cout = new Date(`${ds}T18:${d2(Math.floor(Math.random() * 40))}:00`);
      const att = {
        id: uid(), employee_id: emp, work_date: ds,
        clock_in_at: cin.toISOString(), clock_out_at: cout.toISOString(),
        status: '打刻済', late_reason: '', early_leave_reason: '', absence_reason: '', deleted: false
      };
      attendance.push(att);
      breaks.push({ id: uid(), attendance_id: att.id, break_start_at: new Date(`${ds}T12:00:00`).toISOString(), break_end_at: new Date(`${ds}T13:00:00`).toISOString() });
    }
    made++;
  }

  return {
    stores,
    employees,
    shifts,
    attendance_records: attendance,
    break_records: breaks,
    correction_requests: [],
    drink_records: [],   // ドリンク歩合: {id, employee_id, work_date, count}（1日1レコード）
    audit_logs: [],
    closing_periods: [],
    // B-3 / B-4: 割増率・36協定閾値は設定テーブルから参照（ハードコーディング禁止）
    overtime_settings: {
      legal_overtime_rate: 0.25,
      over60h_rate: 0.50,
      night_shift_rate: 0.25,
      holiday_work_rate: 0.35,
      monthly_rounding_30min: false,
      labor_agreement_monthly_limit_h: 45,
      labor_agreement_yearly_limit_h: 360,
      alert_ratio: 0.8
    }
  };
}

/* 既存データへの後方互換マイグレーション（デプロイ済みlocalStorageを壊さない） */
function migrateDb(db) {
  if (!db.drink_records) db.drink_records = [];
  for (const e of db.employees) {
    if (e.drink_commission === undefined) e.drink_commission = null;
    if (e.short_name === undefined) e.short_name = null;
  }
  for (const s of db.stores) {
    if (!s.holidays) s.holidays = [];
    if (!s.default_hours) s.default_hours = defaultHoursSeed();
  }
  return db;
}

const REQUIRED_TABLES = ['employees', 'stores', 'attendance_records', 'audit_logs'];

export function isValidBackupShape(data) {
  return !!data && REQUIRED_TABLES.every((k) => Array.isArray(data[k]));
}

/* ---------- 状態の読み書き ---------- */
export function loadAll() {
  const raw = localStorage.getItem(DB_KEY);
  if (raw) {
    try { return migrateDb(JSON.parse(raw)); } catch (e) { /* 破損時は初期化 */ }
  }
  const db = seedDb();
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  return db;
}

export function persist(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

export function resetAll() {
  localStorage.removeItem(DB_KEY);
  return loadAll();
}

/** バックアップJSONからの復元。形状が不正なら例外。 */
export function importAll(data) {
  if (!isValidBackupShape(data)) throw new Error('バックアップファイルの形式が正しくありません。');
  const migrated = migrateDb(data);
  persist(migrated);
  return migrated;
}

export function exportAll(db) {
  return JSON.stringify(db, null, 2);
}

/* ---------- 端末側の簡易セッション（LINEユーザーID・管理者ログイン） ---------- */
export function getLineUserId() {
  let id = localStorage.getItem(LINE_USER_KEY);
  if (!id) {
    id = 'U' + uid(); // 本番: LIFF の liff.getProfile().userId に置き換え
    localStorage.setItem(LINE_USER_KEY, id);
  }
  return id;
}

export function clearLineUserId() {
  localStorage.removeItem(LINE_USER_KEY);
}

export function getAdminSessionId() {
  return localStorage.getItem(ADMIN_SESSION_KEY) || sessionStorage.getItem(ADMIN_SESSION_KEY);
}

export function setAdminSessionId(employeeId) {
  localStorage.setItem(ADMIN_SESSION_KEY, employeeId);
}

export function clearAdminSessionId() {
  localStorage.removeItem(ADMIN_SESSION_KEY);
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
}
