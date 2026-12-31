import type { VocabItem } from '../types.ts';

/** 各分类对应的自然英语场景说明，供听力句子使用 */
const CATEGORY_SCENE: Record<VocabItem['category'], string> = {
  'html-css': 'when you write web pages and style layouts',
  javascript: 'when you write JavaScript programs and work with the browser',
  'git-terminal': 'when you use Git, the terminal, or project tooling',
  errors: 'when you read error messages and debug a program',
  python: 'when you write Python scripts and work with data',
  database: 'when you design tables, write SQL, or tune a database',
  network: 'when you study HTTP, DNS, security, and networked systems',
  'ai-ml': 'when you train models, run inference, or build machine learning systems',
};

/**
 * 把中文释义压缩成适合听力的简短英文提示
 * 不朗读原始代码标点，只保留单词本身和自然英语说明
 */
function shortEnglishHint(item: VocabItem): string {
  const word = item.word.replace(/[-_]/g, ' ');
  const scene = CATEGORY_SCENE[item.category];
  return `The word is ${word}. You will often see it ${scene}.`;
}

/**
 * 生成听力理解用的自然英语句子
 * 句子包含目标词，且尽量口语化，方便 speechSynthesis 朗读
 */
export function buildListeningSentence(item: VocabItem): string {
  const word = item.word.replace(/[-_]/g, ' ');
  const scene = CATEGORY_SCENE[item.category];
  return `Listen carefully. ${shortEnglishHint(item)} Please choose the correct Chinese meaning of ${word}, which programmers use ${scene}.`;
}

/** 把句子中的目标词用标记包起来，供页面高亮显示 */
export function highlightListeningWord(sentence: string, word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const spoken = word.replace(/[-_]/g, ' ');
  const spokenEscaped = spoken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return sentence
    .replace(new RegExp(escaped, 'gi'), `[[${word}]]`)
    .replace(new RegExp(spokenEscaped, 'gi'), `[[${word}]]`);
}
