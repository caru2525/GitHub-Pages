// ログイン維持 + ヘルプ表示のE2E
import { startServer } from './static-server.mjs';
import { launchChromium } from './launch.mjs';

const { base, close } = await startServer();
const browser = await launchChromium();
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  // 管理者ログイン → ページを開き直してもログイン状態が続く
  await page.goto(base + 'admin.html');
  await page.fill('#login-id', 'owner');
  await page.fill('#login-pw', 'owner123');
  await page.click('button:has-text("ログイン"):not(:has-text("ログアウト"))');
  await page.waitForSelector('text=未承認の修正申請');
  const page2 = await ctx.newPage();
  page2.on('pageerror', (e) => errors.push('pageerror2: ' + e.message));
  await page2.goto(base + 'admin.html');
  await page2.waitForSelector('text=未承認の修正申請', { timeout: 5000 });
  console.log('ログイン維持OK(開き直してもログイン済み)');

  await page2.click('.tabs >> button:text-is("ヘルプ")');
  await page2.waitForSelector('text=ヘルプ ― 管理画面の使い方');
  await page2.click('summary:has-text("シフト作成(カレンダー)")');
  await page2.waitForSelector('text=スタッフの略称をタップ');
  const helpCount = await page2.locator('.help-item').count();
  console.log(`管理者ヘルプOK(${helpCount}項目)`);

  await page2.click('button:has-text("ログアウト")');
  await page2.waitForSelector('text=管理者ログイン');
  console.log('ログアウトOK');

  await page.goto(base + 'index.html');
  await page.fill('#reg-name', 'アルバ 実');
  await page.fill('#reg-pin', '0005');
  await page.click('text=登録する');
  await page.waitForSelector('.tabs');
  await page.click('.tabs >> button:has-text("ヘルプ")');
  await page.waitForSelector('text=ヘルプ ― 使い方');
  await page.click('summary:has-text("ドリンク記録")');
  await page.waitForSelector('text=一杯頂きました');
  const empHelpCount = await page.locator('.help-item').count();
  console.log(`従業員ヘルプOK(${empHelpCount}項目)`);

  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
  else console.log('LOGIN-AND-HELP ALL OK');
} finally {
  await browser.close();
  await close();
}
