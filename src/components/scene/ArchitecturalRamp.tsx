import React, { useMemo } from 'react';
import * as THREE from 'three';
import { NORMAL_MED, NORMAL_SUBTLE, useAnodizedBrushedMetalPbr, useCachedImagePbrSet } from '../../utils/pbrMaps';

interface ArchitecturalRampProps {
  /** Bay-local Z where the ramp meets the plinth front edge (stationZ = 1.70 -> bayLocalZ = 1.62) */
  startZ?: number;
  /** Horizontal run length of the wedge ramp (meters) */
  runLength?: number;
  /** Vertical drop from plinth top (bay y = 0) down to plaza (bay y = -0.41) */
  dropHeight?: number;
  /** Width of the vehicle ramp body */
  width?: number;
  /** Optional integrated solid pedestrian side-lane directly under the rider walking beside the vehicle */
  pedestrianSide?: 'left' | 'right';
  /** Width of the integrated pedestrian side-lane (meters) */
  pedestrianWidth?: number;
  statusColor: string;
  glowIntensity: number;
}

/**
 * Solid architectural brushed-metal & anti-slip wedge access ramp flush against the station plinth,
 * with an optional flush stone pedestrian lane so riders pushing bikes/scooters NEVER step on air.
 */
export const ArchitecturalRamp: React.FC<ArchitecturalRampProps> = React.memo(
  ({
    startZ = 1.62,
    runLength = 1.16,
    dropHeight = 0.41,
    width = 0.72,
    pedestrianSide,
    pedestrianWidth = 0.62,
    statusColor,
    glowIntensity,
  }) => {
    const anodizedPbr = useAnodizedBrushedMetalPbr(1, 1);
    const pedConcretePbr = useCachedImagePbrSet('/textures/concrete_plinth_albedo.jpg', {
      strength: 2.0,
      repeatX: 1,
      repeatY: 2,
      roughnessMin: 0.78,
      roughnessMax: 0.96,
      fallbackColor: '#7a8088',
    });

    const { wedgeGeo, pedWedgeGeo, curbGeo, slopeAngle, slopeLen, midY, midZ } = useMemo(() => {
      // 2D cross-section in (zLocal, yLocal), extruded along X then centered at X = 0
      const shape = new THREE.Shape();
      shape.moveTo(0, -dropHeight);
      shape.lineTo(runLength, -dropHeight);
      shape.lineTo(runLength, -dropHeight + 0.014); // Crisp beveled plaza lip
      shape.lineTo(0.06, 0.002); // Smooth transition shoulder into plinth deck
      shape.lineTo(0, 0.002);
      shape.closePath();

      const extruded = new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      });
      extruded.rotateY(-Math.PI / 2);
      extruded.translate(width * 0.5, 0, 0);
      extruded.computeVertexNormals();

      const pedExtruded = pedestrianSide
        ? (() => {
            const g = new THREE.ExtrudeGeometry(shape, {
              depth: pedestrianWidth,
              bevelEnabled: true,
              bevelThickness: 0.006,
              bevelSize: 0.006,
              bevelSegments: 2,
            });
            g.rotateY(-Math.PI / 2);
            g.translate(pedestrianWidth * 0.5, 0, 0);
            g.computeVertexNormals();
            return g;
          })()
        : null;

      // Side curb wedge profile slightly taller (+0.024m) along the outer edges
      const curbShape = new THREE.Shape();
      curbShape.moveTo(0, -dropHeight);
      curbShape.lineTo(runLength, -dropHeight);
      curbShape.lineTo(runLength, -dropHeight + 0.024);
      curbShape.lineTo(0.05, 0.026);
      curbShape.lineTo(0, 0.026);
      curbShape.closePath();

      const curbW = 0.044;
      const curb = new THREE.ExtrudeGeometry(curbShape, {
        depth: curbW,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      });
      curb.rotateY(-Math.PI / 2);
      curb.translate(curbW * 0.5, 0, 0);
      curb.computeVertexNormals();

      const effRun = runLength - 0.06;
      const effDrop = dropHeight - 0.012;
      const angle = Math.atan2(effDrop, effRun);
      const len = Math.hypot(effRun, effDrop);

      return {
        wedgeGeo: extruded,
        pedWedgeGeo: pedExtruded,
        curbGeo: curb,
        slopeAngle: angle,
        slopeLen: len,
        midY: -dropHeight + 0.014 + effDrop * 0.5,
        midZ: 0.06 + effRun * 0.5,
      };
    }, [runLength, dropHeight, width, pedestrianSide, pedestrianWidth]);

    const cleatOffsets = useMemo(() => {
      const arr: number[] = [];
      const count = 8;
      for (let i = 0; i < count; i++) {
        arr.push(((i + 0.5) / count - 0.5) * (slopeLen * 0.84));
      }
      return arr;
    }, [slopeLen]);

    const halfW = width * 0.5;
    const pedOffsetX =
      pedestrianSide === 'left'
        ? -(halfW + pedestrianWidth * 0.5)
        : pedestrianSide === 'right'
          ? halfW + pedestrianWidth * 0.5
          : 0;
    const leftCurbX = pedestrianSide === 'left' ? -(halfW + pedestrianWidth + 0.012) : -halfW - 0.012;
    const rightCurbX = pedestrianSide === 'right' ? halfW + pedestrianWidth + 0.012 : halfW + 0.012;

    return (
      <group position={[0, 0, startZ]}>
        {/* Solid Architectural Tapered Wedge Vehicle Track Body */}
        <mesh geometry={wedgeGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color="#2b3340"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.76}
            roughness={0.34}
          />
        </mesh>

        {/* Integrated Flush Precast Architectural Concrete Pedestrian Side-Walkway (normal textured concrete!) */}
        {pedWedgeGeo && (
          <group position={[pedOffsetX, 0, 0]}>
            <mesh geometry={pedWedgeGeo} castShadow receiveShadow>
              <meshStandardMaterial
                color="#8c9198"
                map={pedConcretePbr.map}
                normalMap={pedConcretePbr.normalMap}
                normalScale={NORMAL_MED}
                roughnessMap={pedConcretePbr.roughnessMap}
                roughness={0.86}
                metalness={0.04}
              />
            </mesh>
            {/* Subtle matte dark rubber anti-slip grip strips along pedestrian ramp lane */}
            <group position={[0, midY + 0.008, midZ]} rotation={[slopeAngle, 0, 0]}>
              {cleatOffsets.map((cz, i) => (
                <mesh key={i} position={[0, 0.005, cz]} receiveShadow>
                  <boxGeometry args={[pedestrianWidth * 0.76, 0.004, 0.015]} />
                  <meshStandardMaterial color="#3c434d" roughness={0.75} metalness={0.12} />
                </mesh>
              ))}
            </group>
          </group>
        )}

        {/* Brushed Titanium Architectural Outer Side Curbs */}
        {[leftCurbX, rightCurbX].map((cx, idx) => (
          <mesh key={idx} geometry={curbGeo} position={[cx, 0, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              color="#7b8798"
              metalness={0.86}
              roughness={0.26}
            />
          </mesh>
        ))}

        {/* Inclined Top Surface Assembly (Non-slip track + traction cleats + flush LED guides) */}
        <group position={[0, midY + 0.008, midZ]} rotation={[slopeAngle, 0, 0]}>
          {/* Matte Anti-Slip Dark Rubber Wheel Track */}
          <mesh position={[0, 0.004, 0]} receiveShadow>
            <boxGeometry args={[width * 0.44, 0.008, slopeLen * 0.94]} />
            <meshStandardMaterial color="#151a22" roughness={0.82} metalness={0.12} />
          </mesh>

          {/* Machined Brushed Stainless Anti-Slip Traction Cleats */}
          {cleatOffsets.map((cz, i) => (
            <mesh key={i} position={[0, 0.010, cz]} receiveShadow>
              <boxGeometry args={[width * 0.68, 0.006, 0.018]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.28} />
            </mesh>
          ))}

          {/* Flush Illuminated Status Guide Strips */}
          {[-width * 0.36, width * 0.36].map((lx, i) => (
            <mesh key={i} position={[lx, 0.009, 0]}>
              <boxGeometry args={[0.018, 0.007, slopeLen * 0.92]} />
              <meshStandardMaterial
                color={statusColor}
                emissive={statusColor}
                emissiveIntensity={glowIntensity * 0.9}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
      </group>
    );
  }
);
