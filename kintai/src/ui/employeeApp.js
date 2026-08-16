/* =========================================================
 * ui/employeeApp.js — 従業員向けWebアプリ（視点A）
 *  A-1 初回登録 / A-2 出退勤打刻 / A-3 休憩打刻 / A-4 日またぎ勤務
 *  A-5 シフト確認・リマインド / A-6 修正申請 / A-8 実績確認
 *
 * このファイルは「イベントを受けて core を呼び、結果を描画する」だけを担当する。
 * バリデーション・計算・永続化はすべて core/ と data/ に委譲する。
 * ========================================================= */
import * as DAL from '../data/dal.js';
import { getStore } from '../core/permission.js';
import { periodFor } from '../core/period.js';
import { isLocked } from '../core/period.js';
import { weekKey } from '../core/period.js';
import { aggregatePeriod, estimateWage, drinkPay, sumBreaks } from '../core/payroll.js';
import { getDrinkRecord, changeDrinkCount } from '../core/drink.js';
import * as Attendance from '../core/attendance.js';
import * as Approval from '../core/approval.js';
import * as Employee from '../core/employee.js';
import { fmtMin, fmtTime, fmtYen, todayStr } from '../utils/format.js';
import { notifySupported, notifyPermission, requestNotifyPermission, watchReminders } from './notify.js';

let db = null;
let currentTab = 'home';
let recordView = 'monthly';
let fixAtt = null;
let clockTimer = null;

function me() {
  const lineUserId = DAL.getLineUserId();
  return db.employees.find((e) => e.line_user_id === lineUserId && e.is_active);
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

/* ---------- 描画 ---------- */
function render() {
  const emp = me();
  document.getElementById('whoami').textContent = emp ? `${emp.name}（${emp.role}／${getStore(db, emp.store_id).name}）` : '未登録';
  const app = document.getElementById('app');
  if (!emp) { app.innerHTML = renderRegister(); return; }
  let html = `
    <div class="tabs">
      ${[['home', '🏠', 'ホーム'], ['record', '📋', '実績'], ['shift', '📅', 'シフト'], ['fix', '✏️', '修正申請'], ['help', '❓', 'ヘルプ']].map(([k, icon, label]) =>
        `<button class="${currentTab === k ? 'active' : ''}" data-icon="${icon}" onclick="switchTab('${k}')">${label}</button>`).join('')}
    </div>`;
  if (currentTab === 'home') html += renderHome(emp);
  if (currentTab === 'record') html += renderRecords(emp);
  if (currentTab === 'shift') html += renderShifts(emp);
  if (currentTab === 'fix') html += renderFix(emp);
  if (currentTab === 'help') html += renderEmpHelp(emp);
  html += `<div class="notice"><button class="btn small" onclick="switchUser()">別の利用者に切替（デモ用）</button></div>`;
  app.innerHTML = html;
  startClock();
}

function switchTab(k) { currentTab = k; render(); }
function switchUser() { DAL.clearLineUserId(); render(); }
function setRecordView(k) { recordView = k; render(); }
function onFixAttChange(value) { fixAtt = value; render(); }

/* ---------- A-1 初回登録 ---------- */
function renderRegister() {
  return `
  <div class="card">
    <h2>初回登録</h2>
    <p class="muted" style="font-size:.85rem">お店から伝えられた「氏名」と「4桁コード」を入力してください。登録後はこの端末に記録され、次回から入力不要です。</p>
    <label>氏名</label>
    <input id="reg-name" placeholder="例：アルバ 実">
    <label>4桁コード</label>
    <input id="reg-pin" maxlength="4" inputmode="numeric" placeholder="0000">
    <div class="mt"><button class="btn primary" onclick="register()">登録する</button></div>
    <div id="reg-msg"></div>
    <p class="notice">デモ用登録例：「アルバ 実」/ 0005、「社井 次郎」/ 0004、「大場 一郎」/ 0001</p>
  </div>`;
}

async function register() {
  const name = document.getElementById('reg-name').value.trim();
  const pin = document.getElementById('reg-pin').value.trim();
  const msg = document.getElementById('reg-msg');
  try {
    Employee.registerByCode(db, DAL.now(), name, pin, DAL.getLineUserId());
    await DAL.persist(db);
    toast('登録が完了しました');
    render();
  } catch (e) {
    msg.innerHTML = `<div class="msg error mt">${e.message}</div>`;
  }
}

/* ---------- ホーム（A-2 / A-3） ---------- */
function renderHome(emp) {
  const att = Attendance.openAttendance(db, emp);
  const brk = att ? Attendance.openBreak(db, att) : null;
  let status, buttons;
  if (!att) {
    status = `<span class="badge gray">未出勤</span>`;
    buttons = `
      <button class="btn primary" onclick="clockIn()">出勤</button>
      <button class="btn" disabled>退勤</button>
      <button class="btn" disabled>休憩開始</button>
      <button class="btn" disabled>休憩終了</button>`;
  } else if (brk) {
    status = `<span class="badge warn">休憩中</span>（${fmtTime(brk.break_start_at)}〜）`;
    buttons = `
      <button class="btn" disabled>出勤</button>
      <button class="btn" disabled>退勤</button>
      <button class="btn" disabled>休憩開始</button>
      <button class="btn primary" onclick="breakEnd()">休憩終了</button>`;
  } else {
    status = `<span class="badge ok">勤務中</span>（${att.work_date} ${fmtTime(att.clock_in_at)} 出勤）`;
    buttons = `
      <button class="btn" disabled>出勤</button>
      <button class="btn dark" onclick="clockOut()">退勤</button>
      <button class="btn" onclick="breakStart()">休憩開始</button>
      <button class="btn" disabled>休憩終了</button>`;
  }
  return `
  <div class="card">
    <div class="clock-date" id="clock-date"></div>
    <div class="clock-now" id="clock-now">--:--:--</div>
    <p class="notice" style="text-align:center">※記録される正式な打刻時刻はサーバー受信時刻です</p>
  </div>
  <div class="card">
    <h2>打刻</h2>
    <p style="margin-bottom:12px">現在の状態：${status}</p>
    <div class="btn-grid">${buttons}</div>
  </div>
  ${renderDrinkCard(emp)}
  ${renderReminders(emp)}
  ${renderNotifyBanner()}`;
}

/* ---------- ドリンク記録（歩合制） ---------- */
function renderDrinkCard(emp) {
  const rec = getDrinkRecord(db, emp.id, todayStr());
  const count = rec ? rec.count : 0;
  const unit = emp.drink_commission;
  return `
  <div class="card">
    <h2>ドリンク記録（歩合）</h2>
    <div style="display:flex;align-items:center;gap:16px;justify-content:center">
      <button class="btn" onclick="drinkMinus()" ${count === 0 ? 'disabled' : ''}>−1</button>
      <div style="text-align:center">
        <div class="clock-now" style="font-size:2rem">${count}<small style="font-size:1rem;color:var(--sub)"> 杯</small></div>
        <div class="muted" style="font-size:.78rem">今日もらった杯数</div>
      </div>
      <button class="btn primary" onclick="drinkPlus()">＋1</button>
    </div>
    ${unit
      ? `<p class="notice" style="text-align:center">歩合単価 ${fmtYen(unit)}/杯 → 本日 ${fmtYen(count * unit)}</p>`
      : `<p class="notice" style="text-align:center">歩合単価は未設定です（オーナーが従業員管理から設定できます）</p>`}
  </div>`;
}

function checkNotLocked(emp, workDate) {
  if (isLocked(db, emp.store_id, workDate)) throw new Error('確定済み期間のため記録できません');
}

async function drinkPlus() {
  await run(() => {
    const emp = me();
    checkNotLocked(emp, todayStr());
    const after = changeDrinkCount(db, DAL.now(), emp.id, todayStr(), 1, emp.name);
    toast(`ドリンク +1（本日 ${after}杯）`);
  });
}

async function drinkMinus() {
  await run(() => {
    const emp = me();
    checkNotLocked(emp, todayStr());
    const after = changeDrinkCount(db, DAL.now(), emp.id, todayStr(), -1, emp.name);
    toast(`ドリンク −1（本日 ${after}杯）`);
  });
}

function startClock() {
  const el = document.getElementById('clock-now');
  if (!el) { if (clockTimer) clearInterval(clockTimer); return; }
  const tick = () => {
    const n = document.getElementById('clock-now');
    const d = document.getElementById('clock-date');
    if (!n) { clearInterval(clockTimer); return; }
    const now = new Date();
    n.textContent = now.toLocaleTimeString('ja-JP');
    d.textContent = now.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
  };
  if (clockTimer) clearInterval(clockTimer);
  tick();
  clockTimer = setInterval(tick, 1000);
}

async function clockIn() {
  await run(() => {
    const emp = me();
    const att = Attendance.clockIn(db, DAL.now(), emp, todayStr());
    if (att) toast(`出勤を記録しました（${fmtTime(att.clock_in_at)}）`);
  });
}

async function clockOut() {
  await run(() => {
    const emp = me();
    const att = Attendance.clockOut(db, DAL.now(), emp);
    if (att) toast(`退勤を記録しました（${fmtTime(att.clock_out_at)}）お疲れさまでした`);
  });
}

async function breakStart() {
  await run(() => {
    const emp = me();
    const b = Attendance.breakStart(db, DAL.now(), emp);
    if (b) toast(`休憩開始（${fmtTime(b.break_start_at)}）`);
  });
}

async function breakEnd() {
  await run(() => {
    const emp = me();
    const b = Attendance.breakEnd(db, DAL.now(), emp);
    if (b) toast(`休憩終了（${fmtTime(b.break_end_at)}）`);
  });
}

/* ---------- A-5 リマインド（端末通知は notify.js 経由。要サーバーなのはアプリを閉じている間の分のみ） ---------- */
function computeReminderNotes(emp) {
  if (!emp) return [];
  const notes = [];
  const now = new Date();
  const ds = todayStr();
  const shift = db.shifts.find((s) => s.employee_id === emp.id && s.date === ds && !s.is_holiday);
  const att = db.attendance_records.find((a) => a.employee_id === emp.id && a.work_date === ds && !a.deleted);
  if (shift) {
    const start = new Date(`${ds}T${shift.start_time}:00`);
    let end = new Date(`${ds}T${shift.end_time}:00`);
    if (end <= start) end.setDate(end.getDate() + 1); // 日またぎシフト
    if (!att && now - start > 10 * 60000) {
      notes.push(`シフト開始（${shift.start_time}）から10分以上経過しています。出勤打刻を忘れていませんか？`);
    }
    if (att && att.clock_in_at && !att.clock_out_at && now - end > 10 * 60000) {
      notes.push(`シフト終了（${shift.end_time}）から10分以上経過しています。退勤打刻を忘れていませんか？`);
    }
  }
  return notes;
}

function renderReminders(emp) {
  const notes = computeReminderNotes(emp);
  if (!notes.length) return '';
  return `<div class="card"><h2>お知らせ</h2>
    ${notes.map((n) => `<div class="notify-item"><div class="t">勤怠管理システム</div>${n}</div>`).join('')}
  </div>`;
}

/* ---------- 通知の有効化（Notification API） ---------- */
function renderNotifyBanner() {
  if (!notifySupported()) return '';
  const perm = notifyPermission();
  if (perm === 'granted') return '';
  if (perm === 'denied') {
    return `<div class="card"><p class="notice">通知がブロックされています。端末（ブラウザ）の通知設定から許可すると、打刻忘れ等のお知らせが端末の通知でも届きます。</p></div>`;
  }
  return `<div class="card">
    <h2>通知</h2>
    <p class="muted" style="font-size:.85rem;margin-bottom:10px">打刻忘れなどのお知らせを、アプリを開いている間は端末の通知でも受け取れます（アプリを閉じている間の通知はサーバー連携後に対応予定）。</p>
    <button class="btn primary" data-icon="🔔" onclick="enableNotify()">通知を有効にする</button>
  </div>`;
}

async function enableNotify() {
  const result = await requestNotifyPermission();
  if (result === 'granted') toast('通知を有効にしました');
  else if (result === 'denied') toast('通知がブロックされました（ブラウザの設定から変更できます）');
  render();
}

/* ---------- A-8 実績確認 ---------- */
function renderRecords(emp) {
  const period = periodFor(db, emp.store_id, new Date());
  const agg = aggregatePeriod(db, emp.id, period);
  const wage = estimateWage(db, emp, agg);
  let list = agg.days;
  if (recordView === 'daily') list = list.slice(-1);
  if (recordView === 'weekly') {
    const wk = weekKey(todayStr());
    list = list.filter((d) => weekKey(d.att.work_date) === wk);
  }
  return `
  <div class="card">
    <h2>実績確認（${period.start} 〜 ${period.end}）</h2>
    <div class="tabs">
      ${[['daily', '日次'], ['weekly', '週次'], ['monthly', '月次']].map(([k, l]) =>
        `<button class="${recordView === k ? 'active' : ''}" onclick="setRecordView('${k}')">${l}</button>`).join('')}
    </div>
    <div class="table-scroll">
    <table>
      <tr><th>日付</th><th>出勤</th><th>退勤</th><th>休憩</th><th>実労働</th><th>法定外残業</th><th>深夜</th><th>杯</th><th>区分</th><th>理由</th></tr>
      ${list.map((d) => {
        const drink = getDrinkRecord(db, emp.id, d.att.work_date);
        return `
        <tr class="${d.isHoliday ? 'holiday' : ''}">
          <td>${d.att.work_date}</td>
          <td>${fmtTime(d.att.clock_in_at)}</td>
          <td>${fmtTime(d.att.clock_out_at)}</td>
          <td>${fmtMin(sumBreaks(db, d.att))}</td>
          <td>${fmtMin(d.workMin)}</td>
          <td>${fmtMin(d.dailyLegalOt)}</td>
          <td>${fmtMin(d.nightMin)}</td>
          <td>${drink && drink.count ? drink.count : '—'}</td>
          <td>${d.isHoliday ? '<span class="badge warn">休日労働</span>' : ''}</td>
          <td>${d.att.late_reason ? `<span class="muted">${d.att.late_reason}</span> ` : ''}<button class="btn small" onclick="inputReason('${d.att.id}')">${d.att.late_reason ? '✎' : '理由入力'}</button></td>
        </tr>`;
      }).join('') || '<tr><td colspan="10" class="muted">実績がありません</td></tr>'}
    </table>
    </div>
    <div class="stat-grid mt">
      <div class="stat"><div class="k">労働日数</div><div class="v">${agg.workDays}<small> 日</small></div></div>
      <div class="stat"><div class="k">実労働時間</div><div class="v">${fmtMin(agg.workMin)}</div></div>
      <div class="stat"><div class="k">法定内残業</div><div class="v">${fmtMin(agg.withinOt)}</div></div>
      <div class="stat"><div class="k">法定外残業</div><div class="v">${fmtMin(agg.legalOt)}</div></div>
      <div class="stat"><div class="k">深夜労働</div><div class="v">${fmtMin(agg.nightMin)}</div></div>
      <div class="stat"><div class="k">休日労働</div><div class="v">${fmtMin(agg.holidayMin)}</div></div>
      <div class="stat"><div class="k">ドリンク杯数</div><div class="v">${agg.drinks}<small> 杯</small></div></div>
      ${emp.drink_commission ? `<div class="stat"><div class="k">ドリンク歩合（${fmtYen(emp.drink_commission)}/杯）</div><div class="v">${fmtYen(drinkPay(emp, agg))}</div></div>` : ''}
    </div>
    ${wage ? `
    <div class="card mt" style="margin-bottom:0">
      <h2>給与試算（時給 ${fmtYen(emp.hourly_wage)}）</h2>
      <div class="table-scroll"><table>
        <tr><th>基本（実労働）</th><td class="right">${fmtYen(wage.base)}</td></tr>
        <tr><th>残業割増</th><td class="right">${fmtYen(wage.otPay)}</td></tr>
        <tr><th>60h超割増</th><td class="right">${fmtYen(wage.ot60Pay)}</td></tr>
        <tr><th>深夜割増</th><td class="right">${fmtYen(wage.nightPay)}</td></tr>
        <tr><th>休日割増</th><td class="right">${fmtYen(wage.holidayPay)}</td></tr>
        <tr><th>ドリンク歩合（${agg.drinks}杯）</th><td class="right">${fmtYen(wage.drinkPay)}</td></tr>
        <tr><th><b>合計（見込み）</b></th><td class="right"><b>${fmtYen(wage.total)}</b></td></tr>
      </table></div>
      <p class="notice">※社内向けの試算です。税・社会保険料等の控除は含みません（B-9）。</p>
    </div>` : ''}
  </div>`;
}

async function inputReason(attId) {
  await run(() => {
    const emp = me();
    const att = db.attendance_records.find((a) => a.id === attId);
    const reason = prompt('遅刻・早退・欠勤等の理由（空欄で削除）', att.late_reason || '');
    if (reason === null) return;
    Attendance.employeeInputReason(db, DAL.now(), emp, attId, reason);
    toast('理由を保存しました');
  });
}

/* ---------- シフト確認 ---------- */
function renderShifts(emp) {
  const period = periodFor(db, emp.store_id, new Date());
  const store = getStore(db, emp.store_id);
  const shifts = db.shifts
    .filter((s) => s.employee_id === emp.id && period.start <= s.date && s.date <= period.end)
    .map((s) => ({ type: 'shift', date: s.date, s }));
  const holidays = ((store && store.holidays) || [])
    .filter((d) => period.start <= d && d <= period.end)
    .map((d) => ({ type: 'closed', date: d }));
  const rows = shifts.concat(holidays).sort((a, b) => a.date.localeCompare(b.date));
  return `
  <div class="card">
    <h2>シフト予定（${period.start} 〜 ${period.end}）</h2>
    <div class="table-scroll"><table>
      <tr><th>日付</th><th>開始</th><th>終了</th><th>休憩予定</th><th>区分</th></tr>
      ${rows.map((r) => {
        if (r.type === 'closed') {
          return `<tr class="holiday"><td>${r.date}</td><td>—</td><td>—</td><td>—</td>
            <td><span class="badge danger">店休業</span></td></tr>`;
        }
        const s = r.s;
        return `
        <tr class="${s.is_holiday ? 'holiday' : ''}">
          <td>${s.date}</td><td>${s.is_holiday ? '—' : s.start_time}</td><td>${s.is_holiday ? '—' : s.end_time}</td>
          <td>${s.is_holiday ? '—' : (s.break_minutes + '分')}</td>
          <td>${s.is_holiday ? '<span class="badge warn">休日</span>' : ''}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="5" class="muted">シフトが登録されていません</td></tr>'}
    </table></div>
  </div>`;
}

/* ---------- A-6 修正申請（出勤／退勤／休憩開始／休憩終了） ---------- */
function renderFix(emp) {
  const myAtts = db.attendance_records
    .filter((a) => a.employee_id === emp.id && !a.deleted)
    .sort((a, b) => b.work_date.localeCompare(a.work_date)).slice(0, 30);
  if (!fixAtt || !myAtts.some((a) => a.id === fixAtt)) fixAtt = myAtts[0] ? myAtts[0].id : null;
  const breakOpts = fixAtt
    ? db.break_records.filter((b) => b.attendance_id === fixAtt).map((b, i) =>
        `<option value="break_start_at:${b.id}">休憩${i + 1} 開始（現在 ${fmtTime(b.break_start_at)}）</option>
         <option value="break_end_at:${b.id}">休憩${i + 1} 終了（現在 ${fmtTime(b.break_end_at)}）</option>`).join('')
    : '';
  const myReqs = db.correction_requests
    .filter((r) => r.requested_by === emp.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return `
  <div class="card">
    <h2>打刻修正申請</h2>
    <label>対象日</label>
    <select id="fix-att" onchange="onFixAttChange(this.value)">
      ${myAtts.map((a) => `<option value="${a.id}" ${a.id === fixAtt ? 'selected' : ''}>${a.work_date}（${fmtTime(a.clock_in_at)}〜${fmtTime(a.clock_out_at)}）</option>`).join('')}
    </select>
    <label>修正対象</label>
    <select id="fix-field">
      <option value="clock_in_at">出勤時刻</option>
      <option value="clock_out_at">退勤時刻</option>
      ${breakOpts}
    </select>
    <label>修正後の時刻</label>
    <input id="fix-time" type="time">
    <label>修正理由（必須）</label>
    <textarea id="fix-reason" rows="2" placeholder="例：退勤打刻を忘れたため"></textarea>
    <div class="mt"><button class="btn primary" onclick="submitFix()">申請する</button></div>
    <p class="notice">上長（店長以上）が承認するまで実績には反映されません。結果は通知でお知らせします（本番実装時）。</p>
  </div>
  <div class="card">
    <h2>申請履歴</h2>
    <div class="table-scroll"><table>
      <tr><th>申請日</th><th>対象日</th><th>項目</th><th>修正後</th><th>状態</th></tr>
      ${myReqs.map((r) => {
        const att = db.attendance_records.find((a) => a.id === r.attendance_id);
        const badge = r.status === '承認待ち' ? 'blue' : (r.status === '承認' ? 'ok' : 'danger');
        return `<tr><td>${r.created_at.slice(0, 10)}</td><td>${att ? att.work_date : '—'}</td>
          <td>${Approval.fixFieldLabel(r)}</td><td>${r.new_value_display}</td>
          <td><span class="badge ${badge}">${r.status}</span></td></tr>`;
      }).join('') || '<tr><td colspan="5" class="muted">申請はありません</td></tr>'}
    </table></div>
  </div>`;
}

async function submitFix() {
  await run(() => {
    const emp = me();
    const attId = document.getElementById('fix-att').value;
    const rawField = document.getElementById('fix-field').value;
    const time = document.getElementById('fix-time').value;
    const reason = document.getElementById('fix-reason').value.trim();
    Approval.submitFix(db, DAL.now(), emp, attId, rawField, time, reason);
    toast('修正申請を送信しました（承認待ち）');
  });
}

/* ---------- ヘルプ ---------- */
function empHelpItem(title, body) {
  return `<details class="help-item"><summary>${title}</summary><div class="help-body">${body}</div></details>`;
}

function renderEmpHelp() {
  return `
  <div class="card">
    <h2>ヘルプ ― 使い方</h2>
    <p class="muted" style="font-size:.85rem;margin-bottom:10px">各項目をタップすると説明が開きます。</p>
    ${empHelpItem('出勤・退勤の打刻',
      `お店に着いたら「<b>出勤</b>」、帰るときに「<b>退勤</b>」をタップするだけです。今までのグループチャットへの報告(「20時50分出勤 1時10分退勤」)の代わりになります。<br><br>
      夜中の0時を過ぎてから退勤しても大丈夫。出勤した日の勤務としてまとめて記録され、深夜の時間帯(22時〜朝5時)は自動で深夜扱いになります。`)}
    ${empHelpItem('休憩',
      `休憩に入るときに「<b>休憩開始</b>」、戻ったら「<b>休憩終了</b>」。1日に何回でも使えます。休憩時間は労働時間から自動で引かれます。`)}
    ${empHelpItem('ドリンク記録(歩合)',
      `お客様にドリンクをいただいたら、ホーム画面の「<b>＋1</b>」をタップ。今までの「一杯頂きました」の報告の代わりです。<br><br>
      間違えたら「−1」で戻せます。歩合の単価が設定されている人は、その日の歩合額もその場で表示され、月の給与見込みに自動で加算されます。`)}
    ${empHelpItem('実績(自分の勤務記録)',
      `日ごと・週ごと・月ごとの勤務時間、残業、深夜、ドリンク杯数が見られます。時給が設定されている人は<b>その月の給与見込み</b>(歩合込み)も確認できます。<br>
      ※あくまで見込み額です。税金などが引かれる前の金額です。`)}
    ${empHelpItem('シフト確認',
      `店長が作ったシフトを確認できます。「店休業」はお店のお休みの日です。<br>
      シフトの時間になっても打刻を忘れていると、お知らせが届きます(本番運用時)。`)}
    ${empHelpItem('打刻を間違えたとき(修正申請)',
      `打刻を忘れた・間違えたときは「<b>修正申請</b>」タブから申請してください。<br>
      1. 対象の日を選ぶ<br>
      2. 直したい項目(出勤/退勤/休憩)と正しい時刻を入れる<br>
      3. 理由を書いて「申請する」<br>
      店長が承認すると記録が直ります。結果は通知されます(本番運用時)。<b>自分で勝手に記録を書き換えることはできない</b>仕組みです。`)}
    ${empHelpItem('初回登録・ログインについて',
      `最初の1回だけ、お店から伝えられた「氏名」と「4桁コード」で登録します。<b>以降はずっとログインしたまま</b>で、開くだけで使えます。<br>
      スマホを変えたときは、店長かオーナーに「連携解除」をお願いしてから、新しいスマホでもう一度登録してください。<br><br>
      <b>ホーム画面に追加</b>: ブラウザのメニューから「ホーム画面に追加」を選ぶと、アイコンをタップするだけですぐ開けるようになって便利です。`)}
    ${empHelpItem('よくある質問',
      `<b>Q. 打刻し忘れて帰ってしまった</b><br>→ 翌日以降に「修正申請」から退勤時刻を申請してください。<br><br>
      <b>Q. ドリンクの数を入れ忘れた</b><br>→ 当日中ならホーム画面の「＋1」でOK。日をまたいでしまったら店長に相談してください。<br><br>
      <b>Q. 遅刻・早退の理由を伝えたい</b><br>→ 実績タブのその日の「理由入力」ボタンからメモを残せます。`)}
  </div>`;
}

/* ---------- 起動 ---------- */
async function init() {
  db = await Promise.resolve(DAL.loadAll());
  render();
  // 打刻忘れリマインドを定期的に再評価し、新しく発生したものだけ端末通知する（要通知許可）。
  watchReminders(() => computeReminderNotes(me()));
}

// 生成HTML内の inline onclick/onchange から呼べるよう、必要な関数だけを window に公開する。
Object.assign(window, {
  switchTab, switchUser, setRecordView, onFixAttChange,
  register, drinkPlus, drinkMinus, clockIn, clockOut, breakStart, breakEnd,
  inputReason, submitFix, enableNotify
});

init();
