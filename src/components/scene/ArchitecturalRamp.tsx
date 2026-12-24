import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { NORMAL_SUBTLE, useCachedImagePbrSet } from '../../utils/pbrMaps';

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

const ANODIZED_OBSIDIAN = '#252c35';
// Unified dark-charcoal honed basalt matching BasePlinth station deck & steps seamlessly!
const BASALT_SLOPE = '#39414d';
const CONCRETE_LANE = '#3b434f';
const RUBBER_SLATE = '#1d232b';

/**
 * Generates a lightweight 128x256 procedural anti-slip grooved rubber channel texture
 * (matte dark-slate base with fine horizontal grip ribs) for the bike/scooter ramp track.
 */
function createGroovedRubberTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const W = 128;
  const H = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = RUBBER_SLATE;
  ctx.fillRect(0, 0, W, H);
  rCtx.fillStyle = 'rgb(236,236,236)';
  rCtx.fillRect(0, 0, W, H);

  // Subtle precision transverse grip grooves
  for (let y = 0; y < H; y += 8) {
    ctx.fillStyle = '#151a21';
    ctx.fillRect(0, y, W, 3);
    ctx.fillStyle = '#272f39';
    ctx.fillRect(0, y + 3, W, 1.5);

    rCtx.fillStyle = 'rgb(248,248,248)';
    rCtx.fillRect(0, y, W, 3);
    rCtx.fillStyle = 'rgb(218,218,218)';
    rCtx.fillRect(0, y + 3, W, 1.5);
  }

  // Subtle longitudinal side drainage channels
  ctx.fillStyle = '#141920';
  ctx.fillRect(6, 0, 3, H);
  ctx.fillRect(W - 9, 0, 3, H);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 2.2);
  map.anisotropy = 4;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 2.2);
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}

/**
 * Integrated monolithic architectural ramp flush against the station plinth:
 * - Honed dark-basalt wheel ramp body with matte dark-slate anti-slip grooved rubber center channel
 * - Optional seamless honed warm-grey architectural concrete pedestrian lane (matching BasePlinth steps!)
 * - Slim anodized obsidian bevel curbs & razor-thin emerald guide strips
 * Smoothly tapers flush into courtyard ground (stationZ = 2.86) and platform top (stationZ = 1.70).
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
    // Exact same honed architectural concrete texture as BasePlinth steps (zero travertine/brick!)
    const concretePbr = useCachedImagePbrSet('/textures/concrete_plinth_albedo.jpg', {
      strength: 0.55,
      repeatX: 1,
      repeatY: 2,
      roughnessMin: 0.85,
      roughnessMax: 0.95,
      fallbackColor: CONCRETE_LANE,
    });

    const rubberTex = useMemo(() => createGroovedRubberTextures(), []);

    const {
      wedgeGeo,
      pedWedgeGeo,
      curbGeo,
      dividerGeo,
      rubberGeo,
      guideStripGeo,
      slopeAngle,
      midY,
      midZ,
    } = useMemo(() => {
      // 2D cross-section in (zLocal, yLocal), extruded along X then centered at X = 0
      const shape = new THREE.Shape();
      shape.moveTo(0, -dropHeight);
      shape.lineTo(runLength, -dropHeight);
      shape.lineTo(runLength, -dropHeight + 0.014); // Crisp beveled plaza lip flush at ground
      shape.lineTo(0.06, 0.002); // Smooth transition shoulder into plinth deck
      shape.lineTo(0, 0.002);
      shape.closePath();

      const extruded = new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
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

      // Sleek anodized obsidian outer bevel curb (+0.022m subtle edge)
      const curbShape = new THREE.Shape();
      curbShape.moveTo(0, -dropHeight);
      curbShape.lineTo(runLength, -dropHeight);
      curbShape.lineTo(runLength, -dropHeight + 0.019);
      curbShape.lineTo(0.05, 0.022);
      curbShape.lineTo(0, 0.022);
      curbShape.closePath();

      const curbW = 0.032;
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

      // Ultra-slim flush anodized divider seam between vehicle ramp & pedestrian lane
      const dividerShape = new THREE.Shape();
      dividerShape.moveTo(0, -dropHeight);
      dividerShape.lineTo(runLength, -dropHeight);
      dividerShape.lineTo(runLength, -dropHeight + 0.0155);
      dividerShape.lineTo(0.06, 0.004);
      dividerShape.lineTo(0, 0.004);
      dividerShape.closePath();

      const dividerW = 0.016;
      const divider = new THREE.ExtrudeGeometry(dividerShape, {
        depth: dividerW,
        bevelEnabled: false,
      });
      divider.rotateY(-Math.PI / 2);
      divider.translate(dividerW * 0.5, 0, 0);
      divider.computeVertexNormals();

      const effRun = runLength - 0.06;
      const effDrop = dropHeight - 0.012;
      const angle = Math.atan2(effDrop, effRun);
      const len = Math.hypot(effRun, effDrop);

      // Grooved anti-slip rubber center channel + razor-thin emerald guide strips
      const rubber = new THREE.BoxGeometry(width * 0.52, 0.005, len * 0.94);
      const guideStrip = new THREE.BoxGeometry(0.012, 0.004, len * 0.92);

      return {
        wedgeGeo: extruded,
        pedWedgeGeo: pedExtruded,
        curbGeo: curb,
        dividerGeo: divider,
        rubberGeo: rubber,
        guideStripGeo: guideStrip,
        slopeAngle: angle,
        midY: -dropHeight + 0.014 + effDrop * 0.5,
        midZ: 0.06 + effRun * 0.5,
      };
    }, [runLength, dropHeight, width, pedestrianSide, pedestrianWidth]);

    // Dispose all procedural geometries & canvas textures cleanly on unmount or prop change
    useEffect(() => {
      return () => {
        wedgeGeo.dispose();
        pedWedgeGeo?.dispose();
        curbGeo.dispose();
        dividerGeo.dispose();
        rubberGeo.dispose();
        guideStripGeo.dispose();
      };
    }, [wedgeGeo, pedWedgeGeo, curbGeo, dividerGeo, rubberGeo, guideStripGeo]);

    useEffect(() => {
      return () => {
        rubberTex.map.dispose();
        rubberTex.roughnessMap.dispose();
      };
    }, [rubberTex]);

    const halfW = width * 0.5;
    const pedOffsetX =
      pedestrianSide === 'left'
        ? -(halfW + pedestrianWidth * 0.5)
        : pedestrianSide === 'right'
          ? halfW + pedestrianWidth * 0.5
          : 0;
    const dividerX =
      pedestrianSide === 'left' ? -halfW : pedestrianSide === 'right' ? halfW : null;
    const leftCurbX =
      pedestrianSide === 'left' ? -(halfW + pedestrianWidth + 0.01) : -halfW - 0.01;
    const rightCurbX =
      pedestrianSide === 'right' ? halfW + pedestrianWidth + 0.01 : halfW + 0.01;

    return (
      <group position={[0, 0, startZ]}>
        {/* Integrated Monolithic Dark-Basalt Vehicle Wheel Ramp Body */}
        <mesh geometry={wedgeGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color={BASALT_SLOPE}
            map={concretePbr.map}
            normalMap={concretePbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={concretePbr.roughnessMap}
            metalness={0.04}
            roughness={0.88}
            envMapIntensity={0.38}
          />
        </mesh>

        {/* Seamless Honed Architectural Concrete Pedestrian Side-Lane (matches BasePlinth steps!) */}
        {pedWedgeGeo && (
          <mesh geometry={pedWedgeGeo} position={[pedOffsetX, 0, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              color={CONCRETE_LANE}
              map={concretePbr.map}
              normalMap={concretePbr.normalMap}
              normalScale={NORMAL_SUBTLE}
              roughnessMap={concretePbr.roughnessMap}
              roughness={0.9}
              metalness={0.04}
              envMapIntensity={0.42}
            />
          </mesh>
        )}

        {/* Flush Anodized Obsidian Seam Divider between Wheel Channel & Pedestrian Walkway */}
        {dividerX !== null && (
          <mesh geometry={dividerGeo} position={[dividerX, 0, 0]} receiveShadow>
            <meshStandardMaterial
              color={ANODIZED_OBSIDIAN}
              roughness={0.34}
              metalness={0.72}
              envMapIntensity={0.95}
              polygonOffset
              polygonOffsetFactor={-1}
            />
          </mesh>
        )}

        {/* Slim Anodized Obsidian Outer Bevel Curbs */}
        {[leftCurbX, rightCurbX].map((cx, idx) => (
          <mesh key={idx} geometry={curbGeo} position={[cx, 0, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              color={ANODIZED_OBSIDIAN}
              roughness={0.34}
              metalness={0.72}
              envMapIntensity={0.95}
            />
          </mesh>
        ))}

        {/* Matte Dark-Slate Grooved Rubber Anti-Slip Channel & Razor-Thin Emerald Guide Strips */}
        <group position={[0, midY + 0.0065, midZ]} rotation={[slopeAngle, 0, 0]}>
          <mesh geometry={rubberGeo} position={[0, 0.0025, 0]} receiveShadow>
            <meshStandardMaterial
              map={rubberTex.map}
              roughnessMap={rubberTex.roughnessMap}
              roughness={0.93}
              metalness={0.0}
              envMapIntensity={0.22}
              polygonOffset
              polygonOffsetFactor={-1}
            />
          </mesh>
          {[-width * 0.37, width * 0.37].map((lx, i) => (
            <mesh key={i} geometry={guideStripGeo} position={[lx, 0.004, 0]}>
              <meshStandardMaterial
                color={statusColor}
                emissive={statusColor}
                emissiveIntensity={glowIntensity * 0.72}
                toneMapped={false}
                polygonOffset
                polygonOffsetFactor={-2}
              />
            </mesh>
          ))}
        </group>
      </group>
    );
  }
);
