/**
 * useFaceAuth.ts
 *
 * Face registration + authentication hook using device-generated user tokens.
 * No supabase auth required - uses localStorage user_token as identity.
 *
 * REGISTER: capture face → encrypt → store with user_token
 * AUTHENTICATE: capture face → fetch by user_token → decrypt → compare
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import * as faceapi from 'face-api.js';
import { supabase } from '@/integrations/supabase/client';
import { encryptDescriptor, decryptDescriptor } from '../lib/Faceencryption';
import { LivenessDetector, LivenessState } from '../lib/Livenessdetector';

// ── Constants ────────────────────────────────────────────────────────────────
const MODELS_URL       = '/face-models';
const MATCH_THRESHOLD  = 0.45;
const CAPTURE_ATTEMPTS = 5;
const USER_TOKEN_KEY   = 'aria_user_token';

// ── Helpers ──────────────────────────────────────────────────────────────────
export function getOrCreateUserToken(): string {
  let token = localStorage.getItem(USER_TOKEN_KEY);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(USER_TOKEN_KEY, token);
  }
  return token;
}

export function getUserToken(): string | null {
  return localStorage.getItem(USER_TOKEN_KEY);
}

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
  userToken: string | null;
}

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useFaceAuth(videoRef: React.RefObject<HTMLVideoElement>) {
  const [state, setState] = useState<FaceAuthState>({
    status:    'idle',
    liveness:  null,
    error:     null,
    verified:  false,
    userToken: null,
  });

  const modelsLoadedRef    = useRef(false);
  const livenessRef        = useRef<LivenessDetector | null>(null);
  const rafRef             = useRef<number | null>(null);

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

  // ── Descriptor capture ─────────────────────────────────────────────────────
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
      await new Promise(r => setTimeout(r, 100));
    }

    const avg = new Float32Array(128);
    for (const d of descriptors) d.forEach((v, i) => { avg[i] += v; });
    avg.forEach((_, i) => { avg[i] /= CAPTURE_ATTEMPTS; });
    const norm = Math.hypot(...Array.from(avg));
    return avg.map(v => v / norm);
  }, [videoRef]);

  // ── Register ───────────────────────────────────────────────────────────────
  const register = useCallback(async () => {
    setState({ status: 'loading_models', liveness: null, error: null, verified: false, userToken: null });

    try {
      await loadModels();

      const userToken = getOrCreateUserToken();

      // Liveness
      setState(s => ({ ...s, status: 'liveness' }));
      await runLiveness();

      // Capture
      const descriptor = await captureDescriptor();

      // Encrypt
      setState(s => ({ ...s, status: 'processing' }));
      const encrypted = await encryptDescriptor(descriptor, userToken);

      // Upsert
      const { error: dbError } = await (supabase as any)
        .from('face_descriptors')
        .upsert(
          { user_token: userToken, encrypted_descriptor: encrypted },
          { onConflict: 'user_token' },
        );

      if (dbError) throw dbError;

      setState(s => ({ ...s, status: 'success', verified: true, userToken }));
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
    setState({ status: 'loading_models', liveness: null, error: null, verified: false, userToken: null });

    try {
      await loadModels();

      const userToken = getUserToken();
      if (!userToken) throw new Error('No registered face found on this device.');

      // Liveness
      setState(s => ({ ...s, status: 'liveness' }));
      await runLiveness();

      // Capture live descriptor
      const liveDescriptor = await captureDescriptor();

      // Fetch + decrypt stored descriptor
      setState(s => ({ ...s, status: 'processing' }));
      const { data, error: dbError } = await (supabase as any)
        .from('face_descriptors')
        .select('encrypted_descriptor')
        .eq('user_token', userToken)
        .single();

      if (dbError || !data) throw new Error('No face registered for this device.');

      const storedDescriptor = await decryptDescriptor(data.encrypted_descriptor, userToken);

      // Compare
      const distance = faceapi.euclideanDistance(
        Array.from(liveDescriptor),
        Array.from(storedDescriptor),
      );

      const matched = distance < MATCH_THRESHOLD;

      setState(s => ({
        ...s,
        status:    matched ? 'success' : 'error',
        verified:  matched,
        userToken: matched ? userToken : null,
        error:     matched ? null : `Face did not match (distance: ${distance.toFixed(3)})`,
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

  // Cleanup
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      livenessRef.current?.stop();
    };
  }, []);

  const reset = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    livenessRef.current?.stop();
    setState({ status: 'idle', liveness: null, error: null, verified: false, userToken: null });
  }, []);

  return { state, register, authenticate, reset };
}
