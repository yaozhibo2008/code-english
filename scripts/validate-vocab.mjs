/**
 * v3 词库校验脚本
 * 用法：npm run validate
 * 检查项目：
 * 1. 总词数 >= 2000
 * 2. 没有重复的 id 或重复的英文单词（全局忽略大小写）
 * 3. 每个字段都不为空
 * 4. 八个分类各自 >= 200 词，其中新增四类各自 >= 285 词
 * 5. 每条真实代码例子里都包含该英文词（忽略大小写）
 *
 * 直接解析词库 .ts 源文件中的五元组，不依赖 Node 原生 TypeScript 导入。
 * 这样 Node 20 / 22 / 24 都能跑同一套校验（CI 的 Node 20 无法 import ".ts"）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../src/data');

const files = [
  { file: 'vocab-html-css.ts', expectedCategory: 'html-css', label: 'HTML/CSS 词', minCount: 200 },
  { file: 'vocab-javascript.ts', expectedCategory: 'javascript', label: 'JavaScript 词', minCount: 200 },
  { file: 'vocab-git-terminal.ts', expectedCategory: 'git-terminal', label: 'Git/终端 词', minCount: 200 },
  { file: 'vocab-errors.ts', expectedCategory: 'errors', label: '报错信息 词', minCount: 200 },
  { file: 'vocab-python.ts', expectedCategory: 'python', label: 'Python 词', minCount: 285 },
  { file: 'vocab-database.ts', expectedCategory: 'database', label: '数据库 词', minCount: 285 },
  { file: 'vocab-network.ts', expectedCategory: 'network', label: '网络 词', minCount: 285 },
  { file: 'vocab-ai-ml.ts', expectedCategory: 'ai-ml', label: 'AI/机器学习 词', minCount: 285 },
];

const ESCAPES = {
  n: '\n',
  r: '\r',
  t: '\t',
  '\\': '\\',
  "'": "'",
  '"': '"',
  '`': '`',
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** 解析单引号字符串，支持 \\n / \\r / \\t / \\' 等常见转义 */
function parseSingleQuoted(src, start) {
  if (src[start] !== "'") {
    throw new Error(`期望单引号字符串，位置 ${start}: ${src.slice(start, start + 20)}`);
  }
  let i = start + 1;
  let value = '';
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      const next = src[i + 1];
      if (next === undefined) {
        throw new Error('字符串转义不完整');
      }
      value += Object.prototype.hasOwnProperty.call(ESCAPES, next) ? ESCAPES[next] : next;
      i += 2;
      continue;
    }
    if (ch === "'") {
      return { value, next: i + 1 };
    }
    value += ch;
    i += 1;
  }
  throw new Error('单引号字符串未闭合');
}

/** 解析一行 ['word', '/ipa/', '中文', '例子', '翻译'] */
function parseTupleLine(line) {
  let i = line.indexOf('[');
  if (i < 0) {
    throw new Error(`词条行缺少 [: ${line}`);
  }
  i += 1;
  const fields = [];
  while (fields.length < 5) {
    while (i < line.length && /\s/.test(line[i])) i += 1;
    const parsed = parseSingleQuoted(line, i);
    fields.push(parsed.value);
    i = parsed.next;
    while (i < line.length && /\s/.test(line[i])) i += 1;
    if (fields.length < 5) {
      if (line[i] !== ',') {
        throw new Error(`词条第 ${fields.length} 个字段后缺少逗号: ${line}`);
      }
      i += 1;
    }
  }
  while (i < line.length && /\s/.test(line[i])) i += 1;
  if (line[i] !== ']') {
    throw new Error(`词条行缺少 ]: ${line}`);
  }
  return fields;
}

function slugifyWord(word) {
  return word.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

function loadVocabFile(file, expectedCategory) {
  const fullPath = path.join(dataDir, file);
  if (!fs.existsSync(fullPath)) {
    fail(`缺少词库文件: ${fullPath}`);
  }

  const src = fs.readFileSync(fullPath, 'utf8');
  const buildMatch = src.match(/buildVocabList\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,/);
  if (!buildMatch) {
    fail(`文件未调用 buildVocabList: ${file}`);
  }

  const [, category, prefix] = buildMatch;
  if (category !== expectedCategory) {
    fail(`分类不匹配: ${file} 期望 ${expectedCategory}，实际 ${category}`);
  }

  const items = [];
  const lines = src.split(/\n/);
  for (let lineNo = 0; lineNo < lines.length; lineNo += 1) {
    const trimmed = lines[lineNo].trim();
    if (!trimmed.startsWith('[')) continue;
    try {
      const [word, phonetic, meaning, example, exampleZh] = parseTupleLine(trimmed);
      items.push({
        id: `${prefix}-${slugifyWord(word)}`,
        word,
        phonetic,
        meaning,
        category,
        example,
        exampleZh,
      });
    } catch (err) {
      fail(`解析失败 ${file}:${lineNo + 1}: ${err.message}`);
    }
  }

  if (items.length === 0) {
    fail(`文件未解析到词库数组: ${file}`);
  }
  return items;
}

const allItems = [];
const counts = {
  'html-css': 0,
  javascript: 0,
  'git-terminal': 0,
  errors: 0,
  python: 0,
  database: 0,
  network: 0,
  'ai-ml': 0,
};

for (const { file, expectedCategory } of files) {
  const items = loadVocabFile(file, expectedCategory);
  for (const item of items) {
    if (item.category !== expectedCategory) {
      fail(`分类不匹配: ${item.id} 期望 ${expectedCategory}，实际 ${item.category}`);
    }
    counts[item.category]++;
    allItems.push(item);
  }
}

const errors = [];
const seenIds = new Set();
const seenWords = new Map();

for (const item of allItems) {
  const required = ['id', 'word', 'phonetic', 'meaning', 'category', 'example', 'exampleZh'];
  for (const key of required) {
    if (typeof item[key] !== 'string' || item[key].trim() === '') {
      errors.push(`词条 ${item.id || '(无id)'} 缺少字段 ${key}`);
    }
  }
  if (seenIds.has(item.id)) {
    errors.push(`重复 id: ${item.id}`);
  }
  seenIds.add(item.id);

  const wLower = item.word.trim().toLowerCase();
  if (seenWords.has(wLower)) {
    errors.push(`重复单词: "${item.word}"（已在 ${seenWords.get(wLower)} 中出现，当前在 ${item.category}）`);
  } else {
    seenWords.set(wLower, item.category);
  }

  if (!item.example.toLowerCase().includes(wLower)) {
    errors.push(`例句未包含单词 "${item.word}" (${item.id}): ${item.example}`);
  }
}

if (allItems.length < 2000) {
  errors.push(`总词数不足 2000：当前仅 ${allItems.length}`);
}
for (const { expectedCategory, minCount } of files) {
  const count = counts[expectedCategory] || 0;
  if (count < minCount) {
    errors.push(`分类 ${expectedCategory} 词数不足 ${minCount}：当前仅 ${count}`);
  }
}

console.log('=== 编程英语小站 v3 · 词库校验报告 ===');
console.log(`总词数: ${allItems.length}`);
for (const { expectedCategory, label } of files) {
  console.log(`  - ${label} (${expectedCategory}): ${counts[expectedCategory]}`);
}
console.log(`错误数: ${errors.length}`);

if (errors.length > 0) {
  for (const e of errors.slice(0, 40)) {
    console.error('  ✗', e);
  }
  if (errors.length > 40) {
    console.error(`  ... 还有 ${errors.length - 40} 条错误`);
  }
  process.exit(1);
}
console.log('✓ v3 词库校验全部通过！');
