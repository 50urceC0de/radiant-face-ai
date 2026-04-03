import { useCallback, useRef, useState } from 'react';
import { fetchEdgeTTS, getSelectedVoice } from '@/lib/edgeTTS';

// ── Hook ──────────────────────────────────────────────────────────────────────
interface UseSpeechReturn {
  speak: (text: string) => void;
  stop: () => void;
  isSpeaking: boolean;
  mouthOpenness: number;
}

export const useSpeech = (): UseSpeechReturn => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [mouthOpenness, setMouthOpenness] = useState(0);
  const animationRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const animateMouth = useCallback(() => {
    const time = Date.now() * 0.01;
    const openness =
      Math.abs(Math.sin(time * 1.2)) * 0.4 +
      Math.abs(Math.sin(time * 2.7)) * 0.3 +
      Math.abs(Math.sin(time * 0.5)) * 0.3;
    setMouthOpenness(openness);
    animationRef.current = requestAnimationFrame(animateMouth);
  }, []);

  const stopAll = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.onplay = null;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = null; }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (animationRef.current) { cancelAnimationFrame(animationRef.current); animationRef.current = null; }
    setIsSpeaking(false);
    setMouthOpenness(0);
  }, []);

  // Web Speech API fallback — tries matching saved voice name, then en-GB/en
  const fallback = useCallback((text: string) => {
    if (!('speechSynthesis' in window)) return;
    const voice = getSelectedVoice();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.92;
    utterance.pitch = 0.95;
    utterance.volume = 1.0;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find(v => v.name.toLowerCase().includes(voice.label.toLowerCase())) ||
      voices.find(v => v.lang === voice.lang) ||
      voices.find(v => v.lang.startsWith('en')) ||
      voices[0];
    if (preferred) utterance.voice = preferred;
    utterance.onstart = () => { setIsSpeaking(true); animateMouth(); };
    utterance.onend   = () => stopAll();
    utterance.onerror = () => stopAll();
    window.speechSynthesis.speak(utterance);
  }, [stopAll, animateMouth]);

  const speak = useCallback(async (text: string) => {
    stopAll();
    const ac = new AbortController();
    abortRef.current = ac;

    // Read voice from localStorage each time so picker changes take effect immediately
    const voice = getSelectedVoice();

    try {
      const buffer = await fetchEdgeTTS(text, voice, ac.signal);
      if (ac.signal.aborted) return;

      const url = URL.createObjectURL(new Blob([buffer], { type: 'audio/mpeg' }));
      blobUrlRef.current = url;

      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onplay  = () => { setIsSpeaking(true); animateMouth(); };
      audio.onended = () => stopAll();
      audio.onerror = () => fallback(text);
      await audio.play();
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return;
      fallback(text);
    }
  }, [stopAll, animateMouth, fallback]);

  return { speak, stop: stopAll, isSpeaking, mouthOpenness };
};
