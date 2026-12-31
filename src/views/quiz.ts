import { ALL_VOCAB, CATEGORY_META, CATEGORY_ORDER, VOCAB_BY_ID } from '../data/index.ts';
import { getWrongWordIds, recordQuizResult, recordWrongWord } from '../store/storage.ts';
import type { QuizMode, StudyState, VocabCategory, VocabItem } from '../types.ts';
import { escapeHtml, highlightWordInCode, shuffle } from '../utils/html.ts';

type QuizScope = 'all' | VocabCategory | 'wrongbook';

interface QuizQuestion {
  target: VocabItem;
  kind: 'word-to-zh' | 'code-to-zh';
  options: VocabItem[];
}

interface QuizSession {
  mode: QuizMode;
  scope: QuizScope;
  questions: QuizQuestion[];
  currentIndex: number;
  score: number;
  answeredId: string | null;
  wrongItems: VocabItem[];
  finished: boolean;
}

const QUESTIONS_PER_ROUND = 10;

let session: QuizSession | null = null;

/** 供错词本直接开启「错词专项测验」 */
export function startWrongBookQuiz(studyState: StudyState): void {
  session = createQuizSession('mixed', 'wrongbook', studyState);
}

/** 生成新一轮测验题目 */
function createQuizSession(
  mode: QuizMode,
  scope: QuizScope,
  studyState: StudyState
): QuizSession {
  let pool: VocabItem[] = ALL_VOCAB;
  if (scope === 'wrongbook') {
    const wrongList = getWrongWordIds(studyState)
      .map((id) => VOCAB_BY_ID.get(id))
      .filter((v): v is VocabItem => Boolean(v));
    pool = wrongList.length >= 4 ? wrongList : ALL_VOCAB;
  } else if (scope !== 'all') {
    pool = ALL_VOCAB.filter((v) => v.category === scope);
  }

  const picked = shuffle(pool).slice(0, Math.min(QUESTIONS_PER_ROUND, pool.length));
  const questions: QuizQuestion[] = picked.map((target, idx) => {
    const kind: 'word-to-zh' | 'code-to-zh' =
      mode === 'mixed' ? (idx % 2 === 0 ? 'word-to-zh' : 'code-to-zh') : mode;

    const sameCat = ALL_VOCAB.filter((v) => v.id !== target.id && v.category === target.category);
    const distractors = shuffle(sameCat).slice(0, 3);
    const options = shuffle([target, ...distractors]);

    return { target, kind, options };
  });

  return {
    mode,
    scope,
    questions,
    currentIndex: 0,
    score: 0,
    answeredId: null,
    wrongItems: [],
    finished: false,
  };
}

/**
 * 渲染四选一测验视图（支持四大分类与错词本专项出题，错题自动进入错词本）
 */
export function renderQuizView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void,
  onJumpToWrongBook: () => void
): void {
  if (!session) {
    session = createQuizSession('mixed', 'all', studyState);
  }

  const wrongCount = getWrongWordIds(studyState).length;
  const modes: { key: QuizMode; label: string }[] = [
    { key: 'mixed', label: '混合出题' },
    { key: 'word-to-zh', label: '看英文选中文' },
    { key: 'code-to-zh', label: '看代码例子选词义' },
  ];

  const scopes: { key: QuizScope; label: string; disabled?: boolean }[] = [
    { key: 'all', label: '全部词库' },
    ...CATEGORY_ORDER.map((cat) => ({
      key: cat as QuizScope,
      label: CATEGORY_META[cat].shortLabel,
    })),
    {
      key: 'wrongbook',
      label: `错词本 (${wrongCount})`,
      disabled: wrongCount < 4,
    },
  ];

  if (session.finished) {
    const total = session.questions.length;
    const rate = total > 0 ? Math.round((session.score / total) * 100) : 0;
    const remark =
      rate === 100
        ? '全对满分！你对这些编程词已经非常熟练了！'
        : rate >= 80
          ? '表现优秀！错题已自动收进错词本。'
          : rate >= 60
            ? '及格过关！去错词本听写两遍就能牢记。'
            : '刚入门很正常，答错的词都已自动放进错词本啦！';

    container.innerHTML = `
      <section class="view-section">
        <div class="quiz-summary-card">
          <div class="summary-badge">本轮测验完成</div>
          <div class="summary-score">${session.score} <span>/ ${total}</span></div>
          <div class="summary-rate">正确率 ${rate}% · 历史最高 ${studyState.bestQuizScore} / 10</div>
          <p class="summary-remark">${remark}</p>

          <div class="summary-actions">
            <button type="button" class="btn-primary btn-lg" id="quiz-restart-btn">
              再来一轮新测验
            </button>
            ${
              session.wrongItems.length > 0
                ? '<button type="button" class="btn-secondary btn-lg" id="quiz-go-wrong-btn">打开错词本复习</button>'
                : ''
            }
          </div>

          ${
            session.wrongItems.length > 0
              ? `
              <div class="wrong-list">
                <h3 class="wrong-list-title">本轮错题（已自动加入错词本）</h3>
                ${session.wrongItems
                  .map(
                    (w) => `
                    <div class="wrong-item">
                      <div class="wrong-item-head">
                        <strong>${escapeHtml(w.word)}</strong>
                        <span class="fc-phonetic-inline">${escapeHtml(w.phonetic)}</span>
                      </div>
                      <div class="wrong-item-zh">${escapeHtml(w.meaning)}</div>
                    </div>
                  `
                  )
                  .join('')}
              </div>
            `
              : ''
          }
        </div>
      </section>
    `;

    container.querySelector('#quiz-restart-btn')?.addEventListener('click', () => {
      session = createQuizSession(session!.mode, session!.scope, studyState);
      renderQuizView(container, studyState, onStateChange, onJumpToWrongBook);
    });
    container.querySelector('#quiz-go-wrong-btn')?.addEventListener('click', onJumpToWrongBook);
    return;
  }

  const q = session.questions[session.currentIndex];
  const progressPct = Math.round(((session.currentIndex + 1) / session.questions.length) * 100);
  const optionLetters = ['A', 'B', 'C', 'D'];
  const isAnswered = session.answeredId !== null;
  const isCorrect = session.answeredId === q.target.id;

  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">✍️ 四选一测验</h2>
          <p class="section-desc">每轮 10 题，答错自动收进错词本，边测边查漏补缺</p>
        </div>
        <div class="score-pill">当前得分 <strong>${session.score}</strong> / ${session.questions.length}</div>
      </div>

      <div class="pill-row">
        ${modes
          .map(
            (m) => `
            <button
              type="button"
              class="pill ${session!.mode === m.key ? 'pill-active' : ''}"
              data-quiz-mode="${m.key}"
            >${m.label}</button>
          `
          )
          .join('')}
      </div>

      <div class="pill-row pill-row-subtle">
        ${scopes
          .map(
            (s) => `
            <button
              type="button"
              class="pill pill-sm ${session!.scope === s.key ? 'pill-active' : ''}"
              data-quiz-scope="${s.key}"
              ${s.disabled ? 'disabled title="错词本至少需要 4 个词"' : ''}
            >${s.label}</button>
          `
          )
          .join('')}
      </div>

      <div class="progress-bar-wrap">
        <div class="progress-meta">
          <span>第 <strong>${session.currentIndex + 1}</strong> 题 / 共 ${session.questions.length} 题</span>
          <span class="badge ${CATEGORY_META[q.target.category].badgeClass}">
            ${q.kind === 'word-to-zh' ? '看英文选中文' : '看代码选词义'}
          </span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width: ${progressPct}%"></div>
        </div>
      </div>

      <div class="quiz-question-card">
        ${
          q.kind === 'word-to-zh'
            ? `
            <div class="quiz-prompt-label">请选择下面这个编程单词的中文意思：</div>
            <div class="quiz-word">${escapeHtml(q.target.word)}</div>
            <div class="fc-phonetic">${escapeHtml(q.target.phonetic)}</div>
          `
            : `
            <div class="quiz-prompt-label">
              下面这句真实代码中，高亮词 <strong>${escapeHtml(q.target.word)}</strong> 的中文意思是什么？
            </div>
            <div class="code-box quiz-code-box">
              <pre class="code-pre"><code>${highlightWordInCode(q.target.example, q.target.word)}</code></pre>
            </div>
          `
        }
      </div>

      <div class="quiz-options">
        ${q.options
          .map((opt, idx) => {
            let stateClass = '';
            if (isAnswered) {
              if (opt.id === q.target.id) {
                stateClass = 'quiz-opt-correct';
              } else if (opt.id === session!.answeredId) {
                stateClass = 'quiz-opt-wrong';
              } else {
                stateClass = 'quiz-opt-muted';
              }
            }
            return `
              <button
                type="button"
                class="quiz-option-btn ${stateClass}"
                data-opt-id="${opt.id}"
                ${isAnswered ? 'disabled' : ''}
              >
                <span class="opt-letter">${optionLetters[idx]}</span>
                <span class="opt-text">${escapeHtml(opt.meaning)}</span>
              </button>
            `;
          })
          .join('')}
      </div>

      ${
        isAnswered
          ? `
          <div class="quiz-feedback ${isCorrect ? 'feedback-ok' : 'feedback-err'}">
            <div class="feedback-title">
              ${
                isCorrect
                  ? '✓ 回答正确！+1 分'
                  : `✕ 答错了，正确答案是：${escapeHtml(q.target.meaning)}（已自动加入错词本）`
              }
            </div>
            <div class="feedback-example">
              <code>${highlightWordInCode(q.target.example, q.target.word)}</code>
              <p>${escapeHtml(q.target.exampleZh)}</p>
            </div>
            <button type="button" class="btn-primary btn-lg btn-full" id="quiz-next-btn">
              ${session.currentIndex + 1 >= session.questions.length ? '查看本轮成绩 →' : '下一题 →'}
            </button>
          </div>
        `
          : ''
      }
    </section>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-quiz-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      session = createQuizSession(btn.dataset.quizMode as QuizMode, session!.scope, studyState);
      renderQuizView(container, studyState, onStateChange, onJumpToWrongBook);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-quiz-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      session = createQuizSession(session!.mode, btn.dataset.quizScope as QuizScope, studyState);
      renderQuizView(container, studyState, onStateChange, onJumpToWrongBook);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-opt-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!session || session.answeredId !== null) return;
      const chosenId = btn.dataset.optId!;
      session.answeredId = chosenId;
      if (chosenId === q.target.id) {
        session.score += 1;
      } else {
        session.wrongItems.push(q.target);
        recordWrongWord(studyState, q.target.id);
      }
      renderQuizView(container, studyState, onStateChange, onJumpToWrongBook);
    });
  });

  container.querySelector('#quiz-next-btn')?.addEventListener('click', () => {
    if (!session) return;
    if (session.currentIndex + 1 >= session.questions.length) {
      session.finished = true;
      recordQuizResult(
        studyState,
        session.score,
        session.wrongItems.map((w) => w.id)
      );
      onStateChange(`本轮测验完成，得分 ${session.score} / ${session.questions.length}`);
    } else {
      session.currentIndex += 1;
      session.answeredId = null;
      renderQuizView(container, studyState, onStateChange, onJumpToWrongBook);
    }
  });
}
