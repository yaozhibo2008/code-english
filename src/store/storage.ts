import { ALL_VOCAB, VOCAB_BY_ID } from '../data/index.ts';
import type { DailyPlan, StudyState, WrongRecord } from '../types.ts';
import { shuffle } from '../utils/html.ts';

/** v2 本地存储键名（同时兼容平滑迁移 v1 旧数据） */
const STORAGE_KEY_V2 = 'code_english_study_v2';
const STORAGE_KEY_V1 = 'code_english_study_v1';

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
  };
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
    const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2);
    const rawV1 = !rawV2 ? window.localStorage.getItem(STORAGE_KEY_V1) : null;
    const raw = rawV2 || rawV1;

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
    window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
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
