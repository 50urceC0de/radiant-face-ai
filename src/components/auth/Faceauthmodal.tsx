/**
 * FaceAuthModal.tsx
 *
 * Self-contained modal for face registration and authentication.
 * Renders live camera feed, liveness challenge instructions,
 * progress indicators, and result states.
 *
 * Usage:
 *   <FaceAuthModal
 *     mode="register" | "authenticate"
 *     onSuccess={(verified) => ...}
 *     onClose={() => ...}
 *   />
 */

import { useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Eye, ScanFace, ShieldCheck, ShieldX, Loader2 } from 'lucide-react';
import { useFaceAuth, FaceAuthStatus } from '../../hooks/Usefaceauth';

interface FaceAuthModalProps {
  mode:      'register' | 'authenticate';
  onSuccess: (verified: boolean) => void;
  onClose:   () => void;
}

// ── Status metadata ──────────────────────────────────────────────────────────
const STATUS_META: Record<FaceAuthStatus, { label: string; color: string }> = {
  idle:           { label: 'Ready',           color: 'text-muted-foreground' },
  loading_models: { label: 'Loading models…', color: 'text-primary' },
  liveness:       { label: 'Liveness check',  color: 'text-amber-400' },
  capturing:      { label: 'Scanning face…',  color: 'text-primary' },
  processing:     { label: 'Processing…',     color: 'text-primary' },
  success:        { label: 'Verified ✓',       color: 'text-green-400' },
  error:          { label: 'Failed',           color: 'text-destructive' },
};

// ── Component ────────────────────────────────────────────────────────────────
export const FaceAuthModal = ({ mode, onSuccess, onClose }: FaceAuthModalProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const { state, register, authenticate, reset } = useFaceAuth(videoRef);

  // Start camera on mount
  useEffect(() => {
    let active = true;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: 480, height: 360 } })
      .then((stream) => {
        if (!active) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      })
      .catch(() => {/* handled by hook */});

    return () => {
      active = false;
      streamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  // Fire on success
  useEffect(() => {
    if (state.status === 'success') {
      const timer = setTimeout(() => onSuccess(state.verified), 1200);
      return () => clearTimeout(timer);
    }
  }, [state.status, state.verified, onSuccess]);

  const handleStart = () => {
    reset();
    if (mode === 'register') register();
    else authenticate();
  };

  const meta = STATUS_META[state.status];
  const isRunning = ['loading_models', 'liveness', 'capturing', 'processing'].includes(state.status);
  const progress = state.liveness?.completedCount ?? 0; // 0, 1, 2

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div
          className="relative w-[360px] rounded-2xl border border-border/40 bg-card/90 backdrop-blur-xl shadow-2xl overflow-hidden"
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.92, opacity: 0 }}
          transition={{ type: 'spring', damping: 20, stiffness: 260 }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-border/30">
            <div className="flex items-center gap-2">
              <ScanFace className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">
                {mode === 'register' ? 'Register Face' : 'Face Authentication'}
              </span>
            </div>
            <button
              onClick={onClose}
              className="w-6 h-6 rounded-md hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Camera feed */}
          <div className="relative mx-5 mt-5 rounded-xl overflow-hidden bg-black aspect-[4/3]">
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-full h-full object-cover"
              style={{ transform: 'scaleX(-1)' }}
            />

            {/* Scan overlay */}
            <div className="absolute inset-0 pointer-events-none">
              {/* Corner brackets */}
              {[
                'top-3 left-3 border-t-2 border-l-2 rounded-tl-lg',
                'top-3 right-3 border-t-2 border-r-2 rounded-tr-lg',
                'bottom-3 left-3 border-b-2 border-l-2 rounded-bl-lg',
                'bottom-3 right-3 border-b-2 border-r-2 rounded-br-lg',
              ].map((cls, i) => (
                <div
                  key={i}
                  className={`absolute w-6 h-6 ${cls} ${
                    state.status === 'success' ? 'border-green-400' :
                    state.status === 'error'   ? 'border-destructive' :
                    isRunning                  ? 'border-primary animate-pulse' :
                    'border-white/30'
                  }`}
                />
              ))}

              {/* Scanning line */}
              {isRunning && (
                <motion.div
                  className="absolute left-3 right-3 h-px bg-primary/60"
                  initial={{ top: '10%' }}
                  animate={{ top: ['10%', '90%', '10%'] }}
                  transition={{ duration: 2.5, repeat: Infinity, ease: 'linear' }}
                />
              )}

              {/* Result overlay */}
              {state.status === 'success' && (
                <motion.div
                  className="absolute inset-0 flex items-center justify-center bg-green-500/20"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  <ShieldCheck className="w-12 h-12 text-green-400 drop-shadow-lg" />
                </motion.div>
              )}
              {state.status === 'error' && (
                <motion.div
                  className="absolute inset-0 flex items-center justify-center bg-destructive/20"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  <ShieldX className="w-12 h-12 text-destructive drop-shadow-lg" />
                </motion.div>
              )}
            </div>
          </div>

          {/* Status + liveness progress */}
          <div className="px-5 pt-4 pb-2">
            {/* Status row */}
            <div className="flex items-center gap-2 mb-3">
              {isRunning
                ? <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
                : state.status === 'success'
                  ? <ShieldCheck className="w-3.5 h-3.5 text-green-400" />
                  : state.status === 'error'
                    ? <ShieldX className="w-3.5 h-3.5 text-destructive" />
                    : <Eye className="w-3.5 h-3.5 text-muted-foreground" />
              }
              <span className={`text-xs font-medium ${meta.color}`}>{meta.label}</span>
            </div>

            {/* Liveness challenge message */}
            {state.status === 'liveness' && state.liveness && (
              <motion.div
                className="mb-3 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <p className="text-xs text-amber-300 text-center font-medium">
                  {state.liveness.message}
                </p>

                {/* Progress dots */}
                <div className="flex justify-center gap-2 mt-2">
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className={`w-1.5 h-1.5 rounded-full transition-colors duration-300 ${
                        i < progress ? 'bg-amber-400' : 'bg-amber-400/25'
                      }`}
                    />
                  ))}
                </div>
              </motion.div>
            )}

            {/* Error message */}
            {state.status === 'error' && state.error && (
              <motion.p
                className="mb-3 text-xs text-destructive text-center bg-destructive/10 rounded-lg px-3 py-2"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                {state.error}
              </motion.p>
            )}
          </div>

          {/* Action buttons */}
          <div className="px-5 pb-5 flex gap-2">
            {(state.status === 'idle' || state.status === 'error') && (
              <button
                onClick={handleStart}
                className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
              >
                {state.status === 'error' ? 'Try Again' : mode === 'register' ? 'Start Registration' : 'Scan Face'}
              </button>
            )}
            {isRunning && (
              <button
                onClick={() => { reset(); }}
                className="flex-1 py-2.5 rounded-xl bg-muted text-muted-foreground text-sm font-medium hover:bg-muted/80 transition-colors"
              >
                Cancel
              </button>
            )}
          </div>

          {/* Encryption badge */}
          <div className="px-5 pb-4 flex items-center justify-center gap-1.5">
            <div className="w-3 h-3 text-muted-foreground/40">
              <svg viewBox="0 0 12 12" fill="currentColor">
                <path d="M6 0a3 3 0 0 0-3 3v1H2a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1H9V3a3 3 0 0 0-3-3zm0 1.5A1.5 1.5 0 0 1 7.5 3v1h-3V3A1.5 1.5 0 0 1 6 1.5z"/>
              </svg>
            </div>
            <span className="text-[9px] text-muted-foreground/40 font-mono uppercase tracking-wider">
              AES-256-GCM · Encrypted on device · Never uploaded raw
            </span>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};