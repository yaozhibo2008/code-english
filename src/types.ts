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

/** 全部功能页面（含阅读、口语、周报等 v4 模块） */
export type TabKey =
  | 'flashcards'
  | 'srs'
  | 'listening'
  | 'reading'
  | 'speaking'
  | 'dictation'
  | 'quiz'
  | 'exam'
  | 'wrongbook'
  | 'checkin'
  | 'report'
  | 'search'
  | 'backup';

/** 单篇阅读的完成记录 */
export interface ReadingProgressItem {
  completedAt: string;
  score: number;
  total: number;
}

/** 某一天的学习活动计数，供周报图表使用 */
export interface DailyActivity {
  studied: number;
  reviewed: number;
  reading: number;
  speaking: number;
  correct: number;
  attempts: number;
}

/** 口语练习累计统计 */
export interface SpeakingStats {
  attempts: number;
  totalScore: number;
  bestScore: number;
}

/** SRS 评分：忘记 / 困难 / 良好 / 简单 */
export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

/** 单词语的间隔复习卡片（SM-2 / 艾宾浩斯风格） */
export interface SrsCard {
  /** 当前间隔阶段，对应 1/2/4/7/15/30/60 天 */
  stage: number;
  /** 难度系数，默认 2.5，范围约 1.3 ~ 3.0 */
  ease: number;
  /** 连续成功复习次数 */
  reps: number;
  /** 遗忘次数 */
  lapses: number;
  /** 下次到期复习的 ISO 时间 */
  nextReviewAt: string;
  /** 最近一次复习的 ISO 时间 */
  lastReviewedAt: string | null;
}

/** 模拟考试单题记录 */
export interface ExamQuestionRecord {
  wordId: string;
  chosenId: string | null;
  correct: boolean;
}

/** 一次模拟考试的历史成绩 */
export interface ExamHistoryItem {
  id: string;
  finishedAt: string;
  scope: 'all' | VocabCategory;
  score: number;
  accuracy: number;
  elapsedSec: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  categoryAccuracy: Record<string, { correct: number; total: number }>;
  questions: ExamQuestionRecord[];
}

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
  /** 间隔复习卡片：key 为词条 id */
  srsCards: Record<string, SrsCard>;
  /** 模拟考试历史（最近若干次） */
  examHistory: ExamHistoryItem[];
  /** 累计听力理解完成题数 */
  listeningTotal: number;
  /** 累计听力理解答对题数 */
  listeningCorrect: number;
  /** 阅读理解进度：key 为短文 id */
  readingProgress: Record<string, ReadingProgressItem>;
  /** 按日期记录的学习活动 */
  activityLog: Record<string, DailyActivity>;
  /** 口语跟读统计 */
  speakingStats: SpeakingStats;
}

/** 导出备份文件的结构 */
export interface StudyBackupFile {
  app: 'code-english';
  version: 3 | 4;
  exportedAt: string;
  state: StudyState;
}
