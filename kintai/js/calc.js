/* =========================================================
 * calc.js — 業務ロジック（要件定義書 6章）
 *  - 実労働時間 = (退勤 - 出勤) - 休憩合計
 *  - 法定外残業: 1日8h超 + 週40h超（二重計上しない）
 *  - 法定内残業: 所定超〜法定8h以内
 *  - 深夜: 22:00〜翌5:00 を実時刻ベースで判定（日またぎ対応）
 *  - 休日労働: シフト上の休日フラグで一律割増（6.4 簡易方式）
 *  - 月60h超の法定外残業は50%割増
 *  - 給与試算: 時給設定者のみ（B-9）
 * ========================================================= */

const MIN_DAY_LEGAL = 8 * 60;    // 1日の法定労働時間
const MIN_WEEK_LEGAL = 40 * 60;  // 週の法定労働時間
const MIN_MONTH_60H = 60 * 60;   // 月60時間

/* 深夜時間帯(22:00〜翌5:00)との重なりを分単位で算出（実時刻ベース） */
function nightMinutes(startMs, endMs) {
  if (endMs <= startMs) return 0;
  let total = 0;
  const d = new Date(startMs);
  d.setHours(0, 0, 0, 0);
  // 前日22時からの窓も含めて走査
  d.setDate(d.getDate() - 1);
  while (d.getTime() < endMs) {
    const winStart = new Date(d); winStart.setHours(22, 0, 0, 0);
    const winEnd = new Date(d); winEnd.setDate(winEnd.getDate() + 1); winEnd.setHours(5, 0, 0, 0);
    const s = Math.max(startMs, winStart.getTime());
    const e = Math.min(endMs, winEnd.getTime());
    if (e > s) total += (e - s) / 60000;
    d.setDate(d.getDate() + 1);
  }
  return Math.round(total);
}

/* 休憩を除いた実勤務区間ごとに関数fを適用して合計 */
function sumWorkedSegments(att, breakRecords, fn) {
  if (!att.clock_in_at || !att.clock_out_at) return 0;
  const brs = breakRecords
    .filter(b => b.attendance_id === att.id && b.break_start_at && b.break_end_at)
    .map(b => [new Date(b.break_start_at).getTime(), new Date(b.break_end_at).getTime()])
    .sort((a, b) => a[0] - b[0]);
  let cursor = new Date(att.clock_in_at).getTime();
  const end = new Date(att.clock_out_at).getTime();
  let total = 0;
  for (const [bs, be] of brs) {
    if (bs > cursor) total += fn(cursor, Math.min(bs, end));
    cursor = Math.max(cursor, be);
  }
  if (end > cursor) total += fn(cursor, end);
  return total;
}

/* 6.1 実労働時間（分） + 6.3 深夜時間（分） */
function calcDay(att, breakRecords, shift) {
  const workMin = Math.round(sumWorkedSegments(att, breakRecords, (s, e) => (e - s) / 60000));
  const nightMin = sumWorkedSegments(att, breakRecords, (s, e) => nightMinutes(s, e));
  const isHoliday = !!(shift && shift.is_holiday);
  // 所定労働時間（シフトから。なければ法定8hとみなす）
  let scheduledMin = MIN_DAY_LEGAL;
  if (shift && shift.start_time && shift.end_time && !shift.is_holiday) {
    const [sh, sm] = shift.start_time.split(':').map(Number);
    const [eh, em] = shift.end_time.split(':').map(Number);
    let mins = (eh * 60 + em) - (sh * 60 + sm);
    if (mins <= 0) mins += 24 * 60; // 日またぎシフト
    scheduledMin = Math.min(MIN_DAY_LEGAL, Math.max(0, mins - (shift.break_minutes || 0)));
  }
  let dailyLegalOt = 0, withinLegalOt = 0, holidayMin = 0, normalMin = workMin;
  if (isHoliday) {
    // 6.4 簡易方式: 休日フラグ日の労働はすべて休日労働（残業計算とは別枠）
    holidayMin = workMin;
    normalMin = 0;
  } else {
    dailyLegalOt = Math.max(0, workMin - MIN_DAY_LEGAL);                       // 6.2-1
    withinLegalOt = Math.max(0, Math.min(workMin, MIN_DAY_LEGAL) - scheduledMin); // 6.2-3
  }
  return { workMin, nightMin, dailyLegalOt, withinLegalOt, holidayMin, normalMin, isHoliday, scheduledMin };
}

/* 週の起点（日曜）キー */
function weekKey(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() - d.getDay());
  return d.toISOString().slice(0, 10);
}

/*
 * 期間集計（従業員1名 × 締め期間）
 * 戻り値の時間はすべて分。
 */
function aggregatePeriod(db, employeeId, period) {
  const atts = db.attendance_records.filter(a =>
    a.employee_id === employeeId && !a.deleted &&
    a.clock_in_at && a.clock_out_at &&
    period.start <= a.work_date && a.work_date <= period.end
  ).sort((a, b) => a.work_date.localeCompare(b.work_date));

  const days = [];
  const weekly = {}; // weekKey -> { capped: Σmin(work,8h) (非休日のみ) }
  let workDays = 0, workMin = 0, nightMin = 0, holidayMin = 0;
  let dailyOt = 0, withinOt = 0;

  const empRec = getEmployee(db, employeeId);
  const storeRec = empRec ? getStore(db, empRec.store_id) : null;
  const storeHolidays = (storeRec && storeRec.holidays) || [];

  for (const att of atts) {
    let shift = db.shifts.find(s => s.employee_id === employeeId && s.date === att.work_date);
    // 6.4: 店舗の休業日に労働した場合も休日労働として扱う
    if (storeHolidays.includes(att.work_date)) {
      shift = Object.assign({}, shift || {}, { is_holiday: true });
    }
    const r = calcDay(att, db.break_records, shift);
    days.push({ att, shift, ...r });
    workDays++;
    workMin += r.workMin;
    nightMin += r.nightMin;
    holidayMin += r.holidayMin;
    dailyOt += r.dailyLegalOt;
    withinOt += r.withinLegalOt;
    if (!r.isHoliday) {
      const wk = weekKey(att.work_date);
      weekly[wk] = (weekly[wk] || 0) + Math.min(r.workMin, MIN_DAY_LEGAL);
    }
  }

  // 6.2-2 週40h超（1日8h超分は capped 済みなので二重計上しない）
  let weeklyOt = 0;
  for (const wk of Object.keys(weekly)) {
    weeklyOt += Math.max(0, weekly[wk] - MIN_WEEK_LEGAL);
  }

  let legalOt = dailyOt + weeklyOt; // 法定外残業合計
  // C-2: 月次残業合計のみ30分単位丸め（オプション・四捨五入）
  if (db.overtime_settings.monthly_rounding_30min) {
    legalOt = Math.round(legalOt / 30) * 30;
  }
  const over60 = Math.max(0, legalOt - MIN_MONTH_60H); // 6.2-4
  const under60 = legalOt - over60;

  // ドリンク杯数（歩合制）: 期間内の合計
  const drinks = (db.drink_records || [])
    .filter(d => d.employee_id === employeeId && period.start <= d.work_date && d.work_date <= period.end)
    .reduce((s, d) => s + d.count, 0);

  return { days, workDays, workMin, nightMin, holidayMin, withinOt, legalOt, over60, under60, drinks };
}

/* ドリンク歩合額（単価未設定なら null = 歩合対象外） */
function drinkPay(employee, agg) {
  if (!employee.drink_commission) return null;
  return agg.drinks * employee.drink_commission;
}

/* B-9 給与試算（時給制のみ。控除は対象外。ドリンク歩合は単価設定者に加算） */
function estimateWage(db, employee, agg) {
  if (employee.wage_type !== '時給制' || !employee.hourly_wage) return null;
  const w = employee.hourly_wage;
  const st = db.overtime_settings;
  const h = (min) => min / 60;
  const base = w * h(agg.workMin);
  const otPay = w * st.legal_overtime_rate * h(agg.under60);
  const ot60Pay = w * st.over60h_rate * h(agg.over60);
  const nightPay = w * st.night_shift_rate * h(agg.nightMin);
  const holidayPay = w * st.holiday_work_rate * h(agg.holidayMin);
  const dPay = drinkPay(employee, agg) || 0;
  const total = Math.round(base + otPay + ot60Pay + nightPay + holidayPay + dPay);
  return { base: Math.round(base), otPay: Math.round(otPay), ot60Pay: Math.round(ot60Pay), nightPay: Math.round(nightPay), holidayPay: Math.round(holidayPay), drinkPay: dPay, total };
}

/* B-4 / C-1: 36協定アラート判定（月間 + 年間） */
function laborAlerts(db, refDate) {
  const st = db.overtime_settings;
  const alerts = [];
  for (const emp of db.employees.filter(e => e.is_active)) {
    const period = periodFor(db, emp.store_id, refDate);
    const agg = aggregatePeriod(db, emp.id, period);
    const otH = agg.legalOt / 60;
    const limit = st.labor_agreement_monthly_limit_h;
    if (otH >= limit) {
      alerts.push({ emp, level: 'danger', text: `月間法定外残業 ${otH.toFixed(1)}h — 36協定上限(${limit}h)超過` });
    } else if (otH >= limit * st.alert_ratio) {
      alerts.push({ emp, level: 'warn', text: `月間法定外残業 ${otH.toFixed(1)}h — 上限(${limit}h)まで残り${(limit - otH).toFixed(1)}h` });
    }
    // 年間: 当期含む直近12期間の法定外残業合計（協定年度の近似。閾値は設定値）
    let yearlyOt = agg.legalOt;
    for (let i = 1; i < 12; i++) {
      const p = periodFor(db, emp.store_id, shiftPeriod(period, -i));
      yearlyOt += aggregatePeriod(db, emp.id, p).legalOt;
    }
    const yH = yearlyOt / 60;
    const yLimit = st.labor_agreement_yearly_limit_h;
    if (yH >= yLimit) {
      alerts.push({ emp, level: 'danger', text: `年間法定外残業 ${yH.toFixed(1)}h（直近12期間） — 36協定年間上限(${yLimit}h)超過` });
    } else if (yH >= yLimit * st.alert_ratio) {
      alerts.push({ emp, level: 'warn', text: `年間法定外残業 ${yH.toFixed(1)}h（直近12期間） — 年間上限(${yLimit}h)まで残り${(yLimit - yH).toFixed(1)}h` });
    }
  }
  return alerts;
}

/* 表示用: 分 → "H:MM" */
function fmtMin(min) {
  const sign = min < 0 ? '-' : '';
  min = Math.abs(Math.round(min));
  return `${sign}${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
}
function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function fmtYen(n) { return n == null ? '—' : '¥' + n.toLocaleString('ja-JP'); }
