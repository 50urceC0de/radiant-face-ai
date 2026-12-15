import { useCallback, useRef, useState } from 'react';
import {
  getSelectedVoice,
  isBrowserSpeechSupported,
  speakWithBrowserTTS,
  stopBrowserTTS,
} from '@/lib/edgeTTS';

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

  const animateMouth = useCallback(() => {
    const time = Date.now() * 0.01;
    const openness =
      Math.abs(Math.sin(time * 1.2)) * 0.4 +
      Math.abs(Math.sin(time * 2.7)) * 0.3 +
      Math.abs(Math.sin(time * 0.5)) * 0.3;
    setMouthOpenness(openness);
    animationRef.current = requestAnimationFrame(animateMouth);
  }, []);

  const resetSpeechState = useCallback(() => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    setIsSpeaking(false);
    setMouthOpenness(0);
  }, []);

  const stopAll = useCallback(() => {
    stopBrowserTTS();
    resetSpeechState();
  }, [resetSpeechState]);

  const speak = useCallback((text: string) => {
    stopAll();

    if (!isBrowserSpeechSupported()) {
      return;
    }

    speakWithBrowserTTS({
      text,
      voice: getSelectedVoice(),
      onStart: () => {
        setIsSpeaking(true);
        animateMouth();
      },
      onEnd: resetSpeechState,
      onError: resetSpeechState,
    });
  }, [animateMouth, resetSpeechState, stopAll]);

  return { speak, stop: stopAll, isSpeaking, mouthOpenness };
};
