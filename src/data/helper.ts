import type { RawVocabTuple, VocabCategory, VocabItem } from '../types.ts';

/**
 * 把紧凑元组列表转换成标准 VocabItem[] 对象数组
 * 这样每个词库文件里「一行就是一个单词」，初学者阅读和自己加词都非常方便
 */
export function buildVocabList(
  category: VocabCategory,
  prefix: string,
  rows: readonly RawVocabTuple[]
): VocabItem[] {
  return rows.map(([word, phonetic, meaning, example, exampleZh]) => ({
    id: `${prefix}-${word.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    word,
    phonetic,
    meaning,
    category,
    example,
    exampleZh,
  }));
}
