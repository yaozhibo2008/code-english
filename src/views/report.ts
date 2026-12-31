import { ALL_VOCAB, CATEGORY_META, CATEGORY_ORDER } from '../data/index.ts';
import { getLocalDateStr, getStreakDays } from '../store/storage.ts';
import type { DailyActivity, StudyState } from '../types.ts';
import { escapeHtml } from '../utils/html.ts';

/** 生成最近 7 天的日期字符串，从早到晚 */
function lastSevenDays(): string[] {
  const days: string[] = [];
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  for (let i = 6; i >= 0; i--) {
    const d = new Date(cursor);
    d.setDate(cursor.getDate() - i);
    days.push(getLocalDateStr(d));
  }
  return days;
}

function emptyActivity(): DailyActivity {
  return { studied: 0, reviewed: 0, reading: 0, speaking: 0, correct: 0, attempts: 0 };
}

/** 近 7 天学习趋势 SVG 柱状图 */
function renderTrendChart(state: StudyState): string {
  const days = lastSevenDays();
  const values = days.map((day) => {
    const act = state.activityLog[day] ?? emptyActivity();
    return act.studied + act.reviewed + act.reading + act.speaking;
  });
  const max = Math.max(1, ...values);
  const width = 320;
  const height = 160;
  const gap = 10;
  const barW = (width - gap * (days.length + 1)) / days.length;
  const bars = values
    .map((value, i) => {
      const h = Math.max(4, Math.round((value / max) * 100));
      const x = gap + i * (barW + gap);
      const y = 120 - h;
      const label = days[i].slice(5);
      return `
        <g class="chart-bar" data-tip="${days[i]}：学习 ${value} 次">
          <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="#38bdf8"></rect>
          <text x="${x + barW / 2}" y="140" text-anchor="middle" fill="#94a3b8" font-size="10">${label}</text>
          <text x="${x + barW / 2}" y="${Math.max(12, y - 4)}" text-anchor="middle" fill="#e2e8f0" font-size="10">${value}</text>
        </g>
      `;
    })
    .join('');
  return `
    <svg class="report-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="近7天学习趋势">
      <line x1="8" y1="120" x2="312" y2="120" stroke="#334669"></line>
      ${bars}
    </svg>
  `;
}

/** 八大分类掌握度横向条形图 */
function renderMasteryChart(state: StudyState): string {
  const mastered = new Set(state.masteredIds);
  const rows = CATEGORY_ORDER.map((cat) => {
    const total = ALL_VOCAB.filter((v) => v.category === cat).length;
    const done = ALL_VOCAB.filter((v) => v.category === cat && mastered.has(v.id)).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { cat, pct, done, total };
  });
  const height = rows.length * 28 + 8;
  const bars = rows
    .map((row, i) => {
      const y = 8 + i * 28;
      const w = Math.round((row.pct / 100) * 180);
      return `
        <g class="chart-bar" data-tip="${CATEGORY_META[row.cat].label}：${row.done}/${row.total}（${row.pct}%）">
          <text x="0" y="${y + 12}" fill="#cbd5e1" font-size="11">${CATEGORY_META[row.cat].shortLabel}</text>
          <rect x="78" y="${y}" width="180" height="14" rx="7" fill="#1c2742"></rect>
          <rect x="78" y="${y}" width="${w}" height="14" rx="7" fill="#34d399"></rect>
          <text x="266" y="${y + 12}" fill="#e2e8f0" font-size="11">${row.pct}%</text>
        </g>
      `;
    })
    .join('');
  return `
    <svg class="report-chart" viewBox="0 0 310 ${height}" role="img" aria-label="八大分类掌握度">
      ${bars}
    </svg>
  `;
}

/**
 * 渲染学习周报：趋势图、分类掌握度和本周汇总
 */
export function renderReportView(container: HTMLElement, state: StudyState): void {
  const days = lastSevenDays();
  const week = days.map((day) => state.activityLog[day] ?? emptyActivity());
  const totalActions = week.reduce((sum, day) => sum + day.studied + day.reviewed + day.reading + day.speaking, 0);
  const attempts = week.reduce((sum, day) => sum + day.attempts, 0);
  const correct = week.reduce((sum, day) => sum + day.correct, 0);
  const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
  const speakingAvg =
    state.speakingStats.attempts > 0 ? Math.round(state.speakingStats.totalScore / state.speakingStats.attempts) : 0;
  const readingDone = Object.keys(state.readingProgress).length;
  const streak = getStreakDays(state.checkinDates);

  const mastered = new Set(state.masteredIds);
  const weak = CATEGORY_ORDER.map((cat) => {
    const total = ALL_VOCAB.filter((v) => v.category === cat).length;
    const done = ALL_VOCAB.filter((v) => v.category === cat && mastered.has(v.id)).length;
    const pct = total > 0 ? done / total : 0;
    return { cat, pct };
  })
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 3);

  const advice =
    weak.length === 0
      ? '继续保持每日复习。'
      : `下周优先复习：${weak.map((w) => CATEGORY_META[w.cat].shortLabel).join('、')}。建议每天先做间隔复习，再补 1 篇阅读或 1 轮口语。`;

  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">📈 学习周报</h2>
          <p class="section-desc">根据最近 7 天的真实学习记录生成。点击或悬停图表可查看当日明细。</p>
        </div>
      </div>

      <div class="srs-stats-grid">
        <div class="srs-stat-card"><div class="srs-stat-num">${totalActions}</div><div class="srs-stat-label">本周学习总次数</div></div>
        <div class="srs-stat-card"><div class="srs-stat-num">${streak}</div><div class="srs-stat-label">连续打卡天数</div></div>
        <div class="srs-stat-card"><div class="srs-stat-num">${accuracy}%</div><div class="srs-stat-label">综合正确率</div></div>
        <div class="srs-stat-card"><div class="srs-stat-num">${speakingAvg}</div><div class="srs-stat-label">口语平均分</div></div>
        <div class="srs-stat-card"><div class="srs-stat-num">${readingDone}</div><div class="srs-stat-label">阅读完成篇数</div></div>
      </div>

      <div class="backup-card">
        <h3>近 7 天学习趋势</h3>
        ${renderTrendChart(state)}
        <p class="chart-tip" id="chart-tip">点击柱子查看当天学习次数</p>
      </div>

      <div class="backup-card">
        <h3>八大分类掌握度</h3>
        ${renderMasteryChart(state)}
      </div>

      <div class="backup-card">
        <h3>薄弱分类 Top 3</h3>
        ${weak
          .map(
            (w) => `
          <div class="exam-cat-row">
            <span>${escapeHtml(CATEGORY_META[w.cat].label)}</span>
            <span>${Math.round(w.pct * 100)}%</span>
          </div>
        `
          )
          .join('')}
        <p class="section-desc">${escapeHtml(advice)}</p>
      </div>
    </section>
  `;

  const tip = container.querySelector('#chart-tip');
  container.querySelectorAll<SVGElement>('.chart-bar rect, .chart-bar').forEach((bar) => {
    const show = () => {
      const group = bar.closest('.chart-bar') as HTMLElement | SVGElement | null;
      const text = (group as HTMLElement | null)?.dataset?.tip || bar.getAttribute('data-tip') || '';
      if (tip) tip.textContent = text;
    };
    bar.addEventListener('click', show);
    bar.addEventListener('mouseenter', show);
  });
}
