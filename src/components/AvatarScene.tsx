import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { AvatarHead } from './AvatarHead';
import { Suspense } from 'react';
import type { Expression } from '@/lib/sentimentDetector';

interface AvatarSceneProps {
  isSpeaking: boolean;
  mouthOpenness: number;
  expression?: Expression;
}

export const AvatarScene = ({ isSpeaking, mouthOpenness, expression = 'neutral' }: AvatarSceneProps) => {
  return (
    <div className="w-full h-full relative">
      <Canvas
        camera={{ position: [0, 0.5, 3], fov: 35 }}
        gl={{ antialias: true, alpha: true, toneMapping: 3 }}
        style={{ background: 'transparent' }}
      >
        <Suspense fallback={null}>
          {/* Key light — warm, from upper right */}
          <directionalLight position={[2, 3, 4]} intensity={1.2} color="#fff5e6" />
          {/* Fill light — cool, from left */}
          <directionalLight position={[-3, 1, 2]} intensity={0.5} color="#b8d4e8" />
          {/* Rim light — subtle backlight for depth */}
          <directionalLight position={[0, 1, -3]} intensity={0.4} color="#c8d8ff" />
          {/* Ambient — low to keep contrast */}
          <ambientLight intensity={0.35} color="#e8e0f0" />
          {/* Accent from below for dramatic feel */}
          <pointLight position={[0, -1.5, 2]} intensity={0.2} color="#00d4ff" distance={5} />
          {/* Top spot for hair sheen */}
          <spotLight
            position={[0, 4, 2]}
            angle={0.3}
            penumbra={0.7}
            intensity={0.5}
            color="#ffffff"
          />

          <AvatarHead isSpeaking={isSpeaking} mouthOpenness={mouthOpenness} expression={expression} />

          <OrbitControls
            enablePan={false}
            minDistance={1.2}
            maxDistance={3.5}
            minPolarAngle={Math.PI / 4}
            maxPolarAngle={Math.PI / 1.5}
            enableDamping
            dampingFactor={0.05}
          />
        </Suspense>
      </Canvas>

      {/* Speaking indicator */}
      {isSpeaking && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 glass px-4 py-2 rounded-full">
          <div className="flex gap-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="w-1 bg-primary rounded-full animate-pulse-glow"
                style={{
                  height: `${8 + Math.random() * 16}px`,
                  animationDelay: `${i * 0.15}s`,
                }}
              />
            ))}
          </div>
          <span className="text-xs text-muted-foreground font-mono">Speaking...</span>
        </div>
      )}
    </div>
  );
};
