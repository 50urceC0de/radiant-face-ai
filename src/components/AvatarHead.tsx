import { useRef, useEffect, useMemo, useState } from 'react';
import { useFrame, useThree, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { TGALoader } from 'three/examples/jsm/loaders/TGALoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import type { Expression } from '@/lib/sentimentDetector';

interface AvatarHeadProps {
  isSpeaking: boolean;
  mouthOpenness: number;
  expression?: Expression;
  animationUrl?: string;
}

// Texture mapping: material name keyword -> texture files
const TEXTURE_MAP: Record<string, { map?: string; normalMap?: string; roughnessMap?: string }> = {
  body: {
    map: '/textures/body_basecolor-2.png',
    normalMap: '/textures/body_normal.png',
    roughnessMap: '/textures/body_roughness.png',
  },
  eyes: {
    map: '/textures/Eye_BaseColor.tga',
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

export const AvatarHead = ({ isSpeaking, mouthOpenness, expression = 'neutral', animationUrl }: AvatarHeadProps) => {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const [gltf, setGltf] = useState<GLTF | null>(null);

  const obj = useLoader(OBJLoader, '/models/sexy_girl_4.0_.obj') as THREE.Group;

  // Load GLB when animationUrl changes
  useEffect(() => {
    if (animationUrl && animationUrl !== 'none') {
      console.log('Loading animation:', animationUrl);
      const loader = new GLTFLoader();
      loader.load(animationUrl, (loadedGltf) => {
        console.log('GLTF loaded successfully:', loadedGltf);
        console.log('Animations found:', loadedGltf.animations.length);
        setGltf(loadedGltf);
      }, (progress) => {
        console.log('Loading progress:', progress);
      }, (error) => {
        console.error('GLTF load error', error);
        setGltf(null);
      });
    } else {
      console.log('No animation selected');
      setGltf(null);
    }
  }, [animationUrl]);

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

  // Load selected animation GLB (if any)
  useEffect(() => {
    if (!animationUrl) {
      setGltf(null);
      return;
    }

    const loader = new GLTFLoader();
    loader.load(
      animationUrl,
      (g) => setGltf(g),
      undefined,
      () => {
        console.warn('Failed to load animation', animationUrl);
        setGltf(null);
      },
    );
  }, [animationUrl]);

  // Setup model and apply textures
  useEffect(() => {
    const model = gltf ? gltf.scene : obj;
    if (!model) return;

    // Auto-scale and center the model
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z);
    const scale = 2 / maxDim;
    model.scale.setScalar(scale);
    // Center model and push it down so it's visible in frame
    model.position.set(-center.x * scale, -center.y * scale - (size.y * scale * 0.05), -center.z * scale);

    if (!gltf) {
      // Apply textures only for OBJ
      const textureLoader = new THREE.TextureLoader();
      const tgaLoader = new TGALoader();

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
        
        // Create a proper MeshStandardMaterial to replace the OBJ default
        const newMat = new THREE.MeshStandardMaterial({
          side: THREE.DoubleSide,
          metalness: 0.0,
          roughness: 0.7,
          color: new THREE.Color(0.9, 0.9, 0.9),
        });
        newMat.name = mat.name;

        if (texSet) {
          const lower = mat.name.toLowerCase();
          const isBody = lower.includes('body');
          const texFlipY = isBody ? true : false;

          if (texSet.map) {
            const loader = texSet.map.toLowerCase().endsWith('.tga') ? tgaLoader : textureLoader;
            const tex = loader.load(texSet.map);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.flipY = texFlipY;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.anisotropy = 16;
            newMat.map = tex;
            newMat.color.set(0xffffff); // Let texture define color
          }

          if (texSet.normalMap) {
            const nTex = textureLoader.load(texSet.normalMap);
            nTex.flipY = texFlipY;
            nTex.minFilter = THREE.LinearMipmapLinearFilter;
            nTex.magFilter = THREE.LinearFilter;
            nTex.anisotropy = 16;
            newMat.normalMap = nTex;
            newMat.normalScale = new THREE.Vector2(0.8, 0.8);
          }

          if (texSet.roughnessMap) {
            const rTex = textureLoader.load(texSet.roughnessMap);
            rTex.flipY = texFlipY;
            rTex.minFilter = THREE.LinearMipmapLinearFilter;
            rTex.magFilter = THREE.LinearFilter;
            rTex.anisotropy = 16;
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

      model.traverse((child) => {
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
    } else {
      // For GLB, apply custom textures and set shadows
      const textureLoader = new THREE.TextureLoader();
      const tgaLoader = new TGALoader();

      // Helper to find which texture set matches a material name
      const findTextureSet = (matName: string) => {
        const lower = matName.toLowerCase();
        for (const [key, textures] of Object.entries(TEXTURE_MAP)) {
          if (lower.includes(key)) return textures;
        }
        return null;
      };

      model.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          if (mesh.material) {
            if (Array.isArray(mesh.material)) {
              mesh.material.forEach((mat) => {
                if (mat instanceof THREE.MeshStandardMaterial) {
                  const texSet = findTextureSet(mat.name);
                  if (texSet) {
                    const lower = mat.name.toLowerCase();
                    const isBody = lower.includes('body');
                    const texFlipY = isBody ? true : false;

                    if (texSet.map) {
                      const loader = texSet.map.toLowerCase().endsWith('.tga') ? tgaLoader : textureLoader;
                      const tex = loader.load(texSet.map);
                      tex.colorSpace = THREE.SRGBColorSpace;
                      tex.flipY = texFlipY;
                      tex.minFilter = THREE.LinearMipmapLinearFilter;
                      tex.magFilter = THREE.LinearFilter;
                      tex.anisotropy = 16;
                      mat.map = tex;
                      mat.color.set(0xffffff);
                    }

                    if (texSet.normalMap) {
                      const nTex = textureLoader.load(texSet.normalMap);
                      nTex.flipY = texFlipY;
                      nTex.minFilter = THREE.LinearMipmapLinearFilter;
                      nTex.magFilter = THREE.LinearFilter;
                      nTex.anisotropy = 16;
                      mat.normalMap = nTex;
                      mat.normalScale = new THREE.Vector2(0.8, 0.8);
                    }

                    if (texSet.roughnessMap) {
                      const rTex = textureLoader.load(texSet.roughnessMap);
                      rTex.flipY = texFlipY;
                      rTex.minFilter = THREE.LinearMipmapLinearFilter;
                      rTex.magFilter = THREE.LinearFilter;
                      rTex.anisotropy = 16;
                      mat.roughnessMap = rTex;
                    }

                    mat.metalness = 0.0;
                    mat.roughness = 0.7;
                  }
                }
              });
            } else {
              if (mesh.material instanceof THREE.MeshStandardMaterial) {
                const texSet = findTextureSet(mesh.material.name);
                if (texSet) {
                  const lower = mesh.material.name.toLowerCase();
                  const isBody = lower.includes('body');
                  const texFlipY = isBody ? true : false;

                  if (texSet.map) {
                    const loader = texSet.map.toLowerCase().endsWith('.tga') ? tgaLoader : textureLoader;
                    const tex = loader.load(texSet.map);
                    tex.colorSpace = THREE.SRGBColorSpace;
                    tex.flipY = texFlipY;
                    tex.minFilter = THREE.LinearMipmapLinearFilter;
                    tex.magFilter = THREE.LinearFilter;
                    tex.anisotropy = 16;
                    mesh.material.map = tex;
                    mesh.material.color.set(0xffffff);
                  }

                  if (texSet.normalMap) {
                    const nTex = textureLoader.load(texSet.normalMap);
                    nTex.flipY = texFlipY;
                    nTex.minFilter = THREE.LinearMipmapLinearFilter;
                    nTex.magFilter = THREE.LinearFilter;
                    nTex.anisotropy = 16;
                    mesh.material.normalMap = nTex;
                    mesh.material.normalScale = new THREE.Vector2(0.8, 0.8);
                  }

                  if (texSet.roughnessMap) {
                    const rTex = textureLoader.load(texSet.roughnessMap);
                    rTex.flipY = texFlipY;
                    rTex.minFilter = THREE.LinearMipmapLinearFilter;
                    rTex.magFilter = THREE.LinearFilter;
                    rTex.anisotropy = 16;
                    mesh.material.roughnessMap = rTex;
                  }

                  mesh.material.metalness = 0.0;
                  mesh.material.roughness = 0.7;
                }
              }
            }
          }
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });
    }

    // Setup animation mixer if model has animations
    if (gltf && gltf.animations && gltf.animations.length > 0) {
      const mixer = new THREE.AnimationMixer(model);
      mixerRef.current = mixer;
      const action = mixer.clipAction(gltf.animations[0]);
      action.loop = THREE.LoopRepeat;
      action.play();
    } else {
      mixerRef.current = null;
    }
  }, [obj, gltf]);

  // Setup animation mixer whenever GLTF changes
  useEffect(() => {
    if (!gltf || !gltf.animations || gltf.animations.length === 0) {
      mixerRef.current = null;
      return;
    }

    const mixer = new THREE.AnimationMixer(gltf.scene);
    mixerRef.current = mixer;
    const action = mixer.clipAction(gltf.animations[0]);
    action.play();

    return () => {
      action.stop();
      mixer.stopAllAction();
    };
  }, [gltf]);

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
      {gltf ? <primitive object={gltf.scene} /> : <primitive object={obj} /> }
    </group>
  );
};
