import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createArchitecturalLeafTexture } from '../../utils/textures';

interface TuftSpec {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
  tint: string;
}

/**
 * Builds a lightweight 3-card crossed botanical tuft geometry (12 vertices / 6 triangles)
 * with outward-spherized vertex normals so multi-instance tree crowns and shrubs shade
 * as smooth, lush architectural foliage volumes with zero harsh card-intersection lines.
 */
function createLeafTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cardCount = 3;
  const half = 0.28;
  const vNorm = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();
  const tiltMat = new THREE.Matrix4();
  const combined = new THREE.Matrix4();
  const p = new THREE.Vector3();

  for (let c = 0; c < cardCount; c++) {
    const yaw = (c * Math.PI) / cardCount;
    const pitch = (c % 2 === 0 ? 1 : -1) * 0.34;
    rotMat.makeRotationY(yaw);
    tiltMat.makeRotationX(pitch);
    combined.multiplyMatrices(rotMat, tiltMat);

    const corners: Array<[number, number, number, number, number]> = [
      [-half, -half * 0.85, 0, 0, 0],
      [half, -half * 0.85, 0, 1, 0],
      [half, half * 1.05, 0, 1, 1],
      [-half, half * 1.05, 0, 0, 1],
    ];

    const baseIdx = c * 4;
    for (const [cx, cy, cz, u, v] of corners) {
      p.set(cx, cy, cz).applyMatrix4(combined);
      positions.push(p.x, p.y, p.z);

      // Outward spherized normal biased upward toward sky dome
      vNorm.set(p.x, p.y * 0.8 + 0.28, p.z).normalize();
      normals.push(vNorm.x, vNorm.y, vNorm.z);
      uvs.push(u, v);
    }

    indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Merges a tapered organic tree trunk + 3 graceful primary forked boughs into one single BufferGeometry
 * so all 6 urban plaza tree trunks render in 1 single InstancedMesh draw call.
 */
function createForkedTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const main = new THREE.CylinderGeometry(0.058, 0.11, 1.95, 9, 1);
  main.translate(0, 1.02, 0);
  parts.push(main);

  const limbSpecs: Array<{ rotX: number; rotZ: number; y: number; dx: number; dz: number; len: number }> = [
    { rotX: 0.36, rotZ: -0.44, y: 1.96, dx: 0.18, dz: 0.14, len: 0.72 },
    { rotX: -0.32, rotZ: 0.46, y: 1.92, dx: -0.19, dz: -0.13, len: 0.7 },
    { rotX: -0.38, rotZ: -0.22, y: 2.04, dx: 0.09, dz: -0.16, len: 0.65 },
  ];

  for (const l of limbSpecs) {
    const limb = new THREE.CylinderGeometry(0.026, 0.052, l.len, 7, 1);
    limb.rotateZ(l.rotZ);
    limb.rotateX(l.rotX);
    limb.translate(l.dx, l.y, l.dz);
    parts.push(limb);
  }

  const totalVerts = parts.reduce((acc, g) => acc + g.attributes.position.count, 0);
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const idxArr: number[] = [];

  let vOffset = 0;
  for (const g of parts) {
    const pAttr = g.attributes.position;
    const nAttr = g.attributes.normal;
    posArr.set(pAttr.array as Float32Array, vOffset * 3);
    normArr.set(nAttr.array as Float32Array, vOffset * 3);
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        idxArr.push(g.index.getX(i) + vOffset);
      }
    }
    vOffset += pAttr.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  merged.setIndex(idxArr);
  merged.computeBoundingSphere();
  return merged;
}

const TREE_SITES: Array<{ pos: [number, number, number]; scale: number; yaw: number }> = [
  { pos: [-5.5, -1.21, -3.9], scale: 1.06, yaw: 0.3 },
  { pos: [-2.45, -1.21, -4.55], scale: 1.18, yaw: 1.4 },
  { pos: [2.45, -1.21, -4.55], scale: 1.14, yaw: 2.6 },
  { pos: [5.5, -1.21, -3.9], scale: 1.02, yaw: 3.9 },
  { pos: [-7.1, -1.21, 1.35], scale: 0.96, yaw: 4.8 },
  { pos: [7.1, -1.21, 1.35], scale: 1.08, yaw: 5.5 },
];

const CROWN_LOBES: Array<{ offset: [number, number, number]; rx: number; ry: number; rz: number; count: number }> = [
  { offset: [0, 2.58, 0], rx: 0.72, ry: 0.62, rz: 0.72, count: 18 },
  { offset: [0.46, 2.26, 0.24], rx: 0.54, ry: 0.44, rz: 0.52, count: 11 },
  { offset: [-0.44, 2.28, -0.2], rx: 0.56, ry: 0.45, rz: 0.54, count: 11 },
  { offset: [0.08, 2.95, -0.14], rx: 0.5, ry: 0.42, rz: 0.48, count: 10 },
];

const SHRUB_TINTS = ['#8ab884', '#a2cc96', '#bae0a8', '#d4f0be'];

function generateMoundTufts(
  center: [number, number, number],
  rx: number,
  ry: number,
  rz: number,
  count: number,
  tuftScale: number,
  seedOffset: number
): TuftSpec[] {
  const out: TuftSpec[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    // Concentric shell distribution (outer surface + inner core fill)
    const shell = i % 4 === 0 ? 0.58 : 0.85 + ((i * 13 + seedOffset) % 5) * 0.05;
    const yNorm = 1 - t * 1.45; // bias toward upper dome (-0.45 .. +1.0)
    const rHoriz = Math.sqrt(Math.max(0.05, 1 - yNorm * yNorm * 0.72)) * shell;
    const theta = i * goldenAngle + seedOffset * 0.7;

    const px = center[0] + Math.cos(theta) * rHoriz * rx;
    const py = center[1] + yNorm * ry;
    const pz = center[2] + Math.sin(theta) * rHoriz * rz;

    const s = tuftScale * (0.86 + ((i * 19 + seedOffset) % 7) * 0.05);
    const tintIdx = yNorm > 0.45 ? 3 : yNorm > 0.1 ? 2 : yNorm > -0.2 ? 1 : 0;

    out.push({
      pos: [px, py, pz],
      rot: [
        (((i * 11 + seedOffset) % 9) - 4) * 0.07,
        (theta + seedOffset) % (Math.PI * 2),
        (((i * 17 + seedOffset) % 9) - 4) * 0.07,
      ],
      scale: [s, s * 0.96, s],
      tint: SHRUB_TINTS[tintIdx],
    });
  }
  return out;
}

/**
 * Renders all 6 architectural plaza trees (curbs, mulch beds, forked trunks, and 300 alpha-tested botanical leaf tufts)
 * using only 4 total InstancedMesh draw calls.
 */
export const InstancedPlazaTrees: React.FC = React.memo(() => {
  const leafTex = useMemo(() => createArchitecturalLeafTexture(), []);
  const tuftGeo = useMemo(() => createLeafTuftGeometry(), []);
  const trunkGeo = useMemo(() => createForkedTrunkGeometry(), []);

  const curbRef = useRef<THREE.InstancedMesh>(null);
  const soilRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const leavesRef = useRef<THREE.InstancedMesh>(null);

  const treeLeafSpecs = useMemo(() => {
    const specs: TuftSpec[] = [];
    const rotY = new THREE.Euler();
    const v = new THREE.Vector3();

    TREE_SITES.forEach((tree, ti) => {
      CROWN_LOBES.forEach((lobe, li) => {
        const localTufts = generateMoundTufts(
          [0, 0, 0],
          lobe.rx * tree.scale,
          lobe.ry * tree.scale,
          lobe.rz * tree.scale,
          lobe.count,
          1.32 * tree.scale,
          ti * 31 + li * 13
        );

        rotY.set(0, tree.yaw, 0);
        for (const lt of localTufts) {
          v.set(
            lobe.offset[0] * tree.scale + lt.pos[0],
            lobe.offset[1] * tree.scale + lt.pos[1],
            lobe.offset[2] * tree.scale + lt.pos[2]
          );
          // Rotate horizontal offset around trunk axis
          const ox = v.x;
          const oz = v.z;
          const c = Math.cos(tree.yaw);
          const s = Math.sin(tree.yaw);
          specs.push({
            pos: [tree.pos[0] + ox * c - oz * s, tree.pos[1] + v.y, tree.pos[2] + ox * s + oz * c],
            rot: [lt.rot[0], lt.rot[1] + tree.yaw, lt.rot[2]],
            scale: lt.scale,
            tint: lt.tint,
          });
        }
      });
    });
    return specs;
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    if (curbRef.current && soilRef.current && trunkRef.current) {
      TREE_SITES.forEach((tree, i) => {
        dummy.position.set(tree.pos[0], tree.pos[1] + 0.06, tree.pos[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(tree.scale, 1, tree.scale);
        dummy.updateMatrix();
        curbRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tree.pos[0], tree.pos[1] + 0.11, tree.pos[2]);
        dummy.updateMatrix();
        soilRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tree.pos[0], tree.pos[1], tree.pos[2]);
        dummy.rotation.set(0, tree.yaw, 0);
        dummy.scale.setScalar(tree.scale);
        dummy.updateMatrix();
        trunkRef.current!.setMatrixAt(i, dummy.matrix);
      });
      curbRef.current.instanceMatrix.needsUpdate = true;
      soilRef.current.instanceMatrix.needsUpdate = true;
      trunkRef.current.instanceMatrix.needsUpdate = true;
    }

    if (leavesRef.current) {
      treeLeafSpecs.forEach((spec, idx) => {
        dummy.position.set(...spec.pos);
        dummy.rotation.set(...spec.rot);
        dummy.scale.set(...spec.scale);
        dummy.updateMatrix();
        leavesRef.current!.setMatrixAt(idx, dummy.matrix);
        col.set(spec.tint);
        leavesRef.current!.setColorAt(idx, col);
      });
      leavesRef.current.instanceMatrix.needsUpdate = true;
      if (leavesRef.current.instanceColor) leavesRef.current.instanceColor.needsUpdate = true;
    }
  }, [treeLeafSpecs]);

  return (
    <group>
      {/* 6 Precast Architectural Tree Pit Curbs (1 draw call) */}
      <instancedMesh ref={curbRef} args={[undefined, undefined, TREE_SITES.length]} receiveShadow>
        <boxGeometry args={[1.08, 0.12, 1.08]} />
        <meshStandardMaterial color="#8d97a3" roughness={0.76} metalness={0.05} />
      </instancedMesh>

      {/* 6 Dark Organic Tree Pit Mulch Beds (1 draw call) */}
      <instancedMesh ref={soilRef} args={[undefined, undefined, TREE_SITES.length]} receiveShadow>
        <boxGeometry args={[0.88, 0.03, 0.88]} />
        <meshStandardMaterial color="#2c221b" roughness={0.95} />
      </instancedMesh>

      {/* 6 Forked Organic Tree Trunks & Primary Limbs (1 draw call) */}
      <instancedMesh ref={trunkRef} args={[trunkGeo, undefined, TREE_SITES.length]} castShadow receiveShadow>
        <meshStandardMaterial color="#5c493b" roughness={0.88} metalness={0.02} />
      </instancedMesh>

      {/* 300 Alpha-Tested Botanical Crown Leaf Tufts (1 draw call) */}
      <instancedMesh
        ref={leavesRef}
        args={[tuftGeo, undefined, treeLeafSpecs.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={leafTex}
          alphaTest={0.42}
          side={THREE.DoubleSide}
          roughness={0.68}
          metalness={0.02}
        />
      </instancedMesh>
    </group>
  );
});

/**
 * Renders all Plinth Planter architectural shrubs + EcoTotem living roof foliage
 * in 1 single alpha-tested InstancedMesh draw call inside EcoChargeStation local coordinates.
 */
export const InstancedPlanterFoliage: React.FC = React.memo(() => {
  const leafTex = useMemo(() => createArchitecturalLeafTexture(), []);
  const tuftGeo = useMemo(() => createLeafTuftGeometry(), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const planterSpecs = useMemo(() => {
    const mounds: Array<{ pos: [number, number, number]; rx: number; ry: number; rz: number; count: number; s: number }> = [
      // Left Plinth Planter Architectural Shrubs (planter centered at x = -4.04)
      { pos: [-4.22, 0.42, 1.18], rx: 0.18, ry: 0.14, rz: 0.18, count: 14, s: 0.46 },
      { pos: [-3.78, 0.40, 1.24], rx: 0.15, ry: 0.12, rz: 0.15, count: 12, s: 0.40 },
      { pos: [-3.74, 0.41, 0.62], rx: 0.16, ry: 0.13, rz: 0.17, count: 12, s: 0.42 },
      { pos: [-4.18, 0.44, -0.22], rx: 0.19, ry: 0.15, rz: 0.22, count: 14, s: 0.48 },
      { pos: [-4.14, 0.46, -0.96], rx: 0.23, ry: 0.18, rz: 0.24, count: 16, s: 0.52 },
      // Right Plinth Planter Architectural Shrubs (planter centered at x = +4.04)
      { pos: [4.14, 0.62, 1.12], rx: 0.17, ry: 0.16, rz: 0.17, count: 14, s: 0.44 },
      { pos: [3.76, 0.41, 1.24], rx: 0.15, ry: 0.12, rz: 0.15, count: 12, s: 0.40 },
      { pos: [4.24, 0.43, 0.56], rx: 0.18, ry: 0.14, rz: 0.18, count: 13, s: 0.45 },
      { pos: [4.18, 0.44, -0.20], rx: 0.19, ry: 0.15, rz: 0.22, count: 14, s: 0.48 },
      { pos: [4.22, 0.46, -0.92], rx: 0.24, ry: 0.18, rz: 0.24, count: 16, s: 0.54 },
      // EcoTotem Living Green Crown (Totem at [-4.02, 0.31, 0.44], height 1.44 -> y = 1.75)
      { pos: [-4.02, 1.88, 0.44], rx: 0.28, ry: 0.17, rz: 0.16, count: 22, s: 0.48 },
    ];

    const all: TuftSpec[] = [];
    mounds.forEach((m, mi) => {
      all.push(...generateMoundTufts(m.pos, m.rx, m.ry, m.rz, m.count, m.s, mi * 23 + 5));
    });
    return all;
  }, []);

  useLayoutEffect(() => {
    if (!meshRef.current) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    planterSpecs.forEach((spec, idx) => {
      dummy.position.set(...spec.pos);
      dummy.rotation.set(...spec.rot);
      dummy.scale.set(...spec.scale);
      dummy.updateMatrix();
      meshRef.current!.setMatrixAt(idx, dummy.matrix);
      col.set(spec.tint);
      meshRef.current!.setColorAt(idx, col);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, [planterSpecs]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[tuftGeo, undefined, planterSpecs.length]}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial
        map={leafTex}
        alphaTest={0.42}
        side={THREE.DoubleSide}
        roughness={0.66}
        metalness={0.02}
      />
    </instancedMesh>
  );
});
