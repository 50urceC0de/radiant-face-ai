import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { AvatarHead } from './AvatarHead';
import { Suspense, useState, useEffect } from 'react';
import { Settings2 } from 'lucide-react';
import type { Expression } from '@/lib/sentimentDetector';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface AvatarSceneProps {
  isSpeaking: boolean;
  mouthOpenness: number;
  expression?: Expression;
  autoAnimationUrl?: string;
}

export const AvatarScene = ({ isSpeaking, mouthOpenness, expression = 'neutral', autoAnimationUrl }: AvatarSceneProps) => {
  const [keyIntensity, setKeyIntensity]     = useState(0.79);
  const [fillIntensity, setFillIntensity]   = useState(0.4);
  const [rimIntensity, setRimIntensity]     = useState(0.59);
  const [ambientIntensity, setAmbientIntensity] = useState(0.56);
  const [exposure, setExposure]             = useState(1.79);
  const [showCloth, setShowCloth]           = useState(true);
  const [manualOverride, setManualOverride] = useState(false);
  const [showControls, setShowControls] = useState(false);

  const animationOptions = [
    { label: 'None',                          value: 'none' },
    { label: 'Block With Rifle',              value: '/animation/Block-With-Rifle.glb' },
    { label: 'Body Block',                    value: '/animation/Body-Block.glb' },
    { label: 'Catwalk Idle To Twist R',       value: '/animation/Catwalk-Idle-To-Twist-R.glb' },
    { label: 'Catwalk Walk Forward HighKnees',value: '/animation/Catwalk-Walk-Forward-HighKnees.glb' },
    { label: 'Center Block',                  value: '/animation/Center-Block.glb' },
    { label: 'Climbing To Top',               value: '/animation/Climbing-To-Top.glb' },
    { label: 'Dancing',                       value: '/animation/Dancing.glb' },
    { label: 'Dismissing Gesture',            value: '/animation/Dismissing-Gesture.glb' },
  ];
  const [animationFile, setAnimationFile] = useState(animationOptions[0].value);

  // Auto-animation from conversation context (unless manually overridden)
  useEffect(() => {
    if (!manualOverride && autoAnimationUrl) {
      setAnimationFile(autoAnimationUrl);
    }
  }, [autoAnimationUrl, manualOverride]);

  const handleManualAnimChange = (val: string) => {
    setManualOverride(true);
    setAnimationFile(val);
    // Reset manual override after 30 seconds so auto-detection resumes
    setTimeout(() => setManualOverride(false), 30_000);
  };

  // Determine the current animation label for display
  const currentAnimLabel = animationOptions.find(o => o.value === animationFile)?.label ?? 'Auto';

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
          <directionalLight position={[2, 3, 4]}   intensity={keyIntensity}    color="#fff5e6" />
          <directionalLight position={[-3, 1, 2]}  intensity={fillIntensity}   color="#ccdde8" />
          <directionalLight position={[0, -2, -3]} intensity={rimIntensity}    color="#ffffff" />
          <ambientLight intensity={ambientIntensity} />

          <AvatarHead
            isSpeaking={isSpeaking}
            mouthOpenness={mouthOpenness}
            expression={expression}
            animationUrl={animationFile || undefined}
            showCloth={showCloth}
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

      {/* Auto-animation indicator */}
      {!manualOverride && autoAnimationUrl && autoAnimationUrl !== 'none' && (
        <div className="absolute top-10 right-4 bg-primary/20 backdrop-blur-sm rounded-lg px-3 py-1.5 text-xs text-primary font-mono">
          🎬 {currentAnimLabel}
        </div>
      )}

      {/* Controls toggle button */}
      <button
        onClick={() => setShowControls(!showControls)}
        className="absolute top-2 left-2 md:top-10 md:left-4 z-10 w-8 h-8 rounded-lg bg-background/60 backdrop-blur-sm border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
        title="Toggle controls"
      >
        <Settings2 className="w-4 h-4" />
      </button>

      {/* Controls panel */}
      {showControls && (
        <div className="absolute top-12 left-2 md:top-20 md:left-4 bg-background/70 backdrop-blur-sm rounded-lg p-3 md:p-4 space-y-2 md:space-y-3 min-w-[170px] md:min-w-[200px] z-10 max-h-[60vh] overflow-y-auto">

          {/* Light sliders */}
          {[
            { label: 'Key Light',  value: keyIntensity,     set: setKeyIntensity },
            { label: 'Fill Light', value: fillIntensity,    set: setFillIntensity },
            { label: 'Rim Light',  value: rimIntensity,     set: setRimIntensity },
            { label: 'Ambient',    value: ambientIntensity, set: setAmbientIntensity },
            { label: 'Exposure',   value: exposure,         set: setExposure, max: 2 },
          ].map(({ label, value, set, max = 1 }) => (
            <div key={label}>
              <Label className="text-foreground text-xs md:text-sm">{label}</Label>
              <Slider
                value={[value]}
                onValueChange={(v) => set(v[0])}
                max={max}
                min={0}
                step={0.01}
                className="mt-1"
              />
              <span className="text-muted-foreground text-xs">{value.toFixed(2)}</span>
            </div>
          ))}

          {/* Animation select (manual override) */}
          <div>
            <Label className="text-foreground text-xs md:text-sm">
              Animation {manualOverride ? '(Manual)' : '(Auto)'}
            </Label>
            <Select value={animationFile} onValueChange={handleManualAnimChange}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent>
                {animationOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Cloth visibility checkbox */}
          <div className="flex items-center gap-2 pt-1">
            <Checkbox
              id="show-cloth"
              checked={showCloth}
              onCheckedChange={(checked) => setShowCloth(checked === true)}
            />
            <Label htmlFor="show-cloth" className="text-foreground text-xs md:text-sm cursor-pointer select-none">
              Show Clothing
            </Label>
          </div>

        </div>
      )}

      {/* Speaking indicator */}
      {isSpeaking && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 glass px-4 py-2 rounded-full">
          <div className="flex gap-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="w-1 bg-primary rounded-full animate-pulse-glow"
                style={{ height: `${8 + Math.random() * 16}px`, animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>
          <span className="text-xs text-muted-foreground font-mono">Speaking...</span>
        </div>
      )}
    </div>
  );
};
