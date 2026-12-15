import { Platform } from 'react-native';

export function canSpeakMandarin(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' &&
    typeof window.speechSynthesis?.speak === 'function' && typeof SpeechSynthesisUtterance === 'function';
}

export function speakMandarin(text: string): void {
  if (!canSpeakMandarin() || !text.trim()) return;
  const speech = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = speech.getVoices();
  utterance.lang = 'zh-CN';
  utterance.voice = voices.find(voice => voice.lang.toLowerCase() === 'zh-cn')
    ?? voices.find(voice => /^zh[-_]hans/i.test(voice.lang)) ?? null;
  utterance.rate = .86;
  speech.cancel();
  speech.speak(utterance);
}
