import { ALL_VOCAB, CATEGORY_META, CATEGORY_ORDER, VOCAB_BY_ID, VOCAB_COUNTS } from '../data/index.ts';
import {
  ensureTodayDailyPlan,
  getWrongWordIds,
  isInWrongBook,
  markWordMastered,
  markWordUnknown,
} from '../store/storage.ts';
import type { DeckFilter, StudyState, VocabItem } from '../types.ts';
import { escapeHtml, highlightWordInCode, shuffle } from '../utils/html.ts';
import { speakWord } from '../utils/speech.ts';

/** 闪卡页面的局部交互状态 */
interface FlashcardViewState {
  deck: DeckFilter;
  cards: VocabItem[];
  index: number;
  flipped: boolean;
}

const viewState: FlashcardViewState = {
  deck: 'all',
  cards: [...ALL_VOCAB],
  index: 0,
  flipped: false,
};

/** 供每日打卡或错词本跳转并直接切到指定牌组 */
export function setFlashcardDeck(deck: DeckFilter, studyState: StudyState): void {
  viewState.deck = deck;
  rebuildDeck(studyState, false);
}

/** 根据当前牌组重建闪卡列表 */
function rebuildDeck(studyState: StudyState, shouldShuffle: boolean): void {
  let list: VocabItem[] = [];
  if (viewState.deck === 'all') {
    list = [...ALL_VOCAB];
  } else if (viewState.deck === 'wrongbook') {
    list = getWrongWordIds(studyState)
      .map((id) => VOCAB_BY_ID.get(id))
      .filter((v): v is VocabItem => Boolean(v));
  } else if (viewState.deck === 'daily') {
    const plan = ensureTodayDailyPlan(studyState);
    list = plan.wordIds
      .map((id) => VOCAB_BY_ID.get(id))
      .filter((v): v is VocabItem => Boolean(v));
  } else {
    list = ALL_VOCAB.filter((item) => item.category === viewState.deck);
  }

  viewState.cards = shouldShuffle ? shuffle(list) : list;
  viewState.index = 0;
  viewState.flipped = false;
}

/**
 * 渲染闪卡背单词视图（支持四大分类 + 错词本 + 今日 10 词 + 一键朗读）
 */
export function renderFlashcardsView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void
): void {
  const wrongIds = getWrongWordIds(studyState);

  if (viewState.deck === 'wrongbook') {
    const currentIds = viewState.cards.map((c) => c.id);
    if (currentIds.join(',') !== wrongIds.join(',')) {
      rebuildDeck(studyState, false);
    }
  } else if (viewState.deck === 'daily') {
    const plan = ensureTodayDailyPlan(studyState);
    const currentIds = viewState.cards.map((c) => c.id);
    if (currentIds.join(',') !== plan.wordIds.join(',')) {
      rebuildDeck(studyState, false);
    }
  }

  if (viewState.index >= viewState.cards.length && viewState.cards.length > 0) {
    viewState.index = 0;
  }

  const dailyPlan = ensureTodayDailyPlan(studyState);
  const deckOptions: { key: DeckFilter; label: string; count: number }[] = [
    { key: 'all', label: '全部词库', count: VOCAB_COUNTS.total },
    { key: 'daily', label: '今日10词', count: dailyPlan.wordIds.length },
    { key: 'wrongbook', label: '错词本', count: wrongIds.length },
    ...CATEGORY_ORDER.map((cat) => ({
      key: cat as DeckFilter,
      label: CATEGORY_META[cat].shortLabel,
      count: VOCAB_COUNTS[cat],
    })),
  ];

  const current = viewState.cards[viewState.index];
  const progressPct =
    viewState.cards.length > 0
      ? Math.round(((viewState.index + 1) / viewState.cards.length) * 100)
      : 0;

  const isMastered = current ? studyState.masteredIds.includes(current.id) : false;
  const inWrong = current ? isInWrongBook(studyState, current.id) : false;

  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">🃏 闪卡背单词</h2>
          <p class="section-desc">点击卡片翻转看释义与代码例句，点小喇叭可听标准英语发音</p>
        </div>
        <button type="button" class="btn-secondary btn-compact" id="fc-shuffle-btn">
          🔀 打乱顺序
        </button>
      </div>

      <!-- 牌组切换胶囊 -->
      <div class="pill-row" role="tablist" aria-label="选择词库牌组">
        ${deckOptions
          .map(
            (opt) => `
            <button
              type="button"
              class="pill ${viewState.deck === opt.key ? 'pill-active' : ''}"
              data-deck="${opt.key}"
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
            <h3>错词本已全部清空！</h3>
            <p>太棒了，当前没有待复习的错词。你可以切回全部词库继续背新词，或去听写模式巩固拼写。</p>
            <button type="button" class="btn-primary" id="fc-back-all-btn">切换到全部词库</button>
          </div>
        `
          : `
          <!-- 进度条 -->
          <div class="progress-bar-wrap">
            <div class="progress-meta">
              <span>进度 <strong>${viewState.index + 1}</strong> / ${viewState.cards.length}</span>
              <span class="status-tags">
                ${isMastered ? '<span class="status-pill status-ok">✓ 已掌握</span>' : ''}
                ${inWrong ? '<span class="status-pill status-warn">📕 错词本</span>' : ''}
              </span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${progressPct}%"></div>
            </div>
          </div>

          <!-- 3D 翻转闪卡 -->
          <div class="flashcard-stage">
            <div
              class="flashcard ${viewState.flipped ? 'is-flipped' : ''}"
              id="fc-card"
              role="button"
              tabindex="0"
              aria-label="点击翻转闪卡"
            >
              <!-- 正面 -->
              <div class="flashcard-face flashcard-front">
                <div class="card-top-row">
                  <span class="badge ${CATEGORY_META[current.category].badgeClass}">
                    ${CATEGORY_META[current.category].shortLabel}
                  </span>
                  <button
                    type="button"
                    class="btn-speak-chip"
                    data-fc-speak="${escapeHtml(current.word)}"
                    aria-label="朗读单词"
                  >
                    🔊 朗读
                  </button>
                </div>
                <div class="card-center-body">
                  <div class="fc-word">${escapeHtml(current.word)}</div>
                  <div class="fc-phonetic">${escapeHtml(current.phonetic)}</div>
                </div>
                <div class="card-foot-tip">点击卡片翻转查看释义与代码例句 ↻</div>
              </div>

              <!-- 背面 -->
              <div class="flashcard-face flashcard-back">
                <div class="card-top-row">
                  <span class="badge ${CATEGORY_META[current.category].badgeClass}">
                    ${CATEGORY_META[current.category].shortLabel}
                  </span>
                  <button
                    type="button"
                    class="btn-speak-chip"
                    data-fc-speak="${escapeHtml(current.word)}"
                    aria-label="朗读单词"
                  >
                    🔊 朗读
                  </button>
                </div>
                <div class="fc-back-word">
                  <strong>${escapeHtml(current.word)}</strong>
                  <span class="fc-phonetic-inline">${escapeHtml(current.phonetic)}</span>
                </div>
                <div class="fc-meaning">${escapeHtml(current.meaning)}</div>
                <div class="code-box">
                  <div class="code-box-label">真实代码例子</div>
                  <pre class="code-pre"><code>${highlightWordInCode(current.example, current.word)}</code></pre>
                  <div class="code-zh">${escapeHtml(current.exampleZh)}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 拇指友好大按钮 -->
          <div class="fc-actions">
            <button type="button" class="btn-danger-soft btn-lg" id="fc-unknown-btn">
              <span class="btn-main-text">✕ 不认识</span>
              <span class="btn-sub-text">加入错词本</span>
            </button>
            <button type="button" class="btn-success-soft btn-lg" id="fc-known-btn">
              <span class="btn-main-text">✓ 认识</span>
              <span class="btn-sub-text">标记为已掌握</span>
            </button>
          </div>

          <div class="fc-nav-row">
            <button type="button" class="btn-secondary" id="fc-prev-btn">← 上一张</button>
            <button type="button" class="btn-secondary" id="fc-flip-btn">
              ${viewState.flipped ? '翻回正面' : '翻转看答案'}
            </button>
            <button type="button" class="btn-secondary" id="fc-next-btn">下一张 →</button>
          </div>
        `
      }
    </section>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-deck]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.deck = btn.dataset.deck as DeckFilter;
      rebuildDeck(studyState, false);
      renderFlashcardsView(container, studyState, onStateChange);
    });
  });

  container.querySelector('#fc-shuffle-btn')?.addEventListener('click', () => {
    rebuildDeck(studyState, true);
    renderFlashcardsView(container, studyState, onStateChange);
    onStateChange('已打乱当前牌组顺序');
  });

  container.querySelector('#fc-back-all-btn')?.addEventListener('click', () => {
    viewState.deck = 'all';
    rebuildDeck(studyState, false);
    renderFlashcardsView(container, studyState, onStateChange);
  });

  if (!current) return;

  // 卡片上的朗读按钮：阻止事件冒泡，点朗读不会把卡片翻过去
  container.querySelectorAll<HTMLButtonElement>('[data-fc-speak]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const ok = speakWord(btn.dataset.fcSpeak!, 0.95);
      if (!ok) onStateChange('当前浏览器不支持语音朗读');
    });
  });

  const toggleFlip = () => {
    viewState.flipped = !viewState.flipped;
    container.querySelector('#fc-card')?.classList.toggle('is-flipped', viewState.flipped);
    const flipBtn = container.querySelector('#fc-flip-btn');
    if (flipBtn) flipBtn.textContent = viewState.flipped ? '翻回正面' : '翻转看答案';
  };

  const goStep = (delta: number) => {
    if (viewState.cards.length === 0) return;
    viewState.index = (viewState.index + delta + viewState.cards.length) % viewState.cards.length;
    viewState.flipped = false;
    renderFlashcardsView(container, studyState, onStateChange);
  };

  const cardEl = container.querySelector<HTMLElement>('#fc-card');
  cardEl?.addEventListener('click', toggleFlip);
  cardEl?.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      toggleFlip();
    }
  });

  container.querySelector('#fc-flip-btn')?.addEventListener('click', toggleFlip);
  container.querySelector('#fc-prev-btn')?.addEventListener('click', () => goStep(-1));
  container.querySelector('#fc-next-btn')?.addEventListener('click', () => goStep(1));

  container.querySelector('#fc-unknown-btn')?.addEventListener('click', () => {
    markWordUnknown(studyState, current.id);
    if (viewState.cards.length > 1) {
      viewState.index = (viewState.index + 1) % viewState.cards.length;
    }
    viewState.flipped = false;
    onStateChange(`「${current.word}」已加入错词本`);
  });

  container.querySelector('#fc-known-btn')?.addEventListener('click', () => {
    markWordMastered(studyState, current.id);
    if (viewState.deck === 'wrongbook') {
      rebuildDeck(studyState, false);
    } else if (viewState.cards.length > 1) {
      viewState.index = (viewState.index + 1) % viewState.cards.length;
    }
    viewState.flipped = false;
    onStateChange(`太棒了！「${current.word}」已掌握`);
  });
}
