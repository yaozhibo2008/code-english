import { CATEGORY_META, CATEGORY_ORDER, VOCAB_BY_ID } from '../data/index.ts';
import { getWrongWordIds, markWordMastered, removeFromWrongBook } from '../store/storage.ts';
import type { StudyState, VocabCategory, VocabItem } from '../types.ts';
import { escapeHtml, highlightWordInCode } from '../utils/html.ts';
import { speakWord } from '../utils/speech.ts';

type WrongFilter = 'all' | VocabCategory;

let activeFilter: WrongFilter = 'all';

/** 把 ISO 时间格式化成简短易读的中文时间 */
function formatWrongTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const m = d.getMonth() + 1;
    const day = d.getDate();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${m}月${day}日 ${hh}:${mm}`;
  } catch {
    return '';
  }
}

/**
 * 渲染专属「错词本」视图
 * 自动汇总闪卡不认识、测验答错、听写拼错的全部词条，支持分类筛选、朗读和三种专项复习入口
 */
export function renderWrongBookView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void,
  actions: {
    onDictationReview: () => void;
    onFlashcardReview: () => void;
    onQuizReview: () => void;
  }
): void {
  const allWrongIds = getWrongWordIds(studyState);
  const allWrongItems = allWrongIds
    .map((id) => VOCAB_BY_ID.get(id))
    .filter((v): v is VocabItem => Boolean(v));

  const filteredItems =
    activeFilter === 'all'
      ? allWrongItems
      : allWrongItems.filter((item) => item.category === activeFilter);

  const filterPills: { key: WrongFilter; label: string; count: number }[] = [
    { key: 'all', label: '全部错词', count: allWrongItems.length },
    ...CATEGORY_ORDER.map((cat) => ({
      key: cat as WrongFilter,
      label: CATEGORY_META[cat].shortLabel,
      count: allWrongItems.filter((i) => i.category === cat).length,
    })),
  ];

  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">📕 错词本</h2>
          <p class="section-desc">
            闪卡点「不认识」、测验答错、听写拼错都会自动收进这里，随时专项消灭
          </p>
        </div>
        <div class="score-pill">待消灭 <strong>${allWrongItems.length}</strong> 词</div>
      </div>

      <!-- 一键专项复习入口 -->
      ${
        allWrongItems.length > 0
          ? `
          <div class="wrong-review-bar">
            <button type="button" class="btn-primary btn-lg" id="wb-go-dictation">
              🎧 听写复习错词
            </button>
            <button type="button" class="btn-secondary btn-lg" id="wb-go-flashcards">
              🃏 闪卡复习错词
            </button>
            <button
              type="button"
              class="btn-secondary btn-lg"
              id="wb-go-quiz"
              ${allWrongItems.length < 4 ? 'disabled title="错词至少 4 个即可开启专项测验"' : ''}
            >
              ✍️ 测验复习错词
            </button>
          </div>
        `
          : ''
      }

      <!-- 四大分类筛选 -->
      <div class="pill-row">
        ${filterPills
          .map(
            (p) => `
            <button
              type="button"
              class="pill ${activeFilter === p.key ? 'pill-active' : ''}"
              data-wb-filter="${p.key}"
            >
              ${p.label}
              <span class="pill-count">${p.count}</span>
            </button>
          `
          )
          .join('')}
      </div>

      ${
        filteredItems.length === 0
          ? `
          <div class="empty-card">
            <div class="empty-icon">✨</div>
            <h3>${allWrongItems.length === 0 ? '错词本干干净净！' : '该分类下没有错词'}</h3>
            <p>
              ${
                allWrongItems.length === 0
                  ? '去闪卡、听写或测验模式下刷词，遇到不熟的词会自动收藏到这里方便重点复习。'
                  : '可以切回「全部错词」查看其他分类的待复习词条。'
              }
            </p>
          </div>
        `
          : `
          <div class="vocab-grid">
            ${filteredItems
              .map((item) => {
                const rec = studyState.wrongBook[item.id];
                const timeStr = rec ? formatWrongTime(rec.lastWrongAt) : '';
                return `
                  <article class="vocab-card wrong-card">
                    <div class="vocab-card-head">
                      <div>
                        <div class="vocab-word-row">
                          <h3 class="vocab-word">${escapeHtml(item.word)}</h3>
                          <span class="fc-phonetic-inline">${escapeHtml(item.phonetic)}</span>
                          <span class="wrong-count-tag">错 ${rec?.count ?? 1} 次</span>
                        </div>
                        <div class="vocab-meaning">${escapeHtml(item.meaning)}</div>
                        ${timeStr ? `<div class="wrong-time">最近出错：${timeStr}</div>` : ''}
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
                        data-wb-speak="${escapeHtml(item.word)}"
                      >
                        🔊 朗读
                      </button>
                      <button
                        type="button"
                        class="btn-sm btn-success-soft"
                        data-wb-master="${item.id}"
                      >
                        ✓ 已掌握
                      </button>
                      <button
                        type="button"
                        class="btn-sm btn-secondary"
                        data-wb-remove="${item.id}"
                      >
                        移出
                      </button>
                    </div>
                  </article>
                `;
              })
              .join('')}
          </div>
        `
      }
    </section>
  `;

  container.querySelector('#wb-go-dictation')?.addEventListener('click', actions.onDictationReview);
  container.querySelector('#wb-go-flashcards')?.addEventListener('click', actions.onFlashcardReview);
  container.querySelector('#wb-go-quiz')?.addEventListener('click', actions.onQuizReview);

  container.querySelectorAll<HTMLButtonElement>('[data-wb-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.wbFilter as WrongFilter;
      renderWrongBookView(container, studyState, onStateChange, actions);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-wb-speak]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ok = speakWord(btn.dataset.wbSpeak!, 0.95);
      if (!ok) onStateChange('当前浏览器不支持语音朗读');
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-wb-master]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.wbMaster!;
      const item = VOCAB_BY_ID.get(id);
      markWordMastered(studyState, id);
      onStateChange(item ? `已掌握「${item.word}」，移出错词本 ✓` : '已移出错词本');
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-wb-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.wbRemove!;
      removeFromWrongBook(studyState, id);
      onStateChange('已从错词本移出');
    });
  });
}
