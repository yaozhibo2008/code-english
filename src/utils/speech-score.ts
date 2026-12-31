/**
 * 口语评分工具：规范化文本，并用编辑距离计算单词级与字符级相似度
 */

/** 去掉标点并转成小写，便于对比识别结果 */
export function normalizeSpeech(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 计算两个序列的 Levenshtein 编辑距离 */
export function levenshtein(a: readonly string[] | string, b: readonly string[] | string): number {
  const left = typeof a === 'string' ? [...a] : [...a];
  const right = typeof b === 'string' ? [...b] : [...b];
  const rows = left.length + 1;
  const cols = right.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i++) dp[i][0] = i;
  for (let j = 0; j < cols; j++) dp[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[left.length][right.length];
}

/** 把距离转成 0-1 相似度 */
function similarity(distance: number, maxLen: number): number {
  if (maxLen <= 0) return 1;
  return Math.max(0, 1 - distance / maxLen);
}

export interface SpeechScoreResult {
  score: number;
  grade: 'S' | 'A' | 'B' | 'C';
  wordMarks: { text: string; ok: boolean }[];
  charMarks: { text: string; ok: boolean }[];
  feedback: string;
}

/** 按目标文本给识别结果打分，并生成逐词/逐字对比 */
export function scoreSpeech(target: string, recognized: string): SpeechScoreResult {
  const targetNorm = normalizeSpeech(target);
  const heardNorm = normalizeSpeech(recognized);
  const targetWords = targetNorm ? targetNorm.split(' ') : [];
  const heardWords = heardNorm ? heardNorm.split(' ') : [];
  const wordDist = levenshtein(targetWords, heardWords);
  const charDist = levenshtein(targetNorm.replace(/\s/g, ''), heardNorm.replace(/\s/g, ''));
  const wordSim = similarity(wordDist, Math.max(targetWords.length, heardWords.length, 1));
  const charSim = similarity(charDist, Math.max(targetNorm.replace(/\s/g, '').length, heardNorm.replace(/\s/g, '').length, 1));
  const score = Math.round((wordSim * 0.6 + charSim * 0.4) * 100);
  const grade: SpeechScoreResult['grade'] = score >= 90 ? 'S' : score >= 80 ? 'A' : score >= 70 ? 'B' : 'C';

  const heardSet = new Set(heardWords);
  const wordMarks = targetWords.map((text) => ({ text, ok: heardSet.has(text) }));
  const heardChars = heardNorm.replace(/\s/g, '');
  const charMarks = [...targetNorm.replace(/\s/g, '')].map((text, i) => ({
    text,
    ok: heardChars[i] === text,
  }));

  let feedback = '发音很接近目标，继续保持。';
  if (score < 70) feedback = '识别结果和目标差距较大，建议先听标准朗读，再放慢速度跟读。';
  else if (score < 80) feedback = '大体正确，但仍有漏读或含糊的音节，可以再练一次。';
  else if (score < 90) feedback = '不错，注意把每个单词读完整。';

  return { score, grade, wordMarks, charMarks, feedback };
}
