/**
 * 编程英语小站 v2 · 主入口文件
 * 管理六大功能页面（闪卡 / 听写 / 测验 / 错词本 / 打卡 / 查词）与全局 localStorage 进度同步
 */
import './styles/main.css';
import { VOCAB_COUNTS } from './data/index.ts';
import { getStreakDays, getWrongWordIds, loadStudyState } from './store/storage.ts';
import type { TabKey } from './types.ts';
import { renderCheckinView } from './views/checkin.ts';
import { renderDictationView, setDictationDeck } from './views/dictation.ts';
import { renderFlashcardsView, setFlashcardDeck } from './views/flashcards.ts';
import { renderQuizView, startWrongBookQuiz } from './views/quiz.ts';
import { renderSearchView } from './views/search.ts';
import { renderWrongBookView } from './views/wrongbook.ts';

/** 6 个主导航标签（移动端用 2 字精简名，确保 390px 竖屏不拥挤不溢出） */
const TABS: { key: TabKey; label: string; mobileLabel: string; icon: string }[] = [
  { key: 'flashcards', label: '闪卡', mobileLabel: '闪卡', icon: '🃏' },
  { key: 'dictation', label: '听写', mobileLabel: '听写', icon: '🎧' },
  { key: 'quiz', label: '测验', mobileLabel: '测验', icon: '✍️' },
  { key: 'wrongbook', label: '错词本', mobileLabel: '错词', icon: '📕' },
  { key: 'checkin', label: '打卡', mobileLabel: '打卡', icon: '📅' },
  { key: 'search', label: '查词', mobileLabel: '查词', icon: '🔍' },
];

const appRoot = document.querySelector<HTMLDivElement>('#app');
if (!appRoot) {
  throw new Error('找不到 #app 挂载节点');
}

const studyState = loadStudyState();
let activeTab: TabKey = 'flashcards';
let toastTimer: number | null = null;

/** 在屏幕下方弹出轻量操作反馈气泡 */
function showToast(message: string): void {
  const toastEl = document.querySelector<HTMLDivElement>('#app-toast');
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add('toast-visible');
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('toast-visible');
  }, 2200);
}

/** 渲染应用外壳与当前选中的功能视图 */
function renderApp(toastMessage?: string): void {
  const streak = getStreakDays(studyState.checkinDates);
  const wrongCount = getWrongWordIds(studyState).length;

  appRoot!.innerHTML = `
    <div class="app-shell">
      <header class="top-header">
        <div class="header-inner">
          <div class="brand">
            <div class="brand-logo" aria-hidden="true">{ }</div>
            <div>
              <h1 class="brand-title">编程英语小站 <span class="ver-tag">v2</span></h1>
              <p class="brand-sub">内置 ${VOCAB_COUNTS.total} 个八分类高频词 · 听写与错词本</p>
            </div>
          </div>

          <!-- 桌面端横向导航 -->
          <nav class="desktop-nav" aria-label="主导航">
            ${TABS.map(
              (tab) => `
              <button
                type="button"
                class="desktop-nav-btn ${activeTab === tab.key ? 'active' : ''}"
                data-tab="${tab.key}"
              >
                <span>${tab.icon}</span>
                <span>${tab.label}</span>
                ${
                  tab.key === 'wrongbook' && wrongCount > 0
                    ? `<span class="nav-dot">${wrongCount}</span>`
                    : ''
                }
              </button>
            `
            ).join('')}
          </nav>

          <!-- 顶部快捷进度 -->
          <div class="header-stats">
            <span class="mini-stat" title="已掌握单词">✓ ${studyState.masteredIds.length}/${VOCAB_COUNTS.total}</span>
            <span class="mini-stat mini-stat-fire" title="连续打卡天数">🔥 ${streak}天</span>
          </div>
        </div>
      </header>

      <main class="main-content" id="view-root"></main>

      <!-- 手机端底部 6 格固定导航栏 -->
      <nav class="mobile-tabbar" aria-label="底部导航">
        ${TABS.map(
          (tab) => `
          <button
            type="button"
            class="tabbar-btn ${activeTab === tab.key ? 'active' : ''}"
            data-tab="${tab.key}"
          >
            <span class="tabbar-icon">${tab.icon}</span>
            <span class="tabbar-label">${tab.mobileLabel}</span>
            ${
              tab.key === 'wrongbook' && wrongCount > 0
                ? `<span class="tabbar-badge">${wrongCount}</span>`
                : ''
            }
          </button>
        `
        ).join('')}
      </nav>

      <div class="app-toast" id="app-toast" role="status" aria-live="polite"></div>
    </div>
  `;

  appRoot!.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.tab as TabKey;
      if (next !== activeTab) {
        activeTab = next;
        renderApp();
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    });
  });

  const viewRoot = appRoot!.querySelector<HTMLElement>('#view-root');
  if (!viewRoot) return;

  const onStateChange = (msg?: string) => renderApp(msg);

  if (activeTab === 'flashcards') {
    renderFlashcardsView(viewRoot, studyState, onStateChange);
  } else if (activeTab === 'dictation') {
    renderDictationView(viewRoot, studyState, onStateChange);
  } else if (activeTab === 'quiz') {
    renderQuizView(viewRoot, studyState, onStateChange, () => {
      activeTab = 'wrongbook';
      renderApp('已打开错词本，可以听写或闪卡复习');
    });
  } else if (activeTab === 'wrongbook') {
    renderWrongBookView(viewRoot, studyState, onStateChange, {
      onDictationReview: () => {
        setDictationDeck('wrongbook', studyState);
        activeTab = 'dictation';
        renderApp('开始听写复习错词本');
      },
      onFlashcardReview: () => {
        setFlashcardDeck('wrongbook', studyState);
        activeTab = 'flashcards';
        renderApp('开始闪卡复习错词本');
      },
      onQuizReview: () => {
        startWrongBookQuiz(studyState);
        activeTab = 'quiz';
        renderApp('开始错词专项四选一测验');
      },
    });
  } else if (activeTab === 'checkin') {
    renderCheckinView(viewRoot, studyState, onStateChange, {
      onStartDailyFlashcards: () => {
        setFlashcardDeck('daily', studyState);
        activeTab = 'flashcards';
        renderApp('开始用闪卡背今日 10 词');
      },
      onStartDailyDictation: () => {
        setDictationDeck('daily', studyState);
        activeTab = 'dictation';
        renderApp('开始听写今日 10 词');
      },
    });
  } else {
    renderSearchView(viewRoot, studyState, onStateChange);
  }

  if (toastMessage) {
    showToast(toastMessage);
  }
}

renderApp();
