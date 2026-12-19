import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import gsap from 'gsap';
import { CameraPresetId } from '../../i18n/translations';
import { useStationStore } from '../../store/useStationStore';
import { createOvercastUrbanHdriTexture } from '../../utils/textures';
import { EcoChargeStation } from './EcoChargeStation';
import { computeSkyPalette, UrbanEnvironment } from './UrbanEnvironment';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [0.55, 1.55, 8.65], target: [0.45, 0.65, 0] },
  dimensions: { pos: [0.05, 2.05, 11.4], target: [0.05, 0.72, 0] },
  solar: { pos: [2.2, 3.6, 5.1], target: [0, 2.35, -0.05] },
  kiosk: { pos: [0.05, 0.95, 3.25], target: [0, 0.72, 0.2] },
  kioskClose: { pos: [0.22, 1.4, 7.65], target: [0.18, 0.62, 0.1] },
  bike: { pos: [-1.75, 1.12, 4.15], target: [-1.62, 0.15, 0.25] },
  bikeClose: { pos: [-1.52, 0.55, 2.78], target: [-1.46, -0.18, 0.16] },
  scooter: { pos: [1.7, 1.12, 4.15], target: [1.55, 0.15, 0.25] },
  scooterClose: { pos: [1.48, 0.52, 2.75], target: [1.4, -0.16, 0.18] },
  phone: { pos: [0.85, 0.75, 3.05], target: [0.36, 0.35, 0.62] },
  laptop: { pos: [-1.15, 0.85, 3.2], target: [-0.46, 0.25, 0.68] },
  powerbank: { pos: [3.0, 0.95, 3.4], target: [2.68, 0.25, 0.0] },
  powerbankInspect: { pos: [2.88, 0.22, 2.58], target: [2.68, -0.1, 0.64] },
  electronics: { pos: [1.35, 0.95, 3.1], target: [0, 0.48, -0.05] },
  circuitClose: { pos: [0.48, 0.95, 4.55], target: [0.0, 0.52, -0.05] },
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
      maxDistance={16.5}
      maxPolarAngle={Math.PI / 2 - 0.03}
      target={[0.45, 0.65, 0]}
      onStart={() => {
        tweenRef.current?.kill();
        setTourActive(false);
      }}
    />
  );
};

export const SceneCanvas: React.FC = () => {
  const { sunIntensity, powerOutage, setSelectedHotspot, qualityMode, setQualityMode } = useStationStore();
  const sunRatio = sunIntensity / 100;
  const isEco = qualityMode === 'eco';

  const overcastEnvTex = useMemo(() => createOvercastUrbanHdriTexture(), []);
  const skyPalette = useMemo(
    () => computeSkyPalette(sunRatio, powerOutage),
    [sunRatio, powerOutage]
  );

  // Single soft directional sunlight balanced with bright overcast architectural sky fill
  const dirIntensity = powerOutage ? 0.25 : 0.35 + sunRatio * 2.05;
  const ambientIntensity = powerOutage ? 0.16 : 0.26 + sunRatio * 0.26;
  const hemiIntensity = powerOutage ? 0.22 : 0.42 + sunRatio * 0.46;
  const sunColor = sunRatio < 0.25 ? '#93c5fd' : sunRatio < 0.55 ? '#fde68a' : '#fffcf2';
  const sunPos: [number, number, number] = [
    -3.2 + sunRatio * 7.8,
    4.4 + sunRatio * 4.8,
    6.2,
  ];

  const dpr: number | [number, number] = isEco ? 1 : qualityMode === 'balanced' ? [1, 1.25] : [1, 1.5];

  return (
    <div className="absolute inset-0 w-full h-full">
      <Canvas
        shadows={isEco ? false : 'soft'}
        dpr={dpr}
        camera={{ position: [0.55, 1.55, 8.65], fov: 40, near: 0.1, far: 90 }}
        gl={{
          antialias: !isEco,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
        onPointerMissed={() => setSelectedHotspot(null)}
      >
        <PerformanceMonitor onDecline={() => setQualityMode('eco')} />
        <color attach="background" args={[skyPalette.horizonHex]} />
        <fog attach="fog" args={[skyPalette.horizonHex, 21, 54]} />

        <ambientLight
          intensity={ambientIntensity}
          color={sunRatio < 0.25 || powerOutage ? '#94a3b8' : '#f1f5f9'}
        />
        <hemisphereLight
          args={[
            sunRatio < 0.25 || powerOutage ? '#334155' : '#f4f9ff',
            sunRatio < 0.25 || powerOutage ? '#0f172a' : '#9aa4b0',
            hemiIntensity,
          ]}
        />

        {/* Single Soft Directional Sunlight (1024x1024 PCFSoftShadowMap) */}
        <directionalLight
          position={sunPos}
          intensity={dirIntensity}
          color={sunColor}
          castShadow={!isEco}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={1}
          shadow-camera-far={26}
          shadow-camera-left={-8}
          shadow-camera-right={8}
          shadow-camera-top={6.5}
          shadow-camera-bottom={-4}
          shadow-bias={-0.00035}
          shadow-normalBias={0.02}
        />

        {/* Lightweight 256px Overcast Urban HDRI Environment Map (baked once at startup, frames={1}) */}
        <Environment resolution={256} frames={1}>
          <mesh scale={[-1, 1, 1]}>
            <sphereGeometry args={[24, 32, 20]} />
            <meshBasicMaterial map={overcastEnvTex} side={THREE.BackSide} toneMapped={false} />
          </mesh>
          <Lightformer
            form="rect"
            intensity={1.9}
            position={[0, 10, 2]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[16, 12, 1]}
            color="#ffffff"
          />
          <Lightformer
            form="rect"
            intensity={1.15}
            position={[-8, 5, 5]}
            rotation={[0, Math.PI / 3, 0]}
            scale={[8, 4, 1]}
            color="#eef6ff"
          />
          <Lightformer
            form="rect"
            intensity={1.1}
            position={[8, 6, 4]}
            rotation={[0, -Math.PI / 3, 0]}
            scale={[7, 4, 1]}
            color="#fffdf5"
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
    </div>
  );
};
