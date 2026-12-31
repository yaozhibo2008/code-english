import type { VocabCategory, VocabItem } from '../types.ts';
import { VOCAB_HTML_CSS } from './vocab-html-css.ts';
import { VOCAB_JAVASCRIPT } from './vocab-javascript.ts';
import { VOCAB_GIT_TERMINAL } from './vocab-git-terminal.ts';
import { VOCAB_ERRORS } from './vocab-errors.ts';

/**
 * 四大分类展示元数据
 * 统一管理中文名、短标签、徽章样式类与简介，方便全站所有视图复用
 */
export const CATEGORY_META: Record<
  VocabCategory,
  { label: string; shortLabel: string; badgeClass: string; desc: string }
> = {
  'html-css': {
    label: 'HTML / CSS 词',
    shortLabel: 'HTML·CSS',
    badgeClass: 'badge-hc',
    desc: '网页标签、盒模型、Flex/Grid 布局、配色排版与动画高频词',
  },
  javascript: {
    label: 'JavaScript 词',
    shortLabel: 'JavaScript',
    badgeClass: 'badge-js',
    desc: '语法关键字、类型系统、数组对象、DOM 事件与异步 Web API',
  },
  'git-terminal': {
    label: 'Git / 终端词',
    shortLabel: 'Git·终端',
    badgeClass: 'badge-gt',
    desc: 'Git 分支协作、Linux 常用命令、npm/Vite 工程化与自动部署',
  },
  errors: {
    label: '报错信息词',
    shortLabel: '报错信息',
    badgeClass: 'badge-err',
    desc: '控制台红字、HTTP 状态码、权限网络与构建排错核心词',
  },
};

/** 四个分类的标准展示顺序 */
export const CATEGORY_ORDER: readonly VocabCategory[] = [
  'html-css',
  'javascript',
  'git-terminal',
  'errors',
];

/** 合并后的全量词库（800+ 词） */
export const ALL_VOCAB: VocabItem[] = [
  ...VOCAB_HTML_CSS,
  ...VOCAB_JAVASCRIPT,
  ...VOCAB_GIT_TERMINAL,
  ...VOCAB_ERRORS,
];

/** 按 id 建立索引 Map，O(1) 毫秒级查词 */
export const VOCAB_BY_ID: Map<string, VocabItem> = new Map(
  ALL_VOCAB.map((item) => [item.id, item])
);

/** 各分类精确词数统计 */
export const VOCAB_COUNTS = {
  total: ALL_VOCAB.length,
  'html-css': VOCAB_HTML_CSS.length,
  javascript: VOCAB_JAVASCRIPT.length,
  'git-terminal': VOCAB_GIT_TERMINAL.length,
  errors: VOCAB_ERRORS.length,
};
