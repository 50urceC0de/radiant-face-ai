/**
 * useFaceAuth.ts
 *
 * Drop-in React hook for face registration + authentication.
 *
 * Flow
 * ────
 * REGISTER
 *   1. Load face-api models (once, cached)
 *   2. Run liveness challenges (blink + nod)
 *   3. Capture face descriptor from video stream
 *   4. Encrypt descriptor with user-derived AES-GCM key
 *   5. Store encrypted blob in Supabase `face_descriptors` table
 *
 * AUTHENTICATE
 *   1. Load models
 *   2. Run liveness challenges
 *   3. Capture live descriptor
 *   4. Fetch + decrypt stored descriptor for this user
 *   5. Compare via euclidean distance  (threshold: 0.45)
 *   6. Return match result
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import * as faceapi from 'face-api.js';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { encryptDescriptor, decryptDescriptor } from '../lib/Faceencryption';
import { LivenessDetector, LivenessState } from '../lib/Livenessdetector';

// Typed helper — avoids "no overload" errors while keeping full type safety.
// Cast is safe: we manually keep types.ts in sync with the DB schema.
const db = supabase as unknown as ReturnType<
  typeof import('@supabase/supabase-js').createClient<Database>
>;

// ── Constants ────────────────────────────────────────────────────────────────
const MODELS_URL        = '/models'; // serve from /public/models/
const MATCH_THRESHOLD   = 0.45;     // euclidean distance; lower = stricter
const CAPTURE_ATTEMPTS  = 5;        // averaged frames for stable descriptor

// ── Types ────────────────────────────────────────────────────────────────────
export type FaceAuthStatus =
  | 'idle'
  | 'loading_models'
  | 'liveness'
  | 'capturing'
  | 'processing'
  | 'success'
  | 'error';

export interface FaceAuthState {
  status:    FaceAuthStatus;
  liveness:  LivenessState | null;
  error:     string | null;
  verified:  boolean;
}

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useFaceAuth(videoRef: React.RefObject<HTMLVideoElement>) {
  const [state, setState] = useState<FaceAuthState>({
    status:   'idle',
    liveness: null,
    error:    null,
    verified: false,
  });

  const modelsLoadedRef  = useRef(false);
  const livenessRef      = useRef<LivenessDetector | null>(null);
  const rafRef           = useRef<number | null>(null);
  const livenessPassedRef = useRef<(() => void) | null>(null);

  // ── Model loading ──────────────────────────────────────────────────────────
  const loadModels = useCallback(async () => {
    if (modelsLoadedRef.current) return;
    setState(s => ({ ...s, status: 'loading_models' }));
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODELS_URL),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODELS_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODELS_URL),
    ]);
    modelsLoadedRef.current = true;
  }, []);

  // ── Liveness ───────────────────────────────────────────────────────────────
  const runLiveness = useCallback((): Promise<void> => {
    return new Promise((resolve, reject) => {
      const detector = new LivenessDetector((ls) => {
        setState(s => ({ ...s, liveness: ls }));
        if (ls.status === 'passed') {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          resolve();
        }
        if (ls.status === 'failed') {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          reject(new Error('Liveness check failed — please try again.'));
        }
      });

      livenessRef.current = detector;
      detector.start();

      const loop = async () => {
        if (!videoRef.current) return;
        await detector.processFrame(videoRef.current);
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    });
  }, [videoRef]);

  // ── Descriptor capture (averaged over N frames) ────────────────────────────
  const captureDescriptor = useCallback(async (): Promise<Float32Array> => {
    if (!videoRef.current) throw new Error('No video stream');
    setState(s => ({ ...s, status: 'capturing' }));

    const descriptors: Float32Array[] = [];

    for (let i = 0; i < CAPTURE_ATTEMPTS; i++) {
      const detection = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks(true)
        .withFaceDescriptor();

      if (!detection) throw new Error('No face detected — ensure good lighting.');
      descriptors.push(detection.descriptor);

      // Small gap between captures
      await new Promise(r => setTimeout(r, 100));
    }

    // Average the descriptors for stability
    const avg = new Float32Array(128);
    for (const d of descriptors) d.forEach((v, i) => { avg[i] += v; });
    avg.forEach((_, i) => { avg[i] /= CAPTURE_ATTEMPTS; });
    // Re-normalise
    const norm = Math.hypot(...Array.from(avg));
    return avg.map(v => v / norm);
  }, [videoRef]);

  // ── Register ───────────────────────────────────────────────────────────────
  const register = useCallback(async () => {
    setState({ status: 'loading_models', liveness: null, error: null, verified: false });

    try {
      await loadModels();

      // Auth check
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('You must be signed in to register face auth.');

      // Liveness
      setState(s => ({ ...s, status: 'liveness' }));
      await runLiveness();

      // Capture
      const descriptor = await captureDescriptor();

      // Encrypt
      setState(s => ({ ...s, status: 'processing' }));
      const encrypted = await encryptDescriptor(descriptor, user.id);

      // Upsert — one row per user
      const { error: dbError } = await db
        .from('face_descriptors')
        .upsert(
          { user_id: user.id, encrypted_descriptor: encrypted },
          { onConflict: 'user_id' },
        );

      if (dbError) throw dbError;

      setState(s => ({ ...s, status: 'success', verified: true }));
    } catch (e) {
      setState(s => ({
        ...s,
        status: 'error',
        error: e instanceof Error ? e.message : 'Registration failed',
      }));
    }
  }, [loadModels, runLiveness, captureDescriptor]);

  // ── Authenticate ───────────────────────────────────────────────────────────
  const authenticate = useCallback(async (): Promise<boolean> => {
    setState({ status: 'loading_models', liveness: null, error: null, verified: false });

    try {
      await loadModels();

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not signed in.');

      // Liveness
      setState(s => ({ ...s, status: 'liveness' }));
      await runLiveness();

      // Capture live descriptor
      const liveDescriptor = await captureDescriptor();

      // Fetch + decrypt stored descriptor
      setState(s => ({ ...s, status: 'processing' }));
      const { data, error: dbError } = await db
        .from('face_descriptors')
        .select('encrypted_descriptor')
        .eq('user_id', user.id)
        .single();

      if (dbError || !data) throw new Error('No face registered for this account.');

      const storedDescriptor = await decryptDescriptor(data.encrypted_descriptor, user.id);

      // Compare
      const distance = faceapi.euclideanDistance(
        Array.from(liveDescriptor),
        Array.from(storedDescriptor),
      );

      const matched = distance < MATCH_THRESHOLD;

      setState(s => ({
        ...s,
        status:   matched ? 'success' : 'error',
        verified: matched,
        error:    matched ? null : `Face did not match (distance: ${distance.toFixed(3)})`,
      }));

      return matched;
    } catch (e) {
      setState(s => ({
        ...s,
        status: 'error',
        error: e instanceof Error ? e.message : 'Authentication failed',
      }));
      return false;
    }
  }, [loadModels, runLiveness, captureDescriptor]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      livenessRef.current?.stop();
    };
  }, []);

  const reset = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    livenessRef.current?.stop();
    setState({ status: 'idle', liveness: null, error: null, verified: false });
  }, []);

  return { state, register, authenticate, reset };
}