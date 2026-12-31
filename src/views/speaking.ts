import { ALL_VOCAB, CATEGORY_META, CATEGORY_ORDER, VOCAB_BY_ID } from '../data/index.ts';
import {
  ensureTodayDailyPlan,
  getWrongWordIds,
  recordSpeakingAttempt,
} from '../store/storage.ts';
import type { StudyState, VocabCategory, VocabItem } from '../types.ts';
import { escapeHtml, shuffle } from '../utils/html.ts';
import { speakSentence, speakWord } from '../utils/speech.ts';
import { scoreSpeech, type SpeechScoreResult } from '../utils/speech-score.ts';

type SpeakMode = 'word' | 'sentence';
type SpeakScope = 'all' | VocabCategory | 'wrongbook' | 'daily';

interface SpeakSession {
  mode: SpeakMode;
  scope: SpeakScope;
  items: VocabItem[];
  index: number;
  rate: number;
  listening: boolean;
  interim: string;
  result: SpeechScoreResult | null;
  heard: string;
}

/** 浏览器语音识别构造器（兼容 webkit 前缀） */
type RecognitionCtor = new () => SpeechRecognitionLike;

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

let session: SpeakSession | null = null;
let recognition: SpeechRecognitionLike | null = null;

/** 检测浏览器是否支持语音识别 */
export function isRecognitionSupported(): boolean {
  const w = window as Window & { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/** 生成跟读目标文本 */
function targetText(item: VocabItem, mode: SpeakMode): string {
  if (mode === 'word') return item.word;
  return `Please pronounce the word ${item.word} clearly.`;
}

/** 按筛选范围取练习词 */
function pickItems(scope: SpeakScope, studyState: StudyState): VocabItem[] {
  if (scope === 'wrongbook') {
    return getWrongWordIds(studyState)
      .map((id) => VOCAB_BY_ID.get(id))
      .filter((v): v is VocabItem => Boolean(v));
  }
  if (scope === 'daily') {
    return ensureTodayDailyPlan(studyState)
      .wordIds.map((id) => VOCAB_BY_ID.get(id))
      .filter((v): v is VocabItem => Boolean(v));
  }
  const pool = scope === 'all' ? ALL_VOCAB : ALL_VOCAB.filter((v) => v.category === scope);
  return shuffle(pool).slice(0, 12);
}

function createSession(mode: SpeakMode, scope: SpeakScope, studyState: StudyState, rate: number): SpeakSession {
  return {
    mode,
    scope,
    items: pickItems(scope, studyState),
    index: 0,
    rate,
    listening: false,
    interim: '',
    result: null,
    heard: '',
  };
}

/** 启动一次语音识别 */
function startRecognition(onDone: (text: string) => void, onInterim: (text: string) => void): boolean {
  const w = window as Window & { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return false;
  recognition = new Ctor();
  recognition.lang = 'en-US';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.onresult = (event) => {
    let text = '';
    for (let i = 0; i < event.results.length; i++) {
      text += event.results[i][0]?.transcript ?? '';
    }
    onInterim(text);
  };
  recognition.onerror = () => {
    onDone('');
  };
  recognition.onend = () => {
    const text = session?.interim || '';
    onDone(text);
  };
  recognition.start();
  return true;
}

/**
 * 渲染口语跟读评分模式
 */
export function renderSpeakingView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void
): void {
  if (!session) session = createSession('word', 'all', studyState, 1);
  const supported = isRecognitionSupported();
  const current = session.items[session.index];
  const avg =
    studyState.speakingStats.attempts > 0
      ? Math.round(studyState.speakingStats.totalScore / studyState.speakingStats.attempts)
      : 0;

  if (!current) {
    container.innerHTML = `
      <section class="view-section">
        <div class="empty-card">
          <h3>当前筛选没有可练习的单词</h3>
          <p>可以换一个分类，或先把错词加入错词本。</p>
        </div>
      </section>
    `;
    return;
  }

  const target = targetText(current, session.mode);
  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">🗣️ 口语跟读</h2>
          <p class="section-desc">先听标准发音，再跟读。系统会按识别结果给出 0–100 分。平均分 ${avg}，已练 ${studyState.speakingStats.attempts} 次。</p>
        </div>
      </div>

      <div class="pill-row">
        <button type="button" class="pill ${session.mode === 'word' ? 'active' : ''}" data-mode="word">单词跟读</button>
        <button type="button" class="pill ${session.mode === 'sentence' ? 'active' : ''}" data-mode="sentence">编程短句跟读</button>
      </div>
      <div class="pill-row">
        <button type="button" class="pill ${session.scope === 'all' ? 'active' : ''}" data-scope="all">全部</button>
        <button type="button" class="pill ${session.scope === 'wrongbook' ? 'active' : ''}" data-scope="wrongbook">错词本</button>
        <button type="button" class="pill ${session.scope === 'daily' ? 'active' : ''}" data-scope="daily">今日10词</button>
        ${CATEGORY_ORDER.map(
          (cat) => `
          <button type="button" class="pill ${session!.scope === cat ? 'active' : ''}" data-scope="${cat}">
            ${CATEGORY_META[cat].shortLabel}
          </button>
        `
        ).join('')}
      </div>
      <div class="pill-row">
        <button type="button" class="pill ${session.rate === 0.75 ? 'active' : ''}" data-rate="0.75">0.75x</button>
        <button type="button" class="pill ${session.rate === 1 ? 'active' : ''}" data-rate="1">1.0x</button>
      </div>

      <article class="listen-card">
        <div class="srs-card-top">
          <span class="badge ${CATEGORY_META[current.category].badgeClass}">${CATEGORY_META[current.category].shortLabel}</span>
          <span>${session.index + 1} / ${session.items.length}</span>
        </div>
        <h3 class="srs-word">${escapeHtml(current.word)}</h3>
        <p class="srs-phonetic">${escapeHtml(current.phonetic)}</p>
        <p>${escapeHtml(target)}</p>
        <div class="listen-play-row">
          <button type="button" class="btn btn-primary" id="btn-speak-model">🔊 听标准发音</button>
          <button type="button" class="btn btn-secondary" id="btn-speak-record" ${supported ? '' : 'disabled'}>
            ${session.listening ? '正在听…' : '🎤 开始跟读'}
          </button>
        </div>
        ${session.interim ? `<p class="listen-hint">识别中：${escapeHtml(session.interim)}</p>` : ''}
      </article>

      <div class="backup-card">
        ${
          supported
            ? '<h3>练习辅助</h3><p>如果麦克风不可用，可以用手动自评或模拟识别测试继续练习。</p>'
            : '<h3>当前浏览器不支持语音识别</h3><p>请使用 Chrome 或 Edge 打开本页，才能自动识别跟读。你也可以用下面的手动自评或模拟识别测试继续练习。</p>'
        }
        <div class="listen-play-row">
          <button type="button" class="btn btn-secondary btn-sm" data-self="90">手动自评：很好</button>
          <button type="button" class="btn btn-secondary btn-sm" data-self="75">手动自评：一般</button>
          <button type="button" class="btn btn-secondary btn-sm" data-self="55">手动自评：还需练习</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-simulate-speech">模拟识别测试</button>
        </div>
      </div>

      ${
        session.result
          ? `
        <div class="backup-card">
          <div class="grade-badge grade-${session.result.grade} grade-lg">${session.result.grade}</div>
          <h3>得分 ${session.result.score} / 100</h3>
          <p>${escapeHtml(session.result.feedback)}</p>
          <p class="srs-meta">识别结果：${escapeHtml(session.heard || '（没有听到内容）')}</p>
          <p class="speak-compare">
            ${session.result.wordMarks
              .map((m) => `<span class="${m.ok ? 'speak-ok' : 'speak-bad'}">${escapeHtml(m.text)}</span>`)
              .join(' ')}
          </p>
          <p class="speak-compare">
            ${session.result.charMarks
              .map((m) => `<span class="${m.ok ? 'speak-ok' : 'speak-bad'}">${escapeHtml(m.text)}</span>`)
              .join('')}
          </p>
          <div class="listen-play-row">
            <button type="button" class="btn btn-secondary" id="btn-speak-retry">再试一次</button>
            <button type="button" class="btn btn-primary" id="btn-speak-next">下一词</button>
          </div>
        </div>
      `
          : ''
      }
    </section>
  `;

  const applyScore = (heard: string, manualScore?: number) => {
    if (!session) return;
    const result = scoreSpeech(targetText(current, session.mode), heard);
    if (typeof manualScore === 'number') {
      result.score = manualScore;
      result.grade = manualScore >= 90 ? 'S' : manualScore >= 80 ? 'A' : manualScore >= 70 ? 'B' : 'C';
      result.feedback = '这是手动自评结果。若要自动评分，请改用 Chrome 或 Edge。';
    }
    session.heard = heard || (typeof manualScore === 'number' ? '手动自评' : '');
    session.result = result;
    session.listening = false;
    recordSpeakingAttempt(studyState, current.id, result.score);
    onStateChange(result.score < 70 ? '得分低于 70，已加入错词本' : `跟读得分 ${result.score}`);
  };

  container.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      session = createSession(btn.dataset.mode as SpeakMode, session!.scope, studyState, session!.rate);
      renderSpeakingView(container, studyState, onStateChange);
    });
  });
  container.querySelectorAll<HTMLButtonElement>('[data-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      session = createSession(session!.mode, btn.dataset.scope as SpeakScope, studyState, session!.rate);
      renderSpeakingView(container, studyState, onStateChange);
    });
  });
  container.querySelectorAll<HTMLButtonElement>('[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!session) return;
      session.rate = Number(btn.dataset.rate);
      renderSpeakingView(container, studyState, onStateChange);
    });
  });

  container.querySelector('#btn-speak-model')?.addEventListener('click', () => {
    if (session?.mode === 'word') speakWord(current.word, session.rate);
    else speakSentence(target, session?.rate ?? 1);
  });

  container.querySelector('#btn-speak-record')?.addEventListener('click', () => {
    if (!session || session.listening) return;
    session.listening = true;
    session.interim = '';
    session.result = null;
    renderSpeakingView(container, studyState, onStateChange);
    const started = startRecognition(
      (text) => applyScore(text),
      (text) => {
        if (session) session.interim = text;
      }
    );
    if (!started) onStateChange('无法启动语音识别');
  });

  container.querySelectorAll<HTMLButtonElement>('[data-self]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const manual = Number(btn.dataset.self);
      applyScore(manual >= 70 ? target : '', manual);
    });
  });

  container.querySelector('#btn-simulate-speech')?.addEventListener('click', () => {
    applyScore(target);
  });

  container.querySelector('#btn-speak-retry')?.addEventListener('click', () => {
    if (!session) return;
    session.result = null;
    session.heard = '';
    session.interim = '';
    renderSpeakingView(container, studyState, onStateChange);
  });

  container.querySelector('#btn-speak-next')?.addEventListener('click', () => {
    if (!session) return;
    session.index = (session.index + 1) % Math.max(session.items.length, 1);
    session.result = null;
    session.heard = '';
    session.interim = '';
    renderSpeakingView(container, studyState, onStateChange);
  });
}
