// 基本フロー: 従業員(登録→打刻→実績→修正申請) / 管理者(ログイン→全タブ→承認→CSV取込→月次締め)
import { startServer } from './static-server.mjs';
import { launchChromium } from './launch.mjs';

const { base, close } = await startServer();
const browser = await launchChromium();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  // --- 従業員画面: 初回登録 → 出勤 → 休憩 → 退勤 ---
  await page.goto(base + 'index.html');
  await page.fill('#reg-name', 'アルバ 実');
  await page.fill('#reg-pin', '0005');
  await page.click('text=登録する');
  await page.waitForSelector('text=打刻');
  console.log('登録OK:', await page.textContent('#whoami'));

  await page.click('button:has-text("出勤")');
  await page.waitForSelector('text=勤務中');
  await page.click('button:has-text("休憩開始")');
  await page.waitForSelector('text=休憩中');
  await page.click('button:has-text("休憩終了")');
  await page.waitForSelector('text=勤務中');
  await page.click('button:has-text("退勤")');
  await page.waitForSelector('text=未出勤');
  console.log('打刻フローOK');

  await page.click('.tabs >> text=実績');
  await page.waitForSelector('text=労働日数');
  console.log('実績タブOK');

  await page.click('.tabs >> text=修正申請');
  await page.fill('#fix-time', '18:30');
  await page.fill('#fix-reason', 'テスト申請');
  await page.click('text=申請する');
  await page.waitForSelector('text=承認待ち');
  console.log('修正申請OK');

  // --- 管理画面: ログイン → 各タブ巡回 → 承認 ---
  await page.goto(base + 'admin.html');
  await page.fill('#login-id', 'owner');
  await page.fill('#login-pw', 'owner123');
  await page.click('button:has-text("ログイン"):not(:has-text("ログアウト"))');
  await page.waitForSelector('text=未承認の修正申請');
  console.log('管理ログインOK:', await page.textContent('#whoami'));

  for (const tab of ['勤怠一覧', '修正申請承認', 'シフト作成', 'シフトCSV取込', '月次締め', '乖離レポート', 'CSV出力', '従業員管理', '割増・36協定設定', 'バックアップ', '監査ログ']) {
    await page.click(`.tabs >> button:text-is("${tab}")`);
    await page.waitForTimeout(150);
  }
  console.log('全タブ描画OK');

  await page.click('.tabs >> button:text-is("修正申請承認")');
  await page.click('button:has-text("承認"):not(:has-text("修正申請"))');
  await page.waitForTimeout(200);
  const approved = await page.locator('.badge.ok:has-text("承認")').count();
  console.log('承認処理OK:', approved > 0);

  await page.click('.tabs >> button:text-is("シフトCSV取込")');
  await page.fill('#shift-text', '2026-08-01,アルバ 実,09:00,18:00,60\n2026-08-02,アルバ 実,,,,休日\n2026-08-03,存在しない人,09:00,18:00,60');
  await page.click('text=取込実行');
  await page.waitForSelector('text=未登録の氏名');
  console.log('CSVエラー検出OK');
  await page.fill('#shift-text', '2026-08-01,アルバ 実,09:00,18:00,60\n2026-08-02,アルバ 実,,,,休日');
  await page.click('text=取込実行');
  await page.waitForSelector('.msg.ok');
  console.log('CSV取込OK');

  await page.click('.tabs >> button:text-is("月次締め")');
  await page.click('button:has-text("一次承認")');
  await page.waitForSelector('text=店長承認済');
  console.log('一次承認OK');

  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
  else console.log('BASIC-FLOW ALL OK');
} finally {
  await browser.close();
  await close();
}
