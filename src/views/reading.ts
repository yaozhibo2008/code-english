import { CATEGORY_META, CATEGORY_ORDER } from '../data/index.ts';
import { PASSAGE_BY_ID, READING_PASSAGES, type ReadingPassage } from '../data/passages.ts';
import { isInWrongBook, recordReadingResult, toggleWordInWrongBook } from '../store/storage.ts';
import type { StudyState, VocabCategory, VocabItem } from '../types.ts';
import { escapeHtml, highlightWordInCode } from '../utils/html.ts';
import { speakSentence, speakWord } from '../utils/speech.ts';
import { findVocabByWord, highlightPassageHtml } from '../utils/vocab-highlight.ts';

type ReadingFilter = 'all' | VocabCategory;

interface ReadingViewState {
  filter: ReadingFilter;
  passageId: string | null;
  answers: Record<number, number>;
  graded: boolean;
  showTranslation: boolean;
  activeWord: string | null;
}

const viewState: ReadingViewState = {
  filter: 'all',
  passageId: null,
  answers: {},
  graded: false,
  showTranslation: false,
  activeWord: null,
};

/** 为词库没有的 glossary 词准备一个最小展示对象 */
function fallbackItem(word: string): VocabItem {
  return {
    id: `glossary-${word.toLowerCase()}`,
    word,
    phonetic: '/…/',
    meaning: '本篇短文中的关键词，词库暂未单独收录。',
    category: 'errors',
    example: word,
    exampleZh: '这是阅读短文里的关键词。',
  };
}

/** 渲染生词弹出面板 */
function renderPopover(word: string, studyState: StudyState): string {
  const item = findVocabByWord(word) ?? fallbackItem(word);
  const canSave = Boolean(findVocabByWord(word));
  const inWrong = canSave && isInWrongBook(studyState, item.id);
  return `
    <aside class="vocab-popover" id="vocab-popover">
      <div class="vocab-popover-head">
        <strong>${escapeHtml(item.word)}</strong>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-close-popover">关闭</button>
      </div>
      <p class="srs-phonetic">${escapeHtml(item.phonetic)}</p>
      <p>${escapeHtml(item.meaning)}</p>
      <pre class="code-pre"><code>${highlightWordInCode(item.example, item.word)}</code></pre>
      <p class="code-zh">${escapeHtml(item.exampleZh)}</p>
      <div class="listen-play-row">
        <button type="button" class="btn btn-primary btn-sm" id="btn-speak-hit">🔊 朗读</button>
        ${
          canSave
            ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-wrong-hit">${inWrong ? '已在错词本' : '加入错词本'}</button>`
            : ''
        }
      </div>
    </aside>
  `;
}

/** 渲染短文列表 */
function renderList(studyState: StudyState): string {
  const list =
    viewState.filter === 'all'
      ? READING_PASSAGES
      : READING_PASSAGES.filter((p) => p.category === viewState.filter);
  return `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">📖 阅读理解</h2>
          <p class="section-desc">阅读 ${READING_PASSAGES.length} 篇入门技术短文。点击高亮生词可查看音标、释义和例句。</p>
        </div>
      </div>
      <div class="pill-row">
        <button type="button" class="pill ${viewState.filter === 'all' ? 'active' : ''}" data-filter="all">全部 ${READING_PASSAGES.length}</button>
        ${CATEGORY_ORDER.map(
          (cat) => `
          <button type="button" class="pill ${viewState.filter === cat ? 'active' : ''}" data-filter="${cat}">
            ${CATEGORY_META[cat].shortLabel}
          </button>
        `
        ).join('')}
      </div>
      <div class="reading-list">
        ${list
          .map((passage) => {
            const progress = studyState.readingProgress[passage.id];
            return `
              <button type="button" class="reading-card" data-passage="${passage.id}">
                <div class="srs-card-top">
                  <span class="badge ${CATEGORY_META[passage.category].badgeClass}">${CATEGORY_META[passage.category].shortLabel}</span>
                  <span class="srs-meta">${progress ? `已完成 ${progress.score}/${progress.total}` : '未完成'}</span>
                </div>
                <strong>${escapeHtml(passage.title)}</strong>
                <span class="srs-meta">${escapeHtml(passage.source)}</span>
              </button>
            `;
          })
          .join('')}
      </div>
    </section>
  `;
}

/** 渲染单篇阅读与配套题目 */
function renderPassage(passage: ReadingPassage, studyState: StudyState): string {
  const score = passage.questions.reduce((sum, q, i) => sum + (viewState.answers[i] === q.answer ? 1 : 0), 0);
  return `
    <section class="view-section">
      <button type="button" class="btn btn-secondary btn-sm" id="btn-reading-back">← 返回列表</button>
      <div class="section-head">
        <div>
          <h2 class="section-title">${escapeHtml(passage.title)}</h2>
          <p class="section-desc">${escapeHtml(passage.source)} · 点击高亮单词查看释义</p>
        </div>
      </div>
      <div class="listen-play-row">
        <button type="button" class="btn btn-primary btn-sm" id="btn-speak-passage">🔊 朗读短文</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-translation">
          ${viewState.showTranslation ? '隐藏全文参考译文' : '查看全文参考译文'}
        </button>
      </div>
      <article class="reading-passage">${highlightPassageHtml(passage.body, passage.glossary)}</article>
      ${viewState.showTranslation ? `<p class="reading-translation">${escapeHtml(passage.translation)}</p>` : ''}
      ${viewState.activeWord ? renderPopover(viewState.activeWord, studyState) : ''}

      <div class="reading-questions">
        ${passage.questions
          .map((q, qi) => {
            return `
              <article class="backup-card">
                <h3>${qi + 1}. ${escapeHtml(q.prompt)}</h3>
                <div class="quiz-options">
                  ${q.options
                    .map((opt, oi) => {
                      let cls = 'quiz-option';
                      if (viewState.graded) {
                        if (oi === q.answer) cls += ' correct';
                        else if (viewState.answers[qi] === oi) cls += ' wrong';
                      } else if (viewState.answers[qi] === oi) {
                        cls += ' chosen';
                      }
                      return `<button type="button" class="${cls}" data-q="${qi}" data-opt="${oi}" ${viewState.graded ? 'disabled' : ''}>${escapeHtml(opt)}</button>`;
                    })
                    .join('')}
                </div>
                ${viewState.graded ? `<p class="code-zh">${escapeHtml(q.explanation)}</p>` : ''}
              </article>
            `;
          })
          .join('')}
      </div>
      ${
        viewState.graded
          ? `<div class="empty-card"><h3>得分 ${score} / ${passage.questions.length}</h3><p>结果已保存到本地学习记录。</p></div>`
          : `<button type="button" class="btn btn-primary btn-full" id="btn-grade-reading">提交答案并查看解析</button>`
      }
    </section>
  `;
}

/**
 * 渲染阅读理解模式
 */
export function renderReadingView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void
): void {
  const passage = viewState.passageId ? PASSAGE_BY_ID.get(viewState.passageId) : undefined;
  container.innerHTML = passage ? renderPassage(passage, studyState) : renderList(studyState);

  container.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.filter = btn.dataset.filter as ReadingFilter;
      renderReadingView(container, studyState, onStateChange);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-passage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.passageId = btn.dataset.passage || null;
      viewState.answers = {};
      viewState.graded = false;
      viewState.showTranslation = false;
      viewState.activeWord = null;
      renderReadingView(container, studyState, onStateChange);
    });
  });

  container.querySelector('#btn-reading-back')?.addEventListener('click', () => {
    viewState.passageId = null;
    viewState.activeWord = null;
    renderReadingView(container, studyState, onStateChange);
  });

  container.querySelector('#btn-speak-passage')?.addEventListener('click', () => {
    if (passage) speakSentence(passage.body, 0.95);
  });

  container.querySelector('#btn-toggle-translation')?.addEventListener('click', () => {
    viewState.showTranslation = !viewState.showTranslation;
    renderReadingView(container, studyState, onStateChange);
  });

  container.querySelectorAll<HTMLButtonElement>('.vocab-hit').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.activeWord = btn.dataset.word || null;
      renderReadingView(container, studyState, onStateChange);
    });
  });

  container.querySelector('#btn-close-popover')?.addEventListener('click', () => {
    viewState.activeWord = null;
    renderReadingView(container, studyState, onStateChange);
  });

  container.querySelector('#btn-speak-hit')?.addEventListener('click', () => {
    if (viewState.activeWord) speakWord(viewState.activeWord, 0.95);
  });

  container.querySelector('#btn-wrong-hit')?.addEventListener('click', () => {
    if (!viewState.activeWord) return;
    const item = findVocabByWord(viewState.activeWord);
    if (!item) return;
    const added = toggleWordInWrongBook(studyState, item.id);
    onStateChange(added ? '已加入错词本' : '已从错词本移除');
  });

  container.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (viewState.graded) return;
      viewState.answers[Number(btn.dataset.q)] = Number(btn.dataset.opt);
      renderReadingView(container, studyState, onStateChange);
    });
  });

  container.querySelector('#btn-grade-reading')?.addEventListener('click', () => {
    if (!passage) return;
    if (Object.keys(viewState.answers).length < passage.questions.length) {
      onStateChange('请先完成全部题目');
      return;
    }
    const score = passage.questions.reduce((sum, q, i) => sum + (viewState.answers[i] === q.answer ? 1 : 0), 0);
    recordReadingResult(studyState, passage.id, score, passage.questions.length);
    viewState.graded = true;
    onStateChange(`阅读完成：${score}/${passage.questions.length}`);
  });
}
