import React, { Component, Suspense, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

interface ErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class GlbErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('GLB vehicle fallback triggered:', error);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface GlbMeshProps {
  url: string;
  chassisRef?: React.RefObject<THREE.Group>;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  charging?: boolean;
  ledPosition?: [number, number, number];
}

const GlbMesh: React.FC<GlbMeshProps> = ({
  url,
  chassisRef,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  charging = false,
  ledPosition = [0, 0.5, 0],
}) => {
  const { scene } = useGLTF(url);

  const cloned = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const tuned = mats.map((m) => {
          if (!m) return m;
          const std = m.clone() as THREE.MeshStandardMaterial;
          if ('roughness' in std) {
            std.roughness = Math.max(std.roughness ?? 0.5, 0.42);
            std.metalness = Math.min(std.metalness ?? 0.15, 0.35);
            std.envMapIntensity = 0.85;
            std.needsUpdate = true;
          }
          return std;
        });
        mesh.material = Array.isArray(mesh.material) ? tuned : tuned[0];
      }
    });
    return copy;
  }, [scene]);

  return (
    <group ref={chassisRef} position={position} rotation={rotation} scale={scale}>
      <primitive object={cloned} />
      {charging && (
        <mesh position={ledPosition}>
          <sphereGeometry args={[0.022, 10, 10]} />
          <meshStandardMaterial
            color="#22c55e"
            emissive="#10b981"
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      )}
    </group>
  );
};

export interface ColabVehicleGlbProps extends GlbMeshProps {
  fallback: React.ReactNode;
}

export const ColabVehicleGlb: React.FC<ColabVehicleGlbProps> = ({
  fallback,
  ...meshProps
}) => {
  return (
    <GlbErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <GlbMesh {...meshProps} />
      </Suspense>
    </GlbErrorBoundary>
  );
};

useGLTF.preload('/models/ebike.glb');
useGLTF.preload('/models/escooter.glb');
