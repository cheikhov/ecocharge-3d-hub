import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  Avatar,
  AvatarAnimator,
  ClipSet,
  clipSkeletonFor,
  loadAvatar,
  loadClipSet,
} from 'rocketbox-threejs';

export type RocketboxAvatarId =
  | 'Male_Adult_04'
  | 'Male_Adult_08'
  | 'Female_Adult_06'
  | 'Female_Adult_14';

export type RocketboxClipName =
  | 'idle'
  | 'idle_breathe'
  | 'idle_look_around'
  | 'listen'
  | 'sit_chair_idle'
  | 'sit_table_idle'
  | 'walk'
  | 'stroll'
  | 'walk_stop'
  | 'work_table'
  | 'phone_text'
  | 'knock_door';

const avatarPromiseCache = new Map<string, Promise<Avatar>>();
const clipSetPromiseCache = new Map<'male' | 'female', Promise<ClipSet>>();
let preloadPromise: Promise<void> | null = null;

function getCachedAvatar(id: RocketboxAvatarId): Promise<Avatar> {
  const url = `/models/avatars/${id}.low.glb`;
  let p = avatarPromiseCache.get(url);
  if (!p) {
    p = loadAvatar(url, { castShadow: true, receiveShadow: true });
    avatarPromiseCache.set(url, p);
  }
  return p;
}

function getCachedClipSet(skeleton: 'male' | 'female'): Promise<ClipSet> {
  let p = clipSetPromiseCache.get(skeleton);
  if (!p) {
    p = loadClipSet(`/models/avatars/rocketbox-anims-${skeleton}.glb`);
    clipSetPromiseCache.set(skeleton, p);
  }
  return p;
}

/** Eagerly preloads all 4 Rocketbox avatars & animation sets so old placeholders NEVER flash! */
export function preloadAllRocketboxAvatars(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = Promise.all([
      getCachedAvatar('Male_Adult_04'),
      getCachedAvatar('Male_Adult_08'),
      getCachedAvatar('Female_Adult_06'),
      getCachedAvatar('Female_Adult_14'),
      getCachedClipSet('male'),
      getCachedClipSet('female'),
    ])
      .then(() => undefined)
      .catch(() => undefined);
  }
  return preloadPromise;
}

if (typeof window !== 'undefined') {
  preloadAllRocketboxAvatars();
}

export interface RocketboxCommuterProps {
  avatarId: RocketboxAvatarId;
  clipName: RocketboxClipName;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  timeOffset?: number;
  prop?: 'phone' | 'laptop' | 'none';
  chargingActive?: boolean;
  fallback?: React.ReactNode;
  /** Optional 60fps imperative driver for choreographed walking/reaching/clip crossfading */
  onFrameUpdate?: (
    group: THREE.Group,
    switchClip: (nextClip: RocketboxClipName) => void,
    delta: number,
    elapsedTime: number
  ) => void;
}

const CommuterProp: React.FC<{ prop: 'phone' | 'laptop'; chargingActive: boolean }> = ({
  prop,
  chargingActive,
}) => {
  if (prop === 'laptop') {
    return (
      <group position={[0, 0, 0.42]}>
        {/* Matching Oak & Black Steel Side Laptop Desk Stand */}
        <mesh position={[0, 0.34, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.026, 0.66, 14]} />
          <meshStandardMaterial color="#1f252e" metalness={0.82} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.012, 0]} receiveShadow>
          <boxGeometry args={[0.28, 0.02, 0.24]} />
          <meshStandardMaterial color="#1c222b" metalness={0.82} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.68, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.026, 0.28]} />
          <meshStandardMaterial color="#c28e5c" roughness={0.58} metalness={0.05} />
        </mesh>

        {/* Sleek Aluminum Laptop resting cleanly on Oak Desk */}
        <group position={[0, 0.702, 0.01]} rotation={[0, Math.PI, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.31, 0.014, 0.21]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.26} />
          </mesh>
          <mesh position={[0, 0.008, -0.01]}>
            <boxGeometry args={[0.26, 0.003, 0.11]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} />
          </mesh>
          <group position={[0, 0.01, -0.1]} rotation={[-0.24, 0, 0]}>
            <mesh position={[0, 0.1, 0]} castShadow>
              <boxGeometry args={[0.31, 0.2, 0.008]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.84} roughness={0.24} />
            </mesh>
            <mesh position={[0, 0.1, 0.005]}>
              <planeGeometry args={[0.285, 0.175]} />
              <meshStandardMaterial
                color="#0ea5e9"
                emissive={chargingActive ? '#38bdf8' : '#1e293b'}
                emissiveIntensity={chargingActive ? 1.15 : 0.35}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>
      </group>
    );
  }

  return (
    <group position={[0.16, 1.08, 0.26]} rotation={[-0.45, -0.2, 0.1]}>
      <mesh castShadow>
        <boxGeometry args={[0.072, 0.145, 0.009]} />
        <meshStandardMaterial color="#111827" metalness={0.7} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0, 0.005]}>
        <planeGeometry args={[0.064, 0.132]} />
        <meshStandardMaterial
          color="#10b981"
          emissive={chargingActive ? '#22c55e' : '#38bdf8'}
          emissiveIntensity={1.4}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

export const RocketboxCommuter: React.FC<RocketboxCommuterProps> = ({
  avatarId,
  clipName,
  position,
  rotationY = 0,
  scale = 1,
  timeOffset = 0,
  prop = 'none',
  chargingActive = true,
  fallback = null,
  onFrameUpdate,
}) => {
  const [instance, setInstance] = useState<Avatar | null>(null);
  const groupRef = useRef<THREE.Group>(null);
  const animatorRef = useRef<AvatarAnimator | null>(null);
  const clipSetRef = useRef<ClipSet | null>(null);
  const avatarObjRef = useRef<Avatar | null>(null);
  const currentClipRef = useRef<RocketboxClipName>(clipName);
  const initializedRef = useRef(false);

  const switchClip = useCallback((nextClip: RocketboxClipName) => {
    if (currentClipRef.current === nextClip) return;
    const animator = animatorRef.current;
    const clipSet = clipSetRef.current;
    const avatar = avatarObjRef.current;
    if (!animator || !clipSet || !avatar) return;
    const clip =
      clipSet.clipFor(nextClip, avatar) ??
      clipSet.clipFor('idle_breathe', avatar) ??
      clipSet.clipFor('idle', avatar);
    if (clip) {
      animator.play(clip, { loop: true, fade: 0.22 });
      currentClipRef.current = nextClip;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    let localClone: Avatar | null = null;

    (async () => {
      try {
        const template = await getCachedAvatar(avatarId);
        if (!alive) return;

        localClone = template.clone();
        localClone.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (!m) continue;
            const std = m as THREE.MeshStandardMaterial;
            if ('roughness' in std) {
              std.roughness = Math.max(std.roughness ?? 0.65, 0.52);
              std.metalness = Math.min(std.metalness ?? 0.05, 0.12);
              std.envMapIntensity = 0.68;
              std.needsUpdate = true;
            }
          }
        });

        const detected = clipSkeletonFor(localClone) ?? (avatarId.startsWith('Female') ? 'female' : 'male');
        const clipSet = await getCachedClipSet(detected);
        if (!alive) {
          localClone.dispose();
          return;
        }

        const animator = new AvatarAnimator(localClone, { inPlace: true, fade: 0.22 });
        const initialClip =
          clipSet.clipFor(clipName, localClone) ??
          clipSet.clipFor('idle_breathe', localClone) ??
          clipSet.clipFor('idle', localClone);
        if (initialClip) {
          const action = animator.play(initialClip, { loop: true, fade: 0 });
          if (action && timeOffset > 0) {
            action.time = timeOffset % Math.max(initialClip.duration, 0.1);
          }
          animator.update(0.016);
        }

        animatorRef.current = animator;
        clipSetRef.current = clipSet;
        avatarObjRef.current = localClone;
        currentClipRef.current = clipName;
        initializedRef.current = true;
        setInstance(localClone);
      } catch (err) {
        console.warn(`Rocketbox avatar load failed (${avatarId}), using fallback:`, err);
      }
    })();

    return () => {
      alive = false;
      animatorRef.current?.dispose();
      animatorRef.current = null;
      clipSetRef.current = null;
      avatarObjRef.current = null;
      initializedRef.current = false;
      localClone?.dispose();
      setInstance(null);
    };
  }, [avatarId, timeOffset]);

  // Smoothly crossfade when clipName prop changes externally
  useEffect(() => {
    switchClip(clipName);
  }, [clipName, switchClip]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (onFrameUpdate && groupRef.current) {
      onFrameUpdate(groupRef.current, switchClip, dt, state.clock.elapsedTime);
    }
    if (animatorRef.current && initializedRef.current) {
      animatorRef.current.update(dt);
    }
  });

  const innerPos = useMemo<[number, number, number]>(
    () => (clipName === 'sit_chair_idle' ? [0, 0.01, -0.09] : [0, 0, 0]),
    [clipName]
  );

  if (!instance) {
    return <>{fallback}</>;
  }

  return (
    <group ref={groupRef} position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <group position={innerPos}>
        <primitive object={instance.scene} />
      </group>
      {prop !== 'none' && <CommuterProp prop={prop} chargingActive={chargingActive} />}
    </group>
  );
};
