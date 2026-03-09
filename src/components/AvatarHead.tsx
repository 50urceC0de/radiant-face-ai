import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface AvatarHeadProps {
  isSpeaking: boolean;
  mouthOpenness: number;
}

export const AvatarHead = ({ isSpeaking, mouthOpenness }: AvatarHeadProps) => {
  const headRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Group>(null);
  const rightEyeRef = useRef<THREE.Group>(null);
  const mouthRef = useRef<THREE.Mesh>(null);
  const jawRef = useRef<THREE.Mesh>(null);
  const leftBrowRef = useRef<THREE.Mesh>(null);
  const rightBrowRef = useRef<THREE.Mesh>(null);

  const blinkTimer = useRef(0);
  const isBlinking = useRef(false);
  const blinkDuration = 0.15;
  const nextBlink = useRef(Math.random() * 3 + 2);

  // --- Materials ---
  const skinMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e8b4a0'),
    roughness: 0.45,
    metalness: 0.02,
    clearcoat: 0.15,
    clearcoatRoughness: 0.4,
    sheen: 0.3,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color('#ffb8a0'),
  }), []);

  const hairMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1a1210'),
    roughness: 0.65,
    metalness: 0.15,
    clearcoat: 0.3,
    clearcoatRoughness: 0.5,
    sheen: 0.8,
    sheenRoughness: 0.3,
    sheenColor: new THREE.Color('#3d2b22'),
  }), []);

  const eyeWhiteMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f8f6f4'),
    roughness: 0.15,
    metalness: 0.0,
    clearcoat: 0.6,
    clearcoatRoughness: 0.1,
  }), []);

  const irisMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#3a7ca5'),
    roughness: 0.15,
    metalness: 0.1,
    clearcoat: 0.8,
    clearcoatRoughness: 0.05,
  }), []);

  const pupilMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#080808'),
    roughness: 0.05,
    metalness: 0.0,
  }), []);

  const lipMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c0766a'),
    roughness: 0.35,
    metalness: 0.0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.3,
    sheen: 0.4,
    sheenColor: new THREE.Color('#e09088'),
  }), []);

  const browMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1210'),
    roughness: 0.7,
    metalness: 0.05,
  }), []);

  const innerMouthMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3d1a1a'),
    roughness: 0.9,
    metalness: 0.0,
  }), []);

  const eyelidMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dba892'),
    roughness: 0.5,
    metalness: 0.02,
    clearcoat: 0.1,
  }), []);

  // --- Animation ---
  useFrame((_, delta) => {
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
      if (leftEyeRef.current) leftEyeRef.current.scale.y = Math.max(0.05, scale);
      if (rightEyeRef.current) rightEyeRef.current.scale.y = Math.max(0.05, scale);
      if (blinkTimer.current > blinkDuration) {
        isBlinking.current = false;
        blinkTimer.current = 0;
        if (leftEyeRef.current) leftEyeRef.current.scale.y = 1;
        if (rightEyeRef.current) rightEyeRef.current.scale.y = 1;
      }
    }

    // Mouth
    if (mouthRef.current) {
      const targetOpen = isSpeaking ? 0.3 + mouthOpenness * 0.7 : 0.05;
      mouthRef.current.scale.y = THREE.MathUtils.lerp(mouthRef.current.scale.y, targetOpen, delta * 12);
    }
    // Jaw moves down when speaking
    if (jawRef.current) {
      const targetY = isSpeaking ? -0.32 - mouthOpenness * 0.04 : -0.3;
      jawRef.current.position.y = THREE.MathUtils.lerp(jawRef.current.position.y, targetY, delta * 10);
    }

    // Subtle idle head movement
    if (headRef.current) {
      const t = Date.now() * 0.001;
      headRef.current.rotation.y = Math.sin(t * 0.5) * 0.04;
      headRef.current.rotation.x = Math.sin(t * 0.3) * 0.015;
      headRef.current.rotation.z = Math.sin(t * 0.7) * 0.008;
    }

    // Brow movement when speaking
    if (isSpeaking) {
      const browLift = Math.sin(Date.now() * 0.003) * 0.012;
      if (leftBrowRef.current) leftBrowRef.current.position.y = 0.24 + browLift;
      if (rightBrowRef.current) rightBrowRef.current.position.y = 0.24 + browLift;
    } else {
      if (leftBrowRef.current) leftBrowRef.current.position.y = 0.24;
      if (rightBrowRef.current) rightBrowRef.current.position.y = 0.24;
    }
  });

  return (
    <group ref={headRef} position={[0, 0, 0]}>
      {/* ===== CRANIUM ===== */}
      {/* Main head sphere — slightly taller than wide */}
      <mesh material={skinMaterial} scale={[1, 1.08, 0.95]}>
        <sphereGeometry args={[0.48, 64, 64]} />
      </mesh>

      {/* Forehead bulge */}
      <mesh position={[0, 0.18, 0.08]} material={skinMaterial} scale={[0.92, 0.7, 0.7]}>
        <sphereGeometry args={[0.44, 48, 48]} />
      </mesh>

      {/* Temples — slight inward dip */}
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
      {/* Chin */}
      <mesh position={[0, -0.38, 0.2]} material={skinMaterial} scale={[0.35, 0.3, 0.35]}>
        <sphereGeometry args={[0.15, 24, 24]} />
      </mesh>

      {/* ===== NOSE ===== */}
      {/* Bridge */}
      <mesh position={[0, 0.04, 0.4]} material={skinMaterial} rotation={[0.25, 0, 0]} scale={[0.35, 0.7, 0.5]}>
        <sphereGeometry args={[0.08, 24, 24]} />
      </mesh>
      {/* Tip */}
      <mesh position={[0, -0.06, 0.46]} material={skinMaterial} scale={[0.5, 0.4, 0.5]}>
        <sphereGeometry args={[0.065, 24, 24]} />
      </mesh>
      {/* Nostrils */}
      <mesh position={[-0.025, -0.09, 0.44]} material={skinMaterial} scale={[0.45, 0.3, 0.35]}>
        <sphereGeometry args={[0.035, 16, 16]} />
      </mesh>
      <mesh position={[0.025, -0.09, 0.44]} material={skinMaterial} scale={[0.45, 0.3, 0.35]}>
        <sphereGeometry args={[0.035, 16, 16]} />
      </mesh>

      {/* ===== EYE SOCKETS ===== */}
      {/* Brow ridge */}
      <mesh position={[0, 0.14, 0.32]} material={skinMaterial} scale={[1.5, 0.35, 0.4]}>
        <sphereGeometry args={[0.18, 32, 32]} />
      </mesh>

      {/* Left eye socket recess */}
      <mesh position={[-0.155, 0.08, 0.36]} material={eyelidMaterial} scale={[0.65, 0.5, 0.3]}>
        <sphereGeometry args={[0.09, 24, 24]} />
      </mesh>
      {/* Right eye socket recess */}
      <mesh position={[0.155, 0.08, 0.36]} material={eyelidMaterial} scale={[0.65, 0.5, 0.3]}>
        <sphereGeometry args={[0.09, 24, 24]} />
      </mesh>

      {/* ===== EYES ===== */}
      {/* Left eye */}
      <group ref={leftEyeRef} position={[-0.155, 0.08, 0.39]}>
        <mesh material={eyeWhiteMaterial} scale={[1, 0.75, 0.6]}>
          <sphereGeometry args={[0.058, 32, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.03]} material={irisMaterial}>
          <sphereGeometry args={[0.032, 32, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.045]} material={pupilMaterial}>
          <sphereGeometry args={[0.016, 16, 16]} />
        </mesh>
        {/* Highlight */}
        <mesh position={[0.01, 0.01, 0.055]}>
          <sphereGeometry args={[0.006, 8, 8]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      </group>

      {/* Right eye */}
      <group ref={rightEyeRef} position={[0.155, 0.08, 0.39]}>
        <mesh material={eyeWhiteMaterial} scale={[1, 0.75, 0.6]}>
          <sphereGeometry args={[0.058, 32, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.03]} material={irisMaterial}>
          <sphereGeometry args={[0.032, 32, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.045]} material={pupilMaterial}>
          <sphereGeometry args={[0.016, 16, 16]} />
        </mesh>
        {/* Highlight */}
        <mesh position={[0.01, 0.01, 0.055]}>
          <sphereGeometry args={[0.006, 8, 8]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      </group>

      {/* ===== EYEBROWS ===== */}
      <mesh ref={leftBrowRef} position={[-0.155, 0.24, 0.38]} rotation={[0.1, 0, 0.12]} material={browMaterial} scale={[1, 0.4, 0.6]}>
        <capsuleGeometry args={[0.012, 0.1, 4, 12]} />
      </mesh>
      <mesh ref={rightBrowRef} position={[0.155, 0.24, 0.38]} rotation={[0.1, 0, -0.12]} material={browMaterial} scale={[1, 0.4, 0.6]}>
        <capsuleGeometry args={[0.012, 0.1, 4, 12]} />
      </mesh>

      {/* ===== MOUTH ===== */}
      {/* Inner mouth (dark) */}
      <mesh ref={mouthRef} position={[0, -0.17, 0.4]} material={innerMouthMaterial} scale={[1, 0.05, 0.5]}>
        <capsuleGeometry args={[0.02, 0.08, 4, 12]} />
      </mesh>
      {/* Upper lip */}
      <mesh position={[0, -0.145, 0.42]} material={lipMaterial} scale={[1, 0.45, 0.6]}>
        <capsuleGeometry args={[0.015, 0.08, 4, 12]} />
      </mesh>
      {/* Lower lip */}
      <mesh position={[0, -0.195, 0.41]} material={lipMaterial} scale={[1.05, 0.55, 0.65]}>
        <capsuleGeometry args={[0.016, 0.07, 4, 12]} />
      </mesh>
      {/* Lip corners */}
      <mesh position={[-0.055, -0.17, 0.41]} material={lipMaterial}>
        <sphereGeometry args={[0.012, 12, 12]} />
      </mesh>
      <mesh position={[0.055, -0.17, 0.41]} material={lipMaterial}>
        <sphereGeometry args={[0.012, 12, 12]} />
      </mesh>

      {/* ===== EARS ===== */}
      {/* Left ear */}
      <group position={[-0.46, 0.02, -0.02]}>
        <mesh material={skinMaterial} scale={[0.3, 0.55, 0.5]} rotation={[0, -0.2, 0.1]}>
          <sphereGeometry args={[0.12, 24, 24]} />
        </mesh>
        <mesh material={skinMaterial} position={[0.01, 0, 0.01]} scale={[0.2, 0.4, 0.3]} rotation={[0, -0.2, 0.1]}>
          <torusGeometry args={[0.05, 0.02, 8, 16, Math.PI]} />
        </mesh>
      </group>
      {/* Right ear */}
      <group position={[0.46, 0.02, -0.02]}>
        <mesh material={skinMaterial} scale={[0.3, 0.55, 0.5]} rotation={[0, 0.2, -0.1]}>
          <sphereGeometry args={[0.12, 24, 24]} />
        </mesh>
        <mesh material={skinMaterial} position={[-0.01, 0, 0.01]} scale={[0.2, 0.4, 0.3]} rotation={[0, 0.2, -0.1]}>
          <torusGeometry args={[0.05, 0.02, 8, 16, Math.PI]} />
        </mesh>
      </group>

      {/* ===== HAIR ===== */}
      {/* Main hair volume — back and top */}
      <mesh position={[0, 0.2, -0.08]} material={hairMaterial} scale={[1.08, 1.0, 1.0]}>
        <sphereGeometry args={[0.5, 48, 48]} />
      </mesh>

      {/* Top hair volume */}
      <mesh position={[0, 0.32, 0.02]} material={hairMaterial} scale={[0.95, 0.6, 0.85]}>
        <sphereGeometry args={[0.42, 48, 48]} />
      </mesh>

      {/* Side hair — left */}
      <mesh position={[-0.38, 0.1, -0.05]} material={hairMaterial} scale={[0.45, 0.75, 0.6]}>
        <sphereGeometry args={[0.3, 32, 32]} />
      </mesh>
      {/* Side hair — right */}
      <mesh position={[0.38, 0.1, -0.05]} material={hairMaterial} scale={[0.45, 0.75, 0.6]}>
        <sphereGeometry args={[0.3, 32, 32]} />
      </mesh>

      {/* Hair fringe / bangs swept to right */}
      <mesh position={[-0.08, 0.3, 0.3]} material={hairMaterial} scale={[0.7, 0.35, 0.45]} rotation={[0.3, 0.1, 0.15]}>
        <sphereGeometry args={[0.25, 32, 32]} />
      </mesh>
      <mesh position={[0.12, 0.28, 0.28]} material={hairMaterial} scale={[0.55, 0.3, 0.4]} rotation={[0.2, -0.1, -0.1]}>
        <sphereGeometry args={[0.22, 32, 32]} />
      </mesh>

      {/* Back hair volume */}
      <mesh position={[0, 0.0, -0.3]} material={hairMaterial} scale={[0.9, 0.85, 0.5]}>
        <sphereGeometry args={[0.48, 48, 48]} />
      </mesh>

      {/* Hair strands on top for texture */}
      {[-0.12, -0.04, 0.04, 0.12].map((x, i) => (
        <mesh key={i} position={[x, 0.42 + Math.sin(i * 1.5) * 0.02, 0.05 + i * 0.02]} material={hairMaterial} rotation={[0.3, x * 0.5, x * 0.3]} scale={[0.25, 0.15, 0.3]}>
          <sphereGeometry args={[0.15, 16, 16]} />
        </mesh>
      ))}

      {/* ===== NECK ===== */}
      <mesh position={[0, -0.52, -0.04]} material={skinMaterial}>
        <cylinderGeometry args={[0.13, 0.16, 0.25, 24]} />
      </mesh>
      {/* Neck base blend */}
      <mesh position={[0, -0.62, -0.04]} material={skinMaterial} scale={[1.3, 0.4, 1.1]}>
        <sphereGeometry args={[0.15, 16, 16]} />
      </mesh>
    </group>
  );
};
