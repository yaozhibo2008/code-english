import { ALL_VOCAB, CATEGORY_META, CATEGORY_ORDER, VOCAB_COUNTS } from '../data/index.ts';
import { recordListeningAttempt } from '../store/storage.ts';
import type { StudyState, VocabCategory, VocabItem } from '../types.ts';
import { escapeHtml, highlightWordInCode, shuffle } from '../utils/html.ts';
import { buildListeningSentence } from '../utils/listening.ts';
import { isSpeechSupported, speakSentence } from '../utils/speech.ts';

type ListenScope = 'all' | VocabCategory;

interface ListenQuestion {
  target: VocabItem;
  sentence: string;
  options: VocabItem[];
}

interface ListenSession {
  scope: ListenScope;
  questions: ListenQuestion[];
  index: number;
  score: number;
  chosenId: string | null;
  showSentence: boolean;
  rate: number;
  finished: boolean;
}

const QUESTIONS_PER_ROUND = 10;
let session: ListenSession | null = null;
let listenScope: ListenScope = 'all';
let listenRate = 1.0;
let showSentencePref = false;

/** 生成一轮听力理解题目 */
function createSession(scope: ListenScope): ListenSession {
  const pool = scope === 'all' ? ALL_VOCAB : ALL_VOCAB.filter((v) => v.category === scope);
  const picked = shuffle(pool).slice(0, QUESTIONS_PER_ROUND);
  const questions = picked.map((target) => {
    const distractors = shuffle(ALL_VOCAB.filter((v) => v.id !== target.id && v.meaning !== target.meaning)).slice(0, 3);
    return {
      target,
      sentence: buildListeningSentence(target),
      options: shuffle([target, ...distractors]),
    };
  });
  return {
    scope,
    questions,
    index: 0,
    score: 0,
    chosenId: null,
    showSentence: showSentencePref,
    rate: listenRate,
    finished: false,
  };
}

/** 高亮句子中的目标词 */
function renderSentenceHtml(sentence: string, word: string): string {
  const safe = escapeHtml(sentence);
  const spoken = word.replace(/[-_]/g, ' ');
  const patterns = [word, spoken].filter((v, i, arr) => arr.indexOf(v) === i);
  let html = safe;
  for (const p of patterns) {
    const re = new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    html = html.replace(re, `<mark class="code-hl">${escapeHtml(p)}</mark>`);
  }
  return html;
}

/**
 * 渲染听力理解模式：听自然英语句子，再从 4 个中文意思中选出正确项
 */
export function renderListeningView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void
): void {
  if (!session) session = createSession(listenScope);
  const q = session.questions[session.index];
  const speechOk = isSpeechSupported();

  if (session.finished) {
    const total = session.questions.length;
    const rate = total > 0 ? Math.round((session.score / total) * 100) : 0;
    container.innerHTML = `
      <section class="view-section">
        <div class="empty-card">
          <div class="empty-icon">🎧</div>
          <h3>本轮听力结束</h3>
          <p>答对 ${session.score} / ${total} 题，正确率 ${rate}%。错题已收入错词本，并记为一次复习遗忘。</p>
          <button type="button" class="btn btn-primary" id="btn-listen-again">再来一轮</button>
        </div>
      </section>
    `;
    container.querySelector('#btn-listen-again')?.addEventListener('click', () => {
      session = createSession(listenScope);
      renderListeningView(container, studyState, onStateChange);
    });
    return;
  }

  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">👂 听力理解</h2>
          <p class="section-desc">先听自然英语句子，再选出正确的中文意思。可切换语速、重播，也可选择显示英文句子。</p>
        </div>
      </div>

      <div class="pill-row">
        <button type="button" class="pill ${listenScope === 'all' ? 'active' : ''}" data-scope="all">全部 ${VOCAB_COUNTS.total}</button>
        ${CATEGORY_ORDER.map(
          (cat) => `
          <button type="button" class="pill ${listenScope === cat ? 'active' : ''}" data-scope="${cat}">
            ${CATEGORY_META[cat].shortLabel}
          </button>
        `
        ).join('')}
      </div>

      <div class="listen-toolbar">
        <div class="pill-row">
          ${[0.75, 1.0, 1.2]
            .map(
              (rate) => `
            <button type="button" class="pill ${session!.rate === rate ? 'active' : ''}" data-rate="${rate}">
              ${rate.toFixed(2)}x
            </button>
          `
            )
            .join('')}
        </div>
        <label class="listen-toggle">
          <input type="checkbox" id="toggle-listen-sentence" ${session.showSentence ? 'checked' : ''} />
          显示英文句子
        </label>
      </div>

      <article class="listen-card">
        <div class="listen-card-top">
          <span>第 ${session.index + 1} / ${session.questions.length} 题</span>
          <span>得分 ${session.score}</span>
        </div>
        <div class="listen-play-row">
          <button type="button" class="btn btn-primary" id="btn-listen-play" ${speechOk ? '' : 'disabled'}>
            ▶ 播放句子
          </button>
          <button type="button" class="btn btn-secondary" id="btn-listen-replay" ${speechOk ? '' : 'disabled'}>
            🔁 重播
          </button>
        </div>
        ${
          speechOk
            ? ''
            : '<p class="listen-fallback">当前浏览器不支持语音朗读，已自动显示英文句子，仍可继续练习。</p>'
        }
        ${
          session.showSentence || !speechOk
            ? `<p class="listen-sentence">${renderSentenceHtml(q.sentence, q.target.word)}</p>`
            : '<p class="listen-hint">句子已隐藏，请先听再选。需要时打开「显示英文句子」。</p>'
        }
      </article>

      <div class="quiz-options">
        ${q.options
          .map((opt) => {
            let cls = 'quiz-option';
            if (session!.chosenId) {
              if (opt.id === q.target.id) cls += ' correct';
              else if (opt.id === session!.chosenId) cls += ' wrong';
            }
            return `
              <button type="button" class="${cls}" data-opt="${opt.id}" ${session!.chosenId ? 'disabled' : ''}>
                ${escapeHtml(opt.meaning)}
              </button>
            `;
          })
          .join('')}
      </div>

      ${
        session.chosenId
          ? `
        <div class="listen-feedback">
          <p class="listen-sentence">${renderSentenceHtml(q.sentence, q.target.word)}</p>
          <p><strong>${escapeHtml(q.target.word)}</strong> ${escapeHtml(q.target.phonetic)}</p>
          <pre class="code-pre"><code>${highlightWordInCode(q.target.example, q.target.word)}</code></pre>
          <p class="code-zh">${escapeHtml(q.target.exampleZh)}</p>
          <button type="button" class="btn btn-primary btn-full" id="btn-listen-next">
            ${session.index + 1 >= session.questions.length ? '查看本轮结果' : '下一题'}
          </button>
        </div>
      `
          : ''
      }
    </section>
  `;

  const play = () => {
    const ok = speakSentence(q.sentence, session!.rate);
    if (!ok) onStateChange('当前环境无法朗读，已显示英文句子');
  };

  container.querySelector('#btn-listen-play')?.addEventListener('click', play);
  container.querySelector('#btn-listen-replay')?.addEventListener('click', play);

  container.querySelectorAll<HTMLButtonElement>('[data-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      listenScope = btn.dataset.scope as ListenScope;
      session = createSession(listenScope);
      renderListeningView(container, studyState, onStateChange);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      listenRate = Number(btn.dataset.rate);
      if (session) session.rate = listenRate;
      renderListeningView(container, studyState, onStateChange);
    });
  });

  container.querySelector('#toggle-listen-sentence')?.addEventListener('change', (ev) => {
    const checked = (ev.target as HTMLInputElement).checked;
    showSentencePref = checked;
    if (session) session.showSentence = checked;
    renderListeningView(container, studyState, onStateChange);
  });

  container.querySelectorAll<HTMLButtonElement>('[data-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!session || session.chosenId) return;
      const chosenId = btn.dataset.opt || '';
      session.chosenId = chosenId;
      const correct = chosenId === q.target.id;
      if (correct) session.score += 1;
      recordListeningAttempt(studyState, q.target.id, correct);
      renderListeningView(container, studyState, onStateChange);
    });
  });

  container.querySelector('#btn-listen-next')?.addEventListener('click', () => {
    if (!session) return;
    if (session.index + 1 >= session.questions.length) {
      session.finished = true;
    } else {
      session.index += 1;
      session.chosenId = null;
    }
    renderListeningView(container, studyState, onStateChange);
    if (session && !session.finished && isSpeechSupported()) {
      speakSentence(session.questions[session.index].sentence, session.rate);
    }
  });

  if (!session.chosenId && speechOk) {
    // 进入题目后自动播放一次，减少手机上反复点击
    window.setTimeout(play, 180);
  }
}
