/**
 * 通用工具函数：HTML 转义、代码高亮、数组洗牌
 */

/**
 * 转义 HTML 特殊字符，防止代码例句里的 <div>、<input> 被浏览器当成真实标签解析
 */
export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 在代码例句中高亮目标英文单词（忽略大小写）
 * 先做 HTML 转义，再用正则替换包裹 <mark> 标签，保证安全且清晰
 */
export function highlightWordInCode(code: string, word: string): string {
  const safeCode = escapeHtml(code);
  const escapedWord = word.replace(/[.*+?^${}()|[]\]/g, '\$&');
  const regex = new RegExp(`(${escapedWord})`, 'gi');
  return safeCode.replace(regex, '<mark class="code-hl">$1</mark>');
}

/**
 * Fisher-Yates 洗牌算法：返回打乱顺序后的新数组（不修改原数组）
 */
export function shuffle<T>(list: readonly T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
