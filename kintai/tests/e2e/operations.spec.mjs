// 期間ナビゲーション・印刷・バックアップ復元・パスワード変更・PWAファイルのE2E
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './static-server.mjs';
import { launchChromium } from './launch.mjs';

const KINTAI_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const { base, close } = await startServer();
const browser = await launchChromium();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', async (d) => { await d.accept(); });

  await page.goto(base + 'admin.html');
  await page.fill('#login-id', 'owner');
  await page.fill('#login-pw', 'owner123');
  await page.click('button:has-text("ログイン"):not(:has-text("ログアウト"))');
  await page.waitForSelector('text=未承認の修正申請');

  // 期間ナビゲーション: 勤怠一覧で前の期間へ
  await page.click('.tabs >> button:text-is("勤怠一覧")');
  await page.waitForSelector('text=前の期間');
  const h2before = await page.textContent('h2');
  await page.click('button:has-text("前の期間")');
  await page.waitForTimeout(200);
  const h2after = await page.textContent('h2');
  if (h2before === h2after) throw new Error('期間が変わっていない');
  await page.waitForSelector('button:has-text("当期間に戻る")');
  console.log('期間ナビゲーションOK:', h2before.match(/[\d-]+ 〜 [\d-]+/)[0], '→', h2after.match(/[\d-]+ 〜 [\d-]+/)[0]);
  await page.click('.tabs >> button:text-is("乖離レポート")');
  await page.click('.tabs >> button:text-is("勤怠一覧")');
  const resetOk = await page.locator('text=当期間').count();
  if (!resetOk) throw new Error('タブ切替で期間がリセットされない');
  console.log('タブ切替で期間リセットOK');

  // 賃金台帳の印刷(新規タブが開くか)
  await page.click('.tabs >> button:text-is("CSV出力")');
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.click('button:has-text("を印刷")')
  ]);
  await popup.waitForLoadState();
  const title = await popup.title();
  if (!title.includes('賃金台帳')) throw new Error('印刷画面が正しくない: ' + title);
  console.log('賃金台帳印刷画面OK:', title);
  await popup.close();

  // バックアップ: ダウンロード → 復元
  await page.click('.tabs >> button:text-is("バックアップ")');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('button:has-text("全データをJSONでダウンロード")')
  ]);
  const dlPath = await download.path();
  console.log('バックアップDL OK:', fs.statSync(dlPath).size, 'bytes');

  await page.setInputFiles('#restore-file', dlPath);
  await page.click('button:has-text("このファイルで復元する")');
  await page.waitForTimeout(500);
  await page.waitForURL(base + 'admin.html', { timeout: 5000 }).catch(() => {});
  await page.waitForSelector('text=未承認の修正申請', { timeout: 8000 });
  console.log('バックアップ復元OK(再読込後もログイン維持・データ健在)');

  // パスワード変更
  await page.click('.tabs >> button:text-is("バックアップ")');
  await page.selectOption('#pw-target', { label: '大場 一郎（owner）' });
  await page.fill('#pw-new', 'newpass123');
  await page.click('button:has-text("パスワードを変更")');
  await page.waitForTimeout(200);
  await page.click('button:has-text("ログアウト")');
  await page.waitForSelector('text=管理者ログイン');
  await page.fill('#login-id', 'owner');
  await page.fill('#login-pw', 'newpass123');
  await page.click('button:has-text("ログイン"):not(:has-text("ログアウト"))');
  await page.waitForSelector('text=未承認の修正申請', { timeout: 5000 });
  console.log('パスワード変更・新パスワードでのログインOK');

  // PWAファイルの存在確認
  for (const f of ['manifest.json', 'manifest-admin.json', 'sw.js', 'icons/icon-192.png', 'icons/icon-512.png']) {
    if (!fs.existsSync(path.join(KINTAI_ROOT, f))) throw new Error(f + ' が存在しない');
  }
  console.log('PWA関連ファイル存在OK');

  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
  else console.log('OPERATIONS ALL OK');
} finally {
  await browser.close();
  await close();
}
