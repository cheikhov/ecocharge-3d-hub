import React from 'react';
import { StationProvider, useStationStore } from './store/useStationStore';
import { SceneCanvas } from './components/scene/SceneCanvas';
import { TopBar } from './components/hud/TopBar';
import { CameraPresetBar } from './components/hud/CameraPresetBar';
import { SpecCard } from './components/hud/SpecCard';
import { SimulationDrawer } from './components/hud/SimulationDrawer';
import { BusinessModelModal } from './components/hud/BusinessModelModal';

const AppShell: React.FC = () => {
  const { qualityMode } = useStationStore();
  return (
    <main className={`relative w-screen h-screen overflow-hidden bg-[#0B1114] ${qualityMode === 'eco' ? 'eco-mode' : ''}`}>
      <SceneCanvas />
      <TopBar />
      <SpecCard />
      <SimulationDrawer />
      <CameraPresetBar />
      <BusinessModelModal />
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
