import { useState, useCallback, useRef } from 'react';

const ANALYZE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analyze-gesture`;
const DEBOUNCE_MS = 8000; // Minimum 8s between API calls

const ANIM_KEY_TO_URL: Record<string, string> = {
  dancing:     '/animation/Dancing.glb',
  dismiss:     '/animation/Dismissing-Gesture.glb',
  catwalk:     '/animation/Catwalk-Walk-Forward-HighKnees.glb',
  idleTwist:   '/animation/Catwalk-Idle-To-Twist-R.glb',
  climbing:    '/animation/Climbing-To-Top.glb',
  block:       '/animation/Body-Block.glb',
  centerBlock: '/animation/Center-Block.glb',
  rifle:       '/animation/Block-With-Rifle.glb',
  none:        'none',
};

interface GestureResult {
  gesture: string;
  animationUrl: string;
  confidence: number;
  description: string;
}

export const useGestureDetection = () => {
  const [lastGesture, setLastGesture] = useState<GestureResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const busyRef = useRef(false);
  const lastCallRef = useRef(0);
  const pendingRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const doAnalyze = useCallback(async (imageDataUrl: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    lastCallRef.current = Date.now();
    setIsAnalyzing(true);

    try {
      const resp = await fetch(ANALYZE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ image: imageDataUrl }),
      });

      if (resp.ok) {
        const data = await resp.json();
        const animUrl = ANIM_KEY_TO_URL[data.animation] || 'none';
        if ((data.confidence || 0) > 0.4 && data.gesture !== 'neutral') {
          setLastGesture({
            gesture: data.gesture || 'neutral',
            animationUrl: animUrl,
            confidence: data.confidence || 0,
            description: data.description || '',
          });
        }
      }
    } catch (e) {
      console.error('Gesture analysis failed:', e);
    } finally {
      setIsAnalyzing(false);
      busyRef.current = false;
    }
  }, []);

  const analyzeFrame = useCallback((imageDataUrl: string) => {
    const now = Date.now();
    const elapsed = now - lastCallRef.current;

    if (elapsed >= DEBOUNCE_MS && !busyRef.current) {
      doAnalyze(imageDataUrl);
    } else {
      // Store latest frame; schedule call after debounce window
      pendingRef.current = imageDataUrl;
      if (!timerRef.current) {
        const wait = Math.max(DEBOUNCE_MS - elapsed, 1000);
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          if (pendingRef.current && !busyRef.current) {
            const frame = pendingRef.current;
            pendingRef.current = null;
            doAnalyze(frame);
          }
        }, wait);
      }
    }
  }, [doAnalyze]);

  return { lastGesture, isAnalyzing, analyzeFrame };
};
