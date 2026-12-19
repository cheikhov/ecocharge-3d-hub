import React from 'react';
import { InstancedPlanterFoliage } from './ArchitecturalFoliage';
import { BasePlinth } from './BasePlinth';
import { SolarCanopy } from './SolarCanopy';
import { CentralKiosk } from './CentralKiosk';
import { BikeBay } from './BikeBay';
import { ScooterBay } from './ScooterBay';
import { PowerBankLocker } from './PowerBankLocker';
import { EcoTotem } from './EcoTotem';
import { EnergyFlowParticles } from './EnergyFlowParticles';
import { HotspotPins } from './HotspotPins';
import { InstancedStructuralBolts } from './InstancedHardware';
import { StationDimensions } from './StationDimensions';
import { UseScenarios } from './UseScenarios';

export const EcoChargeStation: React.FC = () => {
  return (
    <group position={[0, -1.1, 0]}>
      <BasePlinth />
      <SolarCanopy />
      <CentralKiosk />
      <BikeBay />
      <ScooterBay />
      <PowerBankLocker />
      <EcoTotem />
      <InstancedPlanterFoliage />
      <InstancedStructuralBolts />
      <UseScenarios />
      <EnergyFlowParticles />
      <HotspotPins />
      <StationDimensions />
    </group>
  );
};
