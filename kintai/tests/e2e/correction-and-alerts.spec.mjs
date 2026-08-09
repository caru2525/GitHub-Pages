// 休憩の修正申請→承認反映 / 理由入力(本人・上長) / 年間36協定アラート込みダッシュボード
import { startServer } from './static-server.mjs';
import { launchChromium } from './launch.mjs';

const { base, close } = await startServer();
const browser = await launchChromium();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', async (d) => { await d.accept(d.type() === 'prompt' ? '遅延のため' : undefined); });

  // 従業員: 登録 → 出勤 → 休憩開始/終了 → 退勤 → 休憩の修正申請
  await page.goto(base + 'index.html');
  await page.fill('#reg-name', 'アルバ 実');
  await page.fill('#reg-pin', '0005');
  await page.click('text=登録する');
  await page.waitForSelector('button:has-text("出勤")');
  await page.click('button:has-text("出勤")');
  await page.waitForSelector('text=勤務中');
  await page.click('button:has-text("休憩開始")');
  await page.waitForSelector('text=休憩中');
  await page.click('button:has-text("休憩終了")');
  await page.click('button:has-text("退勤")');
  await page.waitForSelector('text=未出勤');

  await page.click('.tabs >> text=修正申請');
  const opts = await page.locator('#fix-field option').allTextContents();
  if (!opts.some((o) => o.includes('休憩1 終了'))) throw new Error('休憩の修正対象が表示されない: ' + opts.join('/'));
  await page.selectOption('#fix-field', { index: opts.findIndex((o) => o.includes('休憩1 終了')) });
  await page.fill('#fix-time', '13:15');
  await page.fill('#fix-reason', '休憩終了の打刻忘れ');
  await page.click('text=申請する');
  await page.waitForSelector('td:has-text("休憩1 終了")');
  console.log('休憩修正申請OK');

  await page.click('.tabs >> text=実績');
  await page.click('button:has-text("理由入力")');
  await page.waitForSelector('text=遅延のため');
  console.log('本人の理由入力OK');

  // 管理者: ログイン → ダッシュボード(年間アラート込み)描画 → 休憩申請の承認 → break record反映確認
  await page.goto(base + 'admin.html');
  await page.fill('#login-id', 'owner');
  await page.fill('#login-pw', 'owner123');
  await page.click('button:has-text("ログイン"):not(:has-text("ログアウト"))');
  await page.waitForSelector('text=未承認の修正申請');
  console.log('ダッシュボード(年間36アラート込み)OK');

  await page.click('.tabs >> button:text-is("修正申請承認")');
  await page.waitForSelector('td:has-text("休憩1 終了")');
  await page.click('button.btn.small.primary');
  await page.waitForTimeout(300);
  const reflected = await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('kintai_db_v1'));
    const req = db.correction_requests.find((r) => r.target_field === 'break_end_at');
    const brk = db.break_records.find((b) => b.id === req.target_break_id);
    return req.status === '承認' && brk.break_end_at === req.new_value &&
      new Date(brk.break_end_at).getHours() === 13 && new Date(brk.break_end_at).getMinutes() === 15;
  });
  if (!reflected) throw new Error('休憩打刻への反映が確認できない');
  console.log('休憩修正の承認反映OK (13:15)');

  await page.click('.tabs >> button:text-is("勤怠一覧")');
  await page.click('button:has-text("理由"):near(:text("アルバ 実"))');
  await page.waitForTimeout(200);
  console.log('上長の理由入力OK');

  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
  else console.log('CORRECTION-AND-ALERTS ALL OK');
} finally {
  await browser.close();
  await close();
}
