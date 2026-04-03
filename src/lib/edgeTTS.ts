/**
 * edgeTTS.ts
 *
 * Shared Edge TTS WebSocket client.
 * Used by useSpeech (production) and VoiceDemo (picker).
 */

export const VOICE_STORAGE_KEY = 'aria_tts_voice_id';
export const DEFAULT_VOICE_ID  = 'sonia-natural';

// ── Curated female voices (soft / melodious / natural) ───────────────────────
export interface VoiceOption {
  id:     string;   // Unique id (used for storage & keying)
  name:   string;   // Edge TTS voice name
  label:  string;   // Display name
  accent: string;   // Short accent tag
  style:  string;   // Character description
  lang:   string;   // xml:lang for SSML
  rate:   string;   // SSML prosody rate  e.g. '-5%'
  pitch:  string;   // SSML prosody pitch e.g. '-3%'
}

export const VOICE_OPTIONS: VoiceOption[] = [
  // ── Sonia UK variants ─────────────────────────────────────────────────────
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
  // ── Other female voices ───────────────────────────────────────────────────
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
  const saved = localStorage.getItem(VOICE_STORAGE_KEY);
  return (
    VOICE_OPTIONS.find(v => v.id === saved) ??
    VOICE_OPTIONS.find(v => v.id === DEFAULT_VOICE_ID)!
  );
}

export function saveSelectedVoice(id: string): void {
  localStorage.setItem(VOICE_STORAGE_KEY, id);
}

// ── Core fetch — calls the Supabase TTS proxy (avoids browser WebSocket origin block) ──
const TTS_FUNCTION_URL =
  `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/tts`;

export async function fetchEdgeTTS(
  text:   string,
  voice:  VoiceOption,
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
      lang:  voice.lang,
      rate:  voice.rate  ?? '-5%',
      pitch: voice.pitch ?? '-3%',
    }),
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
    throw new Error(err.error ?? `TTS request failed (${resp.status})`);
  }

  return resp.arrayBuffer();
}
