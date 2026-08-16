/* =========================================================
 * ui/adminApp.js — 管理者用Web画面（視点B・C / 画面一覧 5.2）
 *  ログイン / ダッシュボード / 従業員管理 / シフト作成・取込 /
 *  勤怠一覧 / 修正申請承認 / 月次締め / 乖離レポート /
 *  割増・36協定設定 / CSV出力・印刷 / バックアップ・復元 / 監査ログ
 *
 * このファイルは「イベントを受けて core を呼び、結果を描画する」だけを担当する。
 * バリデーション・計算・永続化はすべて core/ と data/ に委譲する。
 * ========================================================= */
import * as DAL from '../data/dal.js';
import { ROLE, getEmployee, getStore, shortName, isOwner, myStores, visibleEmployees } from '../core/permission.js';
import { periodFor, shiftPeriod, isLocked } from '../core/period.js';
import { aggregatePeriod, estimateWage, drinkPay, laborAlerts } from '../core/payroll.js';
import * as Attendance from '../core/attendance.js';
import * as Approval from '../core/approval.js';
import * as Shift from '../core/shift.js';
import * as Closing from '../core/closing.js';
import * as Employee from '../core/employee.js';
import * as Settings from '../core/settings.js';
import * as Report from '../core/report.js';
import { fmtMin, fmtTime, fmtYen, todayStr } from '../utils/format.js';
import { notifySupported, notifyPermission, requestNotifyPermission, watchReminders } from './notify.js';

let db = null;
let adminTab = 'dashboard';
let selectedStoreId = null;
let periodOffset = 0; // 0=当期間、-1=前期間…（勤怠一覧/乖離レポート/CSV出力で共通）
let calMonth = null; // 'YYYY-MM'
const WD_NAMES = ['日', '月', '火', '水', '木', '金', '土'];

function admin() {
  const id = DAL.getAdminSessionId();
  return id ? db.employees.find((e) => e.id === id && e.is_active) : null;
}

function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

/** try/catch の定型処理: core が投げた Error はそのまま toast し、成功時のみ永続化・再描画する */
async function run(action) {
  try {
    const result = action();
    await DAL.persist(db);
    render();
    return result;
  } catch (e) {
    toast(e.message);
  }
}

function currentPeriod(storeId) {
  const base = periodFor(db, storeId, new Date());
  if (periodOffset === 0) return base;
  return periodFor(db, storeId, shiftPeriod(base, periodOffset));
}

function switchAdminTab(k) {
  if (k !== adminTab) periodOffset = 0; // タブを切り替えたら当期間に戻す
  adminTab = k;
  render();
}

function periodOffsetPrev() { periodOffset--; render(); }
function periodOffsetNext() { periodOffset++; render(); }
function periodOffsetReset() { periodOffset = 0; render(); }
function onStoreChange(value) { selectedStoreId = value; render(); }

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarOverlay').classList.toggle('show');
}
function closeSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebarOverlay')?.classList.remove('show');
}

/** サイドバーのナビ項目をグループ分けして定義する（キー・アイコン・ラベル）。 */
function navGroups(u) {
  return [
    { items: [['dashboard', '📊', 'ダッシュボード']] },
    { label: '勤怠', items: [
      ['attendance', '🕒', '勤怠一覧'], ['approve', '✅', '修正申請承認'],
      ['closing', '🔒', '月次締め'], ['report', '📉', '乖離レポート']
    ] },
    { label: 'シフト', items: [['shiftcal', '📅', 'シフト作成'], ['shift', '📥', 'シフトCSV取込']] },
    { label: '出力', items: [['export', '🧾', 'CSV出力']] },
    ...(isOwner(u) ? [{ label: '管理', items: [
      ['employees', '👥', '従業員管理'], ['storeSettings', '🏪', '店舗設定'],
      ['settings', '⚙️', '割増・36協定設定'], ['backup', '💾', 'バックアップ']
    ] }] : []),
    { items: [['audit', '📜', '監査ログ'], ['help', '❓', 'ヘルプ']] }
  ];
}

function renderSidebarNav(u) {
  return navGroups(u).map((g) => `
    ${g.label ? `<div class="nav-label">${g.label}</div>` : ''}
    ${g.items.map(([k, icon, label]) =>
      `<button class="nav-item ${adminTab === k ? 'active' : ''}" data-icon="${icon}" onclick="switchAdminTab('${k}')">${label}</button>`).join('')}
  `).join('');
}

function periodNav() {
  return `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
      <button class="btn small" onclick="periodOffsetPrev()">◀ 前の期間</button>
      <button class="btn small" onclick="periodOffsetNext()" ${periodOffset >= 0 ? 'disabled' : ''}>次の期間 ▶</button>
      ${periodOffset !== 0 ? `<button class="btn small dark" onclick="periodOffsetReset()">当期間に戻る</button>` : '<span class="badge blue">当期間</span>'}
    </div>`;
}

function render() {
  const u = admin();
  document.getElementById('whoami').textContent = u ? `${u.name}（${u.role}）` : '';
  document.body.classList.toggle('logged-out', !u);
  const app = document.getElementById('app');
  const nav = document.getElementById('sidebarNav');
  if (!u) { nav.innerHTML = ''; app.innerHTML = renderLogin(); return; }
  if (!selectedStoreId || !myStores(db, u).some((s) => s.id === selectedStoreId)) {
    selectedStoreId = myStores(db, u)[0].id;
  }
  nav.innerHTML = renderSidebarNav(u);
  let html = `
    ${myStores(db, u).length > 1 ? `
    <div class="row" style="max-width:420px;margin-bottom:14px">
      <div><label>対象店舗</label>
        <select onchange="onStoreChange(this.value)">
          ${myStores(db, u).map((s) => `<option value="${s.id}" ${s.id === selectedStoreId ? 'selected' : ''}>${s.name}</option>`).join('')}
        </select>
      </div>
    </div>` : ''}`;
  const views = {
    dashboard: renderDashboard, attendance: renderAttendance, approve: renderApprove,
    shiftcal: renderShiftCalendar, shift: renderShiftUpload, closing: renderClosing, report: renderReport,
    export: renderExport, employees: renderEmployees, storeSettings: renderStoreSettings, settings: renderSettings,
    backup: renderBackup, audit: renderAudit, help: renderAdminHelp
  };
  html += views[adminTab](u);
  app.innerHTML = html;
  closeSidebar();
}

/* ---------- ログイン（C-7: 管理画面は別途認証） ---------- */
function renderLogin() {
  return `
  <div class="card" style="max-width:420px;margin:40px auto">
    <h2>管理者ログイン</h2>
    <label>ログインID</label>
    <input id="login-id" placeholder="owner">
    <label>パスワード</label>
    <input id="login-pw" type="password" placeholder="********">
    <div class="mt"><button class="btn dark" onclick="login()">ログイン</button></div>
    <div id="login-msg"></div>
    <p class="notice">デモ用アカウント：owner / owner123（オーナー）、manager1 / manager123（本店 店長）<br>
    ※本番実装ではパスワードハッシュ化・2段階認証を推奨（C-7）。</p>
  </div>`;
}

function login() {
  const id = document.getElementById('login-id').value.trim();
  const pw = document.getElementById('login-pw').value;
  const u = db.employees.find((e) => e.login_id === id && e.password === pw && e.is_active &&
    (e.role === ROLE.MANAGER || e.role === ROLE.OWNER));
  if (!u) {
    document.getElementById('login-msg').innerHTML = `<div class="msg error mt">IDまたはパスワードが違います。</div>`;
    return;
  }
  DAL.setAdminSessionId(u.id);
  render();
}

function logout() {
  DAL.clearAdminSessionId();
  adminTab = 'dashboard'; // 次にログインする人のためにダッシュボードへ戻す
  periodOffset = 0;
  render();
}

/* ---------- ダッシュボード ---------- */
function renderDashboard(u) {
  const stores = myStores(db, u).map((s) => s.id);
  const pending = db.correction_requests.filter((r) => r.status === '承認待ち' &&
    stores.includes(getEmployee(db, r.requested_by).store_id));
  const ds = todayStr();
  const noClockIn = db.shifts.filter((s) => s.date === ds && !s.is_holiday &&
    stores.includes(getEmployee(db, s.employee_id)?.store_id) &&
    !db.attendance_records.some((a) => a.employee_id === s.employee_id && a.work_date === ds && !a.deleted));
  const alerts = laborAlerts(db, new Date()).filter((a) => stores.includes(a.emp.store_id));
  const unclosed = myStores(db, u).filter((s) => {
    const prev = periodFor(db, s.id, shiftPeriod(periodFor(db, s.id, new Date()), -1));
    return !db.closing_periods.some((c) => c.store_id === s.id && c.period_start === prev.start && c.status === '確定済');
  });
  return `
  <div class="stat-grid">
    <div class="stat"><div class="k">未承認の修正申請</div><div class="v">${pending.length}<small> 件</small></div></div>
    <div class="stat"><div class="k">本日の未打刻（シフトあり）</div><div class="v">${noClockIn.length}<small> 人</small></div></div>
    <div class="stat"><div class="k">36協定アラート</div><div class="v">${alerts.length}<small> 件</small></div></div>
    <div class="stat"><div class="k">前期間 締め未確定店舗</div><div class="v">${unclosed.length}<small> 店舗</small></div></div>
  </div>
  ${alerts.length ? `<div class="card mt"><h2>36協定アラート（B-4）</h2>
    ${alerts.map((a) => `<div class="msg ${a.level === 'danger' ? 'error' : 'info'}">【${a.emp.name}】${a.text}</div>`).join('')}</div>` : ''}
  ${noClockIn.length ? `<div class="card mt"><h2>本日の未打刻者</h2>
    ${noClockIn.map((s) => `<div class="notify-item"><div class="t">勤怠管理システム → ${getEmployee(db, s.employee_id).name}</div>シフト開始 ${s.start_time} を過ぎています。出勤打刻をお願いします。</div>`).join('')}</div>` : ''}
  ${unclosed.length ? `<div class="card mt"><h2>締め処理リマインド（B-5）</h2>
    <div class="msg info">前期間の締めが未確定の店舗：${unclosed.map((s) => s.name).join('、')}</div></div>` : ''}
  ${renderNotifyBanner()}`;
}

/** ダッシュボードの集計とは別に、通知トリガー用に「発生から10分以上経過」等の閾値を適用した一覧を作る */
function computeAdminNotices(u) {
  if (!u) return [];
  const stores = myStores(db, u).map((s) => s.id);
  const notes = [];
  const pending = db.correction_requests.filter((r) => r.status === '承認待ち' &&
    stores.includes(getEmployee(db, r.requested_by).store_id));
  for (const r of pending) {
    const emp = getEmployee(db, r.requested_by);
    notes.push({ key: `fix:${r.id}`, text: `${emp.name}さんから修正申請が届いています` });
  }
  const now = new Date();
  const ds = todayStr();
  const lateShifts = db.shifts.filter((s) => s.date === ds && !s.is_holiday &&
    stores.includes(getEmployee(db, s.employee_id)?.store_id) &&
    !db.attendance_records.some((a) => a.employee_id === s.employee_id && a.work_date === ds && !a.deleted) &&
    (now - new Date(`${ds}T${s.start_time}:00`)) > 10 * 60000);
  for (const s of lateShifts) {
    notes.push({ key: `late:${s.id}:${ds}`, text: `${getEmployee(db, s.employee_id).name}さんがシフト開始（${s.start_time}）から10分以上未打刻です` });
  }
  return notes;
}

function renderNotifyBanner() {
  if (!notifySupported()) return '';
  const perm = notifyPermission();
  if (perm === 'granted') return '';
  if (perm === 'denied') {
    return `<div class="card mt"><p class="notice">通知がブロックされています。端末（ブラウザ）の通知設定から許可すると、未承認の修正申請や未打刻者を端末の通知でも受け取れます。</p></div>`;
  }
  return `<div class="card mt">
    <h2>通知</h2>
    <p class="muted" style="font-size:.85rem;margin-bottom:10px">未承認の修正申請や未打刻者などを、管理画面を開いている間は端末の通知でも受け取れます（アプリを閉じている間の通知はサーバー連携後に対応予定）。</p>
    <button class="btn primary" data-icon="🔔" onclick="enableNotify()">通知を有効にする</button>
  </div>`;
}

async function enableNotify() {
  const result = await requestNotifyPermission();
  if (result === 'granted') toast('通知を有効にしました');
  else if (result === 'denied') toast('通知がブロックされました（ブラウザの設定から変更できます）');
  render();
}

/* ---------- 勤怠一覧 ---------- */
function renderAttendance(u) {
  const period = currentPeriod(selectedStoreId);
  const emps = visibleEmployees(db, u).filter((e) => e.store_id === selectedStoreId);
  const locked = isLocked(db, selectedStoreId, period.start);
  return `
  <div class="card">
    <h2>勤怠一覧（${period.start} 〜 ${period.end}）${locked ? '<span class="badge danger">確定済・編集不可</span>' : ''}</h2>
    ${periodNav()}
    ${emps.map((emp) => {
      const agg = aggregatePeriod(db, emp.id, period);
      const wage = estimateWage(db, emp, agg);
      return `
      <h3 style="margin:14px 0 6px;font-size:.95rem">${emp.name}（${emp.role}${emp.is_active ? '' : '・退職'}）
        <span class="muted" style="font-size:.8rem">実労働 ${fmtMin(agg.workMin)} ／ 法定外残業 ${fmtMin(agg.legalOt)} ／ 深夜 ${fmtMin(agg.nightMin)} ／ 休日 ${fmtMin(agg.holidayMin)}
        ／ ドリンク ${agg.drinks}杯${emp.drink_commission ? `（歩合 ${fmtYen(drinkPay(emp, agg))}）` : ''}
        ${wage ? `／ 給与試算 ${fmtYen(wage.total)}` : ''}</span></h3>
      <div class="table-scroll"><table>
        <tr><th>日付</th><th>出勤</th><th>退勤</th><th>実労働</th><th>法定外</th><th>深夜</th><th>区分</th><th>理由</th><th></th></tr>
        ${agg.days.map((d) => `
          <tr class="${d.isHoliday ? 'holiday' : ''}">
            <td>${d.att.work_date}</td><td>${fmtTime(d.att.clock_in_at)}</td><td>${fmtTime(d.att.clock_out_at)}</td>
            <td>${fmtMin(d.workMin)}</td><td>${fmtMin(d.dailyLegalOt)}</td><td>${fmtMin(d.nightMin)}</td>
            <td>${d.isHoliday ? '<span class="badge warn">休日労働</span>' : ''}</td>
            <td class="muted">${d.att.late_reason || d.att.early_leave_reason || ''}</td>
            <td>${locked ? '' : `<button class="btn small" onclick="editAtt('${d.att.id}')">修正</button>
              <button class="btn small" onclick="adminInputReason('${d.att.id}')">理由</button>`}</td>
          </tr>`).join('') || '<tr><td colspan="9" class="muted">実績なし</td></tr>'}
      </table></div>`;
    }).join('')}
  </div>`;
}

/* 管理者による直接修正（C-6: 監査ログ必須） */
async function editAtt(attId) {
  const att = db.attendance_records.find((a) => a.id === attId);
  const emp = getEmployee(db, att.employee_id);
  if (isLocked(db, emp.store_id, att.work_date)) { toast('確定済み期間のため編集できません'); return; }
  const field = prompt(`${emp.name} ${att.work_date} の修正対象を入力してください（in=出勤 / out=退勤）`, 'out');
  if (field !== 'in' && field !== 'out') return;
  const key = field === 'in' ? 'clock_in_at' : 'clock_out_at';
  const cur = att[key] ? fmtTime(att[key]) : '';
  const time = prompt('修正後の時刻（HH:MM）', cur);
  if (time === null) return;
  const reason = prompt('修正理由（必須・監査ログに記録されます）');
  if (reason === null) return;
  await run(() => {
    Attendance.adminEditAttendance(db, DAL.now(), attId, key, time, reason, admin().name);
    toast('修正しました（監査ログに記録済み）');
  });
}

/* A-7: 遅刻・早退・欠勤等の理由入力（上長） */
async function adminInputReason(attId) {
  const att = db.attendance_records.find((a) => a.id === attId);
  const emp = getEmployee(db, att.employee_id);
  const reason = prompt(`${emp.name} ${att.work_date} の遅刻・早退・欠勤等の理由（空欄で削除）`, att.late_reason || '');
  if (reason === null) return;
  await run(() => {
    Attendance.adminInputReason(db, DAL.now(), attId, reason, admin().name);
    toast('理由を保存しました');
  });
}

/* ---------- 修正申請承認（A-6 / B-1） ---------- */
function renderApprove(u) {
  const stores = myStores(db, u).map((s) => s.id);
  const reqs = db.correction_requests
    .filter((r) => stores.includes(getEmployee(db, r.requested_by).store_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return `
  <div class="card">
    <h2>修正申請の承認</h2>
    <div class="table-scroll"><table>
      <tr><th>申請日</th><th>申請者</th><th>対象日</th><th>項目</th><th>現在値</th><th>修正後</th><th>理由</th><th>状態</th><th></th></tr>
      ${reqs.map((r) => {
        const att = db.attendance_records.find((a) => a.id === r.attendance_id);
        const emp = getEmployee(db, r.requested_by);
        const badge = r.status === '承認待ち' ? 'blue' : (r.status === '承認' ? 'ok' : 'danger');
        const fieldLabel = { clock_in_at: '出勤', clock_out_at: '退勤', break_start_at: `休憩${r.target_break_no || ''} 開始`, break_end_at: `休憩${r.target_break_no || ''} 終了` }[r.target_field] || r.target_field;
        return `<tr>
          <td>${r.created_at.slice(0, 10)}</td><td>${emp.name}</td><td>${att ? att.work_date : '—'}</td>
          <td>${fieldLabel}</td>
          <td>${fmtTime(r.old_value)}</td><td>${r.new_value_display}</td>
          <td class="muted">${r.reason}</td>
          <td><span class="badge ${badge}">${r.status}</span></td>
          <td>${r.status === '承認待ち' ? `
            <button class="btn small primary" onclick="decideReq('${r.id}', true)">承認</button>
            <button class="btn small danger" onclick="decideReq('${r.id}', false)">却下</button>` : ''}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="9" class="muted">申請はありません</td></tr>'}
    </table></div>
    <p class="notice">承認すると実績データに反映され、結果は本人へ通知されます（本番実装時）。すべての操作は監査ログに記録されます。</p>
  </div>`;
}

async function decideReq(reqId, approve) {
  await run(() => {
    Approval.decideReq(db, DAL.now(), reqId, approve, admin().name);
    toast(approve ? '承認し、実績へ反映しました' : '却下しました');
  });
}

/* ---------- シフト作成カレンダー（店長・オーナー用） ---------- */
function curCalMonth() {
  if (!calMonth) {
    const n = new Date();
    calMonth = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
  }
  return calMonth;
}

function moveCalMonth(delta) {
  const [y, m] = curCalMonth().split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  render();
}

function renderShiftCalendar() {
  const store = getStore(db, selectedStoreId);
  const [y, m] = curCalMonth().split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const emps = db.employees.filter((e) => e.store_id === selectedStoreId && e.is_active);
  const dh = store.default_hours || {};

  const hoursEditor = WD_NAMES.map((n, wd) => {
    const h = dh[wd];
    return `<div style="text-align:center">
      <div style="font-size:.75rem;color:${wd === 0 ? 'var(--red)' : wd === 6 ? 'var(--blue)' : 'var(--sub)'}">${n}</div>
      <input id="dh-s-${wd}" value="${h ? h.start : ''}" placeholder="休" style="padding:4px;font-size:.75rem;text-align:center">
      <input id="dh-e-${wd}" value="${h ? h.end : ''}" placeholder="—" style="padding:4px;font-size:.75rem;text-align:center;margin-top:2px">
    </div>`;
  }).join('');

  let cells = '';
  for (let i = 0; i < first.getDay(); i++) cells += '<div></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const wd = new Date(y, m - 1, d).getDay();
    const isClosed = store.holidays.includes(ds);
    const dayShifts = db.shifts.filter((s) => s.date === ds && emps.some((e) => e.id === s.employee_id) && !s.is_holiday);
    const timeLabel = dayShifts.length ? `${dayShifts[0].start_time}〜${dayShifts[0].end_time}` : (dh[wd] ? `${dh[wd].start}〜${dh[wd].end}` : '');
    const chips = emps.map((e) => {
      const on = dayShifts.some((s) => s.employee_id === e.id);
      return `<span class="chip-emp ${on ? 'on' : ''}" onclick="toggleShiftAssign('${e.id}','${ds}')" title="${e.name}">${shortName(e)}</span>`;
    }).join('');
    cells += `
    <div class="cal-cell ${isClosed ? 'closed' : ''}">
      <div class="cal-head">
        <span class="cal-daynum" style="color:${wd === 0 ? 'var(--red)' : wd === 6 ? 'var(--blue)' : 'var(--ink)'}">${d}</span>
        <button class="cal-holiday-btn ${isClosed ? 'on' : ''}" onclick="toggleStoreHoliday('${ds}')">休</button>
      </div>
      ${isClosed ? '<div class="cal-closed-label">休業</div>' : `
        <div class="cal-time" onclick="editDayTime('${ds}')" title="タップで時刻変更">${timeLabel || '<span style="color:#bbb">時刻未設定</span>'}</div>
        <div>${chips}</div>`}
    </div>`;
  }

  return `
  <div class="card">
    <h2>シフト作成カレンダー（${store.name}）</h2>
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:10px">
      <button class="btn small" onclick="moveCalMonth(-1)">◀ 前月</button>
      <b style="font-size:1.1rem">${y}年${m}月</b>
      <button class="btn small" onclick="moveCalMonth(1)">翌月 ▶</button>
      <span class="muted" style="font-size:.8rem">スタッフ名をタップ=出勤ON/OFF ／「休」=休業日 ／ 時刻をタップ=その日の時間変更</span>
    </div>
    <div class="cal-grid cal-header">${WD_NAMES.map((n, i) =>
      `<div style="text-align:center;font-size:.8rem;color:${i === 0 ? 'var(--red)' : i === 6 ? 'var(--blue)' : 'var(--sub)'}">${n}</div>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
    <p class="notice">スタッフ: ${emps.map((e) => `${shortName(e)}=${e.name}`).join('、')}　※略称は「従業員管理」で変更できます</p>
  </div>
  <div class="card">
    <h2>曜日ごとの既定時間（営業時間）</h2>
    <p class="muted" style="font-size:.82rem">上段=開始、下段=終了。空欄の曜日は既定なし（例: 月〜水 19:00〜0:00、金土 20:00〜1:00）。終了が開始より早い場合は翌日扱い（日またぎ）。</p>
    <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;max-width:640px">${hoursEditor}</div>
    <div class="mt"><button class="btn dark small" onclick="saveDefaultHours()">既定時間を保存</button></div>
  </div>`;
}

async function saveDefaultHours() {
  const rawPairs = {};
  for (let wd = 0; wd < 7; wd++) {
    rawPairs[wd] = [document.getElementById(`dh-s-${wd}`).value.trim(), document.getElementById(`dh-e-${wd}`).value.trim()];
  }
  await run(() => {
    Shift.setDefaultHours(db, DAL.now(), selectedStoreId, rawPairs, admin().name);
    toast('既定時間を保存しました');
  });
}

async function toggleShiftAssign(empId, ds) {
  if (isLocked(db, selectedStoreId, ds)) { toast('締め確定済みの期間です'); return; }
  const existing = Shift.findShift(db, empId, ds);
  if (existing) {
    await run(() => { Shift.removeShift(db, DAL.now(), existing.id, admin().name); });
    return;
  }
  let hours = Shift.resolveShiftHours(db, selectedStoreId, ds);
  if (!hours) {
    const wd = new Date(ds + 'T00:00:00').getDay();
    const inp = prompt(`${WD_NAMES[wd]}曜は既定時間がありません。この日の時間を入力（例: 19:00-0:00)`, '19:00-0:00');
    if (!inp) return;
    try { hours = Shift.parseHoursInput(inp); } catch (e) { toast(e.message); return; }
  }
  await run(() => { Shift.assignShift(db, DAL.now(), empId, ds, selectedStoreId, hours, admin().name); });
}

async function editDayTime(ds) {
  if (isLocked(db, selectedStoreId, ds)) { toast('締め確定済みの期間です'); return; }
  const dayShifts = db.shifts.filter((s) => s.date === ds && getEmployee(db, s.employee_id)?.store_id === selectedStoreId && !s.is_holiday);
  const cur = dayShifts.length ? `${dayShifts[0].start_time}-${dayShifts[0].end_time}` : '';
  const inp = prompt(`${ds} の勤務時間（この日の全員に適用。例: 20:00-1:00）`, cur || '19:00-0:00');
  if (!inp) return;
  await run(() => {
    const hours = Shift.parseHoursInput(inp);
    Shift.setDayTime(db, DAL.now(), selectedStoreId, ds, hours, admin().name);
    toast(`${ds} を ${hours.start}〜${hours.end} に変更しました`);
  });
}

async function toggleStoreHoliday(ds) {
  if (isLocked(db, selectedStoreId, ds)) { toast('締め確定済みの期間です'); return; }
  const store = getStore(db, selectedStoreId);
  const turningOn = !store.holidays.includes(ds);
  if (turningOn) {
    const count = Shift.countShiftsOnDate(db, selectedStoreId, ds);
    if (count && !confirm(`${ds} には${count}件のシフトがあります。休業日にするとシフトは削除されます。よろしいですか？`)) return;
  }
  await run(() => { Shift.setStoreHoliday(db, DAL.now(), selectedStoreId, ds, turningOn, admin().name); });
}

/* ---------- シフトCSV取込（B-8） ---------- */
function renderShiftUpload() {
  return `
  <div class="card">
    <h2>シフトCSV取込</h2>
    <p class="muted" style="font-size:.85rem">フォーマット：<code>日付,氏名,開始時刻,終了時刻,休憩予定分[,休日]</code>（1行1シフト。「休日」列に「休日」と書くと休日扱い）</p>
    <label>CSVファイル（UTF-8 / Shift-JIS対応）</label>
    <input type="file" id="shift-file" accept=".csv,text/csv">
    <label>またはCSVテキストを貼り付け</label>
    <textarea id="shift-text" rows="6" placeholder="2026-08-01,アルバ 実,09:00,18:00,60
2026-08-02,アルバ 実,,,,休日"></textarea>
    <div class="mt"><button class="btn dark" onclick="importShifts()">取込実行</button></div>
    <div id="shift-result"></div>
  </div>`;
}

function importShifts() {
  const doParse = (text) => {
    const u = admin();
    const myStoreIds = myStores(db, u).map((s) => s.id);
    const result = Shift.parseShiftCsv(db, myStoreIds, text);
    const resultEl = document.getElementById('shift-result');
    if (!result.ok) {
      resultEl.innerHTML = `<div class="msg error mt">エラーのため取込を中止しました：<br>${result.errors.join('<br>')}</div>`;
      return;
    }
    const count = Shift.applyImportedShifts(db, DAL.now(), result.rows, u.name);
    DAL.persist(db);
    resultEl.innerHTML = `<div class="msg ok mt">${count}件を取り込みました。</div>`;
    toast(`${count}件のシフトを登録しました`);
  };
  const file = document.getElementById('shift-file').files[0];
  if (file) {
    // B-8 / 8章: Shift-JIS も想定 → まずUTF-8で読み、化けたらSJISで再読込
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result;
      if (/�/.test(text)) {
        const r2 = new FileReader();
        r2.onload = () => doParse(r2.result);
        r2.readAsText(file, 'Shift_JIS');
        return;
      }
      doParse(text);
    };
    reader.readAsText(file, 'UTF-8');
  } else {
    const text = document.getElementById('shift-text').value.trim();
    if (!text) { toast('ファイルまたはテキストを入力してください'); return; }
    doParse(text);
  }
}

/* ---------- 月次締め（B-5） ---------- */
function renderClosing() {
  const cur = periodFor(db, selectedStoreId, new Date());
  const prevStart = shiftPeriod(cur, -1);
  const periods = [periodFor(db, selectedStoreId, prevStart), cur];
  const u = admin();
  return `
  <div class="card">
    <h2>月次締め処理（${getStore(db, selectedStoreId).name}）</h2>
    <div class="table-scroll"><table>
      <tr><th>期間</th><th>状態</th><th>操作</th><th>履歴</th></tr>
      ${periods.map((p) => {
        const c = db.closing_periods.find((x) => x.store_id === selectedStoreId && x.period_start === p.start);
        const status = c ? c.status : '未処理';
        const badge = status === '確定済' ? 'ok' : (status === '店長承認済' ? 'blue' : 'gray');
        let ops = '';
        if (status === '未処理') {
          ops = `<button class="btn small dark" onclick="closeFirst('${p.start}','${p.end}')">一次承認（店長）</button>`;
        } else if (status === '店長承認済' && isOwner(u)) {
          ops = `<button class="btn small primary" onclick="closeFinal('${p.start}')">最終確定（オーナー）</button>`;
        } else if (status === '確定済' && isOwner(u)) {
          ops = `<button class="btn small danger" onclick="reopenClosing('${p.start}')">確定取消</button>`;
        }
        const hist = db.audit_logs.filter((l) => l.target_table === 'closing_periods' && c && l.target_id === c.id).length;
        return `<tr><td>${p.start} 〜 ${p.end}</td>
          <td><span class="badge ${badge}">${status}</span></td>
          <td>${ops}</td><td class="muted">${hist ? hist + '件の操作履歴' : ''}</td></tr>`;
      }).join('')}
    </table></div>
    <p class="notice">確定済み期間の勤怠は編集・申請不可になります（B-5）。確定時にその期間のCSVが自動生成されます（C-4）。取消・再確定はすべて監査ログに記録されます。</p>
  </div>`;
}

async function closeFirst(start, end) {
  await run(() => {
    Closing.closeFirst(db, DAL.now(), selectedStoreId, start, end, admin().name);
    toast('一次承認しました。オーナーの最終確定待ちです。');
  });
}

async function closeFinal(start) {
  const u = admin();
  await run(() => {
    const c = Closing.closeFinal(db, DAL.now(), selectedStoreId, start, u.id, u.name);
    // C-4: 確定時にその月の全データをCSV自動生成・ダウンロード
    const emps = visibleEmployees(db, u).filter((e) => e.store_id === selectedStoreId);
    downloadCsv(Report.buildPayrollCsv(db, emps, { start: c.period_start, end: c.period_end }),
      `賃金台帳_${getStore(db, selectedStoreId).name}_${c.period_start}.csv`);
    toast('最終確定しました。期間CSVを自動生成しました。');
  });
}

async function reopenClosing(start) {
  const reason = prompt('確定取消の理由（必須・監査ログに記録されます）');
  if (reason === null) return;
  await run(() => {
    Closing.reopenClosing(db, DAL.now(), selectedStoreId, start, reason, admin().name);
    toast('確定を取り消しました（履歴記録済み）');
  });
}

/* ---------- 乖離レポート（B-6） ---------- */
function renderReport() {
  const period = currentPeriod(selectedStoreId);
  const rows = Report.buildDeviationReport(db, selectedStoreId, period, todayStr());
  return `
  <div class="card">
    <h2>シフト×実績 乖離レポート（${period.start} 〜 ${period.end}）</h2>
    ${periodNav()}
    <div class="table-scroll"><table>
      <tr><th>日付</th><th>氏名</th><th>種別</th><th>詳細</th></tr>
      ${rows.map((r) => `<tr><td>${r.date}</td><td>${r.name}</td><td><span class="badge ${r.badge}">${r.type}</span></td><td class="muted">${r.detail}</td></tr>`).join('')
        || '<tr><td colspan="4" class="muted">乖離はありません</td></tr>'}
    </table></div>
    <div class="mt"><button class="btn small dark" onclick="downloadDeviationCsv()">CSV出力</button></div>
  </div>`;
}

function downloadDeviationCsv() {
  const period = currentPeriod(selectedStoreId);
  const rows = Report.buildDeviationReport(db, selectedStoreId, period, todayStr());
  downloadCsv(Report.deviationRowsToCsv(rows), '乖離レポート.csv');
}

/* ---------- CSV出力（B-7 / C-3 賃金台帳） ---------- */
function renderExport() {
  const period = currentPeriod(selectedStoreId);
  return `
  <div class="card">
    <h2>CSVエクスポート（賃金台帳・給与連携用）</h2>
    ${periodNav()}
    <p class="muted" style="font-size:.85rem">項目：氏名、期間、労働日数、労働時間、法定内残業、法定外残業（60h以内/超）、深夜、休日、給与試算（時給設定者のみ）。<br>汎用CSV構造のため、freee・マネーフォワード等へのインポート加工が容易です（B-7）。</p>
    <div class="mt">
      <button class="btn dark" onclick="exportPayroll()">この期間（${period.start}〜${period.end}）を出力</button>
      <button class="btn" onclick="printPayroll()">この期間を印刷（賃金台帳）</button>
    </div>
  </div>`;
}

function exportPayroll() {
  const u = admin();
  const period = currentPeriod(selectedStoreId);
  const emps = visibleEmployees(db, u).filter((e) => e.store_id === selectedStoreId);
  downloadCsv(Report.buildPayrollCsv(db, emps, period), `賃金台帳_${getStore(db, selectedStoreId).name}_${period.start}.csv`);
}

/* C-3: 賃金台帳の印刷（ブラウザの印刷機能でPDF保存も可能） */
function printPayroll() {
  const u = admin();
  const period = currentPeriod(selectedStoreId);
  const store = getStore(db, selectedStoreId);
  const emps = visibleEmployees(db, u).filter((e) => e.store_id === selectedStoreId);
  let rows = '';
  for (const { emp, agg, wage } of Report.buildPayrollRows(db, emps, period)) {
    rows += `<tr>
      <td>${emp.name}</td><td>${emp.role}</td>
      <td class="r">${agg.workDays}</td><td class="r">${fmtMin(agg.workMin)}</td>
      <td class="r">${fmtMin(agg.withinOt)}</td><td class="r">${fmtMin(agg.legalOt)}</td>
      <td class="r">${fmtMin(agg.nightMin)}</td><td class="r">${fmtMin(agg.holidayMin)}</td>
      <td class="r">${agg.drinks}</td><td class="r">${wage ? fmtYen(wage.total) : '—'}</td>
    </tr>`;
  }
  const win = window.open('', '_blank');
  win.document.write(`<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8">
    <title>賃金台帳 ${store.name} ${period.start}〜${period.end}</title>
    <style>
      body{font-family:'Hiragino Sans','Noto Sans JP',sans-serif;padding:24px;color:#111}
      h1{font-size:18px;margin-bottom:4px} p{color:#555;font-size:12px;margin-bottom:16px}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{border:1px solid #999;padding:6px 8px;text-align:left}
      th{background:#f0f0f0} td.r,th.r{text-align:right}
      @media print{ body{padding:0} }
    </style></head><body>
    <h1>賃金台帳（${store.name}）</h1>
    <p>対象期間: ${period.start} 〜 ${period.end}　出力日: ${todayStr()}</p>
    <table>
      <tr><th>氏名</th><th>役職</th><th class="r">労働日数</th><th class="r">労働時間</th>
        <th class="r">法定内残業</th><th class="r">法定外残業</th><th class="r">深夜</th>
        <th class="r">休日</th><th class="r">ドリンク</th><th class="r">給与試算</th></tr>
      ${rows}
    </table>
    <script>window.onload = () => window.print();</script>
    </body></html>`);
  win.document.close();
}

function downloadCsv(csv, filename) {
  // Excel互換のためBOM付きUTF-8
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- 従業員管理（B-1: オーナーのみ） ---------- */
function renderEmployees(u) {
  if (!isOwner(u)) return '<div class="msg error">権限がありません</div>';
  return `
  <div class="card">
    <h2>従業員一覧（退職者含む・オーナーのみ閲覧可）</h2>
    <div class="table-scroll"><table>
      <tr><th>氏名</th><th>略称</th><th>4桁コード</th><th>役職</th><th>店舗</th><th>賃金形態</th><th>時給</th><th>ドリンク歩合</th><th>端末連携</th><th>状態</th><th></th></tr>
      ${db.employees.map((e) => `
        <tr>
          <td>${e.name}</td><td><b>${shortName(e)}</b></td><td>${e.pin_code}</td><td>${e.role}</td><td>${getStore(db, e.store_id).name}</td>
          <td>${e.wage_type}</td><td>${e.hourly_wage ? fmtYen(e.hourly_wage) : '—'}</td>
          <td>${e.drink_commission ? fmtYen(e.drink_commission) + '/杯' : '—'}</td>
          <td>${e.line_user_id ? '<span class="badge ok">連携済</span>' : '<span class="badge gray">未連携</span>'}</td>
          <td>${e.is_active ? '<span class="badge ok">在籍</span>' : '<span class="badge gray">退職（5年保存）</span>'}</td>
          <td>
            ${e.is_active ? `<button class="btn small" onclick="setShortName('${e.id}')">略称</button>
              <button class="btn small" onclick="setDrinkCommission('${e.id}')">歩合単価</button>` : ''}
            ${e.line_user_id && e.is_active ? `<button class="btn small" onclick="unlinkLine('${e.id}')">連携解除</button>` : ''}
            ${e.is_active && e.role !== ROLE.OWNER ? `<button class="btn small danger" onclick="retireEmp('${e.id}')">退職処理</button>` : ''}
          </td>
        </tr>`).join('')}
    </table></div>
    <p class="notice">退職処理後は打刻不可となり、勤怠データはオーナーのみ閲覧可能な状態で5年間保存されます（C-4）。</p>
  </div>
  <div class="card">
    <h2>従業員の新規登録</h2>
    <div class="row">
      <div><label>氏名</label><input id="emp-name"></div>
      <div><label>略称（シフト表に表示。例: こうき→こ）</label><input id="emp-short" maxlength="3" placeholder="未入力なら氏名の1文字目"></div>
      <div><label>4桁コード</label><input id="emp-pin" maxlength="4" inputmode="numeric"></div>
    </div>
    <div class="row">
      <div><label>役職</label><select id="emp-role" onchange="onEmpRoleChange()">
        <option>${ROLE.PART}</option><option>${ROLE.STAFF}</option><option>${ROLE.MANAGER}</option><option>${ROLE.OWNER}</option>
      </select></div>
      <div><label>店舗</label><select id="emp-store">${db.stores.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}</select></div>
    </div>
    <div class="row hidden" id="emp-login-row">
      <div><label>ログインID（管理画面用）</label><input id="emp-login-id" autocomplete="off"></div>
      <div><label>パスワード（8文字以上）</label><input id="emp-login-pw" type="password" autocomplete="new-password"></div>
    </div>
    <p class="notice hidden" id="emp-login-note">※ 店長・オーナーは管理画面（admin.html）にログインするため、ログインID・パスワードの設定が必須です。</p>
    <div class="row">
      <div><label>賃金形態</label><select id="emp-wage-type"><option>時給制</option><option>月給制</option><option>設定なし</option></select></div>
      <div><label>時給（時給制のみ）</label><input id="emp-wage" type="number" placeholder="1200"></div>
      <div><label>ドリンク歩合単価（円/杯・任意）</label><input id="emp-drink" type="number" placeholder="500"></div>
    </div>
    <div class="mt"><button class="btn dark" onclick="addEmp()">登録</button></div>
    <p class="notice">4桁コードは雇用契約書等と合わせて本人に伝達してください（A-1）。氏名+コードの組で本人が従業員用画面から初回登録します。</p>
  </div>`;
}

function onEmpRoleChange() {
  const role = document.getElementById('emp-role').value;
  const needsLogin = role === ROLE.MANAGER || role === ROLE.OWNER;
  document.getElementById('emp-login-row').classList.toggle('hidden', !needsLogin);
  document.getElementById('emp-login-note').classList.toggle('hidden', !needsLogin);
}

async function addEmp() {
  const name = document.getElementById('emp-name').value.trim();
  const pin = document.getElementById('emp-pin').value.trim();
  if (!name || !/^\d{4}$/.test(pin)) { toast('氏名と4桁コードを入力してください'); return; }
  if (Employee.findActiveDuplicateName(db, name)) {
    if (!confirm(`同姓同名の在籍者「${name}」が既に存在します。登録を続けますか？（A-1: 氏名重複の確認）`)) return;
  }
  await run(() => {
    const wageType = document.getElementById('emp-wage-type').value;
    const emp = Employee.addEmployee(db, DAL.now(), {
      name,
      shortName: document.getElementById('emp-short').value,
      pin,
      role: document.getElementById('emp-role').value,
      storeId: document.getElementById('emp-store').value,
      wageType,
      hourlyWage: parseInt(document.getElementById('emp-wage').value, 10) || null,
      drinkCommission: parseInt(document.getElementById('emp-drink').value, 10) || null,
      loginId: document.getElementById('emp-login-id').value,
      password: document.getElementById('emp-login-pw').value
    }, admin().name);
    toast(`${emp.name} を登録しました（コード: ${pin}）`);
  });
}

/* 略称（シフト表の表示文字）の設定・変更 */
async function setShortName(empId) {
  const e = getEmployee(db, empId);
  const input = prompt(`${e.name} の略称（シフト表に表示。1〜3文字。例: こうき→こ、あだ名も可）`, shortName(e));
  if (input === null) return;
  const val = Employee.setShortName(db, DAL.now(), empId, input, admin().name);
  if (val === undefined) return; // 変更なし
  await DAL.persist(db);
  toast(val ? `略称を「${val}」に設定しました` : '略称を未設定に戻しました（氏名の1文字目を表示）');
  render();
}

/* ドリンク歩合単価の設定・変更（オーナーのみ・監査ログ記録） */
async function setDrinkCommission(empId) {
  const e = getEmployee(db, empId);
  const input = prompt(`${e.name} のドリンク歩合単価（円/杯・0または空欄で歩合なし）`, e.drink_commission || '');
  if (input === null) return;
  const val = Employee.setDrinkCommission(db, DAL.now(), empId, input, admin().name);
  if (val === undefined) return; // 変更なし
  await DAL.persist(db);
  toast(val ? `歩合単価を ${fmtYen(val)}/杯 に設定しました` : '歩合を無効にしました');
  render();
}

async function unlinkLine(empId) {
  await run(() => {
    Employee.unlinkLine(db, DAL.now(), empId, admin().name);
    toast('端末連携を解除しました。本人は再登録が必要です。');
  });
}

async function retireEmp(empId) {
  const e = getEmployee(db, empId);
  if (!confirm(`${e.name} を退職処理しますか？以降の打刻は不可となり、データはオーナーのみ閲覧可で5年間保存されます。`)) return;
  await run(() => {
    Employee.retire(db, DAL.now(), empId, admin().name);
    toast('退職処理しました');
  });
}

/* ---------- 店舗設定（店舗名変更・複数店舗運用向けの店舗追加） ---------- */
function renderStoreSettings(u) {
  if (!isOwner(u)) return '<div class="msg error">権限がありません</div>';
  return `
  <div class="card">
    <h2>店舗一覧・店舗名変更</h2>
    ${db.stores.map((s) => `
      <div class="row" style="max-width:460px;margin-bottom:10px;align-items:flex-end">
        <div><label>店舗名（締め日: 毎月${s.closing_day}日）</label><input id="store-name-${s.id}" value="${s.name}"></div>
        <div style="flex:0 0 auto"><button class="btn small dark" onclick="renameStoreUi('${s.id}')">保存</button></div>
        <div style="flex:0 0 auto"><button class="btn small danger" onclick="removeStoreUi('${s.id}')">削除</button></div>
      </div>`).join('')}
    <p class="notice">締め日の変更は「割増・36協定設定」画面から行えます。店舗の削除は、所属した従業員が1人もいない（誤って追加しただけの）店舗のみ可能です。</p>
  </div>
  <div class="card">
    <h2>店舗を追加</h2>
    <div class="row" style="max-width:460px">
      <div><label>店舗名</label><input id="new-store-name" placeholder="例: 2号店"></div>
      <div><label>締め日</label><input id="new-store-closing" type="number" min="1" max="28" value="15"></div>
    </div>
    <div class="mt"><button class="btn dark" onclick="addStoreUi()">店舗を追加</button></div>
    <p class="notice">追加した店舗の営業時間・休業日は「シフト作成」画面から設定してください。</p>
  </div>`;
}

async function renameStoreUi(storeId) {
  const val = document.getElementById(`store-name-${storeId}`).value;
  await run(() => {
    Settings.renameStore(db, DAL.now(), storeId, val, admin().name);
    toast('店舗名を変更しました');
  });
}

async function addStoreUi() {
  const name = document.getElementById('new-store-name').value;
  const closing = document.getElementById('new-store-closing').value;
  await run(() => {
    const s = Settings.addStore(db, DAL.now(), name, closing, admin().name);
    toast(`「${s.name}」を追加しました`);
  });
}

async function removeStoreUi(storeId) {
  const store = getStore(db, storeId);
  if (!confirm(`「${store.name}」を削除しますか？この操作は取り消せません。`)) return;
  await run(() => {
    Settings.removeStore(db, DAL.now(), storeId, admin().name);
    toast(`「${store.name}」を削除しました`);
  });
}

/* ---------- 割増・36協定設定（B-3 / B-4 / C-2） ---------- */
function renderSettings(u) {
  if (!isOwner(u)) return '<div class="msg error">権限がありません</div>';
  const st = db.overtime_settings;
  const store = getStore(db, selectedStoreId);
  return `
  <div class="card">
    <h2>割増率設定（B-3・全社共通）</h2>
    <div class="row">
      <div><label>法定外残業 割増率</label><input id="set-ot" type="number" step="0.01" value="${st.legal_overtime_rate}"></div>
      <div><label>月60h超 割増率</label><input id="set-ot60" type="number" step="0.01" value="${st.over60h_rate}"></div>
    </div>
    <div class="row">
      <div><label>深夜 割増率</label><input id="set-night" type="number" step="0.01" value="${st.night_shift_rate}"></div>
      <div><label>休日労働 割増率</label><input id="set-holiday" type="number" step="0.01" value="${st.holiday_work_rate}"></div>
    </div>
    <label><input type="checkbox" id="set-round" style="width:auto" ${st.monthly_rounding_30min ? 'checked' : ''}> 月次の法定外残業合計を30分単位で四捨五入する（C-2 オプション）</label>
  </div>
  <div class="card">
    <h2>36協定アラート閾値（B-4・会社ごとにカスタマイズ可）</h2>
    <div class="row">
      <div><label>月上限（時間）</label><input id="set-m36" type="number" value="${st.labor_agreement_monthly_limit_h}"></div>
      <div><label>年上限（時間）</label><input id="set-y36" type="number" value="${st.labor_agreement_yearly_limit_h}"></div>
      <div><label>警告開始（上限比）</label><input id="set-ratio" type="number" step="0.05" value="${st.alert_ratio}"></div>
    </div>
  </div>
  <div class="card">
    <h2>締め日設定（B-2・変更はオーナーのみ／履歴記録）</h2>
    <div class="row" style="max-width:300px">
      <div><label>${store.name} の締め日</label><input id="set-closing" type="number" min="1" max="28" value="${store.closing_day}"></div>
    </div>
    <p class="notice">例：15 → 16日〜翌月15日が1期間。変更は給与計算期間に影響するため監査ログに記録されます。</p>
  </div>
  <div class="mt"><button class="btn dark" onclick="saveSettings()">設定を保存</button></div>`;
}

async function saveSettings() {
  const now = DAL.now();
  await run(() => {
    Settings.saveOvertimeSettings(db, now, {
      legal_overtime_rate: parseFloat(document.getElementById('set-ot').value) || 0.25,
      over60h_rate: parseFloat(document.getElementById('set-ot60').value) || 0.5,
      night_shift_rate: parseFloat(document.getElementById('set-night').value) || 0.25,
      holiday_work_rate: parseFloat(document.getElementById('set-holiday').value) || 0.35,
      monthly_rounding_30min: document.getElementById('set-round').checked,
      labor_agreement_monthly_limit_h: parseFloat(document.getElementById('set-m36').value) || 45,
      labor_agreement_yearly_limit_h: parseFloat(document.getElementById('set-y36').value) || 360,
      alert_ratio: parseFloat(document.getElementById('set-ratio').value) || 0.8
    }, admin().name);
    Settings.setClosingDay(db, now, selectedStoreId, parseInt(document.getElementById('set-closing').value, 10), admin().name);
    toast('設定を保存しました（変更履歴を記録）');
  });
}

/* ---------- バックアップ（C-4） ---------- */
function renderBackup(u) {
  if (!isOwner(u)) return '<div class="msg error">権限がありません</div>';
  return `
  <div class="card">
    <h2>データバックアップ・過去データダウンロード（C-4）</h2>
    <p class="muted" style="font-size:.85rem">勤怠記録は最低5年保存が目安です。全データを一括でダウンロードできます（本番実装では日次/週次の自動DBバックアップも併用）。</p>
    <div class="mt">
      <button class="btn dark" onclick="backupJson()">全データをJSONでダウンロード</button>
      <button class="btn" onclick="resetDemoData()">デモデータを初期化</button>
    </div>
  </div>
  <div class="card">
    <h2>バックアップから復元</h2>
    <p class="muted" style="font-size:.85rem">上でダウンロードしたJSONファイルを選ぶと、そのファイルの内容に完全に置き換わります（今のデータは上書きされます）。誤操作対策のため、復元前に確認ダイアログが出ます。</p>
    <input type="file" id="restore-file" accept="application/json,.json">
    <div class="mt"><button class="btn danger" onclick="restoreBackup()">このファイルで復元する</button></div>
    <div id="restore-msg"></div>
  </div>
  <div class="card">
    <h2>ログインパスワードの変更</h2>
    <p class="muted" style="font-size:.85rem">オーナー・店長のログインパスワードを変更できます。初期パスワード(owner123等)のままにせず、運用開始前に変更してください。</p>
    <label>対象アカウント</label>
    <select id="pw-target">
      ${db.employees.filter((e) => e.login_id && e.is_active).map((e) => `<option value="${e.id}">${e.name}（${e.login_id}）</option>`).join('')}
    </select>
    <label>新しいパスワード（8文字以上）</label>
    <input id="pw-new" type="password" placeholder="半角英数字・記号">
    <div class="mt"><button class="btn dark" onclick="changePassword()">パスワードを変更</button></div>
  </div>`;
}

function backupJson() {
  const blob = new Blob([DAL.exportAll(db)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `kintai_backup_${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function resetDemoData() {
  if (!confirm('デモデータを初期状態に戻しますか？')) return;
  DAL.resetAll();
  location.reload();
}

function restoreBackup() {
  const file = document.getElementById('restore-file').files[0];
  const msg = document.getElementById('restore-msg');
  if (!file) { toast('ファイルを選択してください'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try { data = JSON.parse(reader.result); } catch (e) {
      msg.innerHTML = `<div class="msg error mt">JSONとして読み込めませんでした。正しいバックアップファイルか確認してください。</div>`;
      return;
    }
    if (!DAL.isValidBackupShape(data)) {
      msg.innerHTML = `<div class="msg error mt">バックアップファイルの形式が正しくありません。</div>`;
      return;
    }
    if (!confirm('現在のデータをすべて置き換えます。この操作は取り消せません。本当に復元しますか？')) return;
    DAL.importAll(data);
    toast('復元しました。画面を再読み込みします。');
    setTimeout(() => location.reload(), 800);
  };
  reader.readAsText(file, 'UTF-8');
}

/* パスワード変更（C-7: 初期パスワードのまま運用しないための機能） */
async function changePassword() {
  const targetId = document.getElementById('pw-target').value;
  const newPw = document.getElementById('pw-new').value;
  await run(() => {
    Employee.changePassword(db, DAL.now(), targetId, newPw, admin().name);
    toast(`${getEmployee(db, targetId).name} のパスワードを変更しました`);
  });
}

/* ---------- 監査ログ（C-6: 削除不可・改変不可） ---------- */
function renderAudit() {
  const logs = [...db.audit_logs].reverse().slice(0, 200);
  return `
  <div class="card">
    <h2>監査ログ（削除・改変不可）</h2>
    <div class="table-scroll"><table>
      <tr><th>日時</th><th>対象</th><th>操作</th><th>変更前</th><th>変更後</th><th>操作者</th><th>理由</th></tr>
      ${logs.map((l) => `
        <tr><td>${l.operated_at.replace('T', ' ').slice(0, 19)}</td>
        <td class="muted">${l.target_table}</td><td>${l.action}</td>
        <td class="muted" style="max-width:180px;overflow:hidden;text-overflow:ellipsis">${l.before_value || '—'}</td>
        <td class="muted" style="max-width:180px;overflow:hidden;text-overflow:ellipsis">${l.after_value || '—'}</td>
        <td>${l.operated_by}</td><td class="muted">${l.reason || ''}</td></tr>`).join('')
        || '<tr><td colspan="7" class="muted">ログはありません</td></tr>'}
    </table></div>
  </div>`;
}

/* ---------- ヘルプ ---------- */
function helpItem(title, body) {
  return `<details class="help-item"><summary>${title}</summary><div class="help-body">${body}</div></details>`;
}

function renderAdminHelp() {
  const ownerOnly = ' <span class="badge gray">オーナーのみ</span>';
  return `
  <div class="card">
    <h2>ヘルプ ― 管理画面の使い方</h2>
    <p class="muted" style="font-size:.85rem;margin-bottom:10px">各項目をタップすると説明が開きます。</p>
    ${helpItem('ログインについて',
      `一度ログインすると、ブラウザを閉じても<b>ログイン状態が維持されます</b>。次に開いたときもログイン画面を経ずにすぐ使えます。共用PCなど他の人が触る端末では、使い終わったら「ログアウト」を押してください(ログアウトすると次にログインした人はダッシュボードから始まります)。<br><br>
      ・オーナー: 全データの閲覧・全操作が可能<br>
      ・店長: 自店舗のスタッフの勤怠閲覧、シフト作成、修正申請の承認、月次の一次承認が可能<br><br>
      <b>ホーム画面に追加</b>: スマホのブラウザメニューから「ホーム画面に追加」を選ぶと、アプリのようにアイコンから直接開けます。`)}
    ${helpItem('ダッシュボード',
      `ログイン直後に表示されるまとめ画面です。<br>
      ・<b>未承認の修正申請</b>: スタッフからの打刻修正の申請待ち件数<br>
      ・<b>本日の未打刻</b>: シフトがあるのに出勤打刻がまだの人(通知の対象)<br>
      ・<b>36協定アラート</b>: 残業時間が上限に近づいている人の警告<br>
      ・<b>締め未確定</b>: 前の期間の締め処理が終わっていない場合の注意`)}
    ${helpItem('勤怠一覧',
      `スタッフ全員の出勤・退勤・実労働時間・残業・深夜・休日・ドリンク杯数・給与試算を期間ごとに確認できます。<br>
      ・「修正」ボタン: 管理者が直接打刻を修正(理由の入力が必須。すべて記録に残ります)<br>
      ・「理由」ボタン: 遅刻・早退などの理由をメモとして残せます`)}
    ${helpItem('修正申請承認',
      `スタッフが従業員用画面から出した「打刻を間違えた」という申請の一覧です。内容を確認して<b>承認</b>すると実績に反映され、<b>却下</b>すると反映されません。どちらの場合も本人に結果が通知されます(本番実装時)。`)}
    ${helpItem('シフト作成(カレンダー)',
      `毎月のシフト表をカレンダー上で作る画面です。いつものシフト表と同じ感覚で使えます。<br>
      ・マスの中の<b>スタッフの略称をタップ</b> → 出勤ON(緑)/OFF<br>
      ・<b>「休」ボタン</b> → 定休日・臨時休業。休業日は赤いマスになります<br>
      ・<b>時刻表示をタップ</b> → その日だけ勤務時間を変更(全員に適用)<br>
      ・画面下の「曜日ごとの既定時間」 → 月〜水19:00〜0:00のような営業時間を設定しておくと、タップ時に自動で適用<br>
      ・略称(「こ」「ゆ」など)は従業員管理で自由に変更できます`)}
    ${helpItem('シフトCSV取込',
      `Excel等で作ったシフトをCSVファイルで一括登録する画面です。カレンダーで作る場合は使わなくて大丈夫です。形式: <code>日付,氏名,開始,終了,休憩分</code>(1行1シフト)。`)}
    ${helpItem('月次締め',
      `給与計算期間(例: 16日〜翌15日)ごとの締め処理です。<br>
      1. 店長が内容を確認して<b>一次承認</b><br>
      2. オーナーが<b>最終確定</b> → その期間のデータは編集できなくなり、賃金台帳CSVが自動でダウンロードされます<br>
      間違いに気づいた場合はオーナーが<b>確定取消</b>できます(取消の記録も残ります)。`)}
    ${helpItem('乖離レポート',
      `シフトと実際の打刻のズレを自動でチェックします。無断欠勤(シフトがあるのに打刻なし)、遅刻・早退、シフト外の勤務、修正申請が多すぎる人などを一覧表示。CSV出力もできます。`)}
    ${helpItem('CSV出力・印刷',
      `給与計算用のCSVをダウンロードします。氏名・労働日数・労働時間・残業の内訳・深夜・休日・遅刻早退回数・ドリンク杯数と歩合額・給与試算が入っており、Excelでそのまま開けます。<br>
      「この期間を印刷」を押すと賃金台帳をそのまま印刷・PDF保存できます(ブラウザの印刷画面が開きます)。<br>
      「勤怠一覧」「乖離レポート」「CSV出力」には<b>◀前の期間 / 次の期間▶</b>のボタンがあり、過去の締め済み期間もさかのぼって確認できます。`)}
    ${helpItem('従業員管理' + ownerOnly,
      `スタッフの登録・変更を行います。<br>
      ・<b>新規登録</b>: 氏名と4桁コードを決めて登録 → 本人にコードを伝えると、本人が従業員用画面から初回登録できます<br>
      ・<b>略称</b>: シフト表に表示する文字(例: こうき→こ)。あだ名もOK<br>
      ・<b>歩合単価</b>: ドリンク1杯あたりの歩合額。設定した人だけ歩合が給与試算に加算されます<br>
      ・<b>時給</b>: 時給制の人に設定すると給与試算が自動計算されます<br>
      ・<b>連携解除</b>: スマホを変えた等で端末の紐付けをやり直したいときに使用<br>
      ・<b>退職処理</b>: 以降打刻できなくなり、データはオーナーのみ閲覧できる状態で5年間保存されます`)}
    ${helpItem('割増・36協定設定' + ownerOnly,
      `残業25%・深夜25%・休日35%などの割増率、36協定アラートの上限時間(月45h・年360hなど)、締め日を変更できます。法改正や契約変更があったときのみ触る画面です。変更はすべて記録されます。`)}
    ${helpItem('バックアップ・パスワード変更' + ownerOnly,
      `全データをファイルとしてダウンロードして保管できます。勤怠記録は5年保存が目安です。<br>
      ・<b>復元</b>: ダウンロードしたファイルを選んで「このファイルで復元する」を押すと、その時点の状態にまるごと戻せます(現在のデータは上書きされるため確認ダイアログが出ます)<br>
      ・<b>デモデータを初期化</b>: お試しで触ったデータを消して最初の状態に戻したいときに使用<br>
      ・<b>パスワード変更</b>: オーナー・店長のログインパスワードをここで変更できます。<b>初期パスワード(owner123等)のまま運用を始めないよう、最初に必ず変更してください</b>`)}
    ${helpItem('監査ログ',
      `「いつ・誰が・何を・どう変えたか」の全記録です。打刻の修正、承認、シフト変更、設定変更、ドリンク杯数の増減など、すべての操作が消せない形で残ります。不正防止と証跡のための画面で、見るだけの画面です。`)}
    ${helpItem('よくある質問',
      `<b>Q. スタッフを追加したい</b><br>→ オーナーが従業員管理で登録し、4桁コードを本人に伝えてください。<br><br>
      <b>Q. 打刻を間違えたと言われた</b><br>→ 本人に従業員用画面の「修正申請」から申請してもらい、承認画面で承認するのが基本です。急ぎなら勤怠一覧の「修正」で直接修正もできます。<br><br>
      <b>Q. シフトの時間がいつもと違う日がある</b><br>→ シフト作成カレンダーでその日の時刻表示をタップして変更してください。<br><br>
      <b>Q. 締め確定後に間違いを見つけた</b><br>→ オーナーが月次締め画面で「確定取消」→修正→再確定してください。`)}
  </div>`;
}

/* ---------- 起動 ---------- */
async function init() {
  db = await Promise.resolve(DAL.loadAll());
  render();
  // 未承認の修正申請・未打刻者を定期的に再評価し、新しく発生したものだけ端末通知する（要通知許可）。
  watchReminders(() => computeAdminNotices(admin()));
}

// 生成HTML内の inline onclick/onchange から呼べるよう、必要な関数だけを window に公開する。
Object.assign(window, {
  switchAdminTab, periodOffsetPrev, periodOffsetNext, periodOffsetReset, onStoreChange,
  toggleSidebar, closeSidebar,
  login, logout, editAtt, adminInputReason, decideReq,
  moveCalMonth, saveDefaultHours, toggleShiftAssign, editDayTime, toggleStoreHoliday,
  importShifts, closeFirst, closeFinal, reopenClosing, downloadDeviationCsv,
  exportPayroll, printPayroll, addEmp, onEmpRoleChange, setShortName, setDrinkCommission, unlinkLine, retireEmp,
  renameStoreUi, addStoreUi, removeStoreUi,
  saveSettings, backupJson, resetDemoData, restoreBackup, changePassword,
  enableNotify
});

init();
