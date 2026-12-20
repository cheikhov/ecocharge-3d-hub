import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls, PerformanceMonitor, useProgress } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import gsap from 'gsap';
import { CameraPresetId } from '../../i18n/translations';
import { useStationStore } from '../../store/useStationStore';
import { createOvercastUrbanHdriTexture } from '../../utils/textures';
import { EcoChargeStation } from './EcoChargeStation';
import { preloadAllRocketboxAvatars } from './RocketboxCommuter';
import { computeSkyPalette, UrbanEnvironment } from './UrbanEnvironment';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [0.35, 2.22, 11.45], target: [0.05, 0.92, -0.25] },
  dimensions: { pos: [0.05, 2.35, 12.65], target: [0.05, 0.82, 0] },
  solar: { pos: [2.8, 3.85, 5.6], target: [0, 2.35, -0.05] },
  kiosk: { pos: [0.08, 0.96, 3.05], target: [0, 0.62, -0.10] },
  kioskClose: { pos: [0.22, 1.45, 7.85], target: [0.15, 0.62, -0.05] },
  bike: { pos: [-1.15, 1.28, 4.45], target: [-2.42, 0.08, 0.22] },
  bikeClose: { pos: [-1.32, 0.68, 2.85], target: [-2.42, -0.10, 0.08] },
  scooter: { pos: [1.45, 1.25, 4.45], target: [2.38, 0.12, 0.22] },
  scooterClose: { pos: [1.58, 0.62, 2.95], target: [2.38, -0.12, 0.12] },
  phone: { pos: [1.18, 0.85, 3.35], target: [0.48, 0.28, 0.52] },
  laptop: { pos: [-1.62, 0.92, 3.55], target: [-0.88, 0.22, 0.72] },
  powerbank: { pos: [3.85, 0.98, 3.55], target: [3.68, 0.26, -0.12] },
  powerbankInspect: { pos: [3.85, 0.28, 2.68], target: [3.68, -0.08, 0.52] },
  electronics: { pos: [1.35, 0.95, 3.05], target: [0, 0.48, -0.22] },
  circuitClose: { pos: [0.55, 1.05, 4.35], target: [0.0, 0.56, -0.22] },
};

const CameraRig: React.FC = () => {
  const { activePreset, setTourActive } = useStationStore();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const preset = CAMERA_PRESETS[activePreset];
    const cam = controls.object;

    tweenRef.current?.kill();

    const startPos = cam.position.clone();
    const endPos = new THREE.Vector3(...preset.pos);
    const startTarget = controls.target.clone();
    const endTarget = new THREE.Vector3(...preset.target);
    const dist = startPos.distanceTo(endPos);
    const arcLift = Math.min(0.18, dist * 0.03);
    const proxy = { t: 0 };

    tweenRef.current = gsap.to(proxy, {
      t: 1,
      duration: 1.25,
      ease: 'power2.inOut',
      onUpdate: () => {
        cam.position.lerpVectors(startPos, endPos, proxy.t);
        cam.position.y += Math.sin(proxy.t * Math.PI) * arcLift;
        controls.target.lerpVectors(startTarget, endTarget, proxy.t);
        controls.update();
      },
    });
  }, [activePreset]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={1.5}
      maxDistance={13.0}
      maxPolarAngle={Math.PI / 2 - 0.03}
      target={[0.05, 0.92, -0.25]}
      onStart={() => {
        tweenRef.current?.kill();
        setTourActive(false);
      }}
    />
  );
};

export const SceneCanvas: React.FC = () => {
  const { sunIntensity, powerOutage, setSelectedHotspot, qualityMode, setQualityMode, replayAllArrivals, lang } =
    useStationStore();
  const sunRatio = sunIntensity / 100;
  const isEco = qualityMode === 'eco';

  // Wait for ALL real GLB models + all 4 Rocketbox avatars before lifting the loading curtain (zero old-model flashes!)
  const { active: gltfActive, progress: gltfProgress } = useProgress();
  const [avatarsReady, setAvatarsReady] = useState(false);
  const [curtainDismissed, setCurtainDismissed] = useState(false);

  useEffect(() => {
    let alive = true;
    preloadAllRocketboxAvatars().then(() => {
      if (alive) setAvatarsReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (curtainDismissed) return;
    if (avatarsReady && !gltfActive && gltfProgress >= 100) {
      const id = window.setTimeout(() => {
        setCurtainDismissed(true);
        replayAllArrivals();
      }, 180);
      return () => window.clearTimeout(id);
    }
    // Safety fallback so curtain never sticks on slow/offline assets
    const safety = window.setTimeout(() => {
      setCurtainDismissed(true);
      replayAllArrivals();
    }, 5500);
    return () => window.clearTimeout(safety);
  }, [avatarsReady, gltfActive, gltfProgress, curtainDismissed, replayAllArrivals]);

  const overcastEnvTex = useMemo(() => createOvercastUrbanHdriTexture(), []);
  const skyPalette = useMemo(
    () => computeSkyPalette(sunRatio, powerOutage),
    [sunRatio, powerOutage]
  );

  // Balanced sunlit Algerian Mediterranean lighting (crisp readable shadows & textures, zero blown-out white glare!)
  const dirIntensity = powerOutage ? 0.22 : 0.34 + sunRatio * 1.65;
  const ambientIntensity = powerOutage ? 0.12 : 0.14 + sunRatio * 0.12;
  const hemiIntensity = powerOutage ? 0.18 : 0.30 + sunRatio * 0.34;
  const sunColor = sunRatio < 0.25 ? '#93c5fd' : sunRatio < 0.58 ? '#ffd086' : '#ffefd2';
  const sunPos: [number, number, number] = [
    -2.5 + sunRatio * 10.5,
    4.8 + sunRatio * 6.5,
    8.2,
  ];

  const dpr: number | [number, number] = isEco ? 1 : qualityMode === 'balanced' ? [1, 1.25] : [1, 1.5];
  const shadowSize = isEco ? 512 : 2048;

  return (
    <div className="absolute inset-0 w-full h-full">
      <Canvas
        shadows={isEco ? false : 'soft'}
        dpr={dpr}
        camera={{ position: [0.35, 2.22, 11.45], fov: 40, near: 0.1, far: 95 }}
        gl={{
          antialias: !isEco,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.94,
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 0.94;
        }}
        onPointerMissed={() => setSelectedHotspot(null)}
      >
        <PerformanceMonitor onDecline={() => setQualityMode('eco')} />
        <color attach="background" args={[skyPalette.horizonHex]} />
        <fog attach="fog" args={[skyPalette.horizonHex, 25, 64]} />

        <ambientLight
          intensity={ambientIntensity}
          color={sunRatio < 0.25 || powerOutage ? '#94a3b8' : '#fff6e8'}
        />
        <hemisphereLight
          args={[
            sunRatio < 0.25 || powerOutage ? '#2c3d55' : '#cce7ff',
            sunRatio < 0.25 || powerOutage ? '#0f172a' : '#d2b28d',
            hemiIntensity,
          ]}
        />

        {/* Crisp Warm Algerian Directional Sunlight with Wide Courtyard Shadow Frustum */}
        <directionalLight
          position={sunPos}
          intensity={dirIntensity}
          color={sunColor}
          castShadow={!isEco}
          shadow-mapSize-width={shadowSize}
          shadow-mapSize-height={shadowSize}
          shadow-camera-near={1}
          shadow-camera-far={38}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={11}
          shadow-camera-bottom={-6}
          shadow-bias={-0.0003}
          shadow-normalBias={0.024}
        />

        {/* Lightweight 256px Sunlit Algerian Mediterranean HDRI Environment Map (baked once at startup, frames={1}) */}
        <Environment resolution={256} frames={1}>
          <mesh scale={[-1, 1, 1]}>
            <sphereGeometry args={[24, 32, 20]} />
            <meshBasicMaterial map={overcastEnvTex} side={THREE.BackSide} toneMapped={false} />
          </mesh>
          <Lightformer
            form="rect"
            intensity={2.6}
            position={[7, 11, 6]}
            rotation={[Math.PI / 3, -Math.PI / 6, 0]}
            scale={[10, 10, 1]}
            color="#fff4d6"
          />
          <Lightformer
            form="rect"
            intensity={1.55}
            position={[-9, 7, 5]}
            rotation={[0, Math.PI / 3, 0]}
            scale={[12, 6, 1]}
            color="#b9dcff"
          />
          <Lightformer
            form="rect"
            intensity={1.15}
            position={[0, -3, 2]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[18, 14, 1]}
            color="#e2c9a6"
          />
        </Environment>

        <UrbanEnvironment />

        {/* Baked 1-frame ground ContactShadows pass under the hub (zero per-frame render cost) */}
        <ContactShadows
          frames={1}
          resolution={256}
          position={[0, -1.201, 0]}
          opacity={0.48}
          scale={16}
          blur={2.15}
          far={3.8}
          color="#0f172a"
        />

        <EcoChargeStation />
        <CameraRig />

        {/* Lightweight selective Bloom (luminanceThreshold: 1.1) so only LEDs and screen glow */}
        {!isEco && (
          <EffectComposer multisampling={0}>
            <Bloom
              mipmapBlur
              luminanceThreshold={1.1}
              luminanceSmoothing={0.16}
              intensity={0.42}
              levels={4}
            />
          </EffectComposer>
        )}
      </Canvas>

      {/* Clean Initial GLB Preload Curtain — guarantees ONLY final high-detail GLB models & avatars appear */}
      {!curtainDismissed && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#091118]/92 backdrop-blur-md transition-opacity duration-500">
          <div className="flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-white/5 border border-emerald-400/25 shadow-2xl">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-sm font-semibold tracking-wide text-white">ECOCHARGE 3D</span>
          </div>
          <p className="mt-3 text-xs text-slate-300">
            {lang === 'fr' ? 'Chargement des modèles 3D haute précision…' : 'Loading high-detail 3D models…'}
          </p>
          <div className="mt-3 w-48 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-200"
              style={{ width: `${Math.max(18, Math.min(100, Math.round(gltfProgress)))}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
