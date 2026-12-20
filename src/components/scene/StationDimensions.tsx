import React from 'react';
import { Html, Line } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';

interface DimArrowProps {
  start: [number, number, number];
  end: [number, number, number];
  tickAxis: [number, number, number];
  label: string;
  sublabel?: string;
  color?: string;
  labelOffset?: [number, number, number];
}

const DimArrow: React.FC<DimArrowProps> = ({
  start,
  end,
  tickAxis,
  label,
  sublabel,
  color = '#10b981',
  labelOffset = [0, 0, 0],
}) => {
  const tickLen = 0.14;
  const tx = tickAxis[0] * tickLen;
  const ty = tickAxis[1] * tickLen;
  const tz = tickAxis[2] * tickLen;

  const mid: [number, number, number] = [
    (start[0] + end[0]) / 2 + labelOffset[0],
    (start[1] + end[1]) / 2 + labelOffset[1],
    (start[2] + end[2]) / 2 + labelOffset[2],
  ];

  return (
    <group>
      {/* Main CAD Dimension Line */}
      <Line points={[start, end]} color={color} lineWidth={2.2} />
      {/* End Ticks */}
      <Line
        points={[
          [start[0] - tx, start[1] - ty, start[2] - tz],
          [start[0] + tx, start[1] + ty, start[2] + tz],
        ]}
        color={color}
        lineWidth={2.2}
      />
      <Line
        points={[
          [end[0] - tx, end[1] - ty, end[2] - tz],
          [end[0] + tx, end[1] + ty, end[2] + tz],
        ]}
        color={color}
        lineWidth={2.2}
      />
      {/* End Dots */}
      <mesh position={start}>
        <sphereGeometry args={[0.032, 10, 10]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={end}>
        <sphereGeometry args={[0.032, 10, 10]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {/* High-Contrast Technical Measurement Pill */}
      <Html position={mid} center distanceFactor={10} zIndexRange={[20, 0]}>
        <div
          className="pointer-events-none select-none px-2.5 py-1 rounded-md border shadow-xl text-center whitespace-nowrap"
          style={{
            backgroundColor: 'rgba(6, 12, 20, 0.94)',
            borderColor: color,
          }}
        >
          <div className="text-[11px] font-mono font-bold tracking-tight text-white leading-tight">
            {label}
          </div>
          {sublabel && (
            <div className="text-[9px] font-sans font-medium text-emerald-300 leading-tight mt-0.5">
              {sublabel}
            </div>
          )}
        </div>
      </Html>
    </group>
  );
};

export const StationDimensions: React.FC = () => {
  const { showDimensions, lang } = useStationStore();

  if (!showDimensions) return null;

  const isFr = lang === 'fr';

  return (
    <group>
      {/* 1. Total Plinth Width (9.20 m along X) */}
      <DimArrow
        start={[-4.6, 0.08, 2.15]}
        end={[4.6, 0.08, 2.15]}
        tickAxis={[0, 0, 1]}
        label="9,20 m"
        sublabel={isFr ? 'Largeur totale socle' : 'Total Plinth Width'}
        color="#10b981"
        labelOffset={[0, 0.14, 0.12]}
      />

      {/* 2. Total Station Depth (3.40 m along Z, Right Side) */}
      <DimArrow
        start={[5.05, 0.08, -1.7]}
        end={[5.05, 0.08, 1.7]}
        tickAxis={[1, 0, 0]}
        label="3,40 m"
        sublabel={isFr ? 'Profondeur' : 'Depth'}
        color="#38bdf8"
        labelOffset={[0.32, 0.12, 0]}
      />

      {/* 3. Total Height to Solar Canopy Crown (3.55 m along Y, Left Side) */}
      <DimArrow
        start={[-4.95, 0.0, -0.52]}
        end={[-4.95, 3.55, -0.52]}
        tickAxis={[1, 0, 0]}
        label="3,55 m"
        sublabel={isFr ? 'Hauteur totale' : 'Total Height'}
        color="#f59e0b"
        labelOffset={[-0.45, 0, 0]}
      />

      {/* 4. Solar Canopy Width & Surface (8.76 m × 2.38 m, Top) */}
      <DimArrow
        start={[-4.38, 3.85, -0.08]}
        end={[4.38, 3.85, -0.08]}
        tickAxis={[0, 1, 0]}
        label="8,76 m × 2,38 m"
        sublabel={isFr ? '6 Panneaux · 2,4 kWc' : '6 Panels · 2.4 kWp'}
        color="#facc15"
        labelOffset={[0, 0.22, 0]}
      />

      {/* 5. Under-Canopy Headroom Clearance (2.85 m, Right Column) */}
      <DimArrow
        start={[3.48, 0.31, -0.34]}
        end={[3.48, 3.16, -0.34]}
        tickAxis={[1, 0, 0]}
        label="2,85 m"
        sublabel={isFr ? 'Hauteur libre' : 'Headroom'}
        color="#34d399"
        labelOffset={[0.42, 0, 0]}
      />

      {/* 6. Vehicle Bay Track Length (1.56 m, Scooter Bay Front) */}
      <DimArrow
        start={[1.95, 0.36, -0.66]}
        end={[1.95, 0.36, 0.9]}
        tickAxis={[1, 0, 0]}
        label="1,56 m"
        sublabel={isFr ? 'Rail sécurisé' : 'Locked Rail'}
        color="#38bdf8"
        labelOffset={[0.35, 0.15, 0]}
      />
    </group>
  );
};
