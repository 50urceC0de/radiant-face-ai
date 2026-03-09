import { useRef, useMemo, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface AvatarHeadProps {
  isSpeaking: boolean;
  mouthOpenness: number;
}

export const AvatarHead = ({ isSpeaking, mouthOpenness }: AvatarHeadProps) => {
  const headRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);
  const mouthRef = useRef<THREE.Mesh>(null);
  const leftBrowRef = useRef<THREE.Mesh>(null);
  const rightBrowRef = useRef<THREE.Mesh>(null);

  const blinkTimer = useRef(0);
  const isBlinking = useRef(false);
  const blinkDuration = 0.15;
  const nextBlink = useRef(Math.random() * 3 + 2);

  const skinMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e8b89d'),
    roughness: 0.55,
    metalness: 0.05,
  }), []);

  const eyeWhiteMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f5f5f5'),
    roughness: 0.3,
    metalness: 0.0,
  }), []);

  const irisMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3a7ca5'),
    roughness: 0.2,
    metalness: 0.1,
  }), []);

  const pupilMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#111111'),
    roughness: 0.1,
    metalness: 0.0,
  }), []);

  const lipMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c47a6a'),
    roughness: 0.4,
    metalness: 0.0,
  }), []);

  const browMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4a3728'),
    roughness: 0.8,
    metalness: 0.0,
  }), []);

  useFrame((_, delta) => {
    // Blink logic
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

    // Mouth animation
    if (mouthRef.current) {
      const targetY = isSpeaking ? 0.02 + mouthOpenness * 0.08 : 0.01;
      mouthRef.current.scale.y = THREE.MathUtils.lerp(mouthRef.current.scale.y, targetY / 0.01, delta * 12);
    }

    // Subtle head movement
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(Date.now() * 0.0005) * 0.03;
      headRef.current.rotation.x = Math.sin(Date.now() * 0.0003) * 0.01;
    }

    // Brow movement when speaking
    if (isSpeaking) {
      const browLift = Math.sin(Date.now() * 0.003) * 0.01;
      if (leftBrowRef.current) leftBrowRef.current.position.y = 0.38 + browLift;
      if (rightBrowRef.current) rightBrowRef.current.position.y = 0.38 + browLift;
    }
  });

  return (
    <group ref={headRef} position={[0, 0, 0]}>
      {/* Head - ellipsoid */}
      <mesh material={skinMaterial}>
        <sphereGeometry args={[0.5, 64, 64]} />
        <mesh scale={[1, 1.15, 0.9]} />
      </mesh>

      {/* Forehead / cranium shape */}
      <mesh position={[0, 0.15, 0]} material={skinMaterial}>
        <sphereGeometry args={[0.5, 64, 64]} />
      </mesh>

      {/* Jaw */}
      <mesh position={[0, -0.25, 0.05]} material={skinMaterial}>
        <sphereGeometry args={[0.35, 32, 32]} />
      </mesh>

      {/* Nose */}
      <mesh position={[0, -0.02, 0.45]} material={skinMaterial}>
        <sphereGeometry args={[0.06, 16, 16]} />
      </mesh>
      <mesh position={[0, 0.04, 0.4]} material={skinMaterial} rotation={[0.3, 0, 0]}>
        <boxGeometry args={[0.06, 0.12, 0.1]} />
      </mesh>

      {/* Left eye group */}
      <group ref={leftEyeRef} position={[-0.16, 0.1, 0.38]}>
        <mesh material={eyeWhiteMaterial}>
          <sphereGeometry args={[0.07, 32, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.05]} material={irisMaterial}>
          <sphereGeometry args={[0.04, 32, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.065]} material={pupilMaterial}>
          <sphereGeometry args={[0.022, 16, 16]} />
        </mesh>
      </group>

      {/* Right eye group */}
      <group ref={rightEyeRef} position={[0.16, 0.1, 0.38]}>
        <mesh material={eyeWhiteMaterial}>
          <sphereGeometry args={[0.07, 32, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.05]} material={irisMaterial}>
          <sphereGeometry args={[0.04, 32, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.065]} material={pupilMaterial}>
          <sphereGeometry args={[0.022, 16, 16]} />
        </mesh>
      </group>

      {/* Eyebrows */}
      <mesh ref={leftBrowRef} position={[-0.16, 0.22, 0.4]} rotation={[0, 0, 0.1]} material={browMaterial}>
        <boxGeometry args={[0.14, 0.02, 0.02]} />
      </mesh>
      <mesh ref={rightBrowRef} position={[0.16, 0.22, 0.4]} rotation={[0, 0, -0.1]} material={browMaterial}>
        <boxGeometry args={[0.14, 0.02, 0.02]} />
      </mesh>

      {/* Mouth */}
      <mesh ref={mouthRef} position={[0, -0.15, 0.42]} material={lipMaterial}>
        <boxGeometry args={[0.14, 0.01, 0.03]} />
      </mesh>

      {/* Upper lip */}
      <mesh position={[0, -0.13, 0.43]} material={lipMaterial}>
        <boxGeometry args={[0.12, 0.015, 0.02]} />
      </mesh>

      {/* Lower lip */}
      <mesh position={[0, -0.17, 0.42]} material={lipMaterial}>
        <boxGeometry args={[0.11, 0.018, 0.02]} />
      </mesh>

      {/* Ears */}
      <mesh position={[-0.48, 0.05, 0]} material={skinMaterial}>
        <sphereGeometry args={[0.07, 16, 16]} />
      </mesh>
      <mesh position={[0.48, 0.05, 0]} material={skinMaterial}>
        <sphereGeometry args={[0.07, 16, 16]} />
      </mesh>

      {/* Neck */}
      <mesh position={[0, -0.55, -0.05]} material={skinMaterial}>
        <cylinderGeometry args={[0.15, 0.18, 0.3, 16]} />
      </mesh>
    </group>
  );
};
