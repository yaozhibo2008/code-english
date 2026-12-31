/**
 * 全局数据类型定义（v3）
 * 支持八大分类、听写模式、错词本（含错误次数与最近出错时间）、每日打卡与学习进度持久化
 */

/** 词条八大分类：HTML/CSS、JavaScript、Git/终端、报错信息、Python、数据库、网络、AI/机器学习 */
export type VocabCategory =
  | 'html-css'
  | 'javascript'
  | 'git-terminal'
  | 'errors'
  | 'python'
  | 'database'
  | 'network'
  | 'ai-ml';

/** 单个编程英语词条的数据结构 */
export interface VocabItem {
  /** 唯一标识，如 'hc-margin'、'js-function'、'gt-rebase'、'err-undefined' */
  id: string;
  /** 英文单词 */
  word: string;
  /** 国际音标，如 '/ˈmɑːrdʒɪn/' */
  phonetic: string;
  /** 编程语境下的简明中文意思 */
  meaning: string;
  /** 所属分类 */
  category: VocabCategory;
  /** 一句包含这个词的真实代码、终端命令或报错信息 */
  example: string;
  /** 例句的中文翻译与通俗解释 */
  exampleZh: string;
}

/** 紧凑词条元组：[英文, 音标, 中文意思, 真实代码例句, 例句中文翻译] */
export type RawVocabTuple = readonly [string, string, string, string, string];

/** 六大主要功能页面 */
export type TabKey = 'flashcards' | 'dictation' | 'quiz' | 'wrongbook' | 'checkin' | 'search';

/** 闪卡与听写模式的牌组筛选选项 */
export type DeckFilter = 'all' | VocabCategory | 'wrongbook' | 'daily';

/** 测验模式的题型选项 */
export type QuizMode = 'mixed' | 'word-to-zh' | 'code-to-zh';

/** 错词本中单个词的记录 */
export interface WrongRecord {
  /** 累计答错或标记「不认识」的次数 */
  count: number;
  /** 最近一次答错的 ISO 时间字符串 */
  lastWrongAt: string;
}

/** 存在 localStorage 里的每日推荐 10 词计划 */
export interface DailyPlan {
  /** 本地日期字符串，格式 YYYY-MM-DD */
  date: string;
  /** 今天推荐的 10 个词条 id */
  wordIds: string[];
  /** 今天已经学过/听写过的词条 id */
  studiedIds: string[];
}

/** 存在 localStorage 里的全部学习进度 */
export interface StudyState {
  /** 已标记「认识/已掌握」的词条 id 列表 */
  masteredIds: string[];
  /** 错词本映射表：key 为词条 id，value 为错误次数与最近出错时间 */
  wrongBook: Record<string, WrongRecord>;
  /** 已完成打卡的日期列表，格式 ['2026-12-30', '2026-12-31'] */
  checkinDates: string[];
  /** 当日推荐 10 词计划 */
  dailyPlan: DailyPlan | null;
  /** 累计测验轮数 */
  quizCount: number;
  /** 历史最高单轮测验得分（满分 10 分） */
  bestQuizScore: number;
  /** 累计听写完成题数 */
  dictationTotal: number;
  /** 累计听写拼对题数 */
  dictationCorrect: number;
}
