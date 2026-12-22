import React, { useMemo } from 'react';
import { Html } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import { createPcbTexture } from '../../utils/textures';

export const InternalElectronics: React.FC = () => {
  const { viewMode, explodeAmount, powerOutage, solarWatts, lang, bike, scooter } = useStationStore();
  const pcbTex = useMemo(() => createPcbTexture(), []);

  const showLabels =
    (viewMode === 'xray' || explodeAmount > 0.35) &&
    !(typeof window !== 'undefined' && (window as unknown as Record<string, unknown>).__ECO_CAPTURE_MODE__);
  const activeGlow = powerOutage ? 0.05 : 2.1;

  return (
    <group position={[0, 0.3, -0.05]}>
      {/* Internal Structural Galvanized Steel DIN Rack */}
      <mesh position={[-0.36, 1.35, 0]}>
        <boxGeometry args={[0.04, 2.5, 0.32]} />
        <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0.36, 1.35, 0]}>
        <boxGeometry args={[0.04, 2.5, 0.32]} />
        <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 1.35, -0.14]}>
        <boxGeometry args={[0.74, 2.5, 0.03]} />
        <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.4} />
      </mesh>

      {/* 1. MPPT SOLAR CHARGE CONTROLLER (Régulateur de charge - Sec. 2.2) */}
      <group position={[0, 2.22, 0.02]}>
        <mesh castShadow>
          <boxGeometry args={[0.56, 0.36, 0.18]} />
          <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.35} />
        </mesh>
        {/* Finned blue/silver aluminum heatsink */}
        {[-0.22, -0.14, -0.06, 0.02, 0.1, 0.18].map((fx, i) => (
          <mesh key={i} position={[fx, 0, -0.1]}>
            <boxGeometry args={[0.03, 0.34, 0.04]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.8} roughness={0.25} />
          </mesh>
        ))}
        {/* Live mini LCD screen */}
        <mesh position={[-0.1, 0.04, 0.095]}>
          <planeGeometry args={[0.2, 0.11]} />
          <meshStandardMaterial
            color="#0ea5e9"
            emissive="#0284c7"
            emissiveIntensity={powerOutage || solarWatts === 0 ? 0.1 : 1.5}
            toneMapped={false}
          />
        </mesh>
        {/* PV Status LED */}
        <mesh position={[0.16, 0.06, 0.095]}>
          <sphereGeometry args={[0.022, 12, 12]} />
          <meshStandardMaterial
            color="#22c55e"
            emissive="#22c55e"
            emissiveIntensity={solarWatts > 0 && !powerOutage ? activeGlow : 0.1}
            toneMapped={false}
          />
        </mesh>
        {showLabels && (
          <Html position={[0.48, 0.04, 0.04]} center distanceFactor={6} zIndexRange={[20, 0]}>
            <div className="px-2.5 py-0.5 rounded bg-slate-950/95 border border-sky-400/70 text-[10px] font-mono text-sky-300 whitespace-nowrap shadow-lg">
              {lang === 'fr' ? `2. Régulateur de charge (${solarWatts}W)` : `2. Solar Charge Controller (${solarWatts}W)`}
            </div>
          </Html>
        )}
        {/* Top PV DC Bus Entry Gland from Upper Solar Canopy */}
        <mesh position={[0, 0.32, 0]}>
          <cylinderGeometry args={[0.042, 0.042, 0.28, 12]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.25} />
        </mesh>
        {showLabels && (
          <Html position={[-0.46, 0.36, 0.04]} center distanceFactor={6} zIndexRange={[20, 0]}>
            <div className="px-2.5 py-0.5 rounded bg-slate-950/95 border border-yellow-400/80 text-[10px] font-mono text-yellow-300 whitespace-nowrap shadow-lg">
              {lang === 'fr' ? '1. Panneaux photovoltaïques ↓' : '1. Photovoltaic Panels ↓'}
            </div>
          </Html>
        )}
      </group>

      {/* 2. MICROCONTROLLER / PLC LOGIC BOARD + RFID/NFC + FAIL-SECURE RELAYS (Upper-Mid) */}
      <group position={[0, 1.66, 0.04]}>
        {/* PCB board */}
        <mesh>
          <boxGeometry args={[0.6, 0.44, 0.03]} />
          <meshStandardMaterial map={pcbTex} roughness={0.45} metalness={0.2} />
        </mesh>
        {/* Main ARM/PLC MCU IC */}
        <mesh position={[-0.12, 0.06, 0.03]}>
          <boxGeometry args={[0.14, 0.14, 0.03]} />
          <meshStandardMaterial color="#111827" roughness={0.4} metalness={0.3} />
        </mesh>
        {/* RFID/NFC RF Module */}
        <mesh position={[0.16, 0.08, 0.03]}>
          <boxGeometry args={[0.16, 0.12, 0.03]} />
          <meshStandardMaterial color="#1e3a8a" roughness={0.35} metalness={0.5} />
        </mesh>
        {/* 2 Fail-Secure Solenoid Relays (Copper Coil + Blue Housing) */}
        <mesh position={[-0.16, -0.13, 0.045]}>
          <boxGeometry args={[0.11, 0.09, 0.06]} />
          <meshStandardMaterial color="#0284c7" roughness={0.35} />
        </mesh>
        <mesh position={[-0.02, -0.13, 0.045]}>
          <boxGeometry args={[0.11, 0.09, 0.06]} />
          <meshStandardMaterial color="#0284c7" roughness={0.35} />
        </mesh>
        {/* DIN-Rail Circuit Breakers */}
        {[0.12, 0.2, 0.28].map((bx, idx) => (
          <group key={idx} position={[bx, -0.12, 0.05]}>
            <mesh>
              <boxGeometry args={[0.065, 0.13, 0.07]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.01, 0.04]}>
              <boxGeometry args={[0.035, 0.025, 0.025]} />
              <meshStandardMaterial color={powerOutage ? '#ef4444' : '#10b981'} />
            </mesh>
          </group>
        ))}
        {/* Surge Arrester (Parafoudre) & Copper Earth Grounding Terminal */}
        <mesh position={[-0.27, -0.12, 0.045]}>
          <boxGeometry args={[0.065, 0.13, 0.065]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.32} metalness={0.45} />
        </mesh>
        <mesh position={[0, -0.2, 0.06]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, 0.56, 10]} />
          <meshStandardMaterial color="#22c55e" roughness={0.4} />
        </mesh>
        {showLabels && (
          <Html position={[-0.5, 0.04, 0.06]} center distanceFactor={6} zIndexRange={[20, 0]}>
            <div className="px-2.5 py-0.5 rounded bg-slate-950/95 border border-amber-400/70 text-[10px] font-mono text-amber-300 whitespace-nowrap shadow-lg">
              {lang === 'fr'
                ? '4. Protections : Différentiel • Parafoudre • Terre • NFC'
                : '4. Protections: RCD • Surge Arrester • Earth • NFC'}
            </div>
          </Html>
        )}
      </group>

      {/* 3. DC-TO-AC 220V PURE SINE WAVE INVERTER & DC-DC CONVERTERS (Mid-Lower) */}
      <group position={[0, 1.06, 0.02]}>
        {/* 220V Inverter */}
        <mesh position={[-0.15, 0, 0]} castShadow>
          <boxGeometry args={[0.34, 0.42, 0.22]} />
          <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.3} />
        </mesh>
        {/* Cooling fan grille */}
        <mesh position={[-0.15, 0.05, 0.115]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.015, 20]} />
          <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[-0.15, -0.13, 0.115]}>
          <sphereGeometry args={[0.018, 10, 10]} />
          <meshStandardMaterial
            color="#22c55e"
            emissive="#22c55e"
            emissiveIntensity={powerOutage ? 0.05 : activeGlow}
            toneMapped={false}
          />
        </mesh>

        {/* DC-DC Step-Down Buck Converter (5V/12V/20V USB) */}
        <mesh position={[0.19, 0.02, 0.01]} castShadow>
          <boxGeometry args={[0.24, 0.34, 0.16]} />
          <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.32} />
        </mesh>
        {/* Copper toroid coils visible on buck module */}
        <mesh position={[0.19, 0.08, 0.095]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.04, 0.014, 10, 20]} />
          <meshStandardMaterial color="#d97706" metalness={0.88} roughness={0.22} />
        </mesh>
        <mesh position={[0.19, -0.05, 0.095]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.04, 0.014, 10, 20]} />
          <meshStandardMaterial color="#d97706" metalness={0.88} roughness={0.22} />
        </mesh>

        {showLabels && (
          <Html position={[0.5, 0, 0.06]} center distanceFactor={6} zIndexRange={[20, 0]}>
            <div className="px-2.5 py-0.5 rounded bg-slate-950/95 border border-cyan-400/70 text-[10px] font-mono text-cyan-300 whitespace-nowrap shadow-lg">
              {lang === 'fr'
                ? '5. Distribution : Onduleur 220V + DC-DC USB + Baies'
                : '5. Services: 220V Inverter + DC-DC USB + Bays'}
            </div>
          </Html>
        )}
      </group>

      {/* 4. LiFePO4 BATTERY STORAGE BANK (Bottom Bay) */}
      <group position={[0, 0.4, 0.0]}>
        {/* Modular 4-cell rack */}
        {[-0.22, -0.075, 0.075, 0.22].map((cx, i) => (
          <group key={i} position={[cx, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.13, 0.56, 0.26]} />
              <meshStandardMaterial color="#065f46" metalness={0.45} roughness={0.35} />
            </mesh>
            {/* Top copper busbars */}
            <mesh position={[0, 0.29, 0]}>
              <boxGeometry args={[0.11, 0.02, 0.16]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.9} roughness={0.2} />
            </mesh>
            {/* BMS LED pip */}
            <mesh position={[0, 0.21, 0.135]}>
              <boxGeometry args={[0.07, 0.025, 0.01]} />
              <meshStandardMaterial
                color="#4ade80"
                emissive="#22c55e"
                emissiveIntensity={powerOutage ? 0.12 : 2.0}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}

        {/* Dedicated Battery Compartment Ventilation Grille & Maintenance Lock */}
        <mesh position={[0, -0.04, 0.145]}>
          <boxGeometry args={[0.54, 0.14, 0.014]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.35} />
        </mesh>
        {[-0.2, -0.1, 0, 0.1, 0.2].map((vx, i) => (
          <mesh key={`v-${i}`} position={[vx, -0.04, 0.155]}>
            <boxGeometry args={[0.065, 0.018, 0.008]} />
            <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.28} />
          </mesh>
        ))}

        {showLabels && (
          <Html position={[0, -0.36, 0.18]} center distanceFactor={6} zIndexRange={[20, 0]}>
            <div className="px-2.5 py-0.5 rounded bg-slate-950/95 border border-emerald-400/80 text-[10px] font-mono text-emerald-300 whitespace-nowrap shadow-lg">
              {lang === 'fr'
                ? `3. Batteries de stockage (Ventilé · Accès maintenance · ${bike.stage === 'charging' || scooter.stage === 'charging' ? 'ACTIF' : 'PRÊT'})`
                : `3. Storage Batteries (Ventilated · Maintenance Lock · ${bike.stage === 'charging' || scooter.stage === 'charging' ? 'ACTIVE' : 'READY'})`}
            </div>
          </Html>
        )}
      </group>

      {/* Color-coded internal power bus wiring */}
      <mesh position={[-0.27, 1.35, 0.09]}>
        <cylinderGeometry args={[0.012, 0.012, 2.15, 8]} />
        <meshStandardMaterial color="#ef4444" roughness={0.4} />
      </mesh>
      <mesh position={[0.27, 1.35, 0.09]}>
        <cylinderGeometry args={[0.012, 0.012, 2.15, 8]} />
        <meshStandardMaterial color="#0f172a" roughness={0.4} />
      </mesh>
    </group>
  );
};
