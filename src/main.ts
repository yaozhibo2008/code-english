/**
 * 编程英语小站 v3 · 主入口文件
 * 管理闪卡、间隔复习、听力、听写、测验、模拟考、错词本、打卡、查词与数据备份
 */
import './styles/main.css';
import { VOCAB_COUNTS } from './data/index.ts';
import { getDueSrsIds, getStreakDays, getWrongWordIds, loadStudyState } from './store/storage.ts';
import type { TabKey } from './types.ts';
import { renderBackupView } from './views/backup.ts';
import { renderCheckinView } from './views/checkin.ts';
import { renderDictationView, setDictationDeck } from './views/dictation.ts';
import { renderExamView } from './views/exam.ts';
import { renderFlashcardsView, setFlashcardDeck } from './views/flashcards.ts';
import { renderListeningView } from './views/listening.ts';
import { renderQuizView, startWrongBookQuiz } from './views/quiz.ts';
import { renderReportView } from './views/report.ts';
import { renderReadingView } from './views/reading.ts';
import { renderSearchView } from './views/search.ts';
import { renderSpeakingView } from './views/speaking.ts';
import { renderSrsView } from './views/srs.ts';
import { renderWrongBookView } from './views/wrongbook.ts';

/** 全部导航项 */
const TABS: { key: TabKey; label: string; mobileLabel: string; icon: string; primary?: boolean }[] = [
  { key: 'flashcards', label: '闪卡', mobileLabel: '闪卡', icon: '🃏', primary: true },
  { key: 'srs', label: '复习', mobileLabel: '复习', icon: '🧠', primary: true },
  { key: 'listening', label: '听力', mobileLabel: '听力', icon: '👂', primary: true },
  { key: 'wrongbook', label: '错词本', mobileLabel: '错词', icon: '📕', primary: true },
  { key: 'reading', label: '阅读', mobileLabel: '阅读', icon: '📖' },
  { key: 'speaking', label: '口语', mobileLabel: '口语', icon: '🗣️' },
  { key: 'search', label: '查词', mobileLabel: '查词', icon: '🔍' },
  { key: 'dictation', label: '听写', mobileLabel: '听写', icon: '🎧' },
  { key: 'quiz', label: '测验', mobileLabel: '测验', icon: '✍️' },
  { key: 'exam', label: '模拟考', mobileLabel: '模考', icon: '📝' },
  { key: 'checkin', label: '打卡', mobileLabel: '打卡', icon: '📅' },
  { key: 'report', label: '周报', mobileLabel: '周报', icon: '📈' },
  { key: 'backup', label: '备份', mobileLabel: '备份', icon: '💾' },
];

const PRIMARY_TABS = TABS.filter((tab) => tab.primary);
const MORE_TABS = TABS.filter((tab) => !tab.primary);

const appRoot = document.querySelector<HTMLDivElement>('#app');
if (!appRoot) {
  throw new Error('找不到 #app 挂载节点');
}

const studyState = loadStudyState();
let activeTab: TabKey = 'flashcards';
let moreOpen = false;
let toastTimer: number | null = null;
let pwaStatus = '正在检查离线能力…';

/** 注册 Service Worker，让首次加载后的整站可离线使用 */
function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) {
    pwaStatus = '当前浏览器不支持离线缓存';
    return;
  }
  if (!import.meta.env.PROD) {
    pwaStatus = '开发模式未启用离线缓存，生产构建后可用';
    return;
  }
  const swUrl = `${import.meta.env.BASE_URL}sw.js`;
  navigator.serviceWorker
    .register(swUrl, { scope: import.meta.env.BASE_URL })
    .then(() => {
      pwaStatus = '离线可用：应用壳与词库资源已可缓存';
      if (activeTab === 'backup') renderApp();
    })
    .catch(() => {
      pwaStatus = '离线缓存注册失败，请检查网络后刷新';
      if (activeTab === 'backup') renderApp();
    });
}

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

/** 渲染单个导航按钮 */
function renderTabButton(tab: (typeof TABS)[number], kind: 'desktop' | 'mobile' | 'more', dueCount: number, wrongCount: number): string {
  const active = activeTab === tab.key ? 'active' : '';
  const badge =
    tab.key === 'wrongbook' && wrongCount > 0
      ? `<span class="${kind === 'mobile' ? 'tabbar-badge' : 'nav-dot'}">${wrongCount}</span>`
      : tab.key === 'srs' && dueCount > 0
        ? `<span class="${kind === 'mobile' ? 'tabbar-badge' : 'nav-dot'}">${dueCount}</span>`
        : '';
  if (kind === 'mobile') {
    return `
      <button type="button" class="tabbar-btn ${active}" data-tab="${tab.key}">
        <span class="tabbar-icon">${tab.icon}</span>
        <span class="tabbar-label">${tab.mobileLabel}</span>
        ${badge}
      </button>
    `;
  }
  if (kind === 'more') {
    return `
      <button type="button" class="more-sheet-btn ${active}" data-tab="${tab.key}">
        <span>${tab.icon}</span>
        <span>${tab.label}</span>
      </button>
    `;
  }
  return `
    <button type="button" class="desktop-nav-btn ${active}" data-tab="${tab.key}">
      <span>${tab.icon}</span>
      <span>${tab.label}</span>
      ${badge}
    </button>
  `;
}

/** 渲染应用外壳与当前选中的功能视图 */
function renderApp(toastMessage?: string): void {
  const streak = getStreakDays(studyState.checkinDates);
  const wrongCount = getWrongWordIds(studyState).length;
  const dueCount = getDueSrsIds(studyState).length;
  const moreActive = MORE_TABS.some((tab) => tab.key === activeTab);

  appRoot!.innerHTML = `
    <div class="app-shell">
      <header class="top-header">
        <div class="header-inner">
          <div class="brand">
            <div class="brand-logo" aria-hidden="true">{ }</div>
            <div>
              <h1 class="brand-title">编程英语小站 <span class="ver-tag">v4</span></h1>
              <p class="brand-sub">内置 ${VOCAB_COUNTS.total} 个八分类高频词 · 阅读与口语练习</p>
            </div>
          </div>

          <nav class="desktop-nav" aria-label="主导航">
            ${TABS.map((tab) => renderTabButton(tab, 'desktop', dueCount, wrongCount)).join('')}
          </nav>

          <div class="header-stats">
            <span class="mini-stat" title="今日到期复习">🧠 ${dueCount}</span>
            <span class="mini-stat" title="已掌握单词">✓ ${studyState.masteredIds.length}/${VOCAB_COUNTS.total}</span>
            <span class="mini-stat mini-stat-fire" title="连续打卡天数">🔥 ${streak}天</span>
          </div>
        </div>
      </header>

      <main class="main-content" id="view-root"></main>

      <nav class="mobile-tabbar" aria-label="底部导航">
        ${PRIMARY_TABS.map((tab) => renderTabButton(tab, 'mobile', dueCount, wrongCount)).join('')}
        <button type="button" class="tabbar-btn ${moreActive || moreOpen ? 'active' : ''}" id="btn-more-tab">
          <span class="tabbar-icon">☰</span>
          <span class="tabbar-label">更多</span>
        </button>
      </nav>

      ${
        moreOpen
          ? `
        <div class="more-sheet-mask" id="more-sheet-mask">
          <div class="more-sheet" role="dialog" aria-label="更多功能">
            <div class="more-sheet-head">
              <strong>更多 / 工具</strong>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-more-close">关闭</button>
            </div>
            <div class="more-sheet-grid">
              ${MORE_TABS.map((tab) => renderTabButton(tab, 'more', dueCount, wrongCount)).join('')}
            </div>
          </div>
        </div>
      `
          : ''
      }

      <div class="app-toast" id="app-toast" role="status" aria-live="polite"></div>
    </div>
  `;

  appRoot!.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.tab as TabKey;
      moreOpen = false;
      if (next !== activeTab) {
        activeTab = next;
        renderApp();
        window.scrollTo({ top: 0, behavior: 'instant' });
      } else {
        renderApp();
      }
    });
  });

  appRoot!.querySelector('#btn-more-tab')?.addEventListener('click', () => {
    moreOpen = !moreOpen;
    renderApp();
  });
  appRoot!.querySelector('#btn-more-close')?.addEventListener('click', () => {
    moreOpen = false;
    renderApp();
  });
  appRoot!.querySelector('#more-sheet-mask')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      moreOpen = false;
      renderApp();
    }
  });

  const viewRoot = appRoot!.querySelector<HTMLElement>('#view-root');
  if (!viewRoot) return;

  const onStateChange = (msg?: string) => renderApp(msg);

  if (activeTab === 'flashcards') {
    renderFlashcardsView(viewRoot, studyState, onStateChange);
  } else if (activeTab === 'srs') {
    renderSrsView(viewRoot, studyState, onStateChange);
  } else if (activeTab === 'listening') {
    renderListeningView(viewRoot, studyState, onStateChange);
  } else if (activeTab === 'reading') {
    renderReadingView(viewRoot, studyState, onStateChange);
  } else if (activeTab === 'speaking') {
    renderSpeakingView(viewRoot, studyState, onStateChange);
  } else if (activeTab === 'dictation') {
    renderDictationView(viewRoot, studyState, onStateChange);
  } else if (activeTab === 'quiz') {
    renderQuizView(viewRoot, studyState, onStateChange, () => {
      activeTab = 'wrongbook';
      renderApp('已打开错词本，可以听写或闪卡复习');
    });
  } else if (activeTab === 'exam') {
    renderExamView(viewRoot, studyState, onStateChange);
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
  } else if (activeTab === 'report') {
    renderReportView(viewRoot, studyState);
  } else if (activeTab === 'backup') {
    renderBackupView(viewRoot, studyState, onStateChange, pwaStatus);
  } else {
    renderSearchView(viewRoot, studyState, onStateChange);
  }

  if (toastMessage) {
    showToast(toastMessage);
  }
}

registerServiceWorker();
renderApp();
