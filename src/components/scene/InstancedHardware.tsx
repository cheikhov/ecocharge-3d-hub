import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_SUBTLE, useAnodizedBrushedMetalPbr } from '../../utils/pbrMaps';

const BOLLARD_X = [-6.1, -4.65, -3.55, 3.55, 4.65, 6.1];

/**
 * Renders 6 cycle-lane architectural safety bollards in 2 InstancedMesh draw calls
 * (1 for dark anodized brushed steel posts, 1 for glowing emerald LED top collars).
 */
export const InstancedBollards: React.FC = React.memo(() => {
  const { powerOutage } = useStationStore();
  const anodizedPbr = useAnodizedBrushedMetalPbr(1, 1);

  const postRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    BOLLARD_X.forEach((bx, idx) => {
      dummy.position.set(bx, -1.21 + 0.36, 2.08);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(bx, -1.21 + 0.62, 2.08);
      dummy.updateMatrix();
      ringRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    if (postRef.current) postRef.current.instanceMatrix.needsUpdate = true;
    if (ringRef.current) ringRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh ref={postRef} args={[undefined, undefined, BOLLARD_X.length]} castShadow receiveShadow>
        <cylinderGeometry args={[0.048, 0.054, 0.72, 12]} />
        <meshStandardMaterial
          color="#1f252e"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
          envMapIntensity={1.2}
        />
      </instancedMesh>

      <instancedMesh ref={ringRef} args={[undefined, undefined, BOLLARD_X.length]}>
        <cylinderGeometry args={[0.05, 0.05, 0.065, 12]} />
        <meshStandardMaterial
          color="#10b981"
          emissive="#22c55e"
          emissiveIntensity={powerOutage ? 0.08 : 1.75}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  );
});

/**
 * Renders 32 precision hexagonal structural anchor & flange bolts across the canopy columns
 * and mobility dock tracks in 1 single InstancedMesh draw call.
 */
export const InstancedStructuralBolts: React.FC = React.memo(() => {
  const boltRef = useRef<THREE.InstancedMesh>(null);

  const boltTransforms = useMemo(() => {
    const list: Array<{ pos: [number, number, number]; rotX: number }> = [];

    // 1. Left & right structural column baseplate anchor bolts (8 bolts)
    for (const cx of [-2.96, 2.96]) {
      for (const ox of [-0.092, 0.092]) {
        for (const oz of [-0.102, 0.102]) {
          list.push({ pos: [cx + ox, 0.326, -0.34 + oz], rotX: 0 });
        }
      }
    }

    // 2. Left & right column upper brace gusset bolts facing +Z (8 bolts)
    for (const cx of [-2.96, 2.96]) {
      for (const ox of [-0.042, 0.042]) {
        for (const oy of [2.46, 2.58]) {
          list.push({ pos: [cx + ox, oy, -0.254], rotX: Math.PI / 2 });
        }
      }
    }

    // 3. BikeBay floor wheel channel & security side-wall anchor bolts (8 bolts)
    for (const ox of [-0.15, 0.15]) {
      for (const oz of [-0.66, 0.66]) {
        list.push({ pos: [-1.44 + ox, 0.344, 0.14 + oz], rotX: 0 });
      }
    }
    for (const ox of [-0.36, 0.36]) {
      for (const oz of [-0.08, 0.58]) {
        list.push({ pos: [-1.44 + ox, 0.312, 0.14 + oz], rotX: 0 });
      }
    }

    // 4. ScooterBay floor wheel channel & security fin anchor bolts (8 bolts)
    for (const ox of [-0.15, 0.15]) {
      for (const oz of [-0.66, 0.66]) {
        list.push({ pos: [1.36 + ox, 0.344, 0.14 + oz], rotX: 0 });
      }
    }
    for (const ox of [-0.28, 0.28]) {
      for (const oz of [-0.12, 0.44]) {
        list.push({ pos: [1.36 + ox, 0.312, 0.14 + oz], rotX: 0 });
      }
    }

    return list;
  }, []);

  useLayoutEffect(() => {
    if (!boltRef.current) return;
    const dummy = new THREE.Object3D();
    boltTransforms.forEach((b, idx) => {
      dummy.position.set(...b.pos);
      dummy.rotation.set(b.rotX, (idx * 0.7) % Math.PI, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      boltRef.current!.setMatrixAt(idx, dummy.matrix);
    });
    boltRef.current.instanceMatrix.needsUpdate = true;
  }, [boltTransforms]);

  return (
    <instancedMesh ref={boltRef} args={[undefined, undefined, boltTransforms.length]}>
      <cylinderGeometry args={[0.014, 0.015, 0.014, 6]} />
      <meshStandardMaterial color="#8c99a8" metalness={0.88} roughness={0.24} />
    </instancedMesh>
  );
});
