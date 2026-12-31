import { ALL_VOCAB, CATEGORY_META, CATEGORY_ORDER, VOCAB_COUNTS } from '../data/index.ts';
import {
  getWrongWordIds,
  isInWrongBook,
  toggleWordInWrongBook,
  toggleWordMastered,
} from '../store/storage.ts';
import type { StudyState, VocabCategory } from '../types.ts';
import { escapeHtml, highlightWordInCode } from '../utils/html.ts';
import { speakWord } from '../utils/speech.ts';

type SearchFilter = 'all' | VocabCategory | 'wrongbook' | 'mastered';

/** 每次渲染上限，800+ 词库分批展示保证手机端零卡顿 */
const PAGE_SIZE = 60;

let searchQuery = '';
let searchFilter: SearchFilter = 'all';
let visibleLimit = PAGE_SIZE;

/**
 * 渲染中英实时查词与全词库浏览视图（845 词秒查 + 朗读 + 快捷加入错词本）
 */
export function renderSearchView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void
): void {
  const wrongCount = getWrongWordIds(studyState).length;
  const filters: { key: SearchFilter; label: string; count: number }[] = [
    { key: 'all', label: '全部', count: VOCAB_COUNTS.total },
    ...CATEGORY_ORDER.map((cat) => ({
      key: cat as SearchFilter,
      label: CATEGORY_META[cat].shortLabel,
      count: VOCAB_COUNTS[cat],
    })),
    { key: 'wrongbook', label: '错词本', count: wrongCount },
    { key: 'mastered', label: '已掌握', count: studyState.masteredIds.length },
  ];

  const renderResultsHtml = (): string => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = ALL_VOCAB.filter((item) => {
      if (searchFilter === 'wrongbook' && !isInWrongBook(studyState, item.id)) return false;
      if (searchFilter === 'mastered' && !studyState.masteredIds.includes(item.id)) return false;
      if (
        (searchFilter === 'html-css' ||
          searchFilter === 'javascript' ||
          searchFilter === 'git-terminal' ||
          searchFilter === 'errors') &&
        item.category !== searchFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q) ||
        item.example.toLowerCase().includes(q) ||
        item.exampleZh.toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      return `
        <div class="empty-card">
          <div class="empty-icon">🔍</div>
          <h3>没有找到匹配的单词</h3>
          <p>试试输入英文（如 <code>flex</code>、<code>rebase</code>、<code>enoent</code>）或中文（如「外边距」「分支」「权限」）。</p>
        </div>
      `;
    }

    const shown = filtered.slice(0, visibleLimit);
    const hasMore = filtered.length > shown.length;

    return `
      <div class="search-count">
        共找到 <strong>${filtered.length}</strong> 个词条${hasMore ? `（当前展示前 ${shown.length} 条）` : ''}
      </div>
      <div class="vocab-grid">
        ${shown
          .map((item) => {
            const mastered = studyState.masteredIds.includes(item.id);
            const inWrong = isInWrongBook(studyState, item.id);
            return `
              <article class="vocab-card">
                <div class="vocab-card-head">
                  <div>
                    <div class="vocab-word-row">
                      <h3 class="vocab-word">${escapeHtml(item.word)}</h3>
                      <span class="fc-phonetic-inline">${escapeHtml(item.phonetic)}</span>
                    </div>
                    <div class="vocab-meaning">${escapeHtml(item.meaning)}</div>
                  </div>
                  <span class="badge ${CATEGORY_META[item.category].badgeClass}">
                    ${CATEGORY_META[item.category].shortLabel}
                  </span>
                </div>

                <div class="code-box">
                  <pre class="code-pre"><code>${highlightWordInCode(item.example, item.word)}</code></pre>
                  <div class="code-zh">${escapeHtml(item.exampleZh)}</div>
                </div>

                <div class="vocab-card-actions vocab-card-actions-3">
                  <button
                    type="button"
                    class="btn-sm btn-secondary"
                    data-search-speak="${escapeHtml(item.word)}"
                  >
                    🔊 朗读
                  </button>
                  <button
                    type="button"
                    class="btn-sm ${inWrong ? 'btn-danger-active' : 'btn-secondary'}"
                    data-toggle-wrong="${item.id}"
                  >
                    ${inWrong ? '📕 已在错词本' : '+ 错词本'}
                  </button>
                  <button
                    type="button"
                    class="btn-sm ${mastered ? 'btn-success-active' : 'btn-secondary'}"
                    data-toggle-master="${item.id}"
                  >
                    ${mastered ? '✓ 已掌握' : '标为掌握'}
                  </button>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
      ${
        hasMore
          ? `
          <div class="load-more-wrap">
            <button type="button" class="btn-secondary btn-lg" id="search-load-more-btn">
              加载更多词条（剩余 ${filtered.length - shown.length} 条）
            </button>
          </div>
        `
          : ''
      }
    `;
  };

  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">🔍 搜索词条</h2>
          <p class="section-desc">秒查 ${VOCAB_COUNTS.total} 个编程高频词，支持英文、中文意思和代码关键词</p>
        </div>
      </div>

      <div class="search-bar-wrap">
        <span class="search-icon" aria-hidden="true">🔎</span>
        <input
          type="search"
          id="vocab-search-input"
          class="search-input"
          placeholder="输入英文或中文，如 margin、外边距、rebase、404..."
          value="${escapeHtml(searchQuery)}"
          autocomplete="off"
        />
        ${
          searchQuery
            ? '<button type="button" class="search-clear-btn" id="search-clear-btn" aria-label="清空搜索">✕</button>'
            : ''
        }
      </div>

      <div class="pill-row">
        ${filters
          .map(
            (f) => `
            <button
              type="button"
              class="pill ${searchFilter === f.key ? 'pill-active' : ''}"
              data-search-filter="${f.key}"
            >
              ${f.label}
              <span class="pill-count">${f.count}</span>
            </button>
          `
          )
          .join('')}
      </div>

      <div id="search-results-area">
        ${renderResultsHtml()}
      </div>
    </section>
  `;

  const bindResultButtons = () => {
    const area = container.querySelector('#search-results-area');
    if (!area) return;

    area.querySelectorAll<HTMLButtonElement>('[data-search-speak]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ok = speakWord(btn.dataset.searchSpeak!, 0.95);
        if (!ok) onStateChange('当前浏览器不支持语音朗读');
      });
    });

    area.querySelectorAll<HTMLButtonElement>('[data-toggle-wrong]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleWrong!;
        const added = toggleWordInWrongBook(studyState, id);
        onStateChange(added ? '已加入错词本' : '已移出错词本');
      });
    });

    area.querySelectorAll<HTMLButtonElement>('[data-toggle-master]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleMaster!;
        const mastered = toggleWordMastered(studyState, id);
        onStateChange(mastered ? '已标记为掌握 ✓' : '已取消掌握标记');
      });
    });

    area.querySelector('#search-load-more-btn')?.addEventListener('click', () => {
      visibleLimit += PAGE_SIZE;
      area.innerHTML = renderResultsHtml();
      bindResultButtons();
    });
  };

  bindResultButtons();

  const inputEl = container.querySelector<HTMLInputElement>('#vocab-search-input');
  inputEl?.addEventListener('input', () => {
    searchQuery = inputEl.value;
    visibleLimit = PAGE_SIZE;
    const area = container.querySelector('#search-results-area');
    if (area) {
      area.innerHTML = renderResultsHtml();
      bindResultButtons();
    }
  });

  container.querySelector('#search-clear-btn')?.addEventListener('click', () => {
    searchQuery = '';
    visibleLimit = PAGE_SIZE;
    renderSearchView(container, studyState, onStateChange);
  });

  container.querySelectorAll<HTMLButtonElement>('[data-search-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      searchFilter = btn.dataset.searchFilter as SearchFilter;
      visibleLimit = PAGE_SIZE;
      renderSearchView(container, studyState, onStateChange);
    });
  });
}
