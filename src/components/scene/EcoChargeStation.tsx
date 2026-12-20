import React from 'react';
import { InstancedPlanterFoliage } from './ArchitecturalFoliage';
import { BasePlinth } from './BasePlinth';
import { SolarCanopy } from './SolarCanopy';
import { CentralKiosk } from './CentralKiosk';
import { BikeBay } from './BikeBay';
import { ScooterBay } from './ScooterBay';
import { PowerBankLocker } from './PowerBankLocker';
import { EcoTotem } from './EcoTotem';
import { EcoMediaTotem } from './EcoMediaTotem';
import { EnergyFlowParticles } from './EnergyFlowParticles';
import { HotspotPins } from './HotspotPins';
import { InstancedStructuralBolts } from './InstancedHardware';
import { StationDimensions } from './StationDimensions';
import { StationModel } from './StationModel';
import { UseScenarios } from './UseScenarios';

export const EcoChargeStation: React.FC = () => {
  return (
    <group position={[0, -1.1, 0]}>
      {/* Unified Draco-compressed /models/station.glb with live animated LED & Solar Panel sub-meshes */}
      <StationModel />
      <BasePlinth />
      <SolarCanopy />
      <CentralKiosk />
      <BikeBay />
      <ScooterBay />
      <PowerBankLocker />
      <EcoTotem />
      <EcoMediaTotem />
      <InstancedPlanterFoliage />
      <InstancedStructuralBolts />
      <UseScenarios />
      <EnergyFlowParticles />
      <HotspotPins />
      <StationDimensions />
    </group>
  );
};
