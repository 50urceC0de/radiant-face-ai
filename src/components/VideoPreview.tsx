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

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play();
    }
  }, [stream]);

  if (!isActive && !error) return null;

  return (
    <div className="absolute top-14 right-4 z-20">
      <AnimatePresence>
        {isActive && stream && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="relative rounded-xl overflow-hidden border-2 border-primary/30 shadow-lg shadow-primary/10"
          >
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-40 h-30 object-cover rounded-xl"
              style={{ transform: 'scaleX(-1)' }}
            />
            <button
              onClick={onStop}
              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-destructive/80 flex items-center justify-center text-destructive-foreground hover:bg-destructive transition-colors"
            >
              <VideoOff className="w-3 h-3" />
            </button>
            <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 bg-background/60 backdrop-blur-sm rounded-full px-2 py-0.5">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              <span className="text-[9px] text-foreground font-mono">LIVE</span>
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
