import { useRef, useCallback, useEffect, useState } from 'react';
import { VideoOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface VideoPreviewProps {
  isActive: boolean;
  onStop: () => void;
  stream: MediaStream | null;
  error?: string | null;
}

export const VideoPreview = ({ isActive, onStop, stream, error }: VideoPreviewProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  // Draggable state
  const [pos, setPos] = useState({ x: 16, y: 70 }); // default: near top-right area
  const dragStartRef = useRef<{ mx: number; my: number; px: number; py: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play();
    }
  }, [stream]);

  // Initialise position to top-right on mount / window resize
  useEffect(() => {
    const place = () => setPos({ x: window.innerWidth - 176, y: 70 });
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, []);

  const onDragStart = useCallback((clientX: number, clientY: number) => {
    dragStartRef.current = { mx: clientX, my: clientY, px: pos.x, py: pos.y };
    setDragging(true);
  }, [pos]);

  const onDragMove = useCallback((clientX: number, clientY: number) => {
    if (!dragStartRef.current) return;
    const { mx, my, px, py } = dragStartRef.current;
    const newX = Math.max(0, Math.min(window.innerWidth - 160, px + clientX - mx));
    const newY = Math.max(0, Math.min(window.innerHeight - 120, py + clientY - my));
    setPos({ x: newX, y: newY });
  }, []);

  const onDragEnd = useCallback(() => {
    dragStartRef.current = null;
    setDragging(false);
  }, []);

  // Global mouse listeners
  useEffect(() => {
    if (!dragging) return;
    const move = (e: MouseEvent) => onDragMove(e.clientX, e.clientY);
    const up = () => onDragEnd();
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
  }, [dragging, onDragMove, onDragEnd]);

  if (!isActive && !error) return null;

  return (
    <div
      className="fixed z-50"
      style={{
        left: pos.x,
        top: pos.y,
        cursor: dragging ? 'grabbing' : 'grab',
        userSelect: 'none',
        touchAction: 'none',
      }}
      onMouseDown={(e) => { e.preventDefault(); onDragStart(e.clientX, e.clientY); }}
      onTouchStart={(e) => { e.stopPropagation(); onDragStart(e.touches[0].clientX, e.touches[0].clientY); }}
      onTouchMove={(e) => { e.stopPropagation(); onDragMove(e.touches[0].clientX, e.touches[0].clientY); }}
      onTouchEnd={(e) => { e.stopPropagation(); onDragEnd(); }}
    >
      <AnimatePresence>
        {isActive && stream && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            style={{
              boxShadow: dragging
                ? '0 20px 48px rgba(0,0,0,0.55)'
                : '0 4px 20px rgba(0,0,0,0.3)',
              transition: dragging ? 'box-shadow 0.1s' : 'box-shadow 0.25s',
            }}
            className="relative rounded-xl overflow-hidden border-2 border-primary/30"
          >
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-40 h-30 object-cover rounded-xl"
              style={{ transform: 'scaleX(-1)', display: 'block' }}
            />

            {/* Stop button */}
            <button
              onClick={(e) => { e.stopPropagation(); onStop(); }}
              onMouseDown={(e) => e.stopPropagation()} // don't trigger drag
              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-destructive/80 flex items-center justify-center text-destructive-foreground hover:bg-destructive transition-colors"
            >
              <VideoOff className="w-3 h-3" />
            </button>

            {/* LIVE badge */}
            <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 bg-background/60 backdrop-blur-sm rounded-full px-2 py-0.5">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              <span className="text-[9px] text-foreground font-mono">LIVE</span>
            </div>

            {/* Drag handle icon */}
            <div className="absolute top-1.5 left-1.5 w-5 h-5 rounded-md bg-background/50 backdrop-blur-sm flex items-center justify-center pointer-events-none">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="3" cy="2" r="1" fill="currentColor" className="text-foreground/60" />
                <circle cx="7" cy="2" r="1" fill="currentColor" className="text-foreground/60" />
                <circle cx="3" cy="5" r="1" fill="currentColor" className="text-foreground/60" />
                <circle cx="7" cy="5" r="1" fill="currentColor" className="text-foreground/60" />
                <circle cx="3" cy="8" r="1" fill="currentColor" className="text-foreground/60" />
                <circle cx="7" cy="8" r="1" fill="currentColor" className="text-foreground/60" />
              </svg>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="text-[10px] text-destructive bg-destructive/10 rounded-lg px-2 py-1 max-w-[160px]">
          {error}
        </div>
      )}
    </div>
  );
};