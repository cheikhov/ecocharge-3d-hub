import React, { Component, Suspense, useEffect, useMemo } from 'react';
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
  steeringPivotRef?: React.MutableRefObject<THREE.Object3D | null>;
  frontWheelRef?: React.MutableRefObject<THREE.Object3D | null>;
  rearWheelRef?: React.MutableRefObject<THREE.Object3D | null>;
  batteryLedMatRef?: React.MutableRefObject<THREE.MeshStandardMaterial | null>;
  preservePbr?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  charging?: boolean;
  ledPosition?: [number, number, number];
}

const GlbMesh: React.FC<GlbMeshProps> = ({
  url,
  chassisRef,
  steeringPivotRef,
  frontWheelRef,
  rearWheelRef,
  batteryLedMatRef,
  preservePbr = false,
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
            if (preservePbr) {
              const isEmissive =
                std.name.includes('LED') ||
                std.name.includes('OLED') ||
                (std.emissive && (std.emissive.r > 0.05 || std.emissive.g > 0.05 || std.emissive.b > 0.05));
              if (isEmissive) {
                std.toneMapped = false;
                if (std.name.includes('Battery_LED')) {
                  std.emissiveIntensity = 0.08;
                }
              } else {
                std.envMapIntensity = std.metalness > 0.4 ? 1.45 : 1.0;
              }
            } else {
              std.roughness = Math.max(std.roughness ?? 0.5, 0.42);
              std.metalness = Math.min(std.metalness ?? 0.15, 0.35);
              std.envMapIntensity = 0.85;
            }
            std.needsUpdate = true;
          }
          return std;
        });
        mesh.material = Array.isArray(mesh.material) ? tuned : tuned[0];
      }
    });
    return copy;
  }, [scene, preservePbr]);

  useEffect(() => {
    let steeringPivot: THREE.Object3D | null = null;
    let frontWheel: THREE.Object3D | null = null;
    let rearWheel: THREE.Object3D | null = null;
    let ledMat: THREE.MeshStandardMaterial | null = null;

    cloned.traverse((child) => {
      if (child.name === 'Steering_Pivot' || child.name.startsWith('Steering_Pivot')) {
        steeringPivot = child;
      } else if (child.name === 'Wheel_Front' || child.name.startsWith('Wheel_Front')) {
        frontWheel = child;
      } else if (child.name === 'Wheel_Rear' || child.name.startsWith('Wheel_Rear')) {
        rearWheel = child;
      }
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && m.name.includes('Battery_LED')) {
            ledMat = m as THREE.MeshStandardMaterial;
          }
        }
      }
    });

    if (steeringPivotRef) steeringPivotRef.current = steeringPivot;
    if (frontWheelRef) frontWheelRef.current = frontWheel;
    if (rearWheelRef) rearWheelRef.current = rearWheel;
    if (batteryLedMatRef) batteryLedMatRef.current = ledMat;

    return () => {
      if (steeringPivotRef) steeringPivotRef.current = null;
      if (frontWheelRef) frontWheelRef.current = null;
      if (rearWheelRef) rearWheelRef.current = null;
      if (batteryLedMatRef) batteryLedMatRef.current = null;
    };
  }, [cloned, steeringPivotRef, frontWheelRef, rearWheelRef, batteryLedMatRef]);

  return (
    <group ref={chassisRef} position={position} rotation={rotation} scale={scale}>
      <primitive object={cloned} />
      {charging && !preservePbr && (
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
