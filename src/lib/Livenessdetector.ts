/**
 * livenessDetector.ts
 *
 * Passive liveness detection using two sequential challenges:
 *   1. BLINK  — Eye Aspect Ratio (EAR) drops below threshold
 *   2. NOD    — Nose-tip Y coordinate shifts downward then returns
 *
 * Both challenges must be completed within a time window.
 * This defends against photo / static-image spoofing without
 * requiring any external API.
 */

import * as faceapi from 'face-api.js';

// ── Tunables ─────────────────────────────────────────────────────────────────
const EAR_BLINK_THRESHOLD  = 0.27;  // below → eye closed (raised for webcam tolerance)
const NOD_DELTA_PX         = 8;     // nose Y movement in normalised coords × 100
const CHALLENGE_TIMEOUT_MS = 15_000; // total window per challenge
const STABLE_FRAMES        = 2;     // consecutive frames to confirm each event

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Eye Aspect Ratio from 6 landmark points (indices relative to each eye). */
function earFromPoints(pts: faceapi.Point[]): number {
  const dist = (a: faceapi.Point, b: faceapi.Point) =>
    Math.hypot(a.x - b.x, a.y - b.y);

  const vertical1 = dist(pts[1], pts[5]);
  const vertical2 = dist(pts[2], pts[4]);
  const horizontal = dist(pts[0], pts[3]);
  return (vertical1 + vertical2) / (2 * horizontal);
}

function getEAR(landmarks: faceapi.FaceLandmarks68): number {
  const lm = landmarks.positions;
  // Left eye: 36–41, Right eye: 42–47
  const leftEAR  = earFromPoints(lm.slice(36, 42));
  const rightEAR = earFromPoints(lm.slice(42, 48));
  return (leftEAR + rightEAR) / 2;
}

function getNoseTipY(landmarks: faceapi.FaceLandmarks68): number {
  return landmarks.positions[30].y; // landmark 30 = nose tip
}

// ── Types ────────────────────────────────────────────────────────────────────

export type LivenessChallenge = 'blink' | 'nod';
export type LivenessStatus    = 'idle' | 'pending' | 'passed' | 'failed';

export interface LivenessState {
  status:           LivenessStatus;
  currentChallenge: LivenessChallenge | null;
  completedCount:   number; // 0, 1 or 2
  message:          string;
}

type FrameCallback = (state: LivenessState) => void;

// ── Main class ───────────────────────────────────────────────────────────────

export class LivenessDetector {
  private challenges: LivenessChallenge[] = ['blink', 'nod'];
  private challengeIndex = 0;
  private status: LivenessStatus = 'idle';
  private onFrame: FrameCallback;

  // Blink tracking
  private blinkClosedFrames = 0;
  private blinkOpenAfterClose = false;

  // Nod tracking
  private baseNoseY: number | null = null;
  private nodDownFrames = 0;
  private nodReturnFrames = 0;
  private nodPhase: 'waiting' | 'down' | 'returning' = 'waiting';

  private deadlineTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(onFrame: FrameCallback) {
    this.onFrame = onFrame;
  }

  start() {
    this.challengeIndex = 0;
    this.status         = 'pending';
    this.resetChallengeState();
    this.startDeadline();
    this.emit();
  }

  stop() {
    if (this.deadlineTimer) clearTimeout(this.deadlineTimer);
    this.status = 'idle';
  }

  /** Feed a video frame. Call this from a requestAnimationFrame loop. */
  async processFrame(video: HTMLVideoElement) {
    if (this.status !== 'pending') return;

    const detection = await faceapi
      .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks(true); // use tiny landmark model (faceLandmark68TinyNet)

    if (!detection) return;

    const challenge = this.challenges[this.challengeIndex];
    if (challenge === 'blink') this.processBlink(detection.landmarks);
    if (challenge === 'nod')   this.processNod(detection.landmarks);
  }

  // ── Challenge processors ────────────────────────────────────────────────

  private processBlink(landmarks: faceapi.FaceLandmarks68) {
    const ear = getEAR(landmarks);

    if (ear < EAR_BLINK_THRESHOLD) {
      this.blinkClosedFrames++;
    } else if (this.blinkClosedFrames >= STABLE_FRAMES) {
      // Eyes re-opened after confirmed close
      this.blinkOpenAfterClose = true;
    }

    if (this.blinkOpenAfterClose) {
      this.challengeCompleted();
    }
  }

  private processNod(landmarks: faceapi.FaceLandmarks68) {
    const noseY = getNoseTipY(landmarks);

    if (this.baseNoseY === null) {
      this.baseNoseY = noseY;
      return;
    }

    const delta = noseY - this.baseNoseY;

    if (this.nodPhase === 'waiting' && delta > NOD_DELTA_PX) {
      this.nodDownFrames++;
      if (this.nodDownFrames >= STABLE_FRAMES) this.nodPhase = 'down';
    } else if (this.nodPhase === 'down' && delta < NOD_DELTA_PX / 2) {
      this.nodReturnFrames++;
      if (this.nodReturnFrames >= STABLE_FRAMES) {
        this.nodPhase = 'returning';
        this.challengeCompleted();
      }
    }
  }

  // ── State machine ───────────────────────────────────────────────────────

  private challengeCompleted() {
    if (this.deadlineTimer) clearTimeout(this.deadlineTimer);
    this.challengeIndex++;

    if (this.challengeIndex >= this.challenges.length) {
      this.status = 'passed';
      this.emit();
      return;
    }

    this.resetChallengeState();
    this.startDeadline();
    this.emit();
  }

  private resetChallengeState() {
    this.blinkClosedFrames   = 0;
    this.blinkOpenAfterClose = false;
    this.baseNoseY           = null;
    this.nodDownFrames       = 0;
    this.nodReturnFrames     = 0;
    this.nodPhase            = 'waiting';
  }

  private startDeadline() {
    if (this.deadlineTimer) clearTimeout(this.deadlineTimer);
    this.deadlineTimer = setTimeout(() => {
      this.status = 'failed';
      this.emit();
    }, CHALLENGE_TIMEOUT_MS);
  }

  private emit() {
    const challenge = this.challenges[this.challengeIndex] ?? null;
    const messages: Record<string, string> = {
      blink:  '👁  Please blink naturally',
      nod:    '↕  Please nod your head down and back up',
      passed: '✅  Liveness confirmed',
      failed: '❌  Challenge timed out — please try again',
      idle:   '',
    };

    this.onFrame({
      status:           this.status,
      currentChallenge: this.status === 'pending' ? challenge : null,
      completedCount:   this.challengeIndex,
      message:
        this.status === 'passed' ? messages.passed
        : this.status === 'failed' ? messages.failed
        : challenge ? messages[challenge]
        : messages.idle,
    });
  }
}