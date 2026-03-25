import { useState, useCallback, useRef } from 'react';

const ANALYZE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analyze-gesture`;

// Maps edge function animation keys → animation file URLs
const ANIM_KEY_TO_URL: Record<string, string> = {
  dancing:     '/animation/Dancing.glb',
  dismiss:     '/animation/Dismissing Gesture.glb',
  catwalk:     '/animation/Catwalk Walk Forward HighKnees.glb',
  idleTwist:   '/animation/Catwalk Idle To Twist R.glb',
  climbing:    '/animation/Climbing To Top.glb',
  block:       '/animation/Body Block.glb',
  centerBlock: '/animation/Center Block.glb',
  rifle:       '/animation/Block With Rifle.glb',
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
  const throttleRef = useRef(false);

  const analyzeFrame = useCallback(async (imageDataUrl: string) => {
    // Throttle: skip if already analyzing
    if (throttleRef.current) return;
    throttleRef.current = true;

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
        const result: GestureResult = {
          gesture: data.gesture || 'neutral',
          animationUrl: animUrl,
          confidence: data.confidence || 0,
          description: data.description || '',
        };

        // Only update if confidence is reasonable
        if (result.confidence > 0.4 && result.gesture !== 'neutral') {
          setLastGesture(result);
        }
      }
    } catch (e) {
      console.error('Gesture analysis failed:', e);
    } finally {
      setIsAnalyzing(false);
      // Allow next analysis after a small delay
      setTimeout(() => { throttleRef.current = false; }, 1000);
    }
  }, []);

  return { lastGesture, isAnalyzing, analyzeFrame };
};
