import { CATEGORY_META, VOCAB_BY_ID } from '../data/index.ts';
import {
  enqueueSrsWords,
  getDueSrsIds,
  getSrsUpcomingStats,
  getWrongWordIds,
  previewSrsInterval,
  rateSrsCard,
} from '../store/storage.ts';
import type { SrsRating, StudyState, VocabItem } from '../types.ts';
import { escapeHtml, highlightWordInCode } from '../utils/html.ts';
import { speakWord } from '../utils/speech.ts';

interface SrsViewState {
  queue: VocabItem[];
  index: number;
  revealed: boolean;
}

const viewState: SrsViewState = {
  queue: [],
  index: 0,
  revealed: false,
};

/** 按当前到期队列重建复习列表 */
function rebuildQueue(studyState: StudyState): void {
  viewState.queue = getDueSrsIds(studyState)
    .map((id) => VOCAB_BY_ID.get(id))
    .filter((v): v is VocabItem => Boolean(v));
  viewState.index = 0;
  viewState.revealed = false;
}

/**
 * 渲染艾宾浩斯间隔复习视图
 * 显示今日到期数量、评分按钮上的间隔预览，以及未来复习统计
 */
export function renderSrsView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void
): void {
  const dueIds = getDueSrsIds(studyState);
  if (viewState.queue.length === 0 || viewState.queue.map((q) => q.id).join(',') !== dueIds.join(',')) {
    if (!viewState.revealed) rebuildQueue(studyState);
  }

  const stats = getSrsUpcomingStats(studyState);
  const current = viewState.queue[viewState.index];
  const card = current ? studyState.srsCards[current.id] : undefined;

  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">🧠 间隔复习</h2>
          <p class="section-desc">按艾宾浩斯遗忘曲线安排复习：1天 → 2天 → 4天 → 7天 → 15天 → 30天 → 60天。</p>
        </div>
      </div>

      <div class="srs-stats-grid">
        <div class="srs-stat-card srs-stat-due">
          <div class="srs-stat-num">${stats.dueNow}</div>
          <div class="srs-stat-label">今日到期复习</div>
        </div>
        <div class="srs-stat-card">
          <div class="srs-stat-num">${stats.dueTomorrow}</div>
          <div class="srs-stat-label">明天到期</div>
        </div>
        <div class="srs-stat-card">
          <div class="srs-stat-num">${stats.dueWeek}</div>
          <div class="srs-stat-label">未来 7 天</div>
        </div>
        <div class="srs-stat-card">
          <div class="srs-stat-num">${stats.totalCards}</div>
          <div class="srs-stat-label">复习卡片总数</div>
        </div>
      </div>

      <div class="srs-toolbar">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-srs-from-wrong">把错词本加入复习</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-srs-refresh">刷新到期队列</button>
      </div>

      ${
        !current
          ? `
        <div class="empty-card">
          <div class="empty-icon">✅</div>
          <h3>今天没有到期的复习</h3>
          <p>可以先去闪卡、听写或听力里学习新词。答错的词会自动进入复习队列。</p>
        </div>
      `
          : `
        <article class="srs-card">
          <div class="srs-card-top">
            <span class="badge ${CATEGORY_META[current.category].badgeClass}">${CATEGORY_META[current.category].shortLabel}</span>
            <span class="srs-meta">阶段 ${card?.stage ?? 0} · 难度 ${card?.ease.toFixed(2) ?? '2.50'} · 遗忘 ${card?.lapses ?? 0} 次</span>
          </div>
          <div class="srs-word-row">
            <h3 class="srs-word">${escapeHtml(current.word)}</h3>
            <button type="button" class="btn-speak-chip" id="btn-srs-speak">🔊 朗读</button>
          </div>
          <p class="srs-phonetic">${escapeHtml(current.phonetic)}</p>
          ${
            viewState.revealed
              ? `
            <p class="srs-meaning">${escapeHtml(current.meaning)}</p>
            <pre class="code-pre"><code>${highlightWordInCode(current.example, current.word)}</code></pre>
            <p class="code-zh">${escapeHtml(current.exampleZh)}</p>
          `
              : `
            <button type="button" class="btn btn-primary btn-full" id="btn-srs-reveal">显示释义与例句</button>
          `
          }
        </article>

        ${
          viewState.revealed
            ? `
          <div class="srs-rate-grid">
            <button type="button" class="srs-rate-btn rate-again" data-rate="again">
              <strong>忘记 / 重来</strong>
              <span>${previewSrsInterval(card, 'again')}</span>
            </button>
            <button type="button" class="srs-rate-btn rate-hard" data-rate="hard">
              <strong>模糊 / 困难</strong>
              <span>${previewSrsInterval(card, 'hard')}</span>
            </button>
            <button type="button" class="srs-rate-btn rate-good" data-rate="good">
              <strong>记得 / 良好</strong>
              <span>${previewSrsInterval(card, 'good')}</span>
            </button>
            <button type="button" class="srs-rate-btn rate-easy" data-rate="easy">
              <strong>熟练 / 简单</strong>
              <span>${previewSrsInterval(card, 'easy')}</span>
            </button>
          </div>
        `
            : ''
        }
        <p class="srs-progress">本轮进度 ${Math.min(viewState.index + 1, viewState.queue.length)} / ${viewState.queue.length}</p>
      `
      }
    </section>
  `;

  container.querySelector('#btn-srs-from-wrong')?.addEventListener('click', () => {
    const added = enqueueSrsWords(studyState, getWrongWordIds(studyState));
    rebuildQueue(studyState);
    onStateChange(added > 0 ? `已把 ${added} 个错词加入复习队列` : '错词本里的词已经在复习队列中');
  });

  container.querySelector('#btn-srs-refresh')?.addEventListener('click', () => {
    rebuildQueue(studyState);
    onStateChange('已刷新今日到期复习');
  });

  container.querySelector('#btn-srs-speak')?.addEventListener('click', () => {
    if (current) speakWord(current.word, 0.95);
  });

  container.querySelector('#btn-srs-reveal')?.addEventListener('click', () => {
    viewState.revealed = true;
    renderSrsView(container, studyState, onStateChange);
  });

  container.querySelectorAll<HTMLButtonElement>('[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!current) return;
      const rating = btn.dataset.rate as SrsRating;
      rateSrsCard(studyState, current.id, rating);
      viewState.revealed = false;
      rebuildQueue(studyState);
      onStateChange(rating === 'again' ? '已记为遗忘，稍后会再出现' : '已安排下次复习时间');
    });
  });
}
