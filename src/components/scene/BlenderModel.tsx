import React, { Component, Suspense, useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

interface ErrorBoundaryProps {
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class BlenderErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('Blender GLB fallback triggered:', error);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

export interface BlenderModelProps {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  isXray?: boolean;
  xrayOpacity?: number;
  powerOutage?: boolean;
  tamperAlarm?: boolean;
  /** Optional filter: only show objects whose name starts with one of these prefixes */
  includePrefixes?: string[];
  /** Optional filter: hide objects whose name starts with one of these prefixes */
  excludePrefixes?: string[];
}

const BlenderGlbInner: React.FC<BlenderModelProps> = ({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  isXray = false,
  xrayOpacity = 0.2,
  powerOutage = false,
  tamperAlarm = false,
  includePrefixes,
  excludePrefixes,
}) => {
  const { scene } = useGLTF(url);

  const cloned = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((child) => {
      if (includePrefixes && includePrefixes.length > 0 && child !== copy) {
        const matches = includePrefixes.some((p) => child.name.startsWith(p));
        if (!matches && !(child as THREE.Group).isGroup) {
          child.visible = false;
        }
      }
      if (excludePrefixes && excludePrefixes.length > 0 && child !== copy) {
        if (excludePrefixes.some((p) => child.name.startsWith(p))) {
          child.visible = false;
        }
      }

      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const clonedMats = mats.map((m) => (m ? m.clone() : m));
        mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
      }
    });
    return copy;
  }, [scene, includePrefixes, excludePrefixes]);

  useEffect(() => {
    cloned.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m || !('roughness' in m)) return;
        const std = m as THREE.MeshStandardMaterial;
        const isEmissive = std.emissive && (std.emissive.r > 0.05 || std.emissive.g > 0.05 || std.emissive.b > 0.05);

        if (isEmissive) {
          if (tamperAlarm && std.name.includes('Neon_Emerald')) {
            std.emissive.set('#ef4444');
            std.color.set('#ef4444');
          } else if (std.name.includes('Neon_Emerald')) {
            std.emissive.set('#22c55e');
            std.color.set('#10b981');
          }
          const isStreetLantern = std.name.includes('Warm_Street_Lantern');
          std.emissiveIntensity = powerOutage
            ? 0.06
            : isStreetLantern
              ? 1.55
              : tamperAlarm
                ? 2.2
                : 1.75;
          std.toneMapped = false;
        } else {
          const isClearGlass = std.name.includes('Tempered_Clear_Glass');
          const isSmokedHood = std.name.includes('IP65_Smoked_Hood');
          const isBotanicalCutout =
            std.name.includes('Leaf_Botanical') ||
            std.name.includes('Palm_Frond') ||
            std.name.includes('Bougainvillea');
          if (isBotanicalCutout) {
            std.side = THREE.DoubleSide;
            std.alphaTest = 0.45;
            std.transparent = isXray;
          } else {
            std.transparent = isXray || isClearGlass || isSmokedHood;
          }
          if (isXray) {
            std.opacity = xrayOpacity;
            std.wireframe = true;
          } else {
            std.opacity = isClearGlass ? 0.24 : isSmokedHood ? 0.56 : 1.0;
            std.wireframe = false;
          }
          // Boost HDRI reflections on brushed aluminum, stainless steel, glass, and monocrystalline solar cells
          if (
            std.name.includes('Solar') ||
            std.name.includes('Silver') ||
            std.name.includes('Stainless') ||
            std.name.includes('Glass') ||
            std.name.includes('Fountain')
          ) {
            std.envMapIntensity = 1.55;
          } else if (std.metalness > 0.35) {
            std.envMapIntensity = 1.25;
          } else {
            std.envMapIntensity = 0.92;
          }
        }
        std.needsUpdate = true;
      });
    });
  }, [cloned, isXray, xrayOpacity, powerOutage, tamperAlarm]);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={cloned} />
    </group>
  );
};

export const BlenderModel: React.FC<BlenderModelProps & { fallback?: React.ReactNode }> = ({
  fallback = null,
  ...props
}) => {
  return (
    <BlenderErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <BlenderGlbInner {...props} />
      </Suspense>
    </BlenderErrorBoundary>
  );
};

// Preload all Blender station & Algerian neighborhood GLBs immediately so no pop-in occurs
useGLTF.preload('/models/ecocharge_plinth.glb');
useGLTF.preload('/models/ecocharge_canopy.glb');
useGLTF.preload('/models/ecocharge_kiosk.glb');
useGLTF.preload('/models/ecocharge_locker.glb');
useGLTF.preload('/models/ecocharge_totem.glb');
useGLTF.preload('/models/algerian_neighborhood.glb');
useGLTF.preload('/models/algerian_trees.glb');
