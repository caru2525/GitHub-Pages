// tests/e2e/*.spec.mjs を順番に実行し、結果をまとめて表示する。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const specs = fs.readdirSync(DIR).filter((f) => f.endsWith('.spec.mjs')).sort();

let failed = 0;
for (const spec of specs) {
  console.log(`\n=== ${spec} ===`);
  const result = spawnSync(process.execPath, [path.join(DIR, spec)], { stdio: 'inherit' });
  if (result.status !== 0) failed++;
}

console.log(failed ? `\n${failed}/${specs.length} spec(s) FAILED` : `\nAll ${specs.length} spec(s) PASSED`);
process.exit(failed ? 1 : 0);
