/**
 * edgeTTS.ts
 *
 * Shared voice utilities.
 * Browser speech synthesis is the primary playback path because
 * the server-side WebSocket TTS proxy is not reliable in this runtime.
 */

export const VOICE_STORAGE_KEY = 'aria_tts_voice_id';
export const DEFAULT_VOICE_ID = 'sonia-natural';

export interface VoiceOption {
  id: string;
  name: string;
  label: string;
  accent: string;
  style: string;
  lang: string;
  rate: string;
  pitch: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'sonia-natural',
    name: 'en-GB-SoniaNeural',
    label: 'Sonia · Natural',
    accent: 'British ★',
    style: 'Default — natural, confident & refined',
    lang: 'en-GB', rate: '-5%', pitch: '-3%',
  },
  {
    id: 'sonia-warm',
    name: 'en-GB-SoniaNeural',
    label: 'Sonia · Warm',
    accent: 'British',
    style: 'Slower pace, gentle warmth — like a close friend',
    lang: 'en-GB', rate: '-10%', pitch: '-6%',
  },
  {
    id: 'sonia-melodious',
    name: 'en-GB-SoniaNeural',
    label: 'Sonia · Melodious',
    accent: 'British',
    style: 'Soft slow delivery with a musical lifted tone',
    lang: 'en-GB', rate: '-12%', pitch: '+6%',
  },
  {
    id: 'sonia-soft',
    name: 'en-GB-SoniaNeural',
    label: 'Sonia · Soft',
    accent: 'British',
    style: 'Very calm & hushed — almost ASMR-like',
    lang: 'en-GB', rate: '-15%', pitch: '-10%',
  },
  {
    id: 'sonia-bright',
    name: 'en-GB-SoniaNeural',
    label: 'Sonia · Bright',
    accent: 'British',
    style: 'Upbeat & energetic with a bright higher pitch',
    lang: 'en-GB', rate: '0%', pitch: '+10%',
  },
  {
    id: 'libby',
    name: 'en-GB-LibbyNeural',
    label: 'Libby',
    accent: 'British',
    style: 'Warm, bright & approachable',
    lang: 'en-GB', rate: '-5%', pitch: '-2%',
  },
  {
    id: 'emily',
    name: 'en-IE-EmilyNeural',
    label: 'Emily',
    accent: 'Irish',
    style: 'Lilting, melodious & musical',
    lang: 'en-IE', rate: '-8%', pitch: '+2%',
  },
  {
    id: 'jenny',
    name: 'en-US-JennyNeural',
    label: 'Jenny',
    accent: 'American',
    style: 'Warm, conversational & friendly',
    lang: 'en-US', rate: '-5%', pitch: '-3%',
  },
  {
    id: 'aria',
    name: 'en-US-AriaNeural',
    label: 'Aria',
    accent: 'American',
    style: 'Expressive, bright & natural',
    lang: 'en-US', rate: '-5%', pitch: '0%',
  },
  {
    id: 'jane',
    name: 'en-US-JaneNeural',
    label: 'Jane',
    accent: 'American',
    style: 'Soft, calm & soothing',
    lang: 'en-US', rate: '-10%', pitch: '-4%',
  },
  {
    id: 'natasha',
    name: 'en-AU-NatashaNeural',
    label: 'Natasha',
    accent: 'Australian',
    style: 'Clear, upbeat & relaxed',
    lang: 'en-AU', rate: '-5%', pitch: '-2%',
  },
];

export function getSelectedVoice(): VoiceOption {
  if (typeof window === 'undefined') {
    return VOICE_OPTIONS.find(v => v.id === DEFAULT_VOICE_ID)!;
  }

  const saved = window.localStorage.getItem(VOICE_STORAGE_KEY);
  return (
    VOICE_OPTIONS.find(v => v.id === saved) ??
    VOICE_OPTIONS.find(v => v.id === DEFAULT_VOICE_ID)!
  );
}

export function saveSelectedVoice(id: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(VOICE_STORAGE_KEY, id);
}

export function isBrowserSpeechSupported(): boolean {
  return typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function ssmlPercentToNumber(value: string | undefined, base: number): number {
  const parsed = Number((value ?? '0%').replace('%', ''));
  return Number.isFinite(parsed) ? base + parsed / 100 : base;
}

function toSpeechRate(rate: string | undefined): number {
  return clamp(ssmlPercentToNumber(rate, 1), 0.1, 10);
}

function toSpeechPitch(pitch: string | undefined): number {
  return clamp(ssmlPercentToNumber(pitch, 1), 0, 2);
}

export function getBrowserSpeechVoice(voice: VoiceOption): SpeechSynthesisVoice | null {
  if (!isBrowserSpeechSupported()) return null;

  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const labelRoot = voice.label.split('·')[0].trim().toLowerCase();

  return (
    voices.find(v => v.name.toLowerCase() === voice.name.toLowerCase()) ??
    voices.find(v => v.name.toLowerCase().includes(labelRoot)) ??
    voices.find(v => v.lang.toLowerCase() === voice.lang.toLowerCase()) ??
    voices.find(v => v.lang.toLowerCase().startsWith(voice.lang.slice(0, 2).toLowerCase())) ??
    voices[0] ??
    null
  );
}

interface BrowserTTSOptions {
  text: string;
  voice: VoiceOption;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function speakWithBrowserTTS({
  text,
  voice,
  onStart,
  onEnd,
  onError,
}: BrowserTTSOptions): SpeechSynthesisUtterance | null {
  if (!isBrowserSpeechSupported()) return null;

  window.speechSynthesis.cancel();
  window.speechSynthesis.getVoices();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice.lang;
  utterance.rate = toSpeechRate(voice.rate);
  utterance.pitch = toSpeechPitch(voice.pitch);

  const matchedVoice = getBrowserSpeechVoice(voice);
  if (matchedVoice) {
    utterance.voice = matchedVoice;
  }

  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onError?.();

  window.speechSynthesis.speak(utterance);
  return utterance;
}

export function stopBrowserTTS(): void {
  if (!isBrowserSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

const TTS_FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/tts`;

export async function fetchEdgeTTS(
  text: string,
  voice: VoiceOption,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  const resp = await fetch(TTS_FUNCTION_URL, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
    },
    body: JSON.stringify({
      text,
      voice: voice.name,
      lang: voice.lang,
      rate: voice.rate ?? '-5%',
      pitch: voice.pitch ?? '-3%',
    }),
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
    throw new Error(err.error ?? `TTS request failed (${resp.status})`);
  }

  return resp.arrayBuffer();
}
