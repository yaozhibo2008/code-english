import { ALL_VOCAB, CATEGORY_META, VOCAB_BY_ID } from '../data/index.ts';
import {
  completeTodayCheckin,
  ensureTodayDailyPlan,
  getLocalDateStr,
  getStreakDays,
  getWrongWordIds,
  isCheckedInToday,
  markWordMastered,
} from '../store/storage.ts';
import type { StudyState, VocabItem } from '../types.ts';
import { escapeHtml, highlightWordInCode } from '../utils/html.ts';
import { speakWord } from '../utils/speech.ts';

/** 构建当月打卡日历网格 HTML */
function renderMonthCalendar(checkinDates: readonly string[]): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayStr = getLocalDateStr(now);
  const checkinSet = new Set(checkinDates);

  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];

  const cells: string[] = [];
  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push('<div class="cal-cell cal-empty"></div>');
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isToday = dateStr === todayStr;
    const isChecked = checkinSet.has(dateStr);
    const classes = ['cal-cell'];
    if (isToday) classes.push('cal-today');
    if (isChecked) classes.push('cal-checked');

    cells.push(`
      <div class="${classes.join(' ')}" title="${dateStr}${isChecked ? '（已打卡）' : ''}">
        <span class="cal-day-num">${day}</span>
        ${isChecked ? '<span class="cal-dot" aria-label="已打卡">✓</span>' : ''}
      </div>
    `);
  }

  return `
    <div class="calendar-card">
      <div class="calendar-header">
        <h3>📅 ${year} 年 ${month + 1} 月打卡日历</h3>
        <span class="calendar-legend">
          <span class="legend-dot legend-checked"></span>已打卡
          <span class="legend-dot legend-today"></span>今天
        </span>
      </div>
      <div class="cal-weekdays">
        ${weekdays.map((w) => `<div class="cal-weekday">${w}</div>`).join('')}
      </div>
      <div class="cal-grid">
        ${cells.join('')}
      </div>
    </div>
  `;
}

/**
 * 渲染每日打卡与今日推荐 10 词视图
 */
export function renderCheckinView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void,
  actions: {
    onStartDailyFlashcards: () => void;
    onStartDailyDictation: () => void;
  }
): void {
  const plan = ensureTodayDailyPlan(studyState);
  const dailyWords = plan.wordIds
    .map((id) => VOCAB_BY_ID.get(id))
    .filter((v): v is VocabItem => Boolean(v));

  const streak = getStreakDays(studyState.checkinDates);
  const checkedToday = isCheckedInToday(studyState);
  const wrongCount = getWrongWordIds(studyState).length;
  const studiedCount = dailyWords.filter(
    (w) => plan.studiedIds.includes(w.id) || studyState.masteredIds.includes(w.id)
  ).length;

  container.innerHTML = `
    <section class="view-section">
      <div class="checkin-hero">
        <div class="checkin-hero-top">
          <div>
            <div class="hero-kicker">每日 10 词 · 积少成多</div>
            <h2 class="hero-title">
              已连续打卡 <span class="hero-streak-num">${streak}</span> 天
            </h2>
            <p class="hero-sub">
              今天从四大分类为你均衡挑选了 <strong>${dailyWords.length}</strong> 个新词，背完点按钮打卡！
            </p>
          </div>
          <div class="checkin-cta-group">
            <button
              type="button"
              class="btn-primary btn-lg ${checkedToday ? 'btn-checked-done' : ''}"
              id="checkin-submit-btn"
              ${checkedToday ? 'disabled' : ''}
            >
              ${checkedToday ? '✓ 今日已打卡' : '✨ 完成今日打卡'}
            </button>
            <button type="button" class="btn-secondary btn-lg" id="checkin-study-fc-btn">
              🃏 闪卡背今日 10 词
            </button>
            <button type="button" class="btn-secondary btn-lg" id="checkin-study-dict-btn">
              🎧 听写今日 10 词
            </button>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-box">
            <div class="stat-val">${streak}</div>
            <div class="stat-lbl">连续打卡(天)</div>
          </div>
          <div class="stat-box">
            <div class="stat-val">${studyState.checkinDates.length}</div>
            <div class="stat-lbl">累计打卡(天)</div>
          </div>
          <div class="stat-box">
            <div class="stat-val">${studyState.masteredIds.length}<span>/${ALL_VOCAB.length}</span></div>
            <div class="stat-lbl">已掌握单词</div>
          </div>
          <div class="stat-box">
            <div class="stat-val">${wrongCount}</div>
            <div class="stat-lbl">错词本待复习</div>
          </div>
        </div>
      </div>

      <div class="checkin-layout">
        <div class="daily-words-panel">
          <div class="panel-head">
            <h3>📖 今日推荐 10 个新词</h3>
            <span class="panel-meta">今日已学 ${studiedCount} / ${dailyWords.length}</span>
          </div>
          <div class="daily-word-list">
            ${dailyWords
              .map((item, idx) => {
                const mastered = studyState.masteredIds.includes(item.id);
                return `
                  <details class="daily-word-card ${mastered ? 'daily-word-done' : ''}">
                    <summary class="daily-word-summary">
                      <div class="daily-word-left">
                        <span class="daily-num">${idx + 1}</span>
                        <div>
                          <div class="daily-word-en">
                            <strong>${escapeHtml(item.word)}</strong>
                            <span class="fc-phonetic-inline">${escapeHtml(item.phonetic)}</span>
                          </div>
                          <div class="daily-word-zh">${escapeHtml(item.meaning)}</div>
                        </div>
                      </div>
                      <span class="badge ${CATEGORY_META[item.category].badgeClass}">
                        ${CATEGORY_META[item.category].shortLabel}
                      </span>
                    </summary>
                    <div class="daily-word-detail">
                      <div class="code-box">
                        <pre class="code-pre"><code>${highlightWordInCode(item.example, item.word)}</code></pre>
                        <div class="code-zh">${escapeHtml(item.exampleZh)}</div>
                      </div>
                      <div class="daily-word-actions">
                        <button
                          type="button"
                          class="btn-secondary btn-sm"
                          data-daily-speak="${escapeHtml(item.word)}"
                        >
                          🔊 朗读
                        </button>
                        <button
                          type="button"
                          class="btn-success-soft btn-sm"
                          data-daily-master="${item.id}"
                        >
                          ${mastered ? '✓ 已掌握' : '✓ 记住了，标为掌握'}
                        </button>
                      </div>
                    </div>
                  </details>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="calendar-panel">
          ${renderMonthCalendar(studyState.checkinDates)}
        </div>
      </div>
    </section>
  `;

  container.querySelector('#checkin-submit-btn')?.addEventListener('click', () => {
    const isFirst = completeTodayCheckin(studyState);
    if (isFirst) {
      const nextStreak = getStreakDays(studyState.checkinDates);
      onStateChange(`打卡成功！已连续坚持 ${nextStreak} 天 🎉`);
    }
  });

  container.querySelector('#checkin-study-fc-btn')?.addEventListener('click', actions.onStartDailyFlashcards);
  container.querySelector('#checkin-study-dict-btn')?.addEventListener('click', actions.onStartDailyDictation);

  container.querySelectorAll<HTMLButtonElement>('[data-daily-speak]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ok = speakWord(btn.dataset.dailySpeak!, 0.95);
      if (!ok) onStateChange('当前浏览器不支持语音朗读');
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-daily-master]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.dailyMaster!;
      const item = VOCAB_BY_ID.get(id);
      markWordMastered(studyState, id);
      onStateChange(item ? `「${item.word}」已标记为掌握` : '已标记掌握');
    });
  });
}
