import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { NORMAL_STRONG, useTireTreadPbr } from '../../utils/pbrMaps';

/**
 * Merges 20 crossed tangent bicycle spokes into a single BufferGeometry (1 draw call per wheel).
 */
function buildCrossedSpokesGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spokeCount = 20;
  const rInner = 0.052;
  const rOuter = 0.258;
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < spokeCount; i++) {
    const a1 = (i / spokeCount) * Math.PI * 2;
    const crossOffset = (i % 2 === 0 ? 1 : -1) * 0.34;
    const a2 = a1 + crossOffset;
    const zHub = i % 2 === 0 ? 0.022 : -0.022;

    const p1 = new THREE.Vector3(Math.cos(a1) * rInner, Math.sin(a1) * rInner, zHub);
    const p2 = new THREE.Vector3(Math.cos(a2) * rOuter, Math.sin(a2) * rOuter, 0);
    const dir = p2.clone().sub(p1);
    const len = dir.length();
    const mid = p1.clone().add(p2).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize());

    const cyl = new THREE.CylinderGeometry(0.0022, 0.0022, len, 4, 1);
    const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
    cyl.applyMatrix4(mat);
    parts.push(cyl);
  }

  const totalVerts = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const idxArr: number[] = [];

  let offset = 0;
  for (const g of parts) {
    posArr.set(g.attributes.position.array as Float32Array, offset * 3);
    normArr.set(g.attributes.normal.array as Float32Array, offset * 3);
    if (g.index) {
      for (let k = 0; k < g.index.count; k++) {
        idxArr.push(g.index.getX(k) + offset);
      }
    }
    offset += g.attributes.position.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  merged.setIndex(idxArr);
  merged.computeBoundingSphere();
  return merged;
}

const CROSSED_SPOKES_GEO = buildCrossedSpokesGeo();

// Ergonomic swept handlebar curve
const HANDLEBAR_GEO = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.31, 0.015, -0.045),
    new THREE.Vector3(-0.18, 0.012, -0.01),
    new THREE.Vector3(0, 0, 0.015),
    new THREE.Vector3(0.18, 0.012, -0.01),
    new THREE.Vector3(0.31, 0.015, -0.045),
  ]);
  return new THREE.TubeGeometry(curve, 24, 0.0125, 10, false);
})();

// Closed-loop chain / carbon belt drive connecting crank sprocket (0, 0.38, -0.06) and rear cog (0, 0.36, -0.54)
const BELT_LOOP_GEO = (() => {
  const pts: THREE.Vector3[] = [];
  const fz = -0.06;
  const fy = 0.38;
  const fr = 0.078;
  const rz = -0.54;
  const ry = 0.36;
  const rr = 0.042;
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI;
    pts.push(new THREE.Vector3(0.038, fy + Math.sin(a) * fr, fz + Math.cos(a) * fr));
  }
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI / 2 + (i / 8) * Math.PI;
    pts.push(new THREE.Vector3(0.038, ry + Math.sin(a) * rr, rz + Math.cos(a) * rr));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, 40, 0.0055, 6, true);
})();

// Contoured cycling saddle shape
const SADDLE_GEO = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.145);
  s.quadraticCurveTo(0.028, 0.135, 0.026, 0.04);
  s.quadraticCurveTo(0.078, -0.03, 0.072, -0.105);
  s.quadraticCurveTo(0.042, -0.138, 0, -0.132);
  s.quadraticCurveTo(-0.042, -0.138, -0.072, -0.105);
  s.quadraticCurveTo(-0.078, -0.03, -0.026, 0.04);
  s.quadraticCurveTo(-0.028, 0.135, 0, 0.145);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.024,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
})();

const BikeWheel = React.forwardRef<THREE.Group, { position: [number, number, number]; isRear?: boolean }>(
  ({ position, isRear = false }, ref) => {
    const tirePbr = useTireTreadPbr(26, 2);

    return (
      <group position={position}>
        <group ref={ref}>
          <group rotation={[0, Math.PI / 2, 0]}>
            {/* Realistic Treaded Rubber Tire (outer radius 0.315 + 0.045 = 0.36m) */}
            <mesh castShadow>
              <torusGeometry args={[0.315, 0.045, 14, 36]} />
              <meshStandardMaterial
                color="#191d22"
                map={tirePbr.map}
                normalMap={tirePbr.normalMap}
                normalScale={NORMAL_STRONG}
                roughnessMap={tirePbr.roughnessMap}
                roughness={0.86}
                metalness={0.04}
              />
            </mesh>

            {/* Deep-Profile Matte Black Alloy Rim + CNC Silver Edge Bead */}
            <mesh>
              <torusGeometry args={[0.268, 0.015, 10, 32]} />
              <meshStandardMaterial color="#1f252e" metalness={0.85} roughness={0.28} />
            </mesh>
            <mesh>
              <torusGeometry args={[0.256, 0.005, 6, 32]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
            </mesh>

            {/* Merged Crossed Tension Spokes (1 single draw call) */}
            <mesh geometry={CROSSED_SPOKES_GEO}>
              <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.24} />
            </mesh>

            {/* Presta Valve Stem */}
            <mesh position={[0, -0.24, 0]}>
              <cylinderGeometry args={[0.003, 0.003, 0.032, 6]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
            </mesh>

            {/* Drilled Stainless Disc Brake Rotor */}
            <group position={[0, 0, -0.042]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.098, 0.098, 0.004, 24]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.001]}>
                <cylinderGeometry args={[0.068, 0.068, 0.005, 16]} />
                <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
              </mesh>
            </group>

            {/* Hub Assembly (Direct-Drive E-Bike Hub Motor on Rear + Cassette Cogs) */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry
                args={[isRear ? 0.072 : 0.026, isRear ? 0.072 : 0.026, 0.088, 18]}
              />
              <meshStandardMaterial color={isRear ? '#181e26' : '#64748b'} metalness={0.86} roughness={0.28} />
            </mesh>
            {isRear && (
              <group position={[0, 0, 0.038]}>
                {[0.044, 0.036, 0.028].map((cr, idx) => (
                  <mesh key={idx} position={[0, 0, idx * 0.008]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[cr, cr, 0.005, 16]} />
                    <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.24} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        </group>
      </group>
    );
  }
);

function TaperedFrameTube({
  start,
  end,
  radiusBottom = 0.022,
  radiusTop = 0.022,
  color = '#1e293b',
  metalness = 0.72,
  roughness = 0.25,
}: {
  start: [number, number, number];
  end: [number, number, number];
  radiusBottom?: number;
  radiusTop?: number;
  color?: string;
  metalness?: number;
  roughness?: number;
}) {
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const dir = b.clone().sub(a);
    const length = dir.length();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { pos: [mid.x, mid.y, mid.z] as [number, number, number], quat: q, len: length };
  }, [start, end]);

  return (
    <mesh position={pos} quaternion={quat} castShadow>
      <cylinderGeometry args={[radiusTop, radiusBottom, len, 12]} />
      <meshPhysicalMaterial
        color={color}
        metalness={metalness}
        roughness={roughness}
        clearcoat={0.75}
        clearcoatRoughness={0.14}
      />
    </mesh>
  );
}

export interface EBikeProps {
  charging?: boolean;
  frontWheelRef?: React.RefObject<THREE.Group>;
  rearWheelRef?: React.RefObject<THREE.Group>;
  chassisRef?: React.RefObject<THREE.Group>;
}

export const EBikeModel: React.FC<EBikeProps> = React.memo(({
  charging = false,
  frontWheelRef,
  rearWheelRef,
  chassisRef,
}) => {
  return (
    <group>
      <BikeWheel ref={frontWheelRef} position={[0, 0.36, 0.54]} />
      <BikeWheel ref={rearWheelRef} position={[0, 0.36, -0.54]} isRear />

      <group ref={chassisRef}>
        {/* Hydroformed Emerald & Dark Titanium E-Bike Diamond Frame */}
        <TaperedFrameTube start={[0, 0.38, -0.06]} end={[0, 0.87, -0.2]} radiusBottom={0.025} radiusTop={0.021} color="#171d25" />
        <TaperedFrameTube start={[0, 0.85, -0.19]} end={[0, 0.91, 0.33]} radiusBottom={0.021} radiusTop={0.025} color="#15803d" />

        {/* Integrated Oversized Downtube + Flush Removable Li-Ion Battery Pack */}
        <TaperedFrameTube start={[0, 0.4, -0.04]} end={[0, 0.83, 0.34]} radiusBottom={0.044} radiusTop={0.041} color="#131820" />
        {/* Side Battery SoC Light Strips */}
        <TaperedFrameTube
          start={[0.041, 0.52, 0.08]}
          end={[0.041, 0.75, 0.27]}
          radiusBottom={0.0055}
          radiusTop={0.0055}
          color={charging ? '#22c55e' : '#10b981'}
        />
        <TaperedFrameTube
          start={[-0.041, 0.52, 0.08]}
          end={[-0.041, 0.75, 0.27]}
          radiusBottom={0.0055}
          radiusTop={0.0055}
          color={charging ? '#22c55e' : '#10b981'}
        />

        {/* Rear Chainstays & Seatstays */}
        <TaperedFrameTube start={[0.038, 0.38, -0.06]} end={[0.052, 0.36, -0.54]} radiusBottom={0.015} radiusTop={0.012} color="#1e242d" />
        <TaperedFrameTube start={[-0.038, 0.38, -0.06]} end={[-0.052, 0.36, -0.54]} radiusBottom={0.015} radiusTop={0.012} color="#1e242d" />
        <TaperedFrameTube start={[0.03, 0.83, -0.18]} end={[0.05, 0.36, -0.54]} radiusBottom={0.012} radiusTop={0.011} color="#15803d" />
        <TaperedFrameTube start={[-0.03, 0.83, -0.18]} end={[-0.05, 0.36, -0.54]} radiusBottom={0.012} radiusTop={0.011} color="#15803d" />

        {/* Curved Matte-Black Rear & Front Mudguards (Fenders) */}
        <mesh position={[0, 0.36, -0.54]} rotation={[0.45, Math.PI / 2, 0]}>
          <torusGeometry args={[0.375, 0.024, 6, 20, Math.PI * 0.76]} />
          <meshStandardMaterial color="#181c22" metalness={0.35} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.36, 0.54]} rotation={[0.68, Math.PI / 2, 0]}>
          <torusGeometry args={[0.375, 0.024, 6, 18, Math.PI * 0.62]} />
          <meshStandardMaterial color="#181c22" metalness={0.35} roughness={0.45} />
        </mesh>

        {/* Telescopic Suspension Fork (Headtube, Triple Clamp, Chrome Stanchions, Lowers & Brake Calipers) */}
        <TaperedFrameTube start={[0, 0.79, 0.36]} end={[0, 0.99, 0.29]} radiusBottom={0.028} radiusTop={0.028} color="#181e26" />
        {/* Upper Chrome Stanchions */}
        <TaperedFrameTube start={[0.056, 0.82, 0.35]} end={[0.056, 0.59, 0.445]} radiusBottom={0.016} radiusTop={0.016} color="#dce3ec" metalness={0.94} roughness={0.14} />
        <TaperedFrameTube start={[-0.056, 0.82, 0.35]} end={[-0.056, 0.59, 0.445]} radiusBottom={0.016} radiusTop={0.016} color="#dce3ec" metalness={0.94} roughness={0.14} />
        {/* Lower Magnesium Fork Legs */}
        <TaperedFrameTube start={[0.056, 0.6, 0.44]} end={[0.056, 0.36, 0.54]} radiusBottom={0.021} radiusTop={0.022} color="#1f252e" />
        <TaperedFrameTube start={[-0.056, 0.6, 0.44]} end={[-0.056, 0.36, 0.54]} radiusBottom={0.021} radiusTop={0.022} color="#1f252e" />
        {/* Fork Crown & Brace */}
        <RoundedBox args={[0.14, 0.032, 0.048]} radius={0.01} smoothness={2} position={[0, 0.78, 0.365]} rotation={[0.35, 0, 0]}>
          <meshStandardMaterial color="#161b22" metalness={0.85} roughness={0.28} />
        </RoundedBox>
        {/* Hydraulic Brake Calipers (Front & Rear Left) */}
        <RoundedBox args={[0.024, 0.046, 0.034]} radius={0.005} smoothness={2} position={[-0.046, 0.43, 0.49]} rotation={[0.4, 0, 0]}>
          <meshStandardMaterial color="#dc2626" metalness={0.65} roughness={0.3} />
        </RoundedBox>
        <RoundedBox args={[0.024, 0.046, 0.034]} radius={0.005} smoothness={2} position={[-0.046, 0.42, -0.47]} rotation={[-0.5, 0, 0]}>
          <meshStandardMaterial color="#dc2626" metalness={0.65} roughness={0.3} />
        </RoundedBox>

        {/* Cockpit: Stem, Swept Ergonomic Handlebar, Grips, Brake Levers, Speedometer Display & LED Headlight */}
        <TaperedFrameTube start={[0, 0.99, 0.29]} end={[0, 1.07, 0.32]} radiusBottom={0.018} radiusTop={0.018} color="#1e242d" />
        <group position={[0, 1.07, 0.31]}>
          <mesh geometry={HANDLEBAR_GEO} castShadow>
            <meshStandardMaterial color="#181e27" metalness={0.85} roughness={0.28} />
          </mesh>
          {/* Ergonomic Stitched Grips & Hydraulic Brake Levers */}
          {[-0.27, 0.27].map((gx, i) => (
            <group key={i} position={[gx, 0.014, -0.032]} rotation={[0, i === 0 ? 0.22 : -0.22, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.019, 0.018, 0.125, 12]} />
                <meshStandardMaterial color="#18181b" roughness={0.88} />
              </mesh>
              {/* Brake Lever Blade */}
              <mesh position={[i === 0 ? 0.04 : -0.04, -0.012, 0.034]} rotation={[0.15, i === 0 ? -0.18 : 0.18, 0]}>
                <boxGeometry args={[0.075, 0.008, 0.014]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
              </mesh>
            </group>
          ))}
          {/* Miniature Center E-Bike OLED Cockpit Display */}
          <RoundedBox args={[0.068, 0.016, 0.046]} radius={0.005} smoothness={2} position={[0, 0.018, 0.015]} rotation={[0.45, 0, 0]}>
            <meshStandardMaterial color="#111827" metalness={0.8} roughness={0.28} />
          </RoundedBox>
          <mesh position={[0, 0.026, 0.019]} rotation={[-Math.PI / 2 + 0.45, 0, 0]}>
            <planeGeometry args={[0.054, 0.032]} />
            <meshStandardMaterial color="#22c55e" emissive="#38bdf8" emissiveIntensity={charging ? 1.5 : 0.8} toneMapped={false} />
          </mesh>
        </group>

        {/* Machined Aluminum LED Projector Headlight */}
        <group position={[0, 0.96, 0.365]} rotation={[Math.PI / 2 + 0.12, 0, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.025, 0.028, 0.048, 16]} />
            <meshStandardMaterial color="#1e242d" metalness={0.85} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.025, 0]}>
            <cylinderGeometry args={[0.021, 0.021, 0.004, 16]} />
            <meshStandardMaterial color="#fffbeb" emissive="#fef08a" emissiveIntensity={1.5} toneMapped={false} />
          </mesh>
        </group>

        {/* Contoured Ergonomic Saddle, Seatpost Clamp & Red LED Taillight */}
        <TaperedFrameTube start={[0, 0.86, -0.2]} end={[0, 1.03, -0.25]} radiusBottom={0.016} radiusTop={0.015} color="#334155" metalness={0.85} roughness={0.24} />
        <mesh position={[0, 0.88, -0.205]} rotation={[-0.28, 0, 0]}>
          <cylinderGeometry args={[0.024, 0.024, 0.02, 12]} />
          <meshStandardMaterial color="#16a34a" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh geometry={SADDLE_GEO} position={[0, 1.045, -0.265]} rotation={[0.06, 0, 0]} castShadow>
          <meshStandardMaterial color="#181c22" roughness={0.68} metalness={0.08} />
        </mesh>
        {/* Under-Saddle Red LED Taillight */}
        <mesh position={[0, 1.01, -0.37]}>
          <boxGeometry args={[0.04, 0.014, 0.014]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.45} toneMapped={false} />
        </mesh>

        {/* CNC Crankset, Carbon Belt Loop & Platform Pedals */}
        <group position={[0, 0.38, -0.06]}>
          <mesh position={[0.036, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.082, 0.082, 0.01, 20]} />
            <meshStandardMaterial color="#1f2937" metalness={0.88} roughness={0.24} />
          </mesh>
          <mesh position={[0.042, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.056, 0.056, 0.012, 16]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.22} />
          </mesh>
          {/* Crank Arms at 180° */}
          <RoundedBox args={[0.016, 0.145, 0.024]} radius={0.005} smoothness={2} position={[0.058, -0.06, 0]}>
            <meshStandardMaterial color="#1e242d" metalness={0.85} roughness={0.28} />
          </RoundedBox>
          <RoundedBox args={[0.016, 0.145, 0.024]} radius={0.005} smoothness={2} position={[-0.058, 0.06, 0]}>
            <meshStandardMaterial color="#1e242d" metalness={0.85} roughness={0.28} />
          </RoundedBox>
          {/* Platform Pedals */}
          <RoundedBox args={[0.095, 0.018, 0.072]} radius={0.004} smoothness={2} position={[0.105, -0.125, 0]}>
            <meshStandardMaterial color="#181e26" metalness={0.75} roughness={0.4} />
          </RoundedBox>
          <RoundedBox args={[0.095, 0.018, 0.072]} radius={0.004} smoothness={2} position={[-0.105, 0.125, 0]}>
            <meshStandardMaterial color="#181e26" metalness={0.75} roughness={0.4} />
          </RoundedBox>
        </group>

        {/* Continuous Roller Belt / Chain Drive Loop */}
        <mesh geometry={BELT_LOOP_GEO}>
          <meshStandardMaterial color="#272f3a" metalness={0.75} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
});
