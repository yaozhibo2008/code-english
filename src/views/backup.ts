import {
  buildBackupFile,
  getLocalDateStr,
  mergeBackup,
  parseBackupJson,
  restoreBackup,
  type BackupPreview,
} from '../store/storage.ts';
import type { StudyBackupFile, StudyState } from '../types.ts';
import { escapeHtml } from '../utils/html.ts';

let pendingBackup: StudyBackupFile | null = null;
let pendingPreview: BackupPreview | null = null;
let statusMessage = '';

/** 触发浏览器下载 JSON 备份文件 */
function downloadBackup(state: StudyState): void {
  const backup = buildBackupFile(state);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `code-english-backup-${getLocalDateStr()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * 渲染学习数据导出 / 导入页面
 * 支持严格校验、预览统计，以及覆盖恢复或安全合并
 */
export function renderBackupView(
  container: HTMLElement,
  studyState: StudyState,
  onStateChange: (toast?: string) => void,
  pwaStatus = ''
): void {
  container.innerHTML = `
    <section class="view-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">💾 数据备份</h2>
          <p class="section-desc">导出或导入学习进度，包括间隔复习、已掌握、错词本、打卡日历、考试历史和每日进度。</p>
        </div>
      </div>

      ${pwaStatus ? `<div class="pwa-status-badge">${escapeHtml(pwaStatus)}</div>` : ''}

      <div class="backup-card">
        <h3>导出当前进度</h3>
        <p>会下载一份带日期的 JSON 文件，可保存到网盘或另一台设备。</p>
        <button type="button" class="btn btn-primary btn-full" id="btn-export-json">导出 JSON 备份</button>
      </div>

      <div class="backup-card">
        <h3>导入备份文件</h3>
        <p>先选择文件并查看预览，再决定覆盖恢复或合并到当前进度。</p>
        <input type="file" id="input-import-json" accept="application/json,.json" />
        ${
          pendingPreview
            ? `
          <div class="backup-preview">
            <p>导出时间：${escapeHtml(pendingPreview.exportedAt)}</p>
            <p>已掌握 ${pendingPreview.mastered} · 错词 ${pendingPreview.wrong} · 打卡 ${pendingPreview.checkins} 天</p>
            <p>复习卡片 ${pendingPreview.srs} · 考试记录 ${pendingPreview.exams}</p>
            <div class="backup-actions">
              <button type="button" class="btn btn-primary" id="btn-restore-backup">覆盖恢复</button>
              <button type="button" class="btn btn-secondary" id="btn-merge-backup">合并导入</button>
            </div>
          </div>
        `
            : ''
        }
        ${statusMessage ? `<p class="backup-status">${escapeHtml(statusMessage)}</p>` : ''}
      </div>
    </section>
  `;

  container.querySelector('#btn-export-json')?.addEventListener('click', () => {
    downloadBackup(studyState);
    statusMessage = '备份文件已开始下载。';
    onStateChange('已导出学习数据 JSON');
  });

  container.querySelector('#input-import-json')?.addEventListener('change', async (ev) => {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseBackupJson(text);
    if (!parsed.ok) {
      pendingBackup = null;
      pendingPreview = null;
      statusMessage = parsed.error;
      renderBackupView(container, studyState, onStateChange, pwaStatus);
      return;
    }
    pendingBackup = parsed.data;
    pendingPreview = parsed.preview;
    statusMessage = '校验通过，请选择覆盖恢复或合并导入。';
    renderBackupView(container, studyState, onStateChange, pwaStatus);
  });

  container.querySelector('#btn-restore-backup')?.addEventListener('click', () => {
    if (!pendingBackup) return;
    restoreBackup(studyState, pendingBackup);
    pendingBackup = null;
    pendingPreview = null;
    statusMessage = '已用备份覆盖当前学习进度。';
    onStateChange('备份已覆盖恢复');
  });

  container.querySelector('#btn-merge-backup')?.addEventListener('click', () => {
    if (!pendingBackup) return;
    mergeBackup(studyState, pendingBackup);
    pendingBackup = null;
    pendingPreview = null;
    statusMessage = '已将备份合并进当前学习进度。';
    onStateChange('备份已合并导入');
  });
}
