import { useRef, useEffect, useMemo } from 'react';
import { useFrame, useThree, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import type { Expression } from '@/lib/sentimentDetector';

interface AvatarHeadProps {
  isSpeaking: boolean;
  mouthOpenness: number;
  expression?: Expression;
}

// Texture mapping: material name keyword -> texture files
const TEXTURE_MAP: Record<string, { map?: string; normalMap?: string; roughnessMap?: string }> = {
  body: {
    map: '/textures/body_basecolor-2.png',
    normalMap: '/textures/body_normal.png',
    roughnessMap: '/textures/body_roughness.png',
  },
  eye: {
    map: '/textures/Eye_BaseColor.png',
  },
  hair: {
    map: '/textures/hair_basecolor.png',
  },
  jean: {
    map: '/textures/jean_basecolor.png',
    normalMap: '/textures/jean_normal.png',
  },
  shirt: {
    map: '/textures/shirt_basecolor.png',
    normalMap: '/textures/shirt_normal.png',
  },
};

export const AvatarHead = ({ isSpeaking, mouthOpenness, expression = 'neutral' }: AvatarHeadProps) => {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);

  const fbx = useLoader(FBXLoader, '/models/sexy_girl.fbx') as THREE.Group;

  // Mouse tracking
  const mouseTarget = useRef(new THREE.Vector2(0, 0));
  const mouseCurrent = useRef(new THREE.Vector2(0, 0));
  const { gl } = useThree();

  useMemo(() => {
    const canvas = gl.domElement;
    const handleMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseTarget.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseTarget.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };
    canvas.addEventListener('pointermove', handleMove);
    return () => canvas.removeEventListener('pointermove', handleMove);
  }, [gl]);

  // Setup model and apply textures
  useEffect(() => {
    if (!fbx) return;

    // Auto-scale and center the model
    const box = new THREE.Box3().setFromObject(fbx);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z);
    const scale = 2 / maxDim;
    fbx.scale.setScalar(scale);
    // Center model and push it down so it's visible in frame
    fbx.position.set(-center.x * scale, -center.y * scale - (size.y * scale * 0.05), -center.z * scale);

    const textureLoader = new THREE.TextureLoader();

    // Helper to find which texture set matches a material name
    const findTextureSet = (matName: string) => {
      const lower = matName.toLowerCase();
      for (const [key, textures] of Object.entries(TEXTURE_MAP)) {
        if (lower.includes(key)) return textures;
      }
      return null;
    };

    // Apply textures to materials — replace with real MeshStandardMaterial
    const applyTextures = (mesh: THREE.Mesh, mat: THREE.Material, index?: number) => {
      const texSet = findTextureSet(mat.name);
      
      // Create a proper MeshStandardMaterial to replace the FBX default (Phong)
      const newMat = new THREE.MeshStandardMaterial({
        side: THREE.DoubleSide,
        metalness: 0.0,
        roughness: 0.6,
        color: new THREE.Color(0.8, 0.8, 0.8),
      });
      newMat.name = mat.name;

      if (texSet) {
        if (texSet.map) {
          const tex = textureLoader.load(texSet.map);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.flipY = false;
          newMat.map = tex;
          newMat.color.set(0xffffff); // Let texture define color
        }

        if (texSet.normalMap) {
          const nTex = textureLoader.load(texSet.normalMap);
          nTex.flipY = false;
          newMat.normalMap = nTex;
          newMat.normalScale = new THREE.Vector2(1, 1);
        }

        if (texSet.roughnessMap) {
          const rTex = textureLoader.load(texSet.roughnessMap);
          rTex.flipY = false;
          newMat.roughnessMap = rTex;
        }
      }

      // Replace the material on the mesh
      if (Array.isArray(mesh.material) && index !== undefined) {
        mesh.material[index] = newMat;
      } else {
        mesh.material = newMat;
      }
    };

    fbx.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            console.log('Materials:', mesh.material.map(m => m.name));
            mesh.material.forEach((mat, i) => applyTextures(mesh, mat, i));
          } else {
            console.log('Material:', mesh.material.name);
            applyTextures(mesh, mesh.material);
          }
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    // Setup animation mixer if model has animations
    if (fbx.animations && fbx.animations.length > 0) {
      const mixer = new THREE.AnimationMixer(fbx);
      mixerRef.current = mixer;
      const action = mixer.clipAction(fbx.animations[0]);
      action.play();
    }
  }, [fbx]);

  // Smooth expression state
  const currentExpr = useRef({
    headTiltX: 0,
    headTiltY: 0,
    headTiltZ: 0,
  });

  const expressionTargets = useMemo(() => ({
    neutral:   { headTiltX: 0, headTiltY: 0, headTiltZ: 0 },
    happy:     { headTiltX: -0.03, headTiltY: 0.02, headTiltZ: 0.02 },
    surprised: { headTiltX: -0.05, headTiltY: 0, headTiltZ: 0 },
    thinking:  { headTiltX: 0.02, headTiltY: 0.06, headTiltZ: 0.05 },
    concerned: { headTiltX: 0.03, headTiltY: -0.02, headTiltZ: 0.03 },
  }), []);

  useFrame((_, delta) => {
    if (mixerRef.current) {
      mixerRef.current.update(delta);
    }

    const mc = mouseCurrent.current;
    const mt = mouseTarget.current;
    mc.x = THREE.MathUtils.lerp(mc.x, mt.x, delta * 4);
    mc.y = THREE.MathUtils.lerp(mc.y, mt.y, delta * 4);

    const target = expressionTargets[expression];
    const lerp = delta * 5;
    const ce = currentExpr.current;
    ce.headTiltX = THREE.MathUtils.lerp(ce.headTiltX, target.headTiltX, lerp);
    ce.headTiltY = THREE.MathUtils.lerp(ce.headTiltY, target.headTiltY, lerp);
    ce.headTiltZ = THREE.MathUtils.lerp(ce.headTiltZ, target.headTiltZ, lerp);

    if (groupRef.current) {
      const t = Date.now() * 0.001;
      const headFollowX = mc.x * 0.12;
      const headFollowY = mc.y * 0.06;

      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        Math.sin(t * 0.5) * 0.03 + headFollowX + ce.headTiltY,
        lerp
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        Math.sin(t * 0.3) * 0.015 - headFollowY + ce.headTiltX,
        lerp
      );
      groupRef.current.rotation.z = THREE.MathUtils.lerp(
        groupRef.current.rotation.z,
        Math.sin(t * 0.7) * 0.008 + ce.headTiltZ,
        lerp
      );

      const breathe = Math.sin(t * 1.2) * 0.003;
      groupRef.current.position.y = THREE.MathUtils.lerp(
        groupRef.current.position.y,
        breathe,
        lerp
      );
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={fbx} />
    </group>
  );
};
