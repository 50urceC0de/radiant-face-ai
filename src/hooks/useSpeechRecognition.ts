import { useState, useCallback, useRef, useEffect } from 'react';

interface UseSpeechRecognitionReturn {
  isListening: boolean;
  transcript: string;
  startListening: () => void;
  stopListening: () => void;
  finalTranscript: string;
  clearFinalTranscript: () => void;
}

const SILENCE_TIMEOUT_MS = 5000; // 5 seconds of silence before finalizing

export const useSpeechRecognition = (): UseSpeechRecognitionReturn => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const accumulatedRef = useRef('');

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const finalize = useCallback(() => {
    clearSilenceTimer();
    const text = accumulatedRef.current.trim();
    if (text) {
      setFinalTranscript(text);
    }
    // Stop recognition after finalizing
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  }, [clearSilenceTimer]);

  const resetSilenceTimer = useCallback(() => {
    clearSilenceTimer();
    silenceTimerRef.current = setTimeout(finalize, SILENCE_TIMEOUT_MS);
  }, [clearSilenceTimer, finalize]);

  const clearFinalTranscript = useCallback(() => {
    setFinalTranscript('');
    accumulatedRef.current = '';
  }, []);

  const stopListening = useCallback(() => {
    clearSilenceTimer();
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    // Finalize whatever we have
    const text = accumulatedRef.current.trim();
    if (text) {
      setFinalTranscript(text);
    }
  }, [clearSilenceTimer]);

  const startListening = useCallback(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('Speech recognition not supported');
      return;
    }

    // Reset state
    accumulatedRef.current = '';
    setTranscript('');
    setFinalTranscript('');

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event: any) => {
      let fullTranscript = '';
      for (let i = 0; i < event.results.length; i++) {
        fullTranscript += event.results[i][0].transcript;
      }
      accumulatedRef.current = fullTranscript;
      setTranscript(fullTranscript);
      // Reset the 5s silence timer on every new speech result
      resetSilenceTimer();
    };

    recognition.onerror = () => {
      clearSilenceTimer();
      setIsListening(false);
    };

    recognition.onend = () => {
      clearSilenceTimer();
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    // Start initial silence timer
    resetSilenceTimer();
  }, [resetSilenceTimer, clearSilenceTimer]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearSilenceTimer();
      if (recognitionRef.current) recognitionRef.current.stop();
    };
  }, [clearSilenceTimer]);

  return { isListening, transcript, finalTranscript, clearFinalTranscript, startListening, stopListening };
};
