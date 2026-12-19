import React from 'react';
import { StationProvider, PITCH_STEPS, useStationStore } from './store/useStationStore';
import { SceneCanvas } from './components/scene/SceneCanvas';
import { TopBar } from './components/hud/TopBar';
import { CameraPresetBar } from './components/hud/CameraPresetBar';
import { SpecCard } from './components/hud/SpecCard';
import { SimulationDrawer } from './components/hud/SimulationDrawer';
import { BusinessModelModal } from './components/hud/BusinessModelModal';
import { PitchModeStudio } from './components/hud/PitchModeStudio';

const AppShell: React.FC = () => {
  const { qualityMode, pitchMode, pitchStep, lang } = useStationStore();
  const step = PITCH_STEPS[pitchStep] ?? PITCH_STEPS[0];

  return (
    <main
      className={`relative w-screen h-screen overflow-hidden bg-[#0B1114] flex ${
        qualityMode === 'eco' && !pitchMode ? 'eco-mode' : ''
      }`}
    >
      {/* Persistent 3D Stage (never unmounts when toggling Pitch Mode!) */}
      <section className="relative flex-1 h-full min-w-0">
        <SceneCanvas />

        {pitchMode ? (
          <div className="pointer-events-none absolute top-4 left-4 z-20 flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-slate-950/85 backdrop-blur-md border border-white/15 shadow-xl">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="text-xs font-semibold tracking-tight text-white">ECOCHARGE</span>
            <span className="text-white/30">·</span>
            <span className="text-xs font-medium text-emerald-300">{step.title[lang]}</span>
          </div>
        ) : (
          <>
            <TopBar />
            <SpecCard />
            <SimulationDrawer />
            <CameraPresetBar />
            <BusinessModelModal />
          </>
        )}
      </section>

      {/* Right Split-Screen Presenter & Storyboard Panel */}
      {pitchMode && <PitchModeStudio />}
    </main>
  );
};

export function App() {
  return (
    <StationProvider>
      <AppShell />
    </StationProvider>
  );
}

export default App;
