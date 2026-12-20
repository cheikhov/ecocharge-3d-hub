import React from 'react';
import { StationProvider, useStationStore } from './store/useStationStore';
import { SceneCanvas } from './components/scene/SceneCanvas';
import { TopBar } from './components/hud/TopBar';
import { SimulationDrawer } from './components/hud/SimulationDrawer';
import { BusinessModelModal } from './components/hud/BusinessModelModal';
import { KioskPaymentModal } from './components/hud/KioskPaymentModal';
import { StationExplainer } from './components/hud/StationExplainer';
import { ViewpointSwitcher } from './components/hud/ViewpointSwitcher';

const AppShell: React.FC = () => {
  const { qualityMode, pitchMode } = useStationStore();

  return (
    <main
      className={`relative w-screen h-screen overflow-hidden bg-[#0B1114] flex ${
        qualityMode === 'eco' ? 'eco-mode' : ''
      }`}
    >
      {/* Full-Screen Unobstructed 3D Stage */}
      <section className="relative flex-1 h-full min-w-0">
        <SceneCanvas />
        <TopBar />
        {!pitchMode && <SimulationDrawer />}
        {!pitchMode && <ViewpointSwitcher />}
        {pitchMode && <StationExplainer />}
      </section>

      <BusinessModelModal />
      <KioskPaymentModal />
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
