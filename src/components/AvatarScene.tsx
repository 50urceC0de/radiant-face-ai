import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { AvatarHead } from './AvatarHead';
import { Suspense, useState } from 'react';
import type { Expression } from '@/lib/sentimentDetector';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface AvatarSceneProps {
  isSpeaking: boolean;
  mouthOpenness: number;
  expression?: Expression;
}

export const AvatarScene = ({ isSpeaking, mouthOpenness, expression = 'neutral' }: AvatarSceneProps) => {
  const [keyIntensity, setKeyIntensity] = useState(0.79);
  const [fillIntensity, setFillIntensity] = useState(0.4);
  const [rimIntensity, setRimIntensity] = useState(0.59);
  const [ambientIntensity, setAmbientIntensity] = useState(0.56);
  const [exposure, setExposure] = useState(1.79);
  const [selectedAnimation, setSelectedAnimation] = useState('none');

  const animationOptions = [
    { label: 'None', value: 'none' },
    { label: 'Block With Rifle', value: '/animation/Block%20With%20Rifle.fbx.glb' },
    { label: 'Body Block', value: '/animation/Body%20Block.fbx.glb' },
    { label: 'Catwalk Idle To Twist R', value: '/animation/Catwalk%20Idle%20To%20Twist%20R.fbx.glb' },
    { label: 'Catwalk Walk Forward HighKnees', value: '/animation/Catwalk%20Walk%20Forward%20HighKnees.fbx.glb' },
    { label: 'Center Block', value: '/animation/Center%20Block.fbx.glb' },
    { label: 'Climbing To Top', value: '/animation/Climbing%20To%20Top.fbx.glb' },
    { label: 'Dancing', value: '/animation/Dancing.fbx.glb' },
    { label: 'Dismissing Gesture', value: '/animation/Dismissing%20Gesture.fbx.glb' },
  ];
  const [animationFile, setAnimationFile] = useState(animationOptions[0].value);

  return (
    <div className="w-full h-full relative">
      <Canvas
        camera={{ position: [0, 0, 3], fov: 35 }}
        gl={{
          antialias: true,
          alpha: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: exposure,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        style={{ background: 'transparent' }}
      >
        <Suspense fallback={null}>
          {/* Key light */}
          <directionalLight position={[2, 3, 4]} intensity={keyIntensity} color="#fff5e6" />
          {/* Fill light */}
          <directionalLight position={[-3, 1, 2]} intensity={fillIntensity} color="#ccdde8" />
          {/* Rim light */}
          <directionalLight position={[0, -2, -3]} intensity={rimIntensity} color="#ffffff" />
          {/* Ambient */}
          <ambientLight intensity={ambientIntensity} />

          <AvatarHead
            isSpeaking={isSpeaking}
            mouthOpenness={mouthOpenness}
            expression={expression}
            animationUrl={animationFile || undefined}
          />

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

      {/* Light Controls */}
      <div className="absolute top-10 left-4 bg-black/50 backdrop-blur-sm rounded-lg p-4 space-y-3 min-w-[200px]">
        <div>
          <Label className="text-white text-sm">Key Light</Label>
          <Slider
            value={[keyIntensity]}
            onValueChange={(value) => setKeyIntensity(value[0])}
            max={1}
            min={0}
            step={0.01}
            className="mt-1"
          />
          <span className="text-white text-xs">{keyIntensity.toFixed(2)}</span>
        </div>
        <div>
          <Label className="text-white text-sm">Fill Light</Label>
          <Slider
            value={[fillIntensity]}
            onValueChange={(value) => setFillIntensity(value[0])}
            max={1}
            min={0}
            step={0.01}
            className="mt-1"
          />
          <span className="text-white text-xs">{fillIntensity.toFixed(2)}</span>
        </div>
        <div>
          <Label className="text-white text-sm">Rim Light</Label>
          <Slider
            value={[rimIntensity]}
            onValueChange={(value) => setRimIntensity(value[0])}
            max={1}
            min={0}
            step={0.01}
            className="mt-1"
          />
          <span className="text-white text-xs">{rimIntensity.toFixed(2)}</span>
        </div>
        <div>
          <Label className="text-white text-sm">Ambient</Label>
          <Slider
            value={[ambientIntensity]}
            onValueChange={(value) => setAmbientIntensity(value[0])}
            max={1}
            min={0}
            step={0.01}
            className="mt-1"
          />
          <span className="text-white text-xs">{ambientIntensity.toFixed(2)}</span>
        </div>
        <div>
          <Label className="text-white text-sm">Exposure</Label>
          <Slider
            value={[exposure]}
            onValueChange={(value) => setExposure(value[0])}
            max={2}
            min={0}
            step={0.01}
            className="mt-1"
          />
          <span className="text-white text-xs">{exposure.toFixed(2)}</span>
        </div>
        <div>
          <Label className="text-white text-sm">Animation</Label>
          <Select value={animationFile} onValueChange={(val) => setAnimationFile(val)}>
            <SelectTrigger className="mt-1">
              <SelectValue placeholder="None" />
            </SelectTrigger>
            <SelectContent>
              {animationOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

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
