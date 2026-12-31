import { ALL_VOCAB, CATEGORY_META, CATEGORY_ORDER, VOCAB_BY_ID, VOCAB_COUNTS } from '../data/index.ts';
import { gradeFromScore, saveExamResult, summarizeCategoryAccuracy } from '../store/storage.ts';
import type { ExamHistoryItem, StudyState, VocabCategory, VocabItem } from '../types.ts';
import { escapeHtml, highlightWordInCode, shuffle } from '../utils/html.ts';

type ExamScope = 'all' | VocabCategory;

interface ExamQuestion {
  target: VocabItem;
  options: VocabItem[];
  chosenId: string | null;
}

interface ExamSession {
  scope: ExamScope;
  questions: ExamQuestion[];
  index: number;
  startedAt: number;
  paused: boolean;
  pausedAccumMs: number;
  pauseStartedAt: number | null;
  submitted: boolean;
  durationSec: number;
}

const EXAM_SIZE = 50;
const EXAM_DURATION_SEC = 20 * 60;

let session: ExamSession | null = null;
let examScope: ExamScope = 'all';
let timerId: number | null = null;

/** 停止倒计时，避免切页后仍在后台跑 */
function stopTimer(): void {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

/** 计算已用秒数（扣除暂停时间） */
function elapsedSec(s: ExamSession): number {
  const now = s.paused && s.pauseStartedAt ? s.pauseStartedAt : Date.now();
  return Math.max(0, Math.floor((now - s.startedAt - s.pausedAccumMs) / 1000));
}

/** 生成 50 道四选一题目 */
function createExam(scope: ExamScope): ExamSession {
  const pool = scope === 'all' ? ALL_VOCAB : ALL_VOCAB.filter((v) => v.category === scope);
  const source = pool.length >= EXAM_SIZE ? pool : ALL_VOCAB;
  const picked = shuffle(source).slice(0, EXAM_SIZE);
  return {
    scope,
    questions: picked.map((target) => ({
      target,
      options: shuffle([
        target,
        ...shuffle(ALL_VOCAB.filter((v) => v.id !== target.id && v.meaning !== target.meaning)).slice(0, 3),
      ]),
      chosenId: null,
    })),
    index: 0,
    startedAt: Date.now(),
    paused: false,
    pausedAccumMs: 0,
    pauseStartedAt: null,
    submitted: false,
    durationSec: EXAM_DURATION_SEC,
  };
}

/** 把秒数格式化成 mm:ss */
function formatClock(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** 交卷并生成成绩报告 */
function submitExam(studyState: StudyState): ExamHistoryItem | null {
  if (!session || session.submitted) return null;
  session.submitted = true;
  stopTimer();
  const questions = session.questions.map((q) => ({
    wordId: q.target.id,
    chosenId: q.chosenId,
    correct: q.chosenId === q.target.id,
  }));
  const correct = questions.filter((q) => q.correct).length;
  const score = Math.round((correct / questions.length) * 100);
  const item: ExamHistoryItem = {
    id: `exam-${Date.now()}`,
    finishedAt: new Date().toISOString(),
    scope: session.scope,
    score,
    accuracy: score,
    elapsedSec: elapsedSec(session),
    grade: gradeFromScore(score),
    categoryAccuracy: summarizeCategoryAccuracy(questions),
    questions,
  };
  saveExamResult(studyState, item);
  return item;
}

/**
 * 渲染 50 题限时模拟考试与成绩报告
 */
export function renderExamView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void
): void {
  stopTimer();

  if (!session) {
    container.innerHTML = `
      <section class="view-section">
        <div class="section-head">
          <div>
            <h2 class="section-title">📝 模拟考试</h2>
            <p class="section-desc">50 题限时 20 分钟。可暂停、提前交卷，交卷后生成完整成绩报告。</p>
          </div>
        </div>
        <div class="pill-row">
          <button type="button" class="pill ${examScope === 'all' ? 'active' : ''}" data-scope="all">混合 ${VOCAB_COUNTS.total}</button>
          ${CATEGORY_ORDER.map(
            (cat) => `
            <button type="button" class="pill ${examScope === cat ? 'active' : ''}" data-scope="${cat}">
              ${CATEGORY_META[cat].shortLabel}
            </button>
          `
          ).join('')}
        </div>
        <button type="button" class="btn btn-primary btn-full" id="btn-exam-start">开始 50 题考试</button>
        ${
          studyState.examHistory.length > 0
            ? `
          <div class="exam-history">
            <h3 class="exam-history-title">最近成绩</h3>
            ${studyState.examHistory
              .slice(0, 5)
              .map(
                (h) => `
              <div class="exam-history-row">
                <span class="grade-badge grade-${h.grade}">${h.grade}</span>
                <span>${h.score} 分 · ${h.accuracy}%</span>
                <span>${formatClock(h.elapsedSec)}</span>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }
      </section>
    `;
    container.querySelectorAll<HTMLButtonElement>('[data-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        examScope = btn.dataset.scope as ExamScope;
        renderExamView(container, studyState, onStateChange);
      });
    });
    container.querySelector('#btn-exam-start')?.addEventListener('click', () => {
      session = createExam(examScope);
      renderExamView(container, studyState, onStateChange);
    });
    return;
  }

  if (session.submitted) {
    const last = studyState.examHistory[0];
    if (!last) {
      session = null;
      renderExamView(container, studyState, onStateChange);
      return;
    }
    const wrongs = last.questions.filter((q) => !q.correct);
    container.innerHTML = `
      <section class="view-section">
        <div class="exam-report">
          <div class="grade-badge grade-${last.grade} grade-lg">${last.grade}</div>
          <h2 class="section-title">成绩报告</h2>
          <div class="srs-stats-grid">
            <div class="srs-stat-card"><div class="srs-stat-num">${last.score}</div><div class="srs-stat-label">总分 0–100</div></div>
            <div class="srs-stat-card"><div class="srs-stat-num">${last.accuracy}%</div><div class="srs-stat-label">正确率</div></div>
            <div class="srs-stat-card"><div class="srs-stat-num">${formatClock(last.elapsedSec)}</div><div class="srs-stat-label">用时</div></div>
            <div class="srs-stat-card"><div class="srs-stat-num">${wrongs.length}</div><div class="srs-stat-label">错题数</div></div>
          </div>
          <h3 class="exam-history-title">八大分类正确率</h3>
          <div class="exam-cat-list">
            ${CATEGORY_ORDER.map((cat) => {
              const row = last.categoryAccuracy[cat] ?? { correct: 0, total: 0 };
              const pct = row.total > 0 ? Math.round((row.correct / row.total) * 100) : 0;
              return `
                <div class="exam-cat-row">
                  <span>${CATEGORY_META[cat].shortLabel}</span>
                  <span>${row.total === 0 ? '本卷未出题' : `${row.correct}/${row.total} · ${pct}%`}</span>
                </div>
              `;
            }).join('')}
          </div>
          <h3 class="exam-history-title">错题回顾</h3>
          ${
            wrongs.length === 0
              ? '<p class="section-desc">全部答对，非常棒！</p>'
              : wrongs
                  .map((q) => {
                    const item = VOCAB_BY_ID.get(q.wordId);
                    if (!item) return '';
                    return `
                      <article class="vocab-card">
                        <div class="vocab-card-top">
                          <strong>${escapeHtml(item.word)}</strong>
                          <span class="badge ${CATEGORY_META[item.category].badgeClass}">${CATEGORY_META[item.category].shortLabel}</span>
                        </div>
                        <p>${escapeHtml(item.meaning)}</p>
                        <pre class="code-pre"><code>${highlightWordInCode(item.example, item.word)}</code></pre>
                      </article>
                    `;
                  })
                  .join('')
          }
          <button type="button" class="btn btn-primary btn-full" id="btn-exam-reset">返回考试首页</button>
        </div>
      </section>
    `;
    container.querySelector('#btn-exam-reset')?.addEventListener('click', () => {
      session = null;
      renderExamView(container, studyState, onStateChange);
    });
    return;
  }

  const remain = Math.max(0, session.durationSec - elapsedSec(session));
  if (remain <= 0 && !session.paused) {
    submitExam(studyState);
    onStateChange('时间到，已自动交卷');
    renderExamView(container, studyState, onStateChange);
    return;
  }

  const q = session.questions[session.index];
  container.innerHTML = `
    <section class="view-section">
      <div class="exam-topbar">
        <strong class="${remain <= 60 ? 'exam-time-warn' : ''}">⏱ ${formatClock(remain)}</strong>
        <span>第 ${session.index + 1} / ${session.questions.length} 题</span>
      </div>
      <div class="exam-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-exam-pause">${session.paused ? '继续' : '暂停'}</button>
        <button type="button" class="btn btn-danger-soft btn-sm" id="btn-exam-submit">提前交卷</button>
      </div>
      <div class="exam-nav-grid">
        ${session.questions
          .map((item, i) => {
            const cls = [
              'exam-nav-btn',
              i === session!.index ? 'active' : '',
              item.chosenId ? 'answered' : '',
            ].join(' ');
            return `<button type="button" class="${cls}" data-jump="${i}">${i + 1}</button>`;
          })
          .join('')}
      </div>
      ${
        session.paused
          ? '<div class="empty-card"><h3>考试已暂停</h3><p>倒计时已停止，点击「继续」回到题目。</p></div>'
          : `
        <article class="listen-card">
          <div class="srs-card-top">
            <span class="badge ${CATEGORY_META[q.target.category].badgeClass}">${CATEGORY_META[q.target.category].shortLabel}</span>
          </div>
          <h3 class="srs-word">${escapeHtml(q.target.word)}</h3>
          <p class="srs-phonetic">${escapeHtml(q.target.phonetic)}</p>
        </article>
        <div class="quiz-options">
          ${q.options
            .map(
              (opt) => `
            <button type="button" class="quiz-option ${q.chosenId === opt.id ? 'chosen' : ''}" data-opt="${opt.id}">
              ${escapeHtml(opt.meaning)}
            </button>
          `
            )
            .join('')}
        </div>
      `
      }
    </section>
  `;

  if (!session.paused) {
    timerId = window.setInterval(() => {
      renderExamView(container, studyState, onStateChange);
    }, 1000);
  }

  container.querySelector('#btn-exam-pause')?.addEventListener('click', () => {
    if (!session) return;
    if (session.paused) {
      if (session.pauseStartedAt) session.pausedAccumMs += Date.now() - session.pauseStartedAt;
      session.paused = false;
      session.pauseStartedAt = null;
    } else {
      session.paused = true;
      session.pauseStartedAt = Date.now();
    }
    renderExamView(container, studyState, onStateChange);
  });

  container.querySelector('#btn-exam-submit')?.addEventListener('click', () => {
    submitExam(studyState);
    onStateChange('已交卷，错题已收入错词本');
    renderExamView(container, studyState, onStateChange);
  });

  container.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!session) return;
      session.index = Number(btn.dataset.jump);
      renderExamView(container, studyState, onStateChange);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!session || session.paused) return;
      session.questions[session.index].chosenId = btn.dataset.opt || null;
      if (session.index < session.questions.length - 1) session.index += 1;
      renderExamView(container, studyState, onStateChange);
    });
  });
}
