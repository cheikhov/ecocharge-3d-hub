import React from 'react';
import { StationProvider } from './store/useStationStore';
import { SceneCanvas } from './components/scene/SceneCanvas';
import { TopBar } from './components/hud/TopBar';
import { CameraPresetBar } from './components/hud/CameraPresetBar';
import { SpecCard } from './components/hud/SpecCard';
import { SimulationDrawer } from './components/hud/SimulationDrawer';
import { BusinessModelModal } from './components/hud/BusinessModelModal';

export function App() {
  return (
    <StationProvider>
      <main className="relative w-screen h-screen overflow-hidden bg-[#0B1114]">
        <SceneCanvas />
        <TopBar />
        <SpecCard />
        <SimulationDrawer />
        <CameraPresetBar />
        <BusinessModelModal />
      </main>
    </StationProvider>
  );
}

export default App;
