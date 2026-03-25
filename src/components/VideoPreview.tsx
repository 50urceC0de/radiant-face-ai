import { useState, useRef, useCallback, useEffect } from 'react';
import { Video, VideoOff, Camera } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface VideoPreviewProps {
  onFrame?: (imageDataUrl: string) => void;
  captureIntervalMs?: number;
}

export const VideoPreview = ({ onFrame, captureIntervalMs = 5000 }: VideoPreviewProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startCamera = useCallback(async () => {
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setIsActive(true);
    } catch (e) {
      console.error('Camera access failed:', e);
      setError('Camera access denied');
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsActive(false);
  }, []);

  // Capture frames periodically
  useEffect(() => {
    if (!isActive || !onFrame) return;

    const captureFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, 320, 240);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
      onFrame(dataUrl);
    };

    intervalRef.current = setInterval(captureFrame, captureIntervalMs);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isActive, onFrame, captureIntervalMs]);

  // Cleanup on unmount
  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  return (
    <div className="absolute top-4 right-4 z-20">
      <AnimatePresence>
        {isActive ? (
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
              className="w-40 h-30 object-cover rounded-xl mirror"
              style={{ transform: 'scaleX(-1)' }}
            />
            <button
              onClick={stopCamera}
              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-destructive/80 flex items-center justify-center text-destructive-foreground hover:bg-destructive transition-colors"
            >
              <VideoOff className="w-3 h-3" />
            </button>
            <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 bg-background/60 backdrop-blur-sm rounded-full px-2 py-0.5">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              <span className="text-[9px] text-foreground font-mono">LIVE</span>
            </div>
          </motion.div>
        ) : (
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onClick={startCamera}
            className="w-10 h-10 rounded-full bg-card/80 backdrop-blur-sm border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-card transition-all shadow-md"
            title="Start video chat"
          >
            <Camera className="w-4 h-4" />
          </motion.button>
        )}
      </AnimatePresence>
      {error && (
        <div className="mt-2 text-[10px] text-destructive bg-destructive/10 rounded-lg px-2 py-1 max-w-[160px]">
          {error}
        </div>
      )}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};
