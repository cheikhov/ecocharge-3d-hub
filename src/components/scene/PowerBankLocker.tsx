import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Html, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import gsap from 'gsap';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_MED, useCachedImagePbrSet } from '../../utils/pbrMaps';
import { createPowerBankHeaderTexture, createPcbTexture } from '../../utils/textures';

const PowerBankModule: React.FC<{
  position: [number, number, number];
  status: 'available' | 'rented' | 'recharging';
  soc: number;
  powerOutage: boolean;
  hiddenForInspect?: boolean;
}> = ({ position, status, soc, powerOutage, hiddenForInspect = false }) => {
  const unitRef = useRef<THREE.Group>(null);
  const prevStatus = useRef(status);

  useEffect(() => {
    if (!unitRef.current) return;
    if (prevStatus.current === status) {
      unitRef.current.position.z = status === 'rented' ? 0.36 : 0;
      unitRef.current.position.y = status === 'rented' ? -0.025 : 0;
      return;
    }
    prevStatus.current = status;

    const tl = gsap.timeline();
    if (status === 'rented') {
      tl.to(unitRef.current.position, {
        z: 0.36,
        y: -0.025,
        duration: 0.5,
        delay: 0.38,
        ease: 'back.out(1.25)',
      });
    } else {
      tl.to(unitRef.current.position, {
        z: 0,
        y: 0,
        duration: 0.42,
        delay: 0.32,
        ease: 'power2.inOut',
      });
    }
    return () => {
      tl.kill();
    };
  }, [status]);

  const litBars = Math.max(1, Math.ceil((soc / 100) * 4));
  const ledColor = status === 'rented' ? '#f59e0b' : status === 'recharging' ? '#38bdf8' : '#3b82f6';

  return (
    <group position={position}>
      <mesh position={[0, 0, -0.08]}>
        <boxGeometry args={[0.16, 0.36, 0.04]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} />
      </mesh>

      {!hiddenForInspect && (
        <group ref={unitRef}>
          <RoundedBox args={[0.135, 0.33, 0.14]} radius={0.016} smoothness={3} castShadow>
            <meshStandardMaterial color="#1f2937" metalness={0.58} roughness={0.3} />
          </RoundedBox>
          <mesh position={[0, 0.168, 0]}>
            <boxGeometry args={[0.125, 0.015, 0.12]} />
            <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.22} />
          </mesh>
          {[0, 1, 2, 3].map((pip) => {
            const active = !powerOutage && pip < litBars;
            return (
              <mesh key={pip} position={[0.042, -0.09 + pip * 0.06, 0.072]}>
                <boxGeometry args={[0.018, 0.036, 0.008]} />
                <meshStandardMaterial
                  color={active ? ledColor : '#334155'}
                  emissive={active ? ledColor : '#000000'}
                  emissiveIntensity={active ? 2.4 : 0}
                  toneMapped={false}
                />
              </mesh>
            );
          })}
        </group>
      )}
    </group>
  );
};

const HeroPowerBankInspector: React.FC<{
  visible: boolean;
  exploded: boolean;
  lang: 'fr' | 'en';
}> = ({ visible, exploded, lang }) => {
  const rootRef = useRef<THREE.Group>(null);
  const frontShellRef = useRef<THREE.Group>(null);
  const backShellRef = useRef<THREE.Group>(null);
  const pcbTex = useMemo(() => createPcbTexture(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!rootRef.current) return;

    const targetScale = visible ? 1 : 0.001;
    const targetZ = visible ? 0.68 : 0.04;
    const targetY = visible ? 0.98 + Math.sin(state.clock.elapsedTime * 2) * 0.014 : 1.07;

    const nextS = THREE.MathUtils.damp(rootRef.current.scale.x, targetScale, 7, dt);
    rootRef.current.scale.setScalar(nextS);
    rootRef.current.position.z = THREE.MathUtils.damp(rootRef.current.position.z, targetZ, 6, dt);
    rootRef.current.position.y = THREE.MathUtils.damp(rootRef.current.position.y, targetY, 6, dt);
    rootRef.current.visible = nextS > 0.02;

    if (visible) {
      rootRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.65) * 0.36;
    }

    const splitOffset = exploded ? 0.13 : 0;
    if (frontShellRef.current) {
      frontShellRef.current.position.z = THREE.MathUtils.damp(frontShellRef.current.position.z, splitOffset, 7, dt);
    }
    if (backShellRef.current) {
      backShellRef.current.position.z = THREE.MathUtils.damp(backShellRef.current.position.z, -splitOffset, 7, dt);
    }
  });

  return (
    <group ref={rootRef} position={[-0.02, 1.0, 0.04]} scale={0.001}>
      {/* Soft turntable halo glow */}
      {visible && <pointLight position={[0, 0.18, 0.3]} color="#e0f2fe" intensity={1.1} distance={2.2} />}

      {/* Front Half of Anodized Aluminum Casing */}
      <group ref={frontShellRef}>
        <RoundedBox args={[0.24, 0.48, 0.095]} radius={0.024} smoothness={4} position={[0, 0, 0.045]} castShadow>
          <meshStandardMaterial color="#1f2937" metalness={0.72} roughness={0.28} />
        </RoundedBox>
        {/* 4 SoC LED Bars + Power Button */}
        {[0, 1, 2, 3].map((pip) => (
          <mesh key={pip} position={[0.068, -0.09 + pip * 0.06, 0.095]}>
            <boxGeometry args={[0.024, 0.04, 0.008]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.3} toneMapped={false} />
          </mesh>
        ))}
        {/* Tactile Side Button */}
        <mesh position={[0.122, 0.12, 0.02]}>
          <boxGeometry args={[0.014, 0.045, 0.028]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
        </mesh>
      </group>

      {/* Back Half of Anodized Aluminum Casing */}
      <group ref={backShellRef}>
        <RoundedBox args={[0.24, 0.48, 0.095]} radius={0.024} smoothness={4} position={[0, 0, -0.045]} castShadow>
          <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.3} />
        </RoundedBox>
      </group>

      {/* Internal Core: Revealed when powerBankExploded = true */}
      {/* Top Brushed USB-C PD + USB-A Port Cap */}
      <RoundedBox args={[0.21, 0.036, 0.15]} radius={0.01} smoothness={2} position={[0, 0.235, 0]}>
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.22} />
      </RoundedBox>
      {/* USB-C PD Port */}
      <mesh position={[-0.045, 0.254, 0]}>
        <boxGeometry args={[0.046, 0.008, 0.022]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      {/* USB-A Port */}
      <mesh position={[0.045, 0.254, 0]}>
        <boxGeometry args={[0.068, 0.01, 0.032]} />
        <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.8} />
      </mesh>

      {/* Internal USB-C PD Fast-Charge PCB */}
      <group position={[0, 0.15, 0]}>
        <mesh>
          <boxGeometry args={[0.18, 0.09, 0.018]} />
          <meshStandardMaterial map={pcbTex} roughness={0.4} metalness={0.2} />
        </mesh>
        {/* Copper Inductor Coil */}
        <mesh position={[-0.045, 0, 0.016]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.02, 0.007, 8, 16]} />
          <meshStandardMaterial color="#d97706" metalness={0.9} roughness={0.2} />
        </mesh>
        {/* PD Controller IC */}
        <mesh position={[0.04, 0, 0.014]}>
          <boxGeometry args={[0.045, 0.045, 0.012]} />
          <meshStandardMaterial color="#090d12" roughness={0.35} />
        </mesh>
      </group>

      {/* Twin High-Density 21700 Li-Ion Cylindrical Cells */}
      {[-0.052, 0.052].map((cx, i) => (
        <group key={i} position={[cx, -0.055, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.044, 0.044, 0.28, 24]} />
            <meshStandardMaterial color="#10b981" metalness={0.35} roughness={0.35} />
          </mesh>
          {/* Nickel positive & negative terminals */}
          <mesh position={[0, 0.144, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.01, 16]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh position={[0, -0.144, 0]}>
            <cylinderGeometry args={[0.036, 0.036, 0.008, 16]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.25} />
          </mesh>
        </group>
      ))}

      {visible && exploded && (
        <Html position={[0, -0.32, 0]} center>
          <div className="apple-glass px-3 py-1 rounded-full text-[11px] font-medium text-white whitespace-nowrap pointer-events-none">
            {lang === 'fr' ? '2 × Cellules 21700 • PCB USB-C PD 22.5W' : '2 × 21700 Li-Ion Cells • 22.5W USB-C PD PCB'}
          </div>
        </Html>
      )}
    </group>
  );
};

export const PowerBankLocker: React.FC = () => {
  const {
    lang,
    powerBanks,
    powerOutage,
    viewMode,
    lockerDoorOpen,
    toggleLockerDoor,
    inspectingPowerBank,
    powerBankExploded,
  } = useStationStore();

  const headerTex = useMemo(() => createPowerBankHeaderTexture(lang), [lang]);
  const metalPbr = useCachedImagePbrSet('/textures/brushed_metal_albedo.jpg', {
    strength: 1.5,
    invertRoughness: true,
    repeatX: 1,
    repeatY: 2,
    roughnessMin: 0.22,
    roughnessMax: 0.48,
    fallbackColor: '#cbd5e1',
  });
  const isXray = viewMode === 'xray';

  const doorPivotRef = useRef<THREE.Group>(null);
  const [pulseOpen, setPulseOpen] = useState(false);
  const rentedSignature = powerBanks.map((p) => (p.status === 'rented' ? '1' : '0')).join('');
  const prevSigRef = useRef(rentedSignature);

  // Brief automatic open/close when renting/returning while manual door switch is closed
  useEffect(() => {
    if (prevSigRef.current === rentedSignature) return;
    prevSigRef.current = rentedSignature;
    if (lockerDoorOpen || inspectingPowerBank) return;

    setPulseOpen(true);
    const id = window.setTimeout(() => setPulseOpen(false), 1150);
    return () => window.clearTimeout(id);
  }, [inspectingPowerBank, lockerDoorOpen, rentedSignature]);

  const shouldDoorBeOpen = lockerDoorOpen || inspectingPowerBank || pulseOpen;

  useEffect(() => {
    if (!doorPivotRef.current) return;
    gsap.to(doorPivotRef.current.rotation, {
      y: shouldDoorBeOpen ? -Math.PI * 0.62 : 0,
      duration: 0.55,
      ease: shouldDoorBeOpen ? 'power3.out' : 'power2.inOut',
    });
  }, [shouldDoorBeOpen]);

  const slotPositions: Array<[number, number, number]> = [
    [-0.24, 1.07, 0.03],
    [0.0, 1.07, 0.03],
    [0.24, 1.07, 0.03],
    [-0.24, 0.62, 0.03],
    [0.0, 0.62, 0.03],
    [0.24, 0.62, 0.03],
  ];

  return (
    <group position={[2.68, 0.31, -0.05]}>
      {/* Main beveled brushed aluminum cabinet housing */}
      <RoundedBox
        args={[0.96, 1.76, 0.34]}
        radius={0.03}
        smoothness={2}
        position={[0, 0.88, -0.1]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#cfd6df"
          map={metalPbr.map}
          normalMap={metalPbr.normalMap}
          normalScale={NORMAL_MED}
          roughnessMap={metalPbr.roughnessMap}
          roughness={0.42}
          metalness={0.55}
          transparent={isXray}
          opacity={isXray ? 0.22 : 1}
        />
      </RoundedBox>

      {/* Dark recessed illuminated interior */}
      <mesh position={[0, 0.84, 0.01]}>
        <boxGeometry args={[0.8, 1.08, 0.16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} metalness={0.2} />
      </mesh>

      {/* Interior LED Light Strip that illuminates the bays when door opens */}
      {!powerOutage && (
        <mesh position={[0, 1.35, 0.05]}>
          <boxGeometry args={[0.72, 0.018, 0.025]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive="#bae6fd"
            emissiveIntensity={shouldDoorBeOpen ? 2.4 : 0.9}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Center shelf divider */}
      <mesh position={[0, 0.84, 0.04]}>
        <boxGeometry args={[0.8, 0.03, 0.2]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.65} roughness={0.3} />
      </mesh>

      {/* Top Dark Header Sign */}
      <RoundedBox args={[0.84, 0.3, 0.04]} radius={0.014} smoothness={2} position={[0, 1.56, 0.08]}>
        <meshStandardMaterial color="#111827" roughness={0.4} metalness={0.5} />
      </RoundedBox>
      <mesh position={[0, 1.56, 0.102]}>
        <planeGeometry args={[0.8, 0.27]} />
        <meshStandardMaterial
          map={headerTex}
          emissiveMap={headerTex}
          emissive="#ffffff"
          emissiveIntensity={powerOutage ? 0.08 : 0.72}
          roughness={0.25}
        />
      </mesh>

      {/* 6 Modular Portable Power Banks */}
      {powerBanks.map((pb, idx) => (
        <PowerBankModule
          key={pb.id}
          position={slotPositions[idx]}
          status={pb.status}
          soc={pb.soc}
          powerOutage={powerOutage}
          hiddenForInspect={inspectingPowerBank && idx === 0}
        />
      ))}

      {/* Hero Close-Up Openable Power Bank Inspector */}
      <HeroPowerBankInspector visible={inspectingPowerBank} exploded={powerBankExploded} lang={lang} />

      {/* Left-Edge Metallic Hinge Pins */}
      {[-0.36, 0.36].map((hy, idx) => (
        <mesh key={idx} position={[-0.415, 0.84 + hy, 0.155]}>
          <cylinderGeometry args={[0.014, 0.014, 0.07, 10]} />
          <meshStandardMaterial color="#64748b" metalness={0.88} roughness={0.22} />
        </mesh>
      ))}

      {/* Clickable Hinged Glass Display Door (pivots from left edge x = -0.41) */}
      <group
        ref={doorPivotRef}
        position={[-0.41, 0.84, 0.155]}
        onClick={(e) => {
          e.stopPropagation();
          toggleLockerDoor();
        }}
      >
        <group position={[0.41, 0, 0]}>
          <mesh>
            <boxGeometry args={[0.82, 1.1, 0.014]} />
            <meshPhysicalMaterial
              color="#e2e8f0"
              transparent
              opacity={0.18}
              roughness={0.08}
              metalness={0.1}
              clearcoat={1}
              reflectivity={0.9}
            />
          </mesh>
          <mesh position={[0, 0.55, 0.006]}>
            <boxGeometry args={[0.84, 0.035, 0.02]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.55, 0.006]}>
            <boxGeometry args={[0.84, 0.035, 0.02]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.3} />
          </mesh>
          <RoundedBox args={[0.035, 0.12, 0.03]} radius={0.008} smoothness={2} position={[0.37, 0, 0.022]}>
            <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
          </RoundedBox>
          <mesh position={[0.37, 0.09, 0.024]}>
            <sphereGeometry args={[0.012, 10, 10]} />
            <meshStandardMaterial
              color={shouldDoorBeOpen ? '#38bdf8' : '#22c55e'}
              emissive={shouldDoorBeOpen ? '#38bdf8' : '#22c55e'}
              emissiveIntensity={2.2}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
};
