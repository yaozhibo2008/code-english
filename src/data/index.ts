import type { VocabCategory, VocabItem } from '../types.ts';
import { VOCAB_HTML_CSS } from './vocab-html-css.ts';
import { VOCAB_JAVASCRIPT } from './vocab-javascript.ts';
import { VOCAB_GIT_TERMINAL } from './vocab-git-terminal.ts';
import { VOCAB_ERRORS } from './vocab-errors.ts';
import { VOCAB_PYTHON } from './vocab-python.ts';
import { VOCAB_DATABASE } from './vocab-database.ts';
import { VOCAB_NETWORK } from './vocab-network.ts';
import { VOCAB_AI_ML } from './vocab-ai-ml.ts';

/**
 * 八大分类展示元数据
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
  python: {
    label: 'Python 词',
    shortLabel: 'Python',
    badgeClass: 'badge-py',
    desc: '语法、内置函数、数据结构、异步、标准库与数据脚本高频词',
  },
  database: {
    label: '数据库词',
    shortLabel: '数据库',
    badgeClass: 'badge-db',
    desc: 'SQL、索引、事务、复制分片、ORM 与 Redis/NoSQL 高频词',
  },
  network: {
    label: '网络词',
    shortLabel: '网络',
    badgeClass: 'badge-net',
    desc: 'HTTP、DNS、TCP/IP、TLS、代理、CDN、鉴权与负载均衡高频词',
  },
  'ai-ml': {
    label: 'AI / 机器学习词',
    shortLabel: 'AI·ML',
    badgeClass: 'badge-ai',
    desc: '模型、训练、推理、Transformer、评估指标与 RAG 高频词',
  },
};

/** 八个分类的标准展示顺序 */
export const CATEGORY_ORDER: readonly VocabCategory[] = [
  'html-css',
  'javascript',
  'git-terminal',
  'errors',
  'python',
  'database',
  'network',
  'ai-ml',
];

/** 合并后的全量词库（2000+ 词） */
export const ALL_VOCAB: VocabItem[] = [
  ...VOCAB_HTML_CSS,
  ...VOCAB_JAVASCRIPT,
  ...VOCAB_GIT_TERMINAL,
  ...VOCAB_ERRORS,
  ...VOCAB_PYTHON,
  ...VOCAB_DATABASE,
  ...VOCAB_NETWORK,
  ...VOCAB_AI_ML,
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
  python: VOCAB_PYTHON.length,
  database: VOCAB_DATABASE.length,
  network: VOCAB_NETWORK.length,
  'ai-ml': VOCAB_AI_ML.length,
};
