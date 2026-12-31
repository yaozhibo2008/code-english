/**
 * 浏览器语音朗读工具（基于 Web Speech API 的 window.speechSynthesis）
 * 支持选择语速（慢速 0.75x / 正常 1.0x），并在不支持的浏览器上优雅降级
 */

/** 检测当前浏览器是否支持语音合成朗读 */
export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * 朗读英文单词
 * @param word 要朗读的英文单词
 * @param rate 语速，默认 0.95（慢速可用 0.75）
 * @returns 是否成功触发朗读
 */
export function speakWord(word: string, rate = 1.0): boolean {
  if (!isSpeechSupported()) {
    return false;
  }
  try {
    const synth = window.speechSynthesis;
    // 先取消上一次尚未播完的朗读，避免连续点击排队卡顿
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'en-US';
    utterance.rate = rate;
    utterance.pitch = 1.0;

    // 如果系统有可用的美式英语声线，优先选用
    const voices = synth.getVoices();
    const enVoice =
      voices.find((v) => v.lang === 'en-US' && v.localService) ||
      voices.find((v) => v.lang.startsWith('en-US')) ||
      voices.find((v) => v.lang.startsWith('en'));
    if (enVoice) {
      utterance.voice = enVoice;
    }

    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/**
 * 朗读一整句自然英语（听力理解模式使用）
 * 会先去掉多余标点堆叠，避免 speechSynthesis 把代码符号读得很怪
 */
export function speakSentence(sentence: string, rate = 1.0): boolean {
  const cleaned = sentence
    .replace(/[`*_#<>{}[\]|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return false;
  return speakWord(cleaned, rate);
}
