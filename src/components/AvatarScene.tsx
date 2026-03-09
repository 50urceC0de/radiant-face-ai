import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment } from '@react-three/drei';
import { AvatarHead } from './AvatarHead';
import { Suspense } from 'react';

interface AvatarSceneProps {
  isSpeaking: boolean;
  mouthOpenness: number;
}

export const AvatarScene = ({ isSpeaking, mouthOpenness }: AvatarSceneProps) => {
  return (
    <div className="w-full h-full relative">
      <Canvas
        camera={{ position: [0, 0, 1.8], fov: 40 }}
        gl={{ antialias: true, alpha: true }}
        style={{ background: 'transparent' }}
      >
        <Suspense fallback={null}>
          {/* Lighting */}
          <ambientLight intensity={0.4} />
          <directionalLight position={[2, 3, 4]} intensity={1} color="#ffffff" />
          <directionalLight position={[-2, 1, 2]} intensity={0.4} color="#88ccff" />
          <pointLight position={[0, -1, 3]} intensity={0.3} color="#00d4ff" />
          <spotLight
            position={[0, 3, 2]}
            angle={0.4}
            penumbra={0.5}
            intensity={0.6}
            color="#ffffff"
          />

          <AvatarHead isSpeaking={isSpeaking} mouthOpenness={mouthOpenness} />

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
