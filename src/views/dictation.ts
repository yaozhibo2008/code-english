import { ALL_VOCAB, CATEGORY_META, CATEGORY_ORDER, VOCAB_BY_ID, VOCAB_COUNTS } from '../data/index.ts';
import {
  ensureTodayDailyPlan,
  getWrongWordIds,
  markWordMastered,
  recordDictationAttempt,
} from '../store/storage.ts';
import type { DeckFilter, StudyState, VocabItem } from '../types.ts';
import { escapeHtml, highlightWordInCode, shuffle } from '../utils/html.ts';
import { isSpeechSupported, speakWord } from '../utils/speech.ts';

/** 听写模式的页面内部状态 */
interface DictationState {
  deck: DeckFilter;
  words: VocabItem[];
  index: number;
  /** 朗读语速：0.75 慢速 / 1.0 正常 */
  rate: 0.75 | 1.0;
  /** 是否显示音标提示 */
  showPhoneticHint: boolean;
  /** 是否显示中文意思提示 */
  showMeaningHint: boolean;
  /** 用户本轮已提交的拼写内容（null 表示尚未提交） */
  submittedInput: string | null;
  /** 本题是否拼对 */
  isCorrect: boolean;
  /** 本次会话统计 */
  sessionTotal: number;
  sessionCorrect: number;
}

const dState: DictationState = {
  deck: 'all',
  words: shuffle(ALL_VOCAB),
  index: 0,
  rate: 1.0,
  showPhoneticHint: false,
  showMeaningHint: true,
  submittedInput: null,
  isCorrect: false,
  sessionTotal: 0,
  sessionCorrect: 0,
};

/** 供错词本或每日打卡跳转，直接切入指定牌组开始听写 */
export function setDictationDeck(deck: DeckFilter, studyState: StudyState): void {
  dState.deck = deck;
  rebuildDictationDeck(studyState);
}

/** 根据所选牌组重建听写词单 */
function rebuildDictationDeck(studyState: StudyState): void {
  let list: VocabItem[] = [];
  if (dState.deck === 'all') {
    list = shuffle(ALL_VOCAB);
  } else if (dState.deck === 'wrongbook') {
    list = getWrongWordIds(studyState)
      .map((id) => VOCAB_BY_ID.get(id))
      .filter((v): v is VocabItem => Boolean(v));
  } else if (dState.deck === 'daily') {
    const plan = ensureTodayDailyPlan(studyState);
    list = plan.wordIds
      .map((id) => VOCAB_BY_ID.get(id))
      .filter((v): v is VocabItem => Boolean(v));
  } else {
    list = shuffle(ALL_VOCAB.filter((v) => v.category === dState.deck));
  }

  dState.words = list;
  dState.index = 0;
  dState.submittedInput = null;
  dState.isCorrect = false;
}

/**
 * 逐字母对比用户拼写与标准答案，用绿/红标出每个字母哪里拼错了，帮助快速纠偏
 */
function buildCharDiffHtml(userInput: string, target: string): string {
  const u = userInput.trim().toLowerCase();
  const t = target.trim().toLowerCase();
  const maxLen = Math.max(u.length, t.length);
  const chars: string[] = [];

  for (let i = 0; i < maxLen; i++) {
    const uc = u[i];
    const tc = t[i];
    if (uc === tc && uc !== undefined) {
      chars.push(`<span class="diff-ok">${escapeHtml(uc)}</span>`);
    } else if (uc !== undefined) {
      chars.push(`<span class="diff-bad">${escapeHtml(uc)}</span>`);
    } else {
      chars.push('<span class="diff-miss">_</span>');
    }
  }
  return chars.join('');
}

/**
 * 渲染听写模式视图（浏览器 speechSynthesis 朗读 + 拼写判对错 + 错题自动入错词本）
 */
export function renderDictationView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void
): void {
  if (dState.deck === 'wrongbook') {
    const currentWrongIds = getWrongWordIds(studyState);
    if (dState.words.length === 0 && currentWrongIds.length > 0) {
      rebuildDictationDeck(studyState);
    }
  }

  if (dState.index >= dState.words.length && dState.words.length > 0) {
    dState.index = 0;
  }

  const speechOk = isSpeechSupported();
  const dailyPlan = ensureTodayDailyPlan(studyState);
  const wrongCount = getWrongWordIds(studyState).length;
  const current = dState.words[dState.index];
  const answered = dState.submittedInput !== null;

  const deckOptions: { key: DeckFilter; label: string; count: number }[] = [
    { key: 'all', label: '全部词库', count: VOCAB_COUNTS.total },
    { key: 'daily', label: '今日10词', count: dailyPlan.wordIds.length },
    { key: 'wrongbook', label: '错词本', count: wrongCount },
    ...CATEGORY_ORDER.map((cat) => ({
      key: cat as DeckFilter,
      label: CATEGORY_META[cat].shortLabel,
      count: VOCAB_COUNTS[cat],
    })),
  ];

  const accuracy =
    dState.sessionTotal > 0 ? Math.round((dState.sessionCorrect / dState.sessionTotal) * 100) : 0;

  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">🎧 听写模式</h2>
          <p class="section-desc">听浏览器英语朗读并拼写单词，拼错自动收入错词本</p>
        </div>
        <div class="score-pill">
          本次 <strong>${dState.sessionCorrect}/${dState.sessionTotal}</strong>
          ${dState.sessionTotal > 0 ? `(${accuracy}%)` : ''}
        </div>
      </div>

      ${
        !speechOk
          ? `
          <div class="notice-banner">
            ⚠️ 当前浏览器环境不支持 <code>speechSynthesis</code> 语音朗读，你可以打开下方「显示中文释义 / 显示音标」继续看意拼写练习。
          </div>
        `
          : ''
      }

      <!-- 牌组筛选 -->
      <div class="pill-row" role="tablist" aria-label="选择听写词库">
        ${deckOptions
          .map(
            (opt) => `
            <button
              type="button"
              class="pill ${dState.deck === opt.key ? 'pill-active' : ''}"
              data-dict-deck="${opt.key}"
            >
              ${opt.label}
              <span class="pill-count">${opt.count}</span>
            </button>
          `
          )
          .join('')}
      </div>

      ${
        !current
          ? `
          <div class="empty-card">
            <div class="empty-icon">🎉</div>
            <h3>当前牌组暂无待听写单词</h3>
            <p>你的错词本已经清空啦！可以切换全部词库或分类继续听写训练。</p>
            <button type="button" class="btn-primary" id="dict-back-all-btn">切换到全部词库</button>
          </div>
        `
          : `
          <!-- 听写主卡片 -->
          <div class="dictation-card">
            <div class="card-top-row">
              <span class="badge ${CATEGORY_META[current.category].badgeClass}">
                ${CATEGORY_META[current.category].shortLabel}
              </span>
              <span class="progress-text">第 ${dState.index + 1} / ${dState.words.length} 词</span>
            </div>

            <!-- 朗读控制区 -->
            <div class="dictation-audio-area">
              <button
                type="button"
                class="btn-primary btn-play-big"
                id="dict-play-btn"
                ${!speechOk ? 'disabled' : ''}
              >
                <span class="play-icon">🔊</span>
                <span>点击朗读 / 重播发音</span>
              </button>

              <div class="dictation-controls-row">
                <div class="speed-toggle" role="group" aria-label="朗读语速">
                  <button
                    type="button"
                    class="pill pill-sm ${dState.rate === 0.75 ? 'pill-active' : ''}"
                    data-dict-rate="0.75"
                  >🐢 慢速 0.75x</button>
                  <button
                    type="button"
                    class="pill pill-sm ${dState.rate === 1.0 ? 'pill-active' : ''}"
                    data-dict-rate="1"
                  >⚡ 正常 1.0x</button>
                </div>

                <div class="hint-toggles">
                  <button
                    type="button"
                    class="pill pill-sm ${dState.showPhoneticHint ? 'pill-active' : ''}"
                    id="dict-toggle-phonetic"
                  >${dState.showPhoneticHint ? '隐藏音标' : '提示音标'}</button>
                  <button
                    type="button"
                    class="pill pill-sm ${dState.showMeaningHint ? 'pill-active' : ''}"
                    id="dict-toggle-meaning"
                  >${dState.showMeaningHint ? '隐藏中文' : '提示中文'}</button>
                </div>
              </div>
            </div>

            <!-- 可选辅助提示 -->
            ${
              dState.showPhoneticHint || dState.showMeaningHint
                ? `
                <div class="dictation-hints">
                  ${
                    dState.showPhoneticHint
                      ? `<div class="dict-hint-phonetic">${escapeHtml(current.phonetic)}</div>`
                      : ''
                  }
                  ${
                    dState.showMeaningHint
                      ? `<div class="dict-hint-meaning">${escapeHtml(current.meaning)}</div>`
                      : ''
                  }
                </div>
              `
                : ''
            }

            <!-- 拼写输入表单（关闭自动补全与红线防剧透） -->
            <form class="dictation-form" id="dict-form">
              <input
                type="text"
                id="dict-input"
                class="dict-input ${answered ? (dState.isCorrect ? 'dict-input-ok' : 'dict-input-err') : ''}"
                placeholder="输入你听到的英文单词，按回车检查..."
                value="${escapeHtml(dState.submittedInput ?? '')}"
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
                ${answered ? 'readonly' : ''}
              />
              ${
                !answered
                  ? `
                  <div class="dict-submit-row">
                    <button type="submit" class="btn-primary btn-lg" id="dict-submit-btn">
                      ✓ 检查拼写
                    </button>
                    <button type="button" class="btn-secondary btn-lg" id="dict-skip-btn">
                      不会 · 看答案
                    </button>
                  </div>
                `
                  : ''
              }
            </form>

            <!-- 判题反馈区 -->
            ${
              answered
                ? `
                <div class="quiz-feedback ${dState.isCorrect ? 'feedback-ok' : 'feedback-err'}">
                  <div class="feedback-title">
                    ${
                      dState.isCorrect
                        ? `✓ 拼写完全正确！${escapeHtml(current.word)}`
                        : '✕ 拼写有误，已自动加入错词本'
                    }
                  </div>

                  ${
                    !dState.isCorrect
                      ? `
                      <div class="diff-compare">
                        <div>
                          <span class="diff-label">你的拼写：</span>
                          <span class="diff-word">${
                            dState.submittedInput
                              ? buildCharDiffHtml(dState.submittedInput, current.word)
                              : '<em class="diff-miss">（未输入）</em>'
                          }</span>
                        </div>
                        <div>
                          <span class="diff-label">正确拼写：</span>
                          <strong class="diff-target">${escapeHtml(current.word)}</strong>
                          <span class="fc-phonetic-inline">${escapeHtml(current.phonetic)}</span>
                        </div>
                      </div>
                    `
                      : `
                      <div class="diff-compare">
                        <strong class="diff-target">${escapeHtml(current.word)}</strong>
                        <span class="fc-phonetic-inline">${escapeHtml(current.phonetic)}</span>
                        <span> · ${escapeHtml(current.meaning)}</span>
                      </div>
                    `
                  }

                  <div class="code-box">
                    <pre class="code-pre"><code>${highlightWordInCode(current.example, current.word)}</code></pre>
                    <div class="code-zh">${escapeHtml(current.exampleZh)}</div>
                  </div>

                  <div class="dict-next-row">
                    ${
                      dState.isCorrect && !studyState.masteredIds.includes(current.id)
                        ? '<button type="button" class="btn-success-soft btn-lg" id="dict-master-btn">✓ 标为已掌握</button>'
                        : ''
                    }
                    <button type="button" class="btn-primary btn-lg" id="dict-next-btn">
                      下一个词 →
                    </button>
                  </div>
                </div>
              `
                : ''
            }
          </div>
        `
      }
    </section>
  `;

  // 牌组切换
  container.querySelectorAll<HTMLButtonElement>('[data-dict-deck]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dState.deck = btn.dataset.dictDeck as DeckFilter;
      rebuildDictationDeck(studyState);
      renderDictationView(container, studyState, onStateChange);
    });
  });

  container.querySelector('#dict-back-all-btn')?.addEventListener('click', () => {
    dState.deck = 'all';
    rebuildDictationDeck(studyState);
    renderDictationView(container, studyState, onStateChange);
  });

  if (!current) return;

  // 播放发音
  const playCurrent = () => {
    const ok = speakWord(current.word, dState.rate);
    if (!ok) {
      onStateChange('当前浏览器不支持语音朗读');
    }
  };

  container.querySelector('#dict-play-btn')?.addEventListener('click', playCurrent);

  // 语速切换
  container.querySelectorAll<HTMLButtonElement>('[data-dict-rate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dState.rate = Number(btn.dataset.dictRate) === 0.75 ? 0.75 : 1.0;
      renderDictationView(container, studyState, onStateChange);
      if (speechOk) speakWord(current.word, dState.rate);
    });
  });

  // 提示开关
  container.querySelector('#dict-toggle-phonetic')?.addEventListener('click', () => {
    dState.showPhoneticHint = !dState.showPhoneticHint;
    renderDictationView(container, studyState, onStateChange);
  });

  container.querySelector('#dict-toggle-meaning')?.addEventListener('click', () => {
    dState.showMeaningHint = !dState.showMeaningHint;
    renderDictationView(container, studyState, onStateChange);
  });

  // 提交拼写检查
  const evaluateAnswer = (rawValue: string) => {
    if (dState.submittedInput !== null) return;
    const cleaned = rawValue.trim();
    const ok = cleaned.toLowerCase() === current.word.trim().toLowerCase();
    dState.submittedInput = cleaned;
    dState.isCorrect = ok;
    dState.sessionTotal += 1;
    if (ok) dState.sessionCorrect += 1;
    recordDictationAttempt(studyState, current.id, ok);
    onStateChange(ok ? `拼对了「${current.word}」！` : `「${current.word}」已加入错词本`);
  };

  const formEl = container.querySelector<HTMLFormElement>('#dict-form');
  const inputEl = container.querySelector<HTMLInputElement>('#dict-input');

  formEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    evaluateAnswer(inputEl?.value ?? '');
  });

  container.querySelector('#dict-skip-btn')?.addEventListener('click', () => {
    evaluateAnswer('');
  });

  // 标为已掌握并切下一词
  container.querySelector('#dict-master-btn')?.addEventListener('click', () => {
    markWordMastered(studyState, current.id);
    if (dState.deck === 'wrongbook') {
      rebuildDictationDeck(studyState);
    } else if (dState.words.length > 0) {
      dState.index = (dState.index + 1) % dState.words.length;
      dState.submittedInput = null;
      dState.isCorrect = false;
    }
    onStateChange(`「${current.word}」已标为掌握`);
  });

  // 下一词
  container.querySelector('#dict-next-btn')?.addEventListener('click', () => {
    if (dState.words.length > 0) {
      dState.index = (dState.index + 1) % dState.words.length;
    }
    dState.submittedInput = null;
    dState.isCorrect = false;
    renderDictationView(container, studyState, onStateChange);
    if (speechOk && dState.words[dState.index]) {
      speakWord(dState.words[dState.index].word, dState.rate);
    }
  });
}
