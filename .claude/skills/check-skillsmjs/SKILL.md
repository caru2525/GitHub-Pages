---
name: "check-skillsmjs"
description: "Claude Code やローカルのプロジェクトに組み込まれている Agent Skills（.claude/skills/ 内の .md ファイル）を一覧表示し、「どんなスキルが入っているか」をPCローカル環境のみで一目確認できるツールを作成しました。  外部通信やAPI連携は一切行わない完全ローカル（Node.js / Python / Bash）のコードです。お好みの環境に合わせて以下のいずれかをプロジェクトディレクトリ等で実行・作成してください。"
---

// check-skills.mjs
import fs from 'fs';
import path from 'path';

// 探索対象ディレクトリ（ローカルの .claude/skills/）
const SKILLS_DIR = path.join(process.cwd(), '.claude', 'skills');

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  
  const yamlText = match[1];
  const metadata = {};
  yamlText.split('\n').forEach(line => {
    const [key, ...values] = line.split(':');
    if (key && values.length > 0) {
      metadata[key.trim()] = values.join(':').trim();
    }
  });
  return metadata;
}

function scanSkills() {
  console.log('\n🔍 --- Claude Code Agent Skills 一覧 (完全ローカル) ---\n');

  if (!fs.existsSync(SKILLS_DIR)) {
    console.log(`❌ スキルフォルダが見つかりません: ${SKILLS_DIR}`);
    return;
  }

  const files = fs.readdirSync(SKILLS_DIR).filter(file => file.endsWith('.md'));

  if (files.length === 0) {
    console.log('⚠️ 有効なスキルファイル (.md) が見つかりませんでした。');
    return;
  }

  const skillsList = files.map(file => {
    const filePath = path.join(SKILLS_DIR, file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const meta = parseFrontmatter(content);

    return {
      'ファイル名': file,
      'スキル名 (Name)': meta.name || '(未定義)',
      '説明 (Description)': meta.description || '(未定義)',
      '許可ツール': meta['allowed-tools'] || '制限なし'
    };
  });

  console.table(skillsList);
  console.log(`\n合計 ${skillsList.length} 件のスキルが見つかりました。\n`);
}

scanSkills();