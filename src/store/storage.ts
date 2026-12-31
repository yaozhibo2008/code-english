import { ALL_VOCAB, CATEGORY_ORDER, VOCAB_BY_ID } from '../data/index.ts';
import type {
  DailyActivity,
  DailyPlan,
  ExamHistoryItem,
  ReadingProgressItem,
  SpeakingStats,
  SrsCard,
  SrsRating,
  StudyBackupFile,
  StudyState,
  VocabCategory,
  WrongRecord,
} from '../types.ts';
import { shuffle } from '../utils/html.ts';

/** v3 本地存储键名（同时兼容平滑迁移 v1 / v2 旧数据） */
const STORAGE_KEY_V3 = 'code_english_study_v3';
const STORAGE_KEY_V2 = 'code_english_study_v2';
const STORAGE_KEY_V1 = 'code_english_study_v1';

/** 艾宾浩斯 / SM-2 风格间隔：1天 → 2天 → 4天 → 7天 → 15天 → 30天 → 60天 */
export const SRS_INTERVALS_DAYS = [1, 2, 4, 7, 15, 30, 60] as const;

/** 每天推荐的新词数量 */
export const DAILY_WORD_COUNT = 10;

/**
 * 获取本地时区的日期字符串，格式：YYYY-MM-DD
 * 避免使用 toISOString() 造成凌晨跨天偏差
 */
export function getLocalDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 创建一份空白的默认学习状态 */
function createDefaultState(): StudyState {
  return {
    masteredIds: [],
    wrongBook: {},
    checkinDates: [],
    dailyPlan: null,
    quizCount: 0,
    bestQuizScore: 0,
    dictationTotal: 0,
    dictationCorrect: 0,
    srsCards: {},
    examHistory: [],
    listeningTotal: 0,
    listeningCorrect: 0,
    readingProgress: {},
    activityLog: {},
    speakingStats: { attempts: 0, totalScore: 0, bestScore: 0 },
  };
}

/** 读取或创建某一天的活动记录 */
export function ensureDailyActivity(state: StudyState, date = getLocalDateStr()): DailyActivity {
  if (!state.activityLog[date]) {
    state.activityLog[date] = { studied: 0, reviewed: 0, reading: 0, speaking: 0, correct: 0, attempts: 0 };
  }
  return state.activityLog[date];
}

/** 记录一次学习动作，供周报统计 */
export function logStudyActivity(
  state: StudyState,
  kind: 'studied' | 'reviewed' | 'reading' | 'speaking',
  correct?: boolean
): void {
  const day = ensureDailyActivity(state);
  day[kind] += 1;
  if (typeof correct === 'boolean') {
    day.attempts += 1;
    if (correct) day.correct += 1;
  }
}

/** 创建一张默认的 SRS 卡片，默认立刻到期，方便马上复习 */
export function createDefaultSrsCard(now: Date = new Date()): SrsCard {
  return {
    stage: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    nextReviewAt: now.toISOString(),
    lastReviewedAt: null,
  };
}

/** 把任意对象清洗成合法的 SRS 卡片 */
function normalizeSrsCard(raw: unknown): SrsCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const card = raw as Partial<SrsCard>;
  return {
    stage: typeof card.stage === 'number' ? Math.max(0, Math.min(6, Math.floor(card.stage))) : 0,
    ease: typeof card.ease === 'number' ? Math.max(1.3, Math.min(3.2, card.ease)) : 2.5,
    reps: typeof card.reps === 'number' ? Math.max(0, Math.floor(card.reps)) : 0,
    lapses: typeof card.lapses === 'number' ? Math.max(0, Math.floor(card.lapses)) : 0,
    nextReviewAt: typeof card.nextReviewAt === 'string' ? card.nextReviewAt : new Date().toISOString(),
    lastReviewedAt: typeof card.lastReviewedAt === 'string' ? card.lastReviewedAt : null,
  };
}

/** 粗校验一条考试历史，避免导入脏数据把页面弄崩 */
function isExamHistoryItem(raw: unknown): raw is ExamHistoryItem {
  if (!raw || typeof raw !== 'object') return false;
  const item = raw as Partial<ExamHistoryItem>;
  return (
    typeof item.id === 'string' &&
    typeof item.finishedAt === 'string' &&
    typeof item.score === 'number' &&
    typeof item.accuracy === 'number' &&
    typeof item.elapsedSec === 'number' &&
    (item.grade === 'S' || item.grade === 'A' || item.grade === 'B' || item.grade === 'C' || item.grade === 'D') &&
    Array.isArray(item.questions)
  );
}

/** 清理已不存在的孤儿词条 id */
function filterValidIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const id of ids) {
    if (typeof id === 'string' && VOCAB_BY_ID.has(id) && !seen.has(id)) {
      seen.add(id);
      valid.push(id);
    }
  }
  return valid;
}

/**
 * 从 localStorage 读取学习进度
 * 如果发现 v1 老数据，自动将 reviewIds 迁移到 v2 错词本 wrongBook，不丢任何记录
 */
export function loadStudyState(): StudyState {
  let state = createDefaultState();
  try {
    const rawV3 = window.localStorage.getItem(STORAGE_KEY_V3);
    const rawV2 = !rawV3 ? window.localStorage.getItem(STORAGE_KEY_V2) : null;
    const rawV1 = !rawV3 && !rawV2 ? window.localStorage.getItem(STORAGE_KEY_V1) : null;
    const raw = rawV3 || rawV2 || rawV1;

    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudyState> & { reviewIds?: string[] };
      const wrongBook: Record<string, WrongRecord> = {};

      // 优先读取 v2 wrongBook
      if (parsed.wrongBook && typeof parsed.wrongBook === 'object') {
        for (const [id, rec] of Object.entries(parsed.wrongBook)) {
          if (VOCAB_BY_ID.has(id) && rec && typeof rec.count === 'number') {
            wrongBook[id] = {
              count: Math.max(1, rec.count),
              lastWrongAt: typeof rec.lastWrongAt === 'string' ? rec.lastWrongAt : new Date().toISOString(),
            };
          }
        }
      }

      // 兼容迁移 v1 的 reviewIds
      if (Array.isArray(parsed.reviewIds)) {
        const nowIso = new Date().toISOString();
        for (const id of parsed.reviewIds) {
          if (typeof id === 'string' && VOCAB_BY_ID.has(id) && !wrongBook[id]) {
            wrongBook[id] = { count: 1, lastWrongAt: nowIso };
          }
        }
      }

      const srsCards: Record<string, SrsCard> = {};
      if (parsed.srsCards && typeof parsed.srsCards === 'object') {
        for (const [id, rawCard] of Object.entries(parsed.srsCards)) {
          const card = normalizeSrsCard(rawCard);
          if (card && VOCAB_BY_ID.has(id)) srsCards[id] = card;
        }
      }

      // v2 错词自动补进 SRS，避免升级后复习队列是空的
      for (const id of Object.keys(wrongBook)) {
        if (!srsCards[id]) srsCards[id] = createDefaultSrsCard();
      }

      state = {
        masteredIds: filterValidIds(parsed.masteredIds),
        wrongBook,
        checkinDates: Array.isArray(parsed.checkinDates)
          ? Array.from(new Set(parsed.checkinDates.filter((d): d is string => typeof d === 'string'))).sort()
          : [],
        dailyPlan:
          parsed.dailyPlan &&
          typeof parsed.dailyPlan === 'object' &&
          typeof parsed.dailyPlan.date === 'string'
            ? {
                date: parsed.dailyPlan.date,
                wordIds: filterValidIds(parsed.dailyPlan.wordIds),
                studiedIds: filterValidIds(parsed.dailyPlan.studiedIds),
              }
            : null,
        quizCount: typeof parsed.quizCount === 'number' ? parsed.quizCount : 0,
        bestQuizScore: typeof parsed.bestQuizScore === 'number' ? parsed.bestQuizScore : 0,
        dictationTotal: typeof parsed.dictationTotal === 'number' ? parsed.dictationTotal : 0,
        dictationCorrect: typeof parsed.dictationCorrect === 'number' ? parsed.dictationCorrect : 0,
        srsCards,
        examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory.filter(isExamHistoryItem) : [],
        listeningTotal: typeof parsed.listeningTotal === 'number' ? parsed.listeningTotal : 0,
        listeningCorrect: typeof parsed.listeningCorrect === 'number' ? parsed.listeningCorrect : 0,
        readingProgress:
          parsed.readingProgress && typeof parsed.readingProgress === 'object' ? parsed.readingProgress : {},
        activityLog: parsed.activityLog && typeof parsed.activityLog === 'object' ? parsed.activityLog : {},
        speakingStats:
          parsed.speakingStats && typeof parsed.speakingStats === 'object'
            ? {
                attempts: typeof parsed.speakingStats.attempts === 'number' ? parsed.speakingStats.attempts : 0,
                totalScore: typeof parsed.speakingStats.totalScore === 'number' ? parsed.speakingStats.totalScore : 0,
                bestScore: typeof parsed.speakingStats.bestScore === 'number' ? parsed.speakingStats.bestScore : 0,
              }
            : { attempts: 0, totalScore: 0, bestScore: 0 },
      };
    }
  } catch {
    state = createDefaultState();
  }

  ensureTodayDailyPlan(state);
  saveStudyState(state);
  return state;
}

/** 将最新学习进度持久化到 localStorage */
export function saveStudyState(state: StudyState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_V3, JSON.stringify(state));
  } catch {
    // 忽略无痕模式或存储空间满时的异常
  }
}

/** 获取错词本中所有词条 id（按最近出错时间倒序排列） */
export function getWrongWordIds(state: StudyState): string[] {
  return Object.entries(state.wrongBook)
    .filter(([id]) => VOCAB_BY_ID.has(id))
    .sort((a, b) => b[1].lastWrongAt.localeCompare(a[1].lastWrongAt))
    .map(([id]) => id);
}

/** 判断某词是否在错词本中 */
export function isInWrongBook(state: StudyState, wordId: string): boolean {
  return Boolean(state.wrongBook[wordId]);
}

/**
 * 确保今日推荐 10 词计划存在且为今天日期
 * 优先从未掌握的词中按八大分类均衡抽取（每类至少 1 词，再补足到 10 词）
 */
export function ensureTodayDailyPlan(state: StudyState): DailyPlan {
  const today = getLocalDateStr();
  if (state.dailyPlan && state.dailyPlan.date === today && state.dailyPlan.wordIds.length === DAILY_WORD_COUNT) {
    return state.dailyPlan;
  }

  const masteredSet = new Set(state.masteredIds);
  const unmastered = ALL_VOCAB.filter((item) => !masteredSet.has(item.id));
  const pool = unmastered.length >= DAILY_WORD_COUNT ? unmastered : ALL_VOCAB;

  const picked: string[] = [];
  const take = (cat: typeof ALL_VOCAB[number]['category'], n: number) => {
    const candidates = shuffle(pool.filter((v) => v.category === cat));
    for (const item of candidates.slice(0, n)) {
      if (!picked.includes(item.id)) picked.push(item.id);
    }
  };

  // 八大分类各抽 1 词，再从 html-css / javascript 各补 1 词，凑满 10 词
  take('html-css', 2);
  take('javascript', 2);
  take('git-terminal', 1);
  take('errors', 1);
  take('python', 1);
  take('database', 1);
  take('network', 1);
  take('ai-ml', 1);

  if (picked.length < DAILY_WORD_COUNT) {
    for (const item of shuffle(pool)) {
      if (picked.length >= DAILY_WORD_COUNT) break;
      if (!picked.includes(item.id)) picked.push(item.id);
    }
  }

  state.dailyPlan = {
    date: today,
    wordIds: picked.slice(0, DAILY_WORD_COUNT),
    studiedIds: [],
  };
  return state.dailyPlan;
}

/** 标记某个词为「认识 / 已掌握」：加入已掌握并移出错词本 */
export function markWordMastered(state: StudyState, wordId: string): void {
  if (!state.masteredIds.includes(wordId)) {
    state.masteredIds.push(wordId);
  }
  delete state.wrongBook[wordId];
  markDailyStudiedIfIncluded(state, wordId);
  logStudyActivity(state, 'studied', true);
  // 标记掌握时同步推进 SRS，避免“会了却永远不复习”
  rateSrsCard(state, wordId, 'good', false);
  saveStudyState(state);
}

/** 记录答错或标记「不认识」：自动加入错词本并累加错误次数 */
export function recordWrongWord(state: StudyState, wordId: string): void {
  const prev = state.wrongBook[wordId];
  state.wrongBook[wordId] = {
    count: prev ? prev.count + 1 : 1,
    lastWrongAt: new Date().toISOString(),
  };
  state.masteredIds = state.masteredIds.filter((id) => id !== wordId);
  markDailyStudiedIfIncluded(state, wordId);
  logStudyActivity(state, 'studied', false);
  recordSrsLapse(state, wordId, false);
  saveStudyState(state);
}

/** 兼容别名：在闪卡中标记「不认识」 */
export function markWordUnknown(state: StudyState, wordId: string): void {
  recordWrongWord(state, wordId);
}

/** 从错词本移出（不强制标为已掌握） */
export function removeFromWrongBook(state: StudyState, wordId: string): void {
  delete state.wrongBook[wordId];
  saveStudyState(state);
}

/** 在查词页快速切换「已掌握」 */
export function toggleWordMastered(state: StudyState, wordId: string): boolean {
  if (state.masteredIds.includes(wordId)) {
    state.masteredIds = state.masteredIds.filter((id) => id !== wordId);
    saveStudyState(state);
    return false;
  }
  markWordMastered(state, wordId);
  return true;
}

/** 在查词页快速切换「错词本」 */
export function toggleWordInWrongBook(state: StudyState, wordId: string): boolean {
  if (state.wrongBook[wordId]) {
    delete state.wrongBook[wordId];
    saveStudyState(state);
    return false;
  }
  recordWrongWord(state, wordId);
  return true;
}

/** 记录今日 10 词学习进度 */
export function markDailyStudiedIfIncluded(state: StudyState, wordId: string): void {
  const plan = ensureTodayDailyPlan(state);
  if (plan.wordIds.includes(wordId) && !plan.studiedIds.includes(wordId)) {
    plan.studiedIds.push(wordId);
  }
}

/** 记录一次听写结果 */
export function recordDictationAttempt(state: StudyState, wordId: string, correct: boolean): void {
  state.dictationTotal += 1;
  if (correct) {
    state.dictationCorrect += 1;
    markDailyStudiedIfIncluded(state, wordId);
    logStudyActivity(state, 'studied', true);
    saveStudyState(state);
  } else {
    recordWrongWord(state, wordId);
  }
}

/** 记录一轮四选一测验成绩，并将错题自动写入错词本 */
export function recordQuizResult(state: StudyState, score: number, wrongIds: string[]): void {
  state.quizCount += 1;
  if (score > state.bestQuizScore) {
    state.bestQuizScore = score;
  }
  for (const id of wrongIds) {
    if (!state.wrongBook[id]) {
      recordWrongWord(state, id);
    }
  }
  logStudyActivity(state, 'studied', wrongIds.length === 0);
  saveStudyState(state);
}

/** 完成今日打卡，返回是否为今天首次打卡 */
export function completeTodayCheckin(state: StudyState): boolean {
  const today = getLocalDateStr();
  if (state.checkinDates.includes(today)) {
    return false;
  }
  state.checkinDates.push(today);
  state.checkinDates.sort();
  saveStudyState(state);
  return true;
}

/** 检查今天是否已打卡 */
export function isCheckedInToday(state: StudyState): boolean {
  return state.checkinDates.includes(getLocalDateStr());
}

/** 计算当前连续打卡天数 */
export function getStreakDays(checkinDates: readonly string[]): number {
  if (checkinDates.length === 0) return 0;
  const dateSet = new Set(checkinDates);
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  if (!dateSet.has(getLocalDateStr(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dateSet.has(getLocalDateStr(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (dateSet.has(getLocalDateStr(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** 确保某个词拥有 SRS 卡片 */
export function ensureSrsCard(state: StudyState, wordId: string): SrsCard {
  if (!state.srsCards[wordId]) {
    state.srsCards[wordId] = createDefaultSrsCard();
  }
  return state.srsCards[wordId];
}

/** 预览某个评分后的下次间隔文案，显示在评分按钮上 */
export function previewSrsInterval(card: SrsCard | undefined, rating: SrsRating): string {
  const current = card ?? createDefaultSrsCard();
  const next = computeNextSrs(current, rating, new Date());
  const ms = new Date(next.nextReviewAt).getTime() - Date.now();
  if (ms <= 15 * 60 * 1000) return '稍后';
  const days = Math.max(1, Math.round(ms / (24 * 60 * 60 * 1000)));
  return `${days} 天`;
}

/** 根据评分计算下一张卡片状态（不写入存储） */
function computeNextSrs(card: SrsCard, rating: SrsRating, now: Date): SrsCard {
  const next: SrsCard = { ...card, lastReviewedAt: now.toISOString() };
  if (rating === 'again') {
    next.lapses += 1;
    next.reps = 0;
    next.stage = 0;
    next.ease = Math.max(1.3, card.ease - 0.2);
    next.nextReviewAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
    return next;
  }

  next.reps = card.reps + 1;
  if (rating === 'hard') {
    next.ease = Math.max(1.3, card.ease - 0.15);
    next.stage = card.stage;
  } else if (rating === 'good') {
    next.stage = Math.min(6, card.stage + (card.reps === 0 ? 0 : 1));
  } else {
    next.ease = Math.min(3.2, card.ease + 0.15);
    next.stage = Math.min(6, card.stage + 2);
  }

  const baseDays = SRS_INTERVALS_DAYS[next.stage] ?? 1;
  const factor = rating === 'hard' ? 0.6 : rating === 'easy' ? 1.3 : 1;
  const days = Math.max(1, Math.round(baseDays * (next.ease / 2.5) * factor));
  next.nextReviewAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
  return next;
}

/** 对一张卡片评分，并可选立即持久化 */
export function rateSrsCard(state: StudyState, wordId: string, rating: SrsRating, persist = true): SrsCard {
  const card = ensureSrsCard(state, wordId);
  const next = computeNextSrs(card, rating, new Date());
  state.srsCards[wordId] = next;
  if (rating === 'again') {
    if (!state.wrongBook[wordId]) {
      state.wrongBook[wordId] = { count: 1, lastWrongAt: new Date().toISOString() };
    }
    state.masteredIds = state.masteredIds.filter((id) => id !== wordId);
  } else if (rating === 'good' || rating === 'easy') {
    if (!state.masteredIds.includes(wordId) && next.reps >= 2) {
      state.masteredIds.push(wordId);
    }
  }
  markDailyStudiedIfIncluded(state, wordId);
  if (persist) {
    logStudyActivity(state, 'reviewed', rating !== 'again');
    saveStudyState(state);
  }
  return next;
}

/** 答错或听力失败时记一次 SRS 遗忘 */
export function recordSrsLapse(state: StudyState, wordId: string, persist = true): void {
  rateSrsCard(state, wordId, 'again', persist);
}

/** 今日到期（含已过期）的复习词 id */
export function getDueSrsIds(state: StudyState, now: Date = new Date()): string[] {
  const nowMs = now.getTime();
  return Object.entries(state.srsCards)
    .filter(([id, card]) => VOCAB_BY_ID.has(id) && new Date(card.nextReviewAt).getTime() <= nowMs)
    .sort((a, b) => a[1].nextReviewAt.localeCompare(b[1].nextReviewAt))
    .map(([id]) => id);
}

/** 未来几天的到期数量统计 */
export function getSrsUpcomingStats(state: StudyState, now: Date = new Date()): {
  dueNow: number;
  dueTomorrow: number;
  dueWeek: number;
  totalCards: number;
} {
  const startTomorrow = new Date(now);
  startTomorrow.setHours(24, 0, 0, 0);
  const endTomorrow = new Date(startTomorrow);
  endTomorrow.setDate(endTomorrow.getDate() + 1);
  const endWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  let dueNow = 0;
  let dueTomorrow = 0;
  let dueWeek = 0;
  let totalCards = 0;
  for (const [id, card] of Object.entries(state.srsCards)) {
    if (!VOCAB_BY_ID.has(id)) continue;
    totalCards += 1;
    const t = new Date(card.nextReviewAt).getTime();
    if (t <= now.getTime()) dueNow += 1;
    else if (t >= startTomorrow.getTime() && t < endTomorrow.getTime()) dueTomorrow += 1;
    if (t > now.getTime() && t <= endWeek.getTime()) dueWeek += 1;
  }
  return { dueNow, dueTomorrow, dueWeek, totalCards };
}

/** 把一批新词加入今日复习（用于从错词本或每日计划导入） */
export function enqueueSrsWords(state: StudyState, wordIds: string[]): number {
  let added = 0;
  for (const id of wordIds) {
    if (!VOCAB_BY_ID.has(id)) continue;
    if (!state.srsCards[id]) {
      state.srsCards[id] = createDefaultSrsCard();
      added += 1;
    }
  }
  if (added > 0) saveStudyState(state);
  return added;
}

/** 记录一次听力理解结果 */
export function recordListeningAttempt(state: StudyState, wordId: string, correct: boolean): void {
  state.listeningTotal += 1;
  if (correct) {
    state.listeningCorrect += 1;
    rateSrsCard(state, wordId, 'good', false);
    logStudyActivity(state, 'studied', true);
    saveStudyState(state);
  } else {
    recordWrongWord(state, wordId);
  }
}

/** 根据分数计算等级徽章 */
export function gradeFromScore(score: number): ExamHistoryItem['grade'] {
  if (score >= 95) return 'S';
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}

/** 保存一次模拟考试结果，并把错题写入错词本 */
export function saveExamResult(state: StudyState, item: ExamHistoryItem): void {
  state.examHistory = [item, ...state.examHistory].slice(0, 30);
  for (const q of item.questions) {
    if (!q.correct) recordWrongWord(state, q.wordId);
  }
  logStudyActivity(state, 'studied', item.score >= 60);
  saveStudyState(state);
}

/** 生成可下载的备份对象 */
export function buildBackupFile(state: StudyState): StudyBackupFile {
  return {
    app: 'code-english',
    version: 4,
    exportedAt: new Date().toISOString(),
    state,
  };
}

export interface BackupPreview {
  mastered: number;
  wrong: number;
  checkins: number;
  srs: number;
  exams: number;
  exportedAt: string;
}

/** 严格校验导入 JSON，成功则返回预览统计 */
export function parseBackupJson(raw: string): { ok: true; data: StudyBackupFile; preview: BackupPreview } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<StudyBackupFile> & Partial<StudyState>;
    const stateLike = parsed.state && typeof parsed.state === 'object' ? parsed.state : parsed;
    if (parsed.app && parsed.app !== 'code-english') {
      return { ok: false, error: '这不是编程英语小站的备份文件。' };
    }
    if (!stateLike || typeof stateLike !== 'object') {
      return { ok: false, error: '备份文件缺少学习进度数据。' };
    }
    if (!Array.isArray(stateLike.masteredIds) || typeof stateLike.wrongBook !== 'object' || !stateLike.wrongBook) {
      return { ok: false, error: '备份文件字段不完整，无法导入。' };
    }
    const data: StudyBackupFile = {
      app: 'code-english',
      version: 4,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      state: {
        ...createDefaultState(),
        masteredIds: filterValidIds(stateLike.masteredIds),
        wrongBook: {},
        checkinDates: Array.isArray(stateLike.checkinDates)
          ? stateLike.checkinDates.filter((d): d is string => typeof d === 'string')
          : [],
        dailyPlan: null,
        quizCount: typeof stateLike.quizCount === 'number' ? stateLike.quizCount : 0,
        bestQuizScore: typeof stateLike.bestQuizScore === 'number' ? stateLike.bestQuizScore : 0,
        dictationTotal: typeof stateLike.dictationTotal === 'number' ? stateLike.dictationTotal : 0,
        dictationCorrect: typeof stateLike.dictationCorrect === 'number' ? stateLike.dictationCorrect : 0,
        srsCards: {},
        examHistory: Array.isArray(stateLike.examHistory) ? stateLike.examHistory.filter(isExamHistoryItem) : [],
        listeningTotal: typeof stateLike.listeningTotal === 'number' ? stateLike.listeningTotal : 0,
        listeningCorrect: typeof stateLike.listeningCorrect === 'number' ? stateLike.listeningCorrect : 0,
        readingProgress:
          stateLike.readingProgress && typeof stateLike.readingProgress === 'object'
            ? (stateLike.readingProgress as Record<string, ReadingProgressItem>)
            : {},
        activityLog:
          stateLike.activityLog && typeof stateLike.activityLog === 'object'
            ? (stateLike.activityLog as Record<string, DailyActivity>)
            : {},
        speakingStats:
          stateLike.speakingStats && typeof stateLike.speakingStats === 'object'
            ? (stateLike.speakingStats as SpeakingStats)
            : { attempts: 0, totalScore: 0, bestScore: 0 },
      },
    };
    for (const [id, rec] of Object.entries(stateLike.wrongBook as Record<string, WrongRecord>)) {
      if (VOCAB_BY_ID.has(id) && rec && typeof rec.count === 'number') {
        data.state.wrongBook[id] = {
          count: Math.max(1, rec.count),
          lastWrongAt: typeof rec.lastWrongAt === 'string' ? rec.lastWrongAt : new Date().toISOString(),
        };
      }
    }
    if (stateLike.srsCards && typeof stateLike.srsCards === 'object') {
      for (const [id, rawCard] of Object.entries(stateLike.srsCards)) {
        const card = normalizeSrsCard(rawCard);
        if (card && VOCAB_BY_ID.has(id)) data.state.srsCards[id] = card;
      }
    }
    return {
      ok: true,
      data,
      preview: {
        mastered: data.state.masteredIds.length,
        wrong: Object.keys(data.state.wrongBook).length,
        checkins: data.state.checkinDates.length,
        srs: Object.keys(data.state.srsCards).length,
        exams: data.state.examHistory.length,
        exportedAt: data.exportedAt,
      },
    };
  } catch {
    return { ok: false, error: 'JSON 解析失败，请确认文件内容完整。' };
  }
}

/** 用备份覆盖当前进度 */
export function restoreBackup(state: StudyState, backup: StudyBackupFile): void {
  const next = backup.state;
  state.masteredIds = [...next.masteredIds];
  state.wrongBook = { ...next.wrongBook };
  state.checkinDates = [...next.checkinDates];
  state.dailyPlan = next.dailyPlan;
  state.quizCount = next.quizCount;
  state.bestQuizScore = next.bestQuizScore;
  state.dictationTotal = next.dictationTotal;
  state.dictationCorrect = next.dictationCorrect;
  state.srsCards = { ...next.srsCards };
  state.examHistory = [...next.examHistory];
  state.listeningTotal = next.listeningTotal;
  state.listeningCorrect = next.listeningCorrect;
  state.readingProgress = { ...(next.readingProgress ?? {}) };
  state.activityLog = { ...(next.activityLog ?? {}) };
  state.speakingStats = next.speakingStats ?? { attempts: 0, totalScore: 0, bestScore: 0 };
  ensureTodayDailyPlan(state);
  saveStudyState(state);
}

/** 把备份合并进当前进度（取并集，错词次数取较大值） */
export function mergeBackup(state: StudyState, backup: StudyBackupFile): void {
  const incoming = backup.state;
  state.masteredIds = Array.from(new Set([...state.masteredIds, ...incoming.masteredIds]));
  for (const [id, rec] of Object.entries(incoming.wrongBook)) {
    const prev = state.wrongBook[id];
    state.wrongBook[id] = prev
      ? {
          count: Math.max(prev.count, rec.count),
          lastWrongAt: prev.lastWrongAt > rec.lastWrongAt ? prev.lastWrongAt : rec.lastWrongAt,
        }
      : rec;
  }
  state.checkinDates = Array.from(new Set([...state.checkinDates, ...incoming.checkinDates])).sort();
  state.quizCount = Math.max(state.quizCount, incoming.quizCount);
  state.bestQuizScore = Math.max(state.bestQuizScore, incoming.bestQuizScore);
  state.dictationTotal = Math.max(state.dictationTotal, incoming.dictationTotal);
  state.dictationCorrect = Math.max(state.dictationCorrect, incoming.dictationCorrect);
  state.listeningTotal = Math.max(state.listeningTotal, incoming.listeningTotal);
  state.listeningCorrect = Math.max(state.listeningCorrect, incoming.listeningCorrect);
  state.readingProgress = { ...(incoming.readingProgress ?? {}), ...state.readingProgress };
  state.activityLog = { ...(incoming.activityLog ?? {}), ...state.activityLog };
  state.speakingStats = {
    attempts: Math.max(state.speakingStats?.attempts ?? 0, incoming.speakingStats?.attempts ?? 0),
    totalScore: Math.max(state.speakingStats?.totalScore ?? 0, incoming.speakingStats?.totalScore ?? 0),
    bestScore: Math.max(state.speakingStats?.bestScore ?? 0, incoming.speakingStats?.bestScore ?? 0),
  };
  for (const [id, card] of Object.entries(incoming.srsCards)) {
    const prev = state.srsCards[id];
    if (!prev || card.reps > prev.reps || card.nextReviewAt < prev.nextReviewAt) {
      state.srsCards[id] = card;
    }
  }
  const seen = new Set(state.examHistory.map((e) => e.id));
  for (const exam of incoming.examHistory) {
    if (!seen.has(exam.id)) state.examHistory.push(exam);
  }
  state.examHistory = state.examHistory
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .slice(0, 30);
  ensureTodayDailyPlan(state);
  saveStudyState(state);
}

/** 按分类统计一组答题结果，供成绩报告使用 */
export function summarizeCategoryAccuracy(
  questions: { wordId: string; correct: boolean }[]
): Record<string, { correct: number; total: number }> {
  const result: Record<string, { correct: number; total: number }> = {};
  for (const cat of CATEGORY_ORDER) {
    result[cat] = { correct: 0, total: 0 };
  }
  for (const q of questions) {
    const item = VOCAB_BY_ID.get(q.wordId);
    if (!item) continue;
    const bucket = result[item.category] ?? { correct: 0, total: 0 };
    bucket.total += 1;
    if (q.correct) bucket.correct += 1;
    result[item.category] = bucket;
  }
  return result;
}

/** 仅用于类型收窄的分类判断 */
export function isVocabCategory(value: string): value is VocabCategory {
  return (CATEGORY_ORDER as readonly string[]).includes(value);
}

/** 保存一次口语跟读成绩；低于 70 分的单词自动进入错词本 */
export function recordSpeakingAttempt(state: StudyState, wordId: string, score: number): void {
  if (!state.speakingStats) state.speakingStats = { attempts: 0, totalScore: 0, bestScore: 0 };
  state.speakingStats.attempts += 1;
  state.speakingStats.totalScore += score;
  state.speakingStats.bestScore = Math.max(state.speakingStats.bestScore, score);
  logStudyActivity(state, 'speaking', score >= 70);
  if (score < 70) {
    recordWrongWord(state, wordId);
    return;
  }
  saveStudyState(state);
}

/** 保存一篇阅读理解成绩，并记入当日活动 */
export function recordReadingResult(state: StudyState, passageId: string, score: number, total: number): void {
  state.readingProgress[passageId] = {
    completedAt: new Date().toISOString(),
    score,
    total,
  };
  logStudyActivity(state, 'reading', score === total);
  saveStudyState(state);
}
