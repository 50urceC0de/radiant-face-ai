import { useState, useRef, useCallback } from 'react';
import { useIsMobile } from './use-mobile';

type View = 'avatar' | 'chat';

export function useSwipeView() {
  const isMobile = useIsMobile();
  const [activeView, setActiveView] = useState<View>('avatar');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    if (!isMobile) return;
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }, [isMobile]);

  const onTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!isMobile || !touchStartRef.current) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    // Only trigger if horizontal swipe is dominant and > 60px
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) setActiveView('chat');    // swipe left → chat
      else setActiveView('avatar');          // swipe right → avatar
    }
  }, [isMobile]);

  return { activeView, setActiveView, onTouchStart, onTouchEnd, isMobile };
}
