// ドリンク歩合機能のE2E
import fs from 'node:fs';
import { startServer } from './static-server.mjs';
import { launchChromium } from './launch.mjs';

const { base, close } = await startServer();
const browser = await launchChromium();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', async (d) => { await d.accept('800'); });

  // 従業員: 登録 → ドリンク +1×3 → -1 → 実績で月間合計と歩合を確認
  await page.goto(base + 'index.html');
  await page.fill('#reg-name', 'アルバ 実');
  await page.fill('#reg-pin', '0005');
  await page.click('text=登録する');
  await page.waitForSelector('text=ドリンク記録');
  await page.click('button:has-text("＋1")');
  await page.click('button:has-text("＋1")');
  await page.click('button:has-text("＋1")');
  await page.click('button:has-text("−1")');
  const count = await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('kintai_db_v1'));
    const today = new Date();
    const ds = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const rec = db.drink_records.find((r) => r.work_date === ds);
    return rec ? rec.count : -1;
  });
  if (count !== 2) throw new Error('杯数が2でない: ' + count);
  console.log('ドリンク打刻OK (+3-1=2杯)');

  await page.click('.tabs >> text=実績');
  await page.waitForSelector('text=ドリンク杯数');
  const statText = await page.textContent('.stat-grid');
  if (!statText.includes('2')) throw new Error('月間杯数が表示されない');
  const hasCommission = await page.locator('text=ドリンク歩合').count();
  if (!hasCommission) throw new Error('歩合表示なし');
  const wageRow = await page.textContent('table >> nth=-1');
  if (!wageRow.includes('1,000')) throw new Error('給与試算に歩合1000円が含まれない: ' + wageRow);
  console.log('実績画面: 月間杯数・歩合(2杯×500=¥1,000)表示OK');

  // 管理者: 勤怠一覧のサマリ表示 / 従業員管理で単価変更(prompt→800)
  await page.goto(base + 'admin.html');
  await page.fill('#login-id', 'owner');
  await page.fill('#login-pw', 'owner123');
  await page.click('button:has-text("ログイン"):not(:has-text("ログアウト"))');
  await page.waitForSelector('text=未承認の修正申請');
  await page.click('.tabs >> button:text-is("勤怠一覧")');
  await page.waitForSelector('text=ドリンク 2杯');
  console.log('管理者 勤怠一覧に杯数・歩合表示OK');

  await page.click('.tabs >> button:text-is("従業員管理")');
  await page.waitForSelector('text=ドリンク歩合');
  await page.click('tr:has-text("アルバ 実") >> button:has-text("歩合単価")');
  await page.waitForTimeout(200);
  const newRate = await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('kintai_db_v1'));
    return db.employees.find((e) => e.name === 'アルバ 実').drink_commission;
  });
  if (newRate !== 800) throw new Error('単価変更が反映されない: ' + newRate);
  console.log('歩合単価変更OK (500→800)');

  await page.click('.tabs >> button:text-is("CSV出力")');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('button:has-text("を出力")')
  ]);
  const dlPath = await download.path();
  const csv = fs.readFileSync(dlPath, 'utf8');
  if (!csv.includes('ドリンク杯数') || !csv.includes('ドリンク歩合')) throw new Error('CSVに杯数/歩合列がない');
  const albaRow = csv.split('\n').find((l) => l.includes('アルバ 実'));
  if (!albaRow.split(',').includes('2')) throw new Error('CSVの杯数が2でない: ' + albaRow);
  console.log('CSV出力に杯数・歩合列OK');

  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
  else console.log('DRINK-COMMISSION ALL OK');
} finally {
  await browser.close();
  await close();
}
