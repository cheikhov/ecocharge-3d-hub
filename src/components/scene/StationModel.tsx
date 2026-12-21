import React, { Component, Suspense, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { easing } from 'maath';
import { useStationStore } from '../../store/useStationStore';

export const STATION_MODEL_URL = '/models/station.glb';
export const DRACO_DECODER_PATH = '/draco/';

// Configure drei's shared DRACOLoader to decode 100% locally from /public/draco/ (zero CDN dependency!)
useGLTF.setDecoderPath(DRACO_DECODER_PATH);

export interface StationSubMeshHandle {
  root: THREE.Group;
  plinthGroup: THREE.Object3D | null;
  canopyGroup: THREE.Object3D | null;
  solarArray: THREE.Object3D | null;
  solarPanels: THREE.Mesh[];
  kioskFrontDoor: THREE.Object3D | null;
  kioskShellLeft: THREE.Object3D | null;
  kioskShellRight: THREE.Object3D | null;
  lockerGroup: THREE.Object3D | null;
  totemGroup: THREE.Object3D | null;
  ledMaterials: {
    emerald: THREE.MeshStandardMaterial[];
    cyan: THREE.MeshStandardMaterial[];
    warm: THREE.MeshStandardMaterial[];
  };
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class StationErrorBoundary extends Component<
  { fallback?: React.ReactNode; children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(err: unknown) {
    console.error('Failed to load /models/station.glb:', err);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

/** Minimal non-intrusive architectural wireframe fallback shown only while Draco station.glb streams */
export const StationLoadingFallback: React.FC = () => (
  <group position={[0, 1.75, 0]}>
    <mesh>
      <boxGeometry args={[9.2, 3.5, 3.4]} />
      <meshBasicMaterial color="#10b981" wireframe transparent opacity={0.18} />
    </mesh>
  </group>
);

const C_EMERALD = new THREE.Color('#22c55e');
const C_EMERALD_BASE = new THREE.Color('#10b981');
const C_ALARM = new THREE.Color('#ef4444');
const C_OUTAGE = new THREE.Color('#f59e0b');
const C_CYAN = new THREE.Color('#38bdf8');

interface StationModelInnerProps {
  onRigReady?: (rig: StationSubMeshHandle) => void;
}

const StationModelInner = React.forwardRef<StationSubMeshHandle | null, StationModelInnerProps>(
  ({ onRigReady }, ref) => {
    const { viewMode, explodeAmount, powerOutage, tamperAlarm, sunIntensity, solarWatts, bike, scooter } =
      useStationStore();
    const isXray = viewMode === 'xray';

    // Load single Draco-compressed production station GLB with local decoder path
    const gltf = useGLTF(STATION_MODEL_URL, DRACO_DECODER_PATH);

    const rig = useMemo(() => {
      const cloned = gltf.scene.clone(true);
      const solarPanels: THREE.Mesh[] = [];
      const emeraldLeds: THREE.MeshStandardMaterial[] = [];
      const cyanLeds: THREE.MeshStandardMaterial[] = [];
      const warmLeds: THREE.MeshStandardMaterial[] = [];
      const structuralMats: THREE.MeshStandardMaterial[] = [];
      const roofLiftTargets: Array<{ obj: THREE.Object3D; baseY: number }> = [];

      let plinthGroup: THREE.Object3D | null = null;
      let canopyGroup: THREE.Object3D | null = null;
      let solarArray: THREE.Object3D | null = null;
      let kioskFrontDoor: THREE.Object3D | null = null;
      let kioskShellLeft: THREE.Object3D | null = null;
      let kioskShellRight: THREE.Object3D | null = null;
      let lockerGroup: THREE.Object3D | null = null;
      let totemGroup: THREE.Object3D | null = null;

      cloned.traverse((obj) => {
        const nm = obj.name;
        if (nm === 'Station_Plinth') plinthGroup = obj;
        else if (nm === 'Station_Canopy') canopyGroup = obj;
        else if (nm === 'Station_SolarArray') solarArray = obj;
        else if (nm === 'Kiosk_FrontDoor_Group') kioskFrontDoor = obj;
        else if (nm === 'Kiosk_Shell_Left_Group') kioskShellLeft = obj;
        else if (nm === 'Kiosk_Shell_Right_Group') kioskShellRight = obj;
        else if (nm === 'Station_Locker') lockerGroup = obj;
        else if (nm === 'Station_Totem') totemGroup = obj;

        // Collect canopy roof pieces (excluding grounded columns) for smooth Exploded View lift
        if (
          nm.startsWith('Canopy_Roof') ||
          nm.startsWith('Canopy_Fascia') ||
          nm.startsWith('Canopy_Neon') ||
          nm.startsWith('Canopy_Downlight') ||
          nm.startsWith('Solar_Standoff')
        ) {
          roofLiftTargets.push({ obj, baseY: obj.position.y });
        }

        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;

        // Hide legacy blocky kiosk outlet/hood meshes replaced by CentralKiosk's
        // realistic recessed Type-F Schuko & USB-C PD modules (prevents z-fighting/poke-through)
        if (
          nm.startsWith('Kiosk_Schuko_') ||
          nm.startsWith('Kiosk_USB_') ||
          nm.startsWith('Kiosk_Outlet_')
        ) {
          mesh.visible = false;
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          return;
        }

        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if (nm.startsWith('Solar_Panel_Cell_')) {
          solarPanels.push(mesh);
        }

        const isPlinthMesh =
          nm.startsWith('Plinth_') || nm.startsWith('Planter_');

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const clonedMats = mats.map((m) => {
          if (!m) return m;
          const c = m.clone() as THREE.MeshStandardMaterial;
          if ('roughness' in c) {
            const isEmissive =
              c.emissive && (c.emissive.r > 0.05 || c.emissive.g > 0.05 || c.emissive.b > 0.05);
            if (isEmissive) {
              c.toneMapped = false;
              if (c.name.includes('Neon_Cyan')) {
                cyanLeds.push(c);
              } else if (c.name.includes('Warm_')) {
                warmLeds.push(c);
              } else {
                emeraldLeds.push(c);
              }
            } else {
              // Harmonize Station_Plinth materials so the GLB plinth body merges seamlessly
              // with BasePlinth & ArchitecturalRamp as one sleek architectural concrete/slate slab
              if (isPlinthMesh) {
                if (c.name.includes('Precast_Limestone_Plinth') || nm === 'Plinth_Concrete') {
                  c.map = null;
                  c.normalMap = null;
                  c.roughnessMap = null;
                  c.color.set('#47505c');
                  c.roughness = 0.88;
                  c.metalness = 0.04;
                  c.envMapIntensity = 0.36;
                  c.needsUpdate = true;
                } else if (c.name.includes('Algerian_Zellige_Trim') || nm.startsWith('Planter_Zellige_')) {
                  c.map = null;
                  c.normalMap = null;
                  c.roughnessMap = null;
                  c.color.set('#252c35');
                  c.roughness = 0.34;
                  c.metalness = 0.72;
                  c.envMapIntensity = 0.95;
                  c.needsUpdate = true;
                } else if (c.name.includes('Anodized_Dark_Metal')) {
                  c.map = null;
                  c.color.set('#252c35');
                  c.roughness = 0.34;
                  c.metalness = 0.74;
                  c.envMapIntensity = 1.0;
                  c.needsUpdate = true;
                } else if (c.name.includes('Brushed_Aluminum_Silver')) {
                  c.color.set('#8f9aa8');
                  c.roughness = 0.28;
                  c.metalness = 0.82;
                  c.envMapIntensity = 1.2;
                  c.needsUpdate = true;
                } else {
                  c.envMapIntensity = c.metalness > 0.35 ? 1.15 : 0.45;
                }
              } else {
                // Calibrated HDRI reflections across solar cells, brushed metal, glass, and concrete
                if (
                  c.name.includes('Solar') ||
                  c.name.includes('Silver') ||
                  c.name.includes('Stainless') ||
                  c.name.includes('Glass')
                ) {
                  c.envMapIntensity = 1.55;
                } else if (c.metalness > 0.35) {
                  c.envMapIntensity = 1.25;
                } else {
                  c.envMapIntensity = 0.62;
                }
              }
              structuralMats.push(c);
            }
          }
          return c;
        });

        mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
      });

      const solarBaseY = solarArray ? (solarArray as THREE.Object3D).position.y : 3.6;
      const kioskFrontBaseZ = kioskFrontDoor ? (kioskFrontDoor as THREE.Object3D).position.z : 0;
      const kioskLeftBaseX = kioskShellLeft ? (kioskShellLeft as THREE.Object3D).position.x : 0;
      const kioskRightBaseX = kioskShellRight ? (kioskShellRight as THREE.Object3D).position.x : 0;

      return {
        handle: {
          root: cloned,
          plinthGroup,
          canopyGroup,
          solarArray,
          solarPanels,
          kioskFrontDoor,
          kioskShellLeft,
          kioskShellRight,
          lockerGroup,
          totemGroup,
          ledMaterials: {
            emerald: emeraldLeds,
            cyan: cyanLeds,
            warm: warmLeds,
          },
        } as StationSubMeshHandle,
        structuralMats,
        roofLiftTargets,
        solarBaseY,
        kioskFrontBaseZ,
        kioskLeftBaseX,
        kioskRightBaseX,
      };
    }, [gltf.scene]);

    useImperativeHandle(ref, () => rig.handle, [rig]);

    useEffect(() => {
      onRigReady?.(rig.handle);
    }, [onRigReady, rig]);

    // Apply X-Ray translucency & glass opacity cleanly on structural materials
    useEffect(() => {
      for (const mat of rig.structuralMats) {
        const isClearGlass = mat.name.includes('Tempered_Clear_Glass');
        const isSmokedHood = mat.name.includes('IP65_Smoked_Hood');
        mat.transparent = isXray || isClearGlass || isSmokedHood;
        mat.opacity = isXray ? 0.18 : isClearGlass ? 0.24 : isSmokedHood ? 0.56 : 1.0;
        mat.wireframe = isXray;
        mat.needsUpdate = true;
      }
    }, [rig.structuralMats, isXray]);

    const roofLiftRef = useRef(0);
    const solarTiltRef = useRef(0);

    // Smooth maath/easing animation of named LEDs, solar panels, canopy lift & kiosk exploded shells
    useFrame((state, delta) => {
      const dt = Math.min(delta, 0.05);
      const t = state.clock.elapsedTime;
      const activeCharging = bike.stage === 'charging' || scooter.stage === 'charging';

      // 1. Smoothly damp roof lift & solar array elevation + subtle live sun-tracking tilt via maath
      easing.damp(roofLiftRef, 'current', explodeAmount * 0.72, 0.18, dt);
      for (const entry of rig.roofLiftTargets) {
        entry.obj.position.y = entry.baseY + roofLiftRef.current;
      }

      if (rig.handle.solarArray) {
        const targetSolarY = rig.solarBaseY + roofLiftRef.current + explodeAmount * 0.22;
        easing.damp(rig.handle.solarArray.position, 'y', targetSolarY, 0.18, dt);
        // Subtle responsive solar-tracker tilt angle responding to Sun Intensity slider
        const targetTilt = ((sunIntensity - 82) / 100) * 0.14;
        easing.damp(solarTiltRef, 'current', targetTilt, 0.28, dt);
        rig.handle.solarArray.rotation.x = solarTiltRef.current;
      }

      // 2. Smoothly damp Kiosk Front Door & Side Shells for Exploded View via maath
      if (rig.handle.kioskFrontDoor) {
        easing.damp(
          rig.handle.kioskFrontDoor.position,
          'z',
          rig.kioskFrontBaseZ + explodeAmount * 0.85,
          0.16,
          dt
        );
      }
      if (rig.handle.kioskShellLeft) {
        easing.damp(
          rig.handle.kioskShellLeft.position,
          'x',
          rig.kioskLeftBaseX - explodeAmount * 0.52,
          0.16,
          dt
        );
      }
      if (rig.handle.kioskShellRight) {
        easing.damp(
          rig.handle.kioskShellRight.position,
          'x',
          rig.kioskRightBaseX + explodeAmount * 0.52,
          0.16,
          dt
        );
      }

      // 3. Animate named Solar Panel cell reflections based on live PV generation
      const pvFactor = powerOutage ? 0.35 : 0.95 + (solarWatts / 2400) * 0.85;
      for (const panelMesh of rig.handle.solarPanels) {
        const mat = panelMesh.material as THREE.MeshStandardMaterial;
        if (mat && 'envMapIntensity' in mat) {
          easing.damp(mat, 'envMapIntensity', pvFactor, 0.25, dt);
        }
      }

      // 4. Animate named LED indicator materials for selective Bloom (> 1.1 threshold)
      const targetColor = tamperAlarm ? C_ALARM : powerOutage ? C_OUTAGE : C_EMERALD;
      const targetBase = tamperAlarm ? C_ALARM : powerOutage ? C_OUTAGE : C_EMERALD_BASE;
      const targetEmissive = powerOutage
        ? 0.08
        : tamperAlarm
          ? 1.55 + Math.abs(Math.sin(t * 7.5)) * 1.4
          : activeCharging
            ? 1.55 + Math.sin(t * 2.8) * 0.32
            : 1.35;

      for (const mat of rig.handle.ledMaterials.emerald) {
        easing.dampC(mat.emissive, targetColor, 0.15, dt);
        easing.dampC(mat.color, targetBase, 0.15, dt);
        easing.damp(mat, 'emissiveIntensity', targetEmissive, 0.15, dt);
      }

      const targetCyan = powerOutage ? 0.06 : 1.55 + Math.sin(t * 3.4) * 0.25;
      for (const mat of rig.handle.ledMaterials.cyan) {
        easing.dampC(mat.emissive, powerOutage ? C_OUTAGE : C_CYAN, 0.15, dt);
        easing.damp(mat, 'emissiveIntensity', targetCyan, 0.15, dt);
      }

      const warmTarget = powerOutage ? 0.04 : sunIntensity < 72 ? 2.1 : 0.75;
      for (const mat of rig.handle.ledMaterials.warm) {
        easing.damp(mat, 'emissiveIntensity', warmTarget, 0.22, dt);
      }
    });

    return <primitive object={rig.handle.root} />;
  }
);

StationModelInner.displayName = 'StationModelInner';

export interface StationModelProps {
  onRigReady?: (rig: StationSubMeshHandle) => void;
}

/**
 * Unified Draco-compressed ECOCHARGE station loader pointing to /models/station.glb.
 * Exposes named sub-meshes (LEDs, Solar Panels, Kiosk Doors) for smooth runtime animation.
 */
export const StationModel = React.forwardRef<StationSubMeshHandle | null, StationModelProps>(
  ({ onRigReady }, ref) => (
    <StationErrorBoundary fallback={<StationLoadingFallback />}>
      <Suspense fallback={<StationLoadingFallback />}>
        <StationModelInner ref={ref} onRigReady={onRigReady} />
      </Suspense>
    </StationErrorBoundary>
  )
);

StationModel.displayName = 'StationModel';

useGLTF.preload(STATION_MODEL_URL, DRACO_DECODER_PATH);
