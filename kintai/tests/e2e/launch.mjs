// Chromium起動の共通ヘルパー。
// 開発機では通常の `chromium.launch()` で動く想定。特定のCI/サンドボックス環境で
// Playwright付属のブラウザダウンロードが省略されている場合のみ、環境変数で
// 既存のChromium実行ファイルを指すことができる。
import { chromium } from 'playwright';
import fs from 'node:fs';

const SANDBOX_FALLBACK = '/opt/pw-browsers/chromium'; // 一部のサンドボックス環境で既定のheadless shellが未取得のための保険

export async function launchChromium(options = {}) {
  const pinned = process.env.PLAYWRIGHT_CHROMIUM_PATH || (fs.existsSync(SANDBOX_FALLBACK) ? SANDBOX_FALLBACK : null);
  if (pinned) {
    return chromium.launch({ executablePath: pinned, ...options });
  }
  return chromium.launch(options);
}
