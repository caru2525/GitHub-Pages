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

// Claude Code のスキルは `.claude/skills/<スキル名>/SKILL.md` という
// サブディレクトリ構成が正式な形式。互換性のため、
// `.claude/skills/` 直下に置かれた `.md` ファイルも合わせて拾う。
function findSkillFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const skillFiles = [];

  for (const entry of entries) {
    const entryPath = path.join(dir, entry.name);
    // シンボリックリンク（同期スキルなど）も対象にするため、
    // Dirent の種別ではなく実体を stat して判定する。
    const stat = fs.statSync(entryPath);

    if (stat.isDirectory()) {
      const skillMd = path.join(entryPath, 'SKILL.md');
      if (fs.existsSync(skillMd)) {
        skillFiles.push(skillMd);
      }
    } else if (stat.isFile() && entry.name.endsWith('.md')) {
      skillFiles.push(entryPath);
    }
  }

  return skillFiles;
}

function scanSkills() {
  console.log('\n🔍 --- Claude Code Agent Skills 一覧 (完全ローカル) ---\n');

  if (!fs.existsSync(SKILLS_DIR)) {
    console.log(`❌ スキルフォルダが見つかりません: ${SKILLS_DIR}`);
    return;
  }

  const skillFiles = findSkillFiles(SKILLS_DIR);

  if (skillFiles.length === 0) {
    console.log('⚠️ 有効なスキルファイル (SKILL.md / *.md) が見つかりませんでした。');
    return;
  }

  const skillsList = skillFiles.map(filePath => {
    const content = fs.readFileSync(filePath, 'utf-8');
    const meta = parseFrontmatter(content);

    return {
      'パス': path.relative(SKILLS_DIR, filePath),
      'スキル名 (Name)': meta.name || '(未定義)',
      '説明 (Description)': meta.description || '(未定義)',
      '許可ツール': meta['allowed-tools'] || '制限なし'
    };
  });

  console.table(skillsList);
  console.log(`\n合計 ${skillsList.length} 件のスキルが見つかりました。\n`);
}

scanSkills();
