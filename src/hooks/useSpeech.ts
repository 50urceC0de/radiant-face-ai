import { useCallback, useRef, useState } from 'react';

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
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const animateMouth = useCallback(() => {
    const time = Date.now() * 0.01;
    // Create a somewhat natural-looking mouth movement
    const openness = 
      Math.abs(Math.sin(time * 1.2)) * 0.4 +
      Math.abs(Math.sin(time * 2.7)) * 0.3 +
      Math.abs(Math.sin(time * 0.5)) * 0.3;
    setMouthOpenness(openness);
    animationRef.current = requestAnimationFrame(animateMouth);
  }, []);

  const speak = useCallback((text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;

      // Try to pick a good voice
      const voices = window.speechSynthesis.getVoices();
      const preferred = voices.find(v => 
        v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Daniel')
      ) || voices.find(v => v.lang.startsWith('en')) || voices[0];
      
      if (preferred) utterance.voice = preferred;

      utterance.onstart = () => {
        setIsSpeaking(true);
        animateMouth();
      };

      utterance.onend = () => {
        setIsSpeaking(false);
        setMouthOpenness(0);
        if (animationRef.current) cancelAnimationFrame(animationRef.current);
      };

      utterance.onerror = () => {
        setIsSpeaking(false);
        setMouthOpenness(0);
        if (animationRef.current) cancelAnimationFrame(animationRef.current);
      };

      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    }
  }, [animateMouth]);

  const stop = useCallback(() => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setMouthOpenness(0);
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
  }, []);

  return { speak, stop, isSpeaking, mouthOpenness };
};
