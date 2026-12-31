import { ALL_VOCAB } from '../data/index.ts';
import type { VocabItem } from '../types.ts';
import { escapeHtml } from './html.ts';

/** 单词到词条的索引，供阅读高亮快速查找 */
const VOCAB_BY_WORD: Map<string, VocabItem> = new Map(
  ALL_VOCAB.map((item) => [item.word.toLowerCase(), item])
);

/** 过短或过于普通的词不高亮，避免整页都是标记 */
const SKIP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'then', 'than', 'when', 'what',
  'your', 'you', 'are', 'was', 'were', 'have', 'has', 'had', 'not', 'but', 'can',
  'may', 'use', 'used', 'using', 'into', 'onto', 'over', 'after', 'before', 'about',
  'each', 'every', 'other', 'more', 'most', 'some', 'any', 'all', 'one', 'two',
]);

/** 查找词库中的词条 */
export function findVocabByWord(word: string): VocabItem | undefined {
  return VOCAB_BY_WORD.get(word.toLowerCase());
}

/**
 * 把短文中的编程词高亮成可点击按钮
 * 匹配 2045 词库，以及本篇 glossary 中的关键词
 */
export function highlightPassageHtml(text: string, glossary: readonly string[]): string {
  const glossarySet = new Set(glossary.map((w) => w.toLowerCase()));
  const parts = text.split(/([A-Za-z][A-Za-z0-9_-]*)/g);
  return parts
    .map((part) => {
      if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(part)) {
        return escapeHtml(part);
      }
      const key = part.toLowerCase();
      const inLibrary = VOCAB_BY_WORD.has(key);
      const inGlossary = glossarySet.has(key);
      const longEnough = key.length >= 4;
      if ((inLibrary && longEnough && !SKIP_WORDS.has(key)) || inGlossary) {
        return `<button type="button" class="vocab-hit" data-word="${escapeHtml(part)}">${escapeHtml(part)}</button>`;
      }
      return escapeHtml(part);
    })
    .join('');
}
