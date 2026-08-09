// シフト作成カレンダーのE2E（店長アカウントで操作）
import { startServer } from './static-server.mjs';
import { launchChromium } from './launch.mjs';

const { base, close } = await startServer();
const browser = await launchChromium();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', async (d) => { await d.accept('20:00-1:00'); });

  // 店長でログイン → シフト作成タブ
  await page.goto(base + 'admin.html');
  await page.fill('#login-id', 'manager1');
  await page.fill('#login-pw', 'manager123');
  await page.click('button:has-text("ログイン"):not(:has-text("ログアウト"))');
  await page.waitForSelector('text=未承認の修正申請');
  await page.click('.tabs >> button:text-is("シフト作成")');
  await page.waitForSelector('text=シフト作成カレンダー');
  console.log('店長でシフト作成タブ表示OK');

  // 翌月に移動して金曜日のマスでスタッフをタップ → 金曜の既定 20:00〜01:00 が付く
  await page.click('button:has-text("翌月")');
  await page.waitForTimeout(200);
  const target = await page.evaluate(() => {
    const n = new Date();
    const d = new Date(n.getFullYear(), n.getMonth() + 1, 1);
    while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await page.click(`.chip-emp[onclick*="${target}"] >> nth=0`);
  await page.waitForTimeout(200);
  let shift = await page.evaluate((ds) => {
    const db = JSON.parse(localStorage.getItem('kintai_db_v1'));
    return db.shifts.find((s) => s.date === ds) || null;
  }, target);
  if (!shift || shift.start_time !== '20:00' || shift.end_time !== '01:00') {
    throw new Error('金曜の既定時間が適用されない: ' + JSON.stringify(shift));
  }
  console.log(`スタッフ割当OK (${target} 20:00〜01:00 自動適用)`);

  await page.click(`.chip-emp.on[onclick*="${target}"]`);
  await page.waitForTimeout(200);
  shift = await page.evaluate((ds) => {
    const db = JSON.parse(localStorage.getItem('kintai_db_v1'));
    return db.shifts.find((s) => s.date === ds) || null;
  }, target);
  if (shift) throw new Error('タップ解除でシフトが消えない');
  console.log('タップ解除OK');

  await page.click(`.cal-holiday-btn[onclick*="${target}"]`);
  await page.waitForTimeout(200);
  const isHoliday = await page.evaluate((ds) => {
    const db = JSON.parse(localStorage.getItem('kintai_db_v1'));
    return db.stores.find((s) => s.id === 'st1').holidays.includes(ds);
  }, target);
  if (!isHoliday) throw new Error('休業日が設定されない');
  await page.waitForSelector('text=休業');
  console.log('休業日設定OK');

  await page.fill('#dh-s-4', '18:00');
  await page.fill('#dh-e-4', '23:00');
  await page.click('button:has-text("既定時間を保存")');
  await page.waitForTimeout(200);
  const dh = await page.evaluate(() => JSON.parse(localStorage.getItem('kintai_db_v1')).stores.find((s) => s.id === 'st1').default_hours);
  if (!dh['4'] || dh['4'].start !== '18:00') throw new Error('既定時間が保存されない: ' + JSON.stringify(dh));
  console.log('既定時間の保存OK (木曜 18:00〜23:00)');

  await page.goto(base + 'index.html');
  await page.fill('#reg-name', 'アルバ 実');
  await page.fill('#reg-pin', '0005');
  await page.click('text=登録する');
  await page.waitForSelector('.tabs');
  console.log('従業員画面OK（休業日はシフト確認画面の対象期間内なら「店休業」表示）');

  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
  else console.log('SHIFT-CALENDAR ALL OK');
} finally {
  await browser.close();
  await close();
}
