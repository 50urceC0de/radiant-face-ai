import { useRef, useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TGALoader } from 'three/examples/jsm/loaders/TGALoader.js';
import type { Expression } from '@/lib/sentimentDetector';

interface AvatarHeadProps {
  isSpeaking: boolean;
  mouthOpenness: number;
  expression?: Expression;
  animationUrl?: string;
  showCloth?: boolean;
}

// ─── Morph target indices (match GLB build order) ─────────────────────────────
const BODY_MORPH = {
  jawOpen:        0,
  eyeBlink_L:     1,
  eyeBlink_R:     2,
  browInnerUp:    3,
  browOuterUp_L:  4,
  browOuterUp_R:  5,
  browDown_L:     6,
  browDown_R:     7,
  mouthSmile_L:   8,
  mouthSmile_R:   9,
  mouthFrown_L:   10,
  mouthFrown_R:   11,
  mouthUpperUp:   12,
  eyeWide_L:      13,
  eyeWide_R:      14,
} as const;

const EYE_MORPH = {
  eyeLookLeft:  0,
  eyeLookRight: 1,
  eyeLookUp:    2,
  eyeLookDown:  3,
} as const;

const EXPR_MORPHS: Record<string, Partial<Record<keyof typeof BODY_MORPH, number>>> = {
  neutral:   {},
  happy:     { mouthSmile_L: 0.75, mouthSmile_R: 0.75, browInnerUp: 0.2,  eyeWide_L: 0.2,  eyeWide_R: 0.2  },
  surprised: { browInnerUp: 0.9,   browOuterUp_L: 0.85, browOuterUp_R: 0.85, eyeWide_L: 0.7, eyeWide_R: 0.7, jawOpen: 0.3 },
  thinking:  { browDown_L: 0.45,   browOuterUp_R: 0.3,  mouthFrown_L: 0.2, mouthFrown_R: 0.2 },
  concerned: { browDown_L: 0.55,   browDown_R: 0.55,    browInnerUp: 0.45, mouthFrown_L: 0.35, mouthFrown_R: 0.35 },
};

// ─── EXACT same texture system as the working OBJ version ────────────────────
type TexDef     = { map?: string; normalMap?: string; roughnessMap?: string };
type QualityMap = Record<string, TexDef>;

const TEXTURE_MAP_LOW: QualityMap = {
  body:  { map: '/textures/body_basecolor-2.png', normalMap: '/textures/body_normal.png', roughnessMap: '/textures/body_roughness.png' },
  eyes:  { map: '/textures/Eye_BaseColor.tga' },
  hair:  { map: '/textures/hair_basecolor.png' },
  jean:  { map: '/textures/jean_basecolor.png',  normalMap: '/textures/jean_normal.png' },
  shirt: { map: '/textures/shirt_basecolor.png', normalMap: '/textures/shirt_normal.png' },
};
const TEXTURE_MAP_HIGH: QualityMap = {
  body:  { map: '/textures_high/body_basecolor-2.png', normalMap: '/textures_high/body_normal.png', roughnessMap: '/textures_high/body_roughness.png' },
  eyes:  { map: '/textures_high/Eye_BaseColor.tga' },
  hair:  { map: '/textures_high/hair_basecolor.png' },
  jean:  { map: '/textures_high/jean_basecolor.png',  normalMap: '/textures_high/jean_normal.png' },
  shirt: { map: '/textures_high/shirt_basecolor.png', normalMap: '/textures_high/shirt_normal.png' },
};
const CLOTH_KEYS = new Set(['jean', 'shirt']);

const textureCache  = new Map<string, THREE.Texture>();
const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const tgaLoader = new TGALoader();
const texLoader = new THREE.TextureLoader();

const loadTexture = (path: string, flipY: boolean): THREE.Texture => {
  const key = `${path}__${flipY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const loader = path.toLowerCase().endsWith('.tga') ? tgaLoader : texLoader;
  const tex = loader.load(path);
  tex.flipY = flipY;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
};

const buildMaterial = (textureKey: string, quality: 'low' | 'high'): THREE.MeshStandardMaterial => {
  const cacheKey = `${textureKey}__${quality}`;
  if (materialCache.has(cacheKey)) return materialCache.get(cacheKey)!;
  const map   = quality === 'high' ? TEXTURE_MAP_HIGH : TEXTURE_MAP_LOW;
  const def   = map[textureKey];
  const flipY = textureKey === 'body'; // body=true, all others=false — matches OBJ exactly
  const mat   = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 0.0, roughness: 0.7, name: `${textureKey}_${quality}` });
  if (def?.map)          { mat.map = loadTexture(def.map, flipY); mat.color.set(0xffffff); } else { mat.color.set(0xe8e8e8); }
  if (def?.normalMap)    { mat.normalMap = loadTexture(def.normalMap, flipY); mat.normalScale = new THREE.Vector2(0.8, 0.8); }
  if (def?.roughnessMap) { mat.roughnessMap = loadTexture(def.roughnessMap, flipY); }
  materialCache.set(cacheKey, mat);
  return mat;
};

// Same resolveTextureKey as OBJ version — works by mesh name
const resolveTextureKey = (matName: string, meshName: string): string => {
  const c = `${matName} ${meshName}`.toLowerCase();
  if (c.includes('eye'))                                                return 'eyes';
  if (c.includes('hair'))                                               return 'hair';
  if (c.includes('jean') || c.includes('pant') || c.includes('leg'))   return 'jean';
  if (c.includes('shirt') || c.includes('top') || c.includes('cloth')) return 'shirt';
  return 'body';
};

const applyQuality = (model: THREE.Object3D, quality: 'low' | 'high') => {
  model.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const assign = (mat: THREE.Material | null, index?: number) => {
      const newMat = buildMaterial(resolveTextureKey(mat?.name ?? '', mesh.name ?? ''), quality);
      if (Array.isArray(mesh.material) && index !== undefined) mesh.material[index] = newMat;
      else mesh.material = newMat;
    };
    if (Array.isArray(mesh.material)) mesh.material.forEach((m, i) => assign(m, i));
    else assign(mesh.material ?? null);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
};

const upgradeToHighQuality = (model: THREE.Object3D, onReady: () => void) => {
  const pathsNeeded = new Set<string>();
  model.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((mat) => {
      const key   = resolveTextureKey(mat?.name ?? '', mesh.name ?? '');
      const flipY = key === 'body';
      const def   = TEXTURE_MAP_HIGH[key];
      if (!def) return;
      if (def.map)          pathsNeeded.add(`${def.map}__${flipY}`);
      if (def.normalMap)    pathsNeeded.add(`${def.normalMap}__${flipY}`);
      if (def.roughnessMap) pathsNeeded.add(`${def.roughnessMap}__${flipY}`);
    });
  });
  const toLoad = [...pathsNeeded].filter(k => !textureCache.has(k));
  if (toLoad.length === 0) { applyQuality(model, 'high'); onReady(); return; }
  let loaded = 0;
  const checkDone = () => { if (++loaded === toLoad.length) { applyQuality(model, 'high'); onReady(); } };
  toLoad.forEach((cacheKey) => {
    const [path, flipYStr] = cacheKey.split('__');
    const flipY = flipYStr === 'true';
    const loader = path.toLowerCase().endsWith('.tga') ? tgaLoader : texLoader;
    loader.load(path, (tex) => {
      tex.flipY = flipY; tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter; tex.anisotropy = 16;
      tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
      textureCache.set(cacheKey, tex);
      checkDone();
    }, undefined, () => checkDone());
  });
};

const setClothVisibility = (model: THREE.Object3D, visible: boolean) => {
  model.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const isCloth = mats.some(m => CLOTH_KEYS.has(resolveTextureKey(m?.name ?? '', mesh.name ?? '')));
    if (isCloth) mesh.visible = visible;
  });
};

const fitModel = (model: THREE.Object3D) => {
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3(), center = new THREE.Vector3();
  box.getSize(size); box.getCenter(center);
  const scale = 2 / Math.max(size.x, size.y, size.z);
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -center.y * scale - size.y * scale * 0.05, -center.z * scale);
};

// ─── Component ────────────────────────────────────────────────────────────────
export const AvatarHead = ({
  isSpeaking,
  mouthOpenness,
  expression = 'neutral',
  animationUrl,
  showCloth = true,
}: AvatarHeadProps) => {
  const groupRef  = useRef<THREE.Group>(null);
  const mixerRef  = useRef<THREE.AnimationMixer | null>(null);
  const baseReady = useRef(false);
  const [baseScene, setBaseScene] = useState<THREE.Group | null>(null);
  const [animGltf, setAnimGltf]   = useState<{ scene: THREE.Group; animations: THREE.AnimationClip[] } | null>(null);

  const bodyMeshRef = useRef<THREE.Mesh | null>(null);
  const eyesMeshRef = useRef<THREE.Mesh | null>(null);

  const blinkTimer  = useRef(Math.random() * 3);
  const blinkValue  = useRef(0);
  const blinkTarget = useRef(0);
  const jawSmooth   = useRef(0);

  // Load base GLB (geometry + morph targets, no embedded textures)
  useEffect(() => {
    if (baseReady.current) return;
    baseReady.current = true;

    new GLTFLoader().load('/models/sexy_girl_with_morphs.glb', (gltf) => {
      const scene = gltf.scene;
      fitModel(scene);

      // Apply textures exactly like the OBJ version did
      applyQuality(scene, 'low');
      setClothVisibility(scene, showCloth);

      // Grab mesh refs for morph target control
      scene.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (mesh.name === 'body') {
          bodyMeshRef.current = mesh;
          // Ensure influences array exists
          if (!mesh.morphTargetInfluences) mesh.morphTargetInfluences = new Array(15).fill(0);
          console.log('[AvatarHead] body mesh found, morphTargetInfluences:', mesh.morphTargetInfluences?.length);
        }
        if (mesh.name === 'eyes') {
          eyesMeshRef.current = mesh;
          if (!mesh.morphTargetInfluences) mesh.morphTargetInfluences = new Array(4).fill(0);
          console.log('[AvatarHead] eyes mesh found, morphTargetInfluences:', mesh.morphTargetInfluences?.length);
        }
      });

      setBaseScene(scene);

      // Silently upgrade to high-res
      upgradeToHighQuality(scene, () => console.log('[AvatarHead] → high-res textures'));
    }, undefined, (err) => console.error('[AvatarHead] Base GLB error:', err));
  }, []);

  useEffect(() => {
    if (baseScene) setClothVisibility(baseScene, showCloth);
  }, [baseScene, showCloth]);

  // Animation overlay
  useEffect(() => {
    if (mixerRef.current) { mixerRef.current.stopAllAction(); mixerRef.current = null; }
    if (!animationUrl || animationUrl === 'none') { setAnimGltf(null); return; }

    let cancelled = false;
    new GLTFLoader().load(animationUrl, (loaded) => {
      if (cancelled) return;
      fitModel(loaded.scene);
      applyQuality(loaded.scene, 'low');
      setClothVisibility(loaded.scene, showCloth);
      setAnimGltf({ scene: loaded.scene, animations: loaded.animations });
      upgradeToHighQuality(loaded.scene, () => {
        if (cancelled) return;
        loaded.scene.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mats = Array.isArray((child as THREE.Mesh).material)
              ? (child as THREE.Mesh).material as THREE.Material[]
              : [(child as THREE.Mesh).material as THREE.Material];
            mats.forEach(m => { if (m) m.needsUpdate = true; });
          }
        });
      });
    }, undefined, (err) => { if (!cancelled) console.error('[AvatarHead] Anim GLB error:', err); });

    return () => { cancelled = true; };
  }, [animationUrl]);

  useEffect(() => {
    if (animGltf) setClothVisibility(animGltf.scene, showCloth);
  }, [animGltf, showCloth]);

  useEffect(() => {
    if (mixerRef.current) { mixerRef.current.stopAllAction(); mixerRef.current = null; }
    if (!animGltf?.animations?.length) return;
    const target = animGltf.scene;
    const mixer  = new THREE.AnimationMixer(target);
    mixerRef.current = mixer;
    const action = mixer.clipAction(animGltf.animations[0]);
    action.loop = THREE.LoopRepeat; action.play();
    return () => { action.stop(); mixer.stopAllAction(); };
  }, [animGltf]);

  // Mouse tracking
  const mouseTarget  = useRef(new THREE.Vector2(0, 0));
  const mouseCurrent = useRef(new THREE.Vector2(0, 0));
  const { gl } = useThree();
  useMemo(() => {
    const canvas = gl.domElement;
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouseTarget.current.x =  ((e.clientX - r.left) / r.width)  * 2 - 1;
      mouseTarget.current.y = -((e.clientY - r.top)  / r.height) * 2 + 1;
    };
    canvas.addEventListener('pointermove', onMove);
    return () => canvas.removeEventListener('pointermove', onMove);
  }, [gl]);

  const currentExpr = useRef({ headTiltX: 0, headTiltY: 0, headTiltZ: 0 });
  const expressionTargets = useMemo(() => ({
    neutral:   { headTiltX: 0,     headTiltY: 0,     headTiltZ: 0    },
    happy:     { headTiltX: -0.03, headTiltY: 0.02,  headTiltZ: 0.02 },
    surprised: { headTiltX: -0.05, headTiltY: 0,     headTiltZ: 0    },
    thinking:  { headTiltX: 0.02,  headTiltY: 0.06,  headTiltZ: 0.05 },
    concerned: { headTiltX: 0.03,  headTiltY: -0.02, headTiltZ: 0.03 },
  }), []);

  useFrame((_, delta) => {
    if (mixerRef.current) mixerRef.current.update(delta);

    const t    = Date.now() * 0.001;
    const lerp = delta * 5;

    const mc = mouseCurrent.current, mt = mouseTarget.current;
    mc.x = THREE.MathUtils.lerp(mc.x, mt.x, delta * 4);
    mc.y = THREE.MathUtils.lerp(mc.y, mt.y, delta * 4);

    const target = expressionTargets[expression];
    const ce = currentExpr.current;
    ce.headTiltX = THREE.MathUtils.lerp(ce.headTiltX, target.headTiltX, lerp);
    ce.headTiltY = THREE.MathUtils.lerp(ce.headTiltY, target.headTiltY, lerp);
    ce.headTiltZ = THREE.MathUtils.lerp(ce.headTiltZ, target.headTiltZ, lerp);

    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, Math.sin(t * 0.5) * 0.03 + mc.x * 0.12 + ce.headTiltY, lerp);
      groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, Math.sin(t * 0.3) * 0.015 - mc.y * 0.06 + ce.headTiltX, lerp);
      groupRef.current.rotation.z = THREE.MathUtils.lerp(groupRef.current.rotation.z, Math.sin(t * 0.7) * 0.008 + ce.headTiltZ, lerp);
      groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, Math.sin(t * 1.2) * 0.003, lerp);
    }

    const bmi = bodyMeshRef.current?.morphTargetInfluences;
    const emi = eyesMeshRef.current?.morphTargetInfluences;
    if (!bmi || !emi) return;

    // ── Expression morphs ──
    const exprW = EXPR_MORPHS[expression] ?? {};
    for (const [key, idx] of Object.entries(BODY_MORPH) as [keyof typeof BODY_MORPH, number][]) {
      bmi[idx] = THREE.MathUtils.lerp(bmi[idx] ?? 0, exprW[key] ?? 0, delta * 4);
    }

    // ── Jaw / lip sync ──
    jawSmooth.current = THREE.MathUtils.lerp(jawSmooth.current, isSpeaking ? mouthOpenness * 0.9 : 0, delta * 14);
    bmi[BODY_MORPH.jawOpen]      = Math.max(bmi[BODY_MORPH.jawOpen]      ?? 0, jawSmooth.current);
    bmi[BODY_MORPH.mouthUpperUp] = THREE.MathUtils.lerp(bmi[BODY_MORPH.mouthUpperUp] ?? 0, isSpeaking ? mouthOpenness * 0.25 : 0, delta * 10);

    // ── Blink ──
    blinkTimer.current += delta;
    if (blinkTimer.current > 3.0 + Math.sin(t * 0.17) * 1.5) {
      blinkTimer.current = 0; blinkTarget.current = 1;
    }
    blinkValue.current = THREE.MathUtils.lerp(
      blinkValue.current, blinkTarget.current,
      (blinkTarget.current > blinkValue.current ? delta / 0.06 : delta / 0.14) * 10,
    );
    if (blinkValue.current > 0.92) blinkTarget.current = 0;
    if (blinkValue.current < 0.04) blinkValue.current  = 0;

    bmi[BODY_MORPH.eyeBlink_L] = Math.max(bmi[BODY_MORPH.eyeBlink_L] ?? 0, blinkValue.current);
    bmi[BODY_MORPH.eyeBlink_R] = Math.max(bmi[BODY_MORPH.eyeBlink_R] ?? 0, blinkValue.current);

    // ── Eye gaze via morph targets ──
    emi[EYE_MORPH.eyeLookLeft]  = THREE.MathUtils.lerp(emi[EYE_MORPH.eyeLookLeft]  ?? 0, mc.x > 0 ?  mc.x : 0, delta * 8);
    emi[EYE_MORPH.eyeLookRight] = THREE.MathUtils.lerp(emi[EYE_MORPH.eyeLookRight] ?? 0, mc.x < 0 ? -mc.x : 0, delta * 8);
    emi[EYE_MORPH.eyeLookUp]    = THREE.MathUtils.lerp(emi[EYE_MORPH.eyeLookUp]    ?? 0, mc.y > 0 ?  mc.y : 0, delta * 8);
    emi[EYE_MORPH.eyeLookDown]  = THREE.MathUtils.lerp(emi[EYE_MORPH.eyeLookDown]  ?? 0, mc.y < 0 ? -mc.y : 0, delta * 8);
  });

  return (
    <group ref={groupRef}>
      {baseScene && <primitive object={baseScene} />}
      {animGltf  && <primitive object={animGltf.scene} />}
    </group>
  );
};