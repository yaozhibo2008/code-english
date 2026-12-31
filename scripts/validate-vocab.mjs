/**
 * v2 词库校验脚本
 * 用法：npm run validate
 * 检查项目：
 * 1. 总词数 >= 800
 * 2. 没有重复的 id 或重复的英文单词（全局忽略大小写）
 * 3. 每个字段都不为空
 * 4. 四个分类（html-css / javascript / git-terminal / errors）各自 >= 190 词
 * 5. 每条真实代码例子里都包含该英文词（忽略大小写）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../src/data');

const files = [
  { file: 'vocab-html-css.ts', expectedCategory: 'html-css', label: 'HTML/CSS 词' },
  { file: 'vocab-javascript.ts', expectedCategory: 'javascript', label: 'JavaScript 词' },
  { file: 'vocab-git-terminal.ts', expectedCategory: 'git-terminal', label: 'Git/终端 词' },
  { file: 'vocab-errors.ts', expectedCategory: 'errors', label: '报错信息 词' },
];

const allItems = [];
const counts = {
  'html-css': 0,
  javascript: 0,
  'git-terminal': 0,
  errors: 0,
};

for (const { file, expectedCategory } of files) {
  const fullPath = path.join(dataDir, file);
  if (!fs.existsSync(fullPath)) {
    console.error('缺少词库文件:', fullPath);
    process.exit(1);
  }
  const mod = await import(fullPath);
  const arr = Object.values(mod).find((v) => Array.isArray(v));
  if (!arr) {
    console.error('文件未导出词库数组:', file);
    process.exit(1);
  }
  for (const item of arr) {
    if (item.category !== expectedCategory) {
      console.error(`分类不匹配: ${item.id} 期望 ${expectedCategory}，实际 ${item.category}`);
      process.exit(1);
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

if (allItems.length < 800) {
  errors.push(`总词数不足 800：当前仅 ${allItems.length}`);
}
for (const [cat, count] of Object.entries(counts)) {
  if (count < 190) {
    errors.push(`分类 ${cat} 词数不足 190：当前仅 ${count}`);
  }
}

console.log('=== 编程英语小站 v2 · 词库校验报告 ===');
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
console.log('✓ v2 词库校验全部通过！');
