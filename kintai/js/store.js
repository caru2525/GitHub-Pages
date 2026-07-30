/* =========================================================
 * store.js — データ層（localStorage 版）
 * 要件定義書 4章のデータモデルに対応。
 * 本番実装ではサーバーDB + API に置き換える前提のデモ実装。
 * ========================================================= */
const DB_KEY = 'kintai_db_v1';

const ROLE = { PART: 'バイト', STAFF: '社員', MANAGER: '店長', OWNER: 'オーナー' };

function nowIso() {
  // 要件 C-1: 本番ではサーバー受信時刻を正とする。
  // 静的デモのため端末時刻を使用（本番移行時にAPI側で置換）。
  return new Date().toISOString();
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadDb() {
  const raw = localStorage.getItem(DB_KEY);
  if (raw) {
    try { return migrateDb(JSON.parse(raw)); } catch (e) { /* 破損時は初期化 */ }
  }
  const db = seedDb();
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  return db;
}

/* 既存データへの後方互換マイグレーション（デプロイ済みlocalStorageを壊さない） */
function migrateDb(db) {
  if (!db.drink_records) db.drink_records = [];
  for (const e of db.employees) {
    if (e.drink_commission === undefined) e.drink_commission = null;
  }
  for (const s of db.stores) {
    if (!s.holidays) s.holidays = [];                 // 店舗休業日（'YYYY-MM-DD'）
    if (!s.default_hours) s.default_hours = defaultHoursSeed(); // 曜日別の既定シフト時間
  }
  return db;
}

/* 曜日別の既定営業時間（0=日〜6=土。nullは定休日扱い） */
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

function saveDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function resetDb() {
  localStorage.removeItem(DB_KEY);
  return loadDb();
}

/* ---------- 監査ログ（C-6: 削除不可・改変不可） ---------- */
function addAudit(db, targetTable, targetId, action, beforeValue, afterValue, operatedBy, reason) {
  db.audit_logs.push({
    id: uid(),
    target_table: targetTable,
    target_id: targetId,
    action,
    before_value: beforeValue == null ? null : JSON.stringify(beforeValue),
    after_value: afterValue == null ? null : JSON.stringify(afterValue),
    operated_by: operatedBy,
    operated_at: nowIso(),
    reason: reason || ''
  });
}

/* ---------- 初期データ ---------- */
function seedDb() {
  const today = new Date();
  const y = today.getFullYear();
  const m = today.getMonth();
  const d2 = (n) => String(n).padStart(2, '0');
  const dateStr = (dt) => `${dt.getFullYear()}-${d2(dt.getMonth() + 1)}-${d2(dt.getDate())}`;

  const stores = [
    { id: 'st1', name: '本店', closing_day: 15, holidays: [], default_hours: defaultHoursSeed() },
    { id: 'st2', name: '駅前店', closing_day: 15, holidays: [], default_hours: defaultHoursSeed() }
  ];

  const employees = [
    { id: 'e1', line_user_id: null, name: '大場 一郎', pin_code: '0001', role: ROLE.OWNER,   store_id: 'st1', wage_type: '月給制', hourly_wage: null, drink_commission: null, is_active: true, login_id: 'owner',   password: 'owner123' },
    { id: 'e2', line_user_id: null, name: '店田 花子', pin_code: '0002', role: ROLE.MANAGER, store_id: 'st1', wage_type: '月給制', hourly_wage: null, drink_commission: null, is_active: true, login_id: 'manager1', password: 'manager123' },
    { id: 'e3', line_user_id: null, name: '駅前 太郎', pin_code: '0003', role: ROLE.MANAGER, store_id: 'st2', wage_type: '月給制', hourly_wage: null, drink_commission: null, is_active: true, login_id: 'manager2', password: 'manager123' },
    { id: 'e4', line_user_id: null, name: '社井 次郎', pin_code: '0004', role: ROLE.STAFF,   store_id: 'st1', wage_type: '月給制', hourly_wage: null, drink_commission: null, is_active: true, login_id: null, password: null },
    { id: 'e5', line_user_id: null, name: 'アルバ 実',  pin_code: '0005', role: ROLE.PART,    store_id: 'st1', wage_type: '時給制', hourly_wage: 1200, drink_commission: 500, is_active: true, login_id: null, password: null },
    { id: 'e6', line_user_id: null, name: 'パー子',     pin_code: '0006', role: ROLE.PART,    store_id: 'st2', wage_type: '時給制', hourly_wage: 1150, drink_commission: 500, is_active: true, login_id: null, password: null },
    { id: 'e7', line_user_id: null, name: '退職 済美', pin_code: '0007', role: ROLE.PART,    store_id: 'st1', wage_type: '時給制', hourly_wage: 1100, drink_commission: null, is_active: false, login_id: null, password: null }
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
      legal_overtime_rate: 0.25,        // 法定外残業 25%
      over60h_rate: 0.50,               // 月60時間超 50%
      night_shift_rate: 0.25,           // 深夜 25%
      holiday_work_rate: 0.35,          // 休日 35%
      monthly_rounding_30min: false,    // C-2: 月次残業合計の30分丸め（オプション）
      labor_agreement_monthly_limit_h: 45,   // 36協定 月45時間
      labor_agreement_yearly_limit_h: 360,   // 36協定 年360時間
      alert_ratio: 0.8                       // 閾値の80%到達で警告
    }
  };
}

/* ---------- 共通ヘルパ ---------- */
function getEmployee(db, id) { return db.employees.find(e => e.id === id); }
function getStore(db, id) { return db.stores.find(s => s.id === id); }

function visibleEmployees(db, viewer) {
  // B-1: バイト・社員=自分のみ / 店長=自店舗(在籍者のみ) / オーナー=全店舗(退職者含む)
  if (viewer.role === ROLE.OWNER) return db.employees;
  if (viewer.role === ROLE.MANAGER) return db.employees.filter(e => e.store_id === viewer.store_id && e.is_active);
  return db.employees.filter(e => e.id === viewer.id);
}

/* 締め期間の算出（B-2: 締め日=月の起算日） */
function periodFor(db, storeId, refDate) {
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

function shiftPeriod(period, months) {
  const s = new Date(period.start + 'T00:00:00');
  s.setMonth(s.getMonth() + months);
  return s;
}

/* ドリンク記録（歩合制）: 1日1レコードで杯数を保持 */
function getDrinkRecord(db, employeeId, workDate) {
  return db.drink_records.find(d => d.employee_id === employeeId && d.work_date === workDate);
}

function changeDrinkCount(db, employeeId, workDate, delta, operatedBy) {
  let rec = getDrinkRecord(db, employeeId, workDate);
  const before = rec ? rec.count : 0;
  const after = Math.max(0, before + delta);
  if (before === after) return before;
  if (!rec) {
    rec = { id: uid(), employee_id: employeeId, work_date: workDate, count: 0 };
    db.drink_records.push(rec);
  }
  addAudit(db, 'drink_records', rec.id, 'ドリンク杯数変更', { count: before }, { count: after }, operatedBy, '');
  rec.count = after;
  return after;
}

/* 期間が確定済かどうか（B-5: 確定後は編集不可） */
function isLocked(db, storeId, workDate) {
  return db.closing_periods.some(c =>
    c.store_id === storeId && c.status === '確定済' &&
    c.period_start <= workDate && workDate <= c.period_end);
}
