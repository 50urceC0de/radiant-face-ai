import { useRef, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Expression } from '@/lib/sentimentDetector';

interface AvatarHeadProps {
  isSpeaking: boolean;
  mouthOpenness: number;
  expression?: Expression;
}

export const AvatarHead = ({ isSpeaking, mouthOpenness, expression = 'neutral' }: AvatarHeadProps) => {
  const headRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Group>(null);
  const rightEyeRef = useRef<THREE.Group>(null);
  const leftIrisRef = useRef<THREE.Group>(null);
  const rightIrisRef = useRef<THREE.Group>(null);
  const mouthRef = useRef<THREE.Mesh>(null);
  const jawRef = useRef<THREE.Mesh>(null);
  const leftBrowRef = useRef<THREE.Mesh>(null);
  const rightBrowRef = useRef<THREE.Mesh>(null);
  const upperLipRef = useRef<THREE.Mesh>(null);
  const lowerLipRef = useRef<THREE.Mesh>(null);
  const leftCornerRef = useRef<THREE.Mesh>(null);
  const rightCornerRef = useRef<THREE.Mesh>(null);

  const blinkTimer = useRef(0);
  const isBlinking = useRef(false);
  const blinkDuration = 0.15;
  const nextBlink = useRef(Math.random() * 3 + 2);

  // Mouse tracking
  const mouseTarget = useRef(new THREE.Vector2(0, 0));
  const mouseCurrent = useRef(new THREE.Vector2(0, 0));
  const { gl } = useThree();

  // Listen for mouse/pointer events on the canvas
  useMemo(() => {
    const canvas = gl.domElement;
    const handleMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      // Normalize to -1..1
      mouseTarget.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseTarget.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };
    canvas.addEventListener('pointermove', handleMove);
    return () => canvas.removeEventListener('pointermove', handleMove);
  }, [gl]);

  // Smooth expression transition
  const currentExpr = useRef({
    browHeight: 0,
    browAngle: 0,
    smileAmount: 0,
    eyeWide: 1,
    mouthWidth: 1,
  });

  // Expression targets
  const expressionTargets = useMemo(() => ({
    neutral:    { browHeight: 0, browAngle: 0, smileAmount: 0, eyeWide: 1, mouthWidth: 1 },
    happy:      { browHeight: 0.015, browAngle: -0.05, smileAmount: 1, eyeWide: 0.85, mouthWidth: 1.1 },
    surprised:  { browHeight: 0.04, browAngle: 0, smileAmount: 0, eyeWide: 1.3, mouthWidth: 0.7 },
    thinking:   { browHeight: 0.01, browAngle: 0.15, smileAmount: -0.2, eyeWide: 0.9, mouthWidth: 0.9 },
    concerned:  { browHeight: -0.01, browAngle: 0.2, smileAmount: -0.4, eyeWide: 0.95, mouthWidth: 0.95 },
  }), []);

  // --- Materials ---
  const skinMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e8b4a0'),
    roughness: 0.45, metalness: 0.02,
    clearcoat: 0.15, clearcoatRoughness: 0.4,
    sheen: 0.3, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffb8a0'),
  }), []);

  const hairMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1a1210'),
    roughness: 0.65, metalness: 0.15,
    clearcoat: 0.3, clearcoatRoughness: 0.5,
    sheen: 0.8, sheenRoughness: 0.3, sheenColor: new THREE.Color('#3d2b22'),
  }), []);

  const eyeWhiteMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f8f6f4'),
    roughness: 0.15, metalness: 0.0,
    clearcoat: 0.6, clearcoatRoughness: 0.1,
  }), []);

  const irisMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#3a7ca5'),
    roughness: 0.15, metalness: 0.1,
    clearcoat: 0.8, clearcoatRoughness: 0.05,
  }), []);

  const pupilMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#080808'),
    roughness: 0.05, metalness: 0.0,
  }), []);

  const lipMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c0766a'),
    roughness: 0.35, metalness: 0.0,
    clearcoat: 0.3, clearcoatRoughness: 0.3,
    sheen: 0.4, sheenColor: new THREE.Color('#e09088'),
  }), []);

  const browMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1210'),
    roughness: 0.7, metalness: 0.05,
  }), []);

  const innerMouthMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3d1a1a'),
    roughness: 0.9, metalness: 0.0,
  }), []);

  const eyelidMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dba892'),
    roughness: 0.5, metalness: 0.02, clearcoat: 0.1,
  }), []);

  // --- Animation ---
  useFrame((_, delta) => {
    const target = expressionTargets[expression];
    const lerp = delta * 5;
    const ce = currentExpr.current;
    ce.browHeight = THREE.MathUtils.lerp(ce.browHeight, target.browHeight, lerp);
    ce.browAngle = THREE.MathUtils.lerp(ce.browAngle, target.browAngle, lerp);
    ce.smileAmount = THREE.MathUtils.lerp(ce.smileAmount, target.smileAmount, lerp);
    ce.eyeWide = THREE.MathUtils.lerp(ce.eyeWide, target.eyeWide, lerp);
    ce.mouthWidth = THREE.MathUtils.lerp(ce.mouthWidth, target.mouthWidth, lerp);

    // Smooth mouse tracking
    const mc = mouseCurrent.current;
    const mt = mouseTarget.current;
    mc.x = THREE.MathUtils.lerp(mc.x, mt.x, delta * 4);
    mc.y = THREE.MathUtils.lerp(mc.y, mt.y, delta * 4);

    // Eye tracking — move iris/pupil groups
    const maxEyeShift = 0.018;
    const eyeX = mc.x * maxEyeShift;
    const eyeY = mc.y * maxEyeShift * 0.6;
    if (leftIrisRef.current) {
      leftIrisRef.current.position.x = eyeX;
      leftIrisRef.current.position.y = eyeY;
    }
    if (rightIrisRef.current) {
      rightIrisRef.current.position.x = eyeX;
      rightIrisRef.current.position.y = eyeY;
    }

    // Blink
    blinkTimer.current += delta;
    if (!isBlinking.current && blinkTimer.current > nextBlink.current) {
      isBlinking.current = true;
      blinkTimer.current = 0;
      nextBlink.current = Math.random() * 4 + 2;
    }
    if (isBlinking.current) {
      const t = blinkTimer.current / blinkDuration;
      const scale = t < 0.5 ? 1 - t * 2 : (t - 0.5) * 2;
      const eyeScale = Math.max(0.05, scale) * ce.eyeWide;
      if (leftEyeRef.current) leftEyeRef.current.scale.y = eyeScale;
      if (rightEyeRef.current) rightEyeRef.current.scale.y = eyeScale;
      if (blinkTimer.current > blinkDuration) {
        isBlinking.current = false;
        blinkTimer.current = 0;
        if (leftEyeRef.current) leftEyeRef.current.scale.y = ce.eyeWide;
        if (rightEyeRef.current) rightEyeRef.current.scale.y = ce.eyeWide;
      }
    } else {
      if (leftEyeRef.current) leftEyeRef.current.scale.y = THREE.MathUtils.lerp(leftEyeRef.current.scale.y, ce.eyeWide, lerp);
      if (rightEyeRef.current) rightEyeRef.current.scale.y = THREE.MathUtils.lerp(rightEyeRef.current.scale.y, ce.eyeWide, lerp);
    }

    // Mouth
    if (mouthRef.current) {
      const baseOpen = isSpeaking ? 0.3 + mouthOpenness * 0.7 : 0.05;
      const surpriseOpen = expression === 'surprised' ? 0.4 : 0;
      const targetOpen = Math.max(baseOpen, surpriseOpen);
      mouthRef.current.scale.y = THREE.MathUtils.lerp(mouthRef.current.scale.y, targetOpen, delta * 12);
      mouthRef.current.scale.x = THREE.MathUtils.lerp(mouthRef.current.scale.x, ce.mouthWidth, delta * 8);
    }

    // Jaw
    if (jawRef.current) {
      const jawDrop = expression === 'surprised' ? 0.035 : 0;
      const targetY = isSpeaking ? -0.32 - mouthOpenness * 0.04 : -0.3 - jawDrop;
      jawRef.current.position.y = THREE.MathUtils.lerp(jawRef.current.position.y, targetY, delta * 10);
    }

    // Smile
    const smileY = ce.smileAmount * 0.012;
    const smileZ = ce.smileAmount * 0.005;
    if (leftCornerRef.current) {
      leftCornerRef.current.position.y = THREE.MathUtils.lerp(leftCornerRef.current.position.y, -0.17 + smileY, lerp);
      leftCornerRef.current.position.z = THREE.MathUtils.lerp(leftCornerRef.current.position.z, 0.41 + smileZ, lerp);
    }
    if (rightCornerRef.current) {
      rightCornerRef.current.position.y = THREE.MathUtils.lerp(rightCornerRef.current.position.y, -0.17 + smileY, lerp);
      rightCornerRef.current.position.z = THREE.MathUtils.lerp(rightCornerRef.current.position.z, 0.41 + smileZ, lerp);
    }

    if (upperLipRef.current) {
      const lipCurl = ce.smileAmount * 0.006;
      upperLipRef.current.position.y = THREE.MathUtils.lerp(upperLipRef.current.position.y, -0.145 + lipCurl, lerp);
    }

    // Subtle idle head movement + slight head follow toward mouse
    if (headRef.current) {
      const t = Date.now() * 0.001;
      const thinkTilt = expression === 'thinking' ? 0.06 : 0;
      const headFollowX = mc.x * 0.08;
      const headFollowY = mc.y * 0.04;
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, Math.sin(t * 0.5) * 0.04 + headFollowX, lerp);
      headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, Math.sin(t * 0.3) * 0.015 - headFollowY, lerp);
      headRef.current.rotation.z = THREE.MathUtils.lerp(headRef.current.rotation.z, Math.sin(t * 0.7) * 0.008 + thinkTilt, lerp);
    }

    // Brows
    const baseBrowY = 0.24 + ce.browHeight;
    const speakBrow = isSpeaking ? Math.sin(Date.now() * 0.003) * 0.012 : 0;
    const leftAngle = 0.1 + ce.browAngle;
    const rightAngle = -0.12 - ce.browAngle * 0.5;
    if (leftBrowRef.current) {
      leftBrowRef.current.position.y = baseBrowY + speakBrow;
      leftBrowRef.current.rotation.z = leftAngle;
    }
    if (rightBrowRef.current) {
      rightBrowRef.current.position.y = baseBrowY + speakBrow;
      rightBrowRef.current.rotation.z = rightAngle;
    }
  });

  return (
    <group ref={headRef} position={[0, 0, 0]}>
      {/* ===== CRANIUM ===== */}
      <mesh material={skinMaterial} scale={[1, 1.08, 0.95]}>
        <sphereGeometry args={[0.48, 64, 64]} />
      </mesh>
      <mesh position={[0, 0.18, 0.08]} material={skinMaterial} scale={[0.92, 0.7, 0.7]}>
        <sphereGeometry args={[0.44, 48, 48]} />
      </mesh>
      <mesh position={[-0.38, 0.08, 0.05]} material={skinMaterial} scale={[0.3, 0.5, 0.5]}>
        <sphereGeometry args={[0.2, 24, 24]} />
      </mesh>
      <mesh position={[0.38, 0.08, 0.05]} material={skinMaterial} scale={[0.3, 0.5, 0.5]}>
        <sphereGeometry args={[0.2, 24, 24]} />
      </mesh>

      {/* ===== CHEEKS ===== */}
      <mesh position={[-0.22, -0.08, 0.3]} material={skinMaterial} scale={[0.6, 0.5, 0.45]}>
        <sphereGeometry args={[0.2, 32, 32]} />
      </mesh>
      <mesh position={[0.22, -0.08, 0.3]} material={skinMaterial} scale={[0.6, 0.5, 0.45]}>
        <sphereGeometry args={[0.2, 32, 32]} />
      </mesh>

      {/* ===== JAW & CHIN ===== */}
      <mesh ref={jawRef} position={[0, -0.3, 0.06]} material={skinMaterial} scale={[0.72, 0.55, 0.65]}>
        <sphereGeometry args={[0.35, 48, 48]} />
      </mesh>
      <mesh position={[0, -0.38, 0.2]} material={skinMaterial} scale={[0.35, 0.3, 0.35]}>
        <sphereGeometry args={[0.15, 24, 24]} />
      </mesh>

      {/* ===== NOSE ===== */}
      <mesh position={[0, 0.04, 0.4]} material={skinMaterial} rotation={[0.25, 0, 0]} scale={[0.35, 0.7, 0.5]}>
        <sphereGeometry args={[0.08, 24, 24]} />
      </mesh>
      <mesh position={[0, -0.06, 0.46]} material={skinMaterial} scale={[0.5, 0.4, 0.5]}>
        <sphereGeometry args={[0.065, 24, 24]} />
      </mesh>
      <mesh position={[-0.025, -0.09, 0.44]} material={skinMaterial} scale={[0.45, 0.3, 0.35]}>
        <sphereGeometry args={[0.035, 16, 16]} />
      </mesh>
      <mesh position={[0.025, -0.09, 0.44]} material={skinMaterial} scale={[0.45, 0.3, 0.35]}>
        <sphereGeometry args={[0.035, 16, 16]} />
      </mesh>

      {/* ===== EYE SOCKETS ===== */}
      <mesh position={[0, 0.14, 0.32]} material={skinMaterial} scale={[1.5, 0.35, 0.4]}>
        <sphereGeometry args={[0.18, 32, 32]} />
      </mesh>
      <mesh position={[-0.155, 0.08, 0.36]} material={eyelidMaterial} scale={[0.65, 0.5, 0.3]}>
        <sphereGeometry args={[0.09, 24, 24]} />
      </mesh>
      <mesh position={[0.155, 0.08, 0.36]} material={eyelidMaterial} scale={[0.65, 0.5, 0.3]}>
        <sphereGeometry args={[0.09, 24, 24]} />
      </mesh>

      {/* ===== EYES ===== */}
      <group ref={leftEyeRef} position={[-0.155, 0.08, 0.39]}>
        <mesh material={eyeWhiteMaterial} scale={[1, 0.75, 0.6]}>
          <sphereGeometry args={[0.058, 32, 32]} />
        </mesh>
        <group ref={leftIrisRef}>
          <mesh position={[0, 0, 0.03]} material={irisMaterial}>
            <sphereGeometry args={[0.032, 32, 32]} />
          </mesh>
          <mesh position={[0, 0, 0.045]} material={pupilMaterial}>
            <sphereGeometry args={[0.016, 16, 16]} />
          </mesh>
          <mesh position={[0.01, 0.01, 0.055]}>
            <sphereGeometry args={[0.006, 8, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      </group>

      <group ref={rightEyeRef} position={[0.155, 0.08, 0.39]}>
        <mesh material={eyeWhiteMaterial} scale={[1, 0.75, 0.6]}>
          <sphereGeometry args={[0.058, 32, 32]} />
        </mesh>
        <group ref={rightIrisRef}>
          <mesh position={[0, 0, 0.03]} material={irisMaterial}>
            <sphereGeometry args={[0.032, 32, 32]} />
          </mesh>
          <mesh position={[0, 0, 0.045]} material={pupilMaterial}>
            <sphereGeometry args={[0.016, 16, 16]} />
          </mesh>
          <mesh position={[0.01, 0.01, 0.055]}>
            <sphereGeometry args={[0.006, 8, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      </group>

      {/* ===== EYEBROWS ===== */}
      <mesh ref={leftBrowRef} position={[-0.155, 0.24, 0.38]} rotation={[0.1, 0, 0.12]} material={browMaterial} scale={[1, 0.4, 0.6]}>
        <capsuleGeometry args={[0.012, 0.1, 4, 12]} />
      </mesh>
      <mesh ref={rightBrowRef} position={[0.155, 0.24, 0.38]} rotation={[0.1, 0, -0.12]} material={browMaterial} scale={[1, 0.4, 0.6]}>
        <capsuleGeometry args={[0.012, 0.1, 4, 12]} />
      </mesh>

      {/* ===== MOUTH ===== */}
      <mesh ref={mouthRef} position={[0, -0.17, 0.4]} material={innerMouthMaterial} scale={[1, 0.05, 0.5]}>
        <capsuleGeometry args={[0.02, 0.08, 4, 12]} />
      </mesh>
      <mesh ref={upperLipRef} position={[0, -0.145, 0.42]} material={lipMaterial} scale={[1, 0.45, 0.6]}>
        <capsuleGeometry args={[0.015, 0.08, 4, 12]} />
      </mesh>
      <mesh ref={lowerLipRef} position={[0, -0.195, 0.41]} material={lipMaterial} scale={[1.05, 0.55, 0.65]}>
        <capsuleGeometry args={[0.016, 0.07, 4, 12]} />
      </mesh>
      <mesh ref={leftCornerRef} position={[-0.055, -0.17, 0.41]} material={lipMaterial}>
        <sphereGeometry args={[0.012, 12, 12]} />
      </mesh>
      <mesh ref={rightCornerRef} position={[0.055, -0.17, 0.41]} material={lipMaterial}>
        <sphereGeometry args={[0.012, 12, 12]} />
      </mesh>

      {/* ===== EARS ===== */}
      <group position={[-0.46, 0.02, -0.02]}>
        <mesh material={skinMaterial} scale={[0.3, 0.55, 0.5]} rotation={[0, -0.2, 0.1]}>
          <sphereGeometry args={[0.12, 24, 24]} />
        </mesh>
        <mesh material={skinMaterial} position={[0.01, 0, 0.01]} scale={[0.2, 0.4, 0.3]} rotation={[0, -0.2, 0.1]}>
          <torusGeometry args={[0.05, 0.02, 8, 16, Math.PI]} />
        </mesh>
      </group>
      <group position={[0.46, 0.02, -0.02]}>
        <mesh material={skinMaterial} scale={[0.3, 0.55, 0.5]} rotation={[0, 0.2, -0.1]}>
          <sphereGeometry args={[0.12, 24, 24]} />
        </mesh>
        <mesh material={skinMaterial} position={[-0.01, 0, 0.01]} scale={[0.2, 0.4, 0.3]} rotation={[0, 0.2, -0.1]}>
          <torusGeometry args={[0.05, 0.02, 8, 16, Math.PI]} />
        </mesh>
      </group>

      {/* ===== HAIR ===== */}
      <mesh position={[0, 0.2, -0.08]} material={hairMaterial} scale={[1.08, 1.0, 1.0]}>
        <sphereGeometry args={[0.5, 48, 48]} />
      </mesh>
      <mesh position={[0, 0.32, 0.02]} material={hairMaterial} scale={[0.95, 0.6, 0.85]}>
        <sphereGeometry args={[0.42, 48, 48]} />
      </mesh>
      <mesh position={[-0.38, 0.1, -0.05]} material={hairMaterial} scale={[0.45, 0.75, 0.6]}>
        <sphereGeometry args={[0.3, 32, 32]} />
      </mesh>
      <mesh position={[0.38, 0.1, -0.05]} material={hairMaterial} scale={[0.45, 0.75, 0.6]}>
        <sphereGeometry args={[0.3, 32, 32]} />
      </mesh>
      <mesh position={[-0.08, 0.3, 0.3]} material={hairMaterial} scale={[0.7, 0.35, 0.45]} rotation={[0.3, 0.1, 0.15]}>
        <sphereGeometry args={[0.25, 32, 32]} />
      </mesh>
      <mesh position={[0.12, 0.28, 0.28]} material={hairMaterial} scale={[0.55, 0.3, 0.4]} rotation={[0.2, -0.1, -0.1]}>
        <sphereGeometry args={[0.22, 32, 32]} />
      </mesh>
      <mesh position={[0, 0.0, -0.3]} material={hairMaterial} scale={[0.9, 0.85, 0.5]}>
        <sphereGeometry args={[0.48, 48, 48]} />
      </mesh>
      {[-0.12, -0.04, 0.04, 0.12].map((x, i) => (
        <mesh key={i} position={[x, 0.42 + Math.sin(i * 1.5) * 0.02, 0.05 + i * 0.02]} material={hairMaterial} rotation={[0.3, x * 0.5, x * 0.3]} scale={[0.25, 0.15, 0.3]}>
          <sphereGeometry args={[0.15, 16, 16]} />
        </mesh>
      ))}

      {/* ===== NECK ===== */}
      <mesh position={[0, -0.52, -0.04]} material={skinMaterial}>
        <cylinderGeometry args={[0.13, 0.16, 0.25, 24]} />
      </mesh>
      <mesh position={[0, -0.62, -0.04]} material={skinMaterial} scale={[1.3, 0.4, 1.1]}>
        <sphereGeometry args={[0.15, 16, 16]} />
      </mesh>
    </group>
  );
};
