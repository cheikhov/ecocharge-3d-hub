import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  solar: { pos: [3.1, 3.85, 5.4], target: [0.0, 2.15, -0.15] },
  kiosk: { pos: [0.08, 0.92, 2.85], target: [0.0, 0.52, -0.18] },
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
  ecomedia: { pos: [4.22, 0.72, 3.72], target: [4.82, 0.28, 0.52] },
};

interface CameraKeyframe {
  pos: [number, number, number];
  target: [number, number, number];
  duration: number;
}

/**
 * Multi-shot cinematic camera director sequences for Story-Driven Pitch Mode!
 * Each chapter smoothly sweeps, dives, pushes in, and orbits around the live 3D action.
 */
const CINEMATIC_CHAPTER_TRACKS: CameraKeyframe[][] = [
  // Ch 0: Overview — Grand sweeping crane across the sunlit Algerian courtyard
  [
    { pos: [-4.6, 3.5, 12.1], target: [-0.2, 0.95, -0.25], duration: 1.8 },
    { pos: [0.35, 2.25, 11.15], target: [0.05, 0.92, -0.25], duration: 6.5 },
    { pos: [4.2, 2.55, 10.7], target: [0.25, 0.85, -0.20], duration: 7.5 },
  ],
  // Ch 1: Solar & X-Ray — Soar over 6 solar panels, then dive cleanly into the glowing 5-stage core
  [
    { pos: [3.6, 4.15, 5.2], target: [0.0, 2.25, -0.15], duration: 2.0 },
    { pos: [1.05, 1.05, 3.85], target: [0.0, 0.54, -0.22], duration: 5.5 },
    { pos: [-1.05, 0.95, 3.95], target: [0.0, 0.56, -0.22], duration: 7.5 },
  ],
  // Ch 2: Central Kiosk & Card/NFC Terminal — Dramatic push-in to glowing OLED & TPE reader
  [
    { pos: [1.65, 1.38, 5.1], target: [0.0, 0.72, -0.10], duration: 1.8 },
    { pos: [0.12, 0.88, 2.52], target: [0.04, 0.42, -0.12], duration: 5.8 },
    { pos: [-0.62, 0.72, 2.75], target: [-0.02, 0.35, -0.12], duration: 7.0 },
  ],
  // Ch 3: E-Bike Bay — Low-angle ramp tracking -> wheel lock close-up -> rider charging
  [
    { pos: [-4.3, 1.15, 5.35], target: [-2.42, 0.05, 0.85], duration: 1.8 },
    { pos: [-1.35, 1.12, 3.85], target: [-2.42, 0.12, 0.25], duration: 6.0 },
    { pos: [-0.88, 1.25, 4.25], target: [-2.18, 0.22, 0.28], duration: 8.0 },
  ],
  // Ch 4: E-Scooter Bay — Low-angle right ramp tracking -> stem clamp -> charging
  [
    { pos: [4.3, 1.15, 5.35], target: [2.38, 0.05, 0.85], duration: 1.8 },
    { pos: [1.35, 1.12, 3.85], target: [2.38, 0.14, 0.25], duration: 6.0 },
    { pos: [0.92, 1.24, 4.25], target: [2.15, 0.22, 0.28], duration: 8.0 },
  ],
  // Ch 5: Laptop Workspace 220V — Intimate glide past shaded oak desk & personal charger
  [
    { pos: [-2.25, 1.18, 4.35], target: [-0.85, 0.25, 0.65], duration: 1.8 },
    { pos: [-0.68, 0.88, 3.15], target: [-0.72, 0.22, 0.52], duration: 6.2 },
    { pos: [-1.72, 1.02, 3.55], target: [-0.95, 0.24, 0.75], duration: 7.5 },
  ],
  // Ch 6: Phone USB & Smart Power Bank Locker — Sweep from Kiosk USB across to the glass locker!
  [
    { pos: [1.35, 0.96, 3.55], target: [0.55, 0.28, 0.45], duration: 1.8 },
    { pos: [3.85, 1.12, 3.75], target: [3.68, 0.28, -0.05], duration: 6.5 },
    { pos: [3.15, 0.96, 3.25], target: [3.62, 0.30, 0.20], duration: 8.5 },
  ],
  // Ch 7: EcoMedia™ 75" Smart DOOH Totem — Dramatic architectural push-in & glide around the right solar ad wing!
  [
    { pos: [5.45, 1.15, 4.85], target: [4.75, 0.36, 0.52], duration: 1.8 },
    { pos: [4.22, 0.68, 3.35], target: [4.82, 0.28, 0.54], duration: 7.5 },
    { pos: [3.45, 0.95, 4.15], target: [4.62, 0.34, 0.48], duration: 8.5 },
  ],
  // Ch 8: Business Model & Grand Finale — Panoramic crane pull-back over the entire thriving Algerian square!
  [
    { pos: [1.15, 1.55, 6.8], target: [0.25, 0.78, -0.10], duration: 1.8 },
    { pos: [-1.45, 3.15, 12.1], target: [0.15, 0.92, -0.20], duration: 11.5 },
  ],
];

const CameraRig: React.FC = () => {
  const {
    activePreset,
    presetTick,
    setTourActive,
    pitchMode,
    cinematicMode,
    cinematicShot,
    setActivePreset,
    setViewMode,
    setShowDimensions,
    setActiveScenario,
    setCinematicShot,
    setQualityMode,
    setActiveAdId,
    setLang,
    triggerBikeAnim,
    triggerScooterAnim,
    triggerLaptopAnim,
    triggerPowerBankAnim,
    replayAllArrivals,
    adCampaigns,
  } = useStationStore();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const tweenRef = useRef<gsap.core.Animation | null>(null);
  const isDirected = pitchMode || cinematicMode;

  // Optional deterministic capture hook used strictly by offline frame-by-frame video export.
  // Zero effect on normal interactive browsing.
  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    win.__ECO_CAPTURE_API__ = {
      setCamera: (
        pos: [number, number, number],
        target: [number, number, number],
        fov?: number
      ) => {
        tweenRef.current?.kill();
        const controls = controlsRef.current;
        if (!controls) return;
        const cam = controls.object as THREE.PerspectiveCamera;
        cam.position.set(pos[0], pos[1], pos[2]);
        controls.target.set(target[0], target[1], target[2]);
        if (typeof fov === 'number' && cam.fov !== fov) {
          cam.fov = fov;
          cam.updateProjectionMatrix();
        }
        controls.update();
      },
      setQuality: (mode: 'eco' | 'balanced' | 'high') => setQualityMode(mode),
      setViewMode: (mode: 'normal' | 'exploded' | 'xray') => setViewMode(mode),
      setLang: (l: 'fr' | 'en') => setLang(l),
      setActiveScenario: (s: 'none' | 'all' | 'bike' | 'scooter' | 'phone' | 'laptop') =>
        setActiveScenario(s),
      setShowDimensions: (v: boolean) => setShowDimensions(v),
      setCinematicShot: (i: number) => setCinematicShot(i),
      setActivePreset: (p: CameraPresetId) => setActivePreset(p),
      setAdIndex: (idx: number) => {
        const camp = adCampaigns[idx % Math.max(1, adCampaigns.length)];
        if (camp) setActiveAdId(camp.id);
      },
      triggerBikeArrive: () => triggerBikeAnim('arrive'),
      triggerBikeLeave: () => triggerBikeAnim('leave'),
      triggerScooterArrive: () => triggerScooterAnim('arrive'),
      triggerScooterLeave: () => triggerScooterAnim('leave'),
      triggerLaptopArrive: () => triggerLaptopAnim('arrive'),
      triggerPowerBank: () => triggerPowerBankAnim(),
      replayAll: () => replayAllArrivals(),
    };
    return () => {
      delete win.__ECO_CAPTURE_API__;
    };
  }, [
    adCampaigns,
    replayAllArrivals,
    setActiveAdId,
    setActivePreset,
    setActiveScenario,
    setCinematicShot,
    setLang,
    setQualityMode,
    setShowDimensions,
    setViewMode,
    triggerBikeAnim,
    triggerLaptopAnim,
    triggerPowerBankAnim,
    triggerScooterAnim,
  ]);

  // Pure GSAP camera + OrbitControls.target smooth transition between preset viewpoints (zero raw useFrame camera motion)
  useEffect(() => {
    if (isDirected || (window as unknown as Record<string, unknown>).__ECO_CAPTURE_MODE__) return;
    const controls = controlsRef.current;
    if (!controls) return;
    const preset = CAMERA_PRESETS[activePreset];
    const cam = controls.object;

    tweenRef.current?.kill();

    const tl = gsap.timeline({
      onUpdate: () => {
        controls.update();
      },
    });

    tl.to(
      cam.position,
      {
        x: preset.pos[0],
        y: preset.pos[1],
        z: preset.pos[2],
        duration: 1.25,
        ease: 'power3.inOut',
      },
      0
    ).to(
      controls.target,
      {
        x: preset.target[0],
        y: preset.target[1],
        z: preset.target[2],
        duration: 1.25,
        ease: 'power3.inOut',
      },
      0
    );

    tweenRef.current = tl;
    return () => {
      tl.kill();
    };
  }, [activePreset, presetTick, isDirected]);

  // Multi-shot story-driven cinematic camera director during Pitch Mode & Cinematic MP4 Mode!
  useEffect(() => {
    if (!isDirected || (window as unknown as Record<string, unknown>).__ECO_CAPTURE_MODE__) return;
    const controls = controlsRef.current;
    if (!controls) return;
    const track = CINEMATIC_CHAPTER_TRACKS[cinematicShot] ?? CINEMATIC_CHAPTER_TRACKS[0];
    const cam = controls.object;

    tweenRef.current?.kill();

    const stateProxy = {
      px: cam.position.x,
      py: cam.position.y,
      pz: cam.position.z,
      tx: controls.target.x,
      ty: controls.target.y,
      tz: controls.target.z,
    };

    const tl = gsap.timeline({
      onUpdate: () => {
        cam.position.set(stateProxy.px, stateProxy.py, stateProxy.pz);
        controls.target.set(stateProxy.tx, stateProxy.ty, stateProxy.tz);
        controls.update();
      },
    });

    track.forEach((kf, idx) => {
      tl.to(stateProxy, {
        px: kf.pos[0],
        py: kf.pos[1],
        pz: kf.pos[2],
        tx: kf.target[0],
        ty: kf.target[1],
        tz: kf.target[2],
        duration: kf.duration,
        ease: idx === 0 ? 'power2.inOut' : 'sine.inOut',
      });
    });

    tweenRef.current = tl;
    return () => {
      tl.kill();
    };
  }, [isDirected, cinematicShot]);

  return (
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.07}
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
  useEffect(() => {
    return () => {
      overcastEnvTex.dispose();
    };
  }, [overcastEnvTex]);

  const skyPalette = useMemo(
    () => computeSkyPalette(sunRatio, powerOutage),
    [sunRatio, powerOutage]
  );

  // Balanced sunlit Algerian Mediterranean lighting (crisp readable shadows & textures, zero blown-out white glare!)
  const dirIntensity = powerOutage ? 0.22 : 0.34 + sunRatio * 1.65;
  const ambientIntensity = powerOutage ? 0.12 : 0.14 + sunRatio * 0.12;
  const hemiIntensity = powerOutage ? 0.18 : 0.30 + sunRatio * 0.34;
  const sunColor = sunRatio < 0.25 ? '#93c5fd' : sunRatio < 0.58 ? '#ffd086' : '#ffefd2';
  const sunPos = useMemo<[number, number, number]>(
    () => [-2.5 + sunRatio * 10.5, 4.8 + sunRatio * 6.5, 8.2],
    [sunRatio]
  );

  const dpr: number | [number, number] = isEco ? 1 : qualityMode === 'balanced' ? [1, 1.25] : [1, 1.5];
  const shadowSize = isEco ? 512 : qualityMode === 'balanced' ? 1024 : 2048;

  const cameraConfig = useMemo(
    () => ({ position: [0.35, 2.22, 11.45] as [number, number, number], fov: 40, near: 0.1, far: 95 }),
    []
  );
  // preserveDrawingBuffer is intentionally kept true for crisp MP4/frame capture in CinematicModeOverlay.
  // antialias is disabled because EffectComposer (multisampling={0}) handles !isEco offscreen and eco disables MSAA.
  const glConfig = useMemo(
    () => ({
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance' as const,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 0.96,
    }),
    []
  );
  const handleCreated = useCallback(({ gl }: { gl: THREE.WebGLRenderer }) => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 0.96;
  }, []);
  const handlePointerMissed = useCallback(() => setSelectedHotspot(null), [setSelectedHotspot]);
  const handlePerfDecline = useCallback(() => {
    if ((window as unknown as Record<string, unknown>).__ECO_CAPTURE_MODE__) return;
    if (qualityMode !== 'eco') setQualityMode('eco');
  }, [qualityMode, setQualityMode]);

  return (
    <div className="absolute inset-0 w-full h-full">
      <Canvas
        shadows={isEco ? false : 'soft'}
        dpr={dpr}
        camera={cameraConfig}
        gl={glConfig}
        onCreated={handleCreated}
        onPointerMissed={handlePointerMissed}
      >
        <PerformanceMonitor onDecline={handlePerfDecline} />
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
            <sphereGeometry args={[24, 24, 16]} />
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
              levels={qualityMode === 'high' ? 4 : 3}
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
