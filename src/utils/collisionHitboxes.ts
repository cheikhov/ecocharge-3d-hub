import * as THREE from 'three';

export interface AabbHitbox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleHitbox {
  id: string;
  x: number;
  z: number;
  r: number;
}

export type CommuterAgentId = 'bike' | 'scooter' | 'laptop' | 'phone' | 'powerbank';

/**
 * Physical 2D static obstacle hitboxes (in Station Local Space: <EcoChargeStation> at [0, -1.1, 0])
 * calibrated to the spacious 9.20 m × 3.40 m ECOCHARGE pavilion layout.
 * Every commuter body hitbox (radius = 0.24m) is resolved against these obstacles every frame
 * so NO avatar can ever clip or phase through walls, bays, kiosks, bollards, or furniture.
 */
export const STATIC_AABB_HITBOXES: AabbHitbox[] = [
  { id: 'kiosk', minX: -0.56, maxX: 0.56, minZ: -0.55, maxZ: 0.19 },
  { id: 'bike_wall_L', minX: -2.84, maxX: -2.70, minZ: -0.58, maxZ: 0.30 },
  { id: 'bike_wall_R', minX: -2.14, maxX: -2.00, minZ: -0.58, maxZ: 0.30 },
  { id: 'scooter_wall_L', minX: 2.04, maxX: 2.17, minZ: -0.50, maxZ: 0.32 },
  { id: 'scooter_wall_R', minX: 2.59, maxX: 2.72, minZ: -0.50, maxZ: 0.32 },
  { id: 'totem', minX: -4.42, maxX: -3.62, minZ: 0.24, maxZ: 0.64 },
  { id: 'locker', minX: 3.18, maxX: 4.26, minZ: -0.46, maxZ: 0.14 },
  { id: 'oak_stool_desk', minX: -1.28, maxX: -0.62, minZ: 0.60, maxZ: 1.38 },
  { id: 'smart_bin', minX: 5.12, maxX: 5.58, minZ: -0.82, maxZ: -0.34 },
  { id: 'planter_L', minX: -4.48, maxX: -3.62, minZ: 0.66, maxZ: 1.48 },
  { id: 'planter_R', minX: 3.62, maxX: 4.48, minZ: 0.66, maxZ: 1.48 },
];

export const STATIC_CIRCLE_HITBOXES: CircleHitbox[] = [
  // 6 cycle-lane bollards (InstancedHardware.tsx at z = 2.42)
  { id: 'bollard_0', x: -7.0, z: 2.42, r: 0.14 },
  { id: 'bollard_1', x: -5.85, z: 2.42, r: 0.14 },
  { id: 'bollard_2', x: -4.85, z: 2.42, r: 0.14 },
  { id: 'bollard_3', x: 4.85, z: 2.42, r: 0.14 },
  { id: 'bollard_4', x: 5.85, z: 2.42, r: 0.14 },
  { id: 'bollard_5', x: 7.0, z: 2.42, r: 0.14 },
  // 4 courtyard tree planters (shifted outward to frame 9.20m station)
  { id: 'tree_0', x: -7.0, z: -2.9, r: 0.95 },
  { id: 'tree_1', x: 7.0, z: -2.9, r: 0.95 },
  { id: 'tree_2', x: -7.7, z: 2.3, r: 0.95 },
  { id: 'tree_3', x: 7.7, z: 2.3, r: 0.95 },
];

export const DOCKED_BIKE_HITBOX: AabbHitbox = {
  id: 'docked_bike',
  minX: -2.60,
  maxX: -2.24,
  minZ: -0.78,
  maxZ: 0.94,
};

export const DOCKED_SCOOTER_HITBOX: AabbHitbox = {
  id: 'docked_scooter',
  minX: 2.22,
  maxX: 2.54,
  minZ: -0.56,
  maxZ: 0.78,
};

// Live dynamic agent registry (updated every frame by UseScenarios with zero React allocations)
export const LIVE_AGENT_POSITIONS: Record<
  CommuterAgentId,
  { x: number; z: number; active: boolean }
> = {
  bike: { x: -10.8, z: 3.30, active: false },
  scooter: { x: 10.8, z: 3.24, active: false },
  laptop: { x: -10.6, z: 3.62, active: false },
  phone: { x: 10.6, z: 3.58, active: false },
  powerbank: { x: 10.6, z: 3.50, active: false },
};

// Shared 60fps Payment Terminal & Locker Reader live feedback state
export const LIVE_PAYMENT_STATE = {
  kioskActive: false,
  kioskMethod: 'nfc' as 'card' | 'nfc' | 'cash',
  kioskApproved: false,
  kioskCardInsert: 0, // 0..1 depth of card inserted in Kiosk card reader slot
  kioskCashInsert: 0, // 0..1 depth of DZD banknote inserted into Kiosk cash acceptor
  kioskSelectedService: 'none' as 'none' | 'phone' | 'laptop' | 'bike' | 'scooter' | 'powerbank',
  lockerActive: false,
  lockerApproved: false,
};

function pushOutOfAabb(x: number, z: number, radius: number, box: AabbHitbox): [number, number] {
  const closestX = THREE.MathUtils.clamp(x, box.minX, box.maxX);
  const closestZ = THREE.MathUtils.clamp(z, box.minZ, box.maxZ);
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return [x, z];

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return [x + (dx / dist) * push, z + (dz / dist) * push];
  }

  // Point is strictly inside AABB: push out along shallowest penetration axis
  const leftPen = x - box.minX;
  const rightPen = box.maxX - x;
  const backPen = z - box.minZ;
  const frontPen = box.maxZ - z;
  const minPen = Math.min(leftPen, rightPen, backPen, frontPen);
  if (minPen === leftPen) return [box.minX - radius, z];
  if (minPen === rightPen) return [box.maxX + radius, z];
  if (minPen === backPen) return [x, box.minZ - radius];
  return [x, box.maxZ + radius];
}

function pushOutOfCircle(x: number, z: number, radius: number, cx: number, cz: number, cr: number): [number, number] {
  const dx = x - cx;
  const dz = z - cz;
  const minDist = radius + cr;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return [x, z];
  if (distSq < 1e-6) return [x + minDist, z];
  const dist = Math.sqrt(distSq);
  const push = minDist - dist;
  return [x + (dx / dist) * push, z + (dz / dist) * push];
}

export interface HitboxResolveOptions {
  agentId: CommuterAgentId;
  radius?: number;
  ignoreIds?: string[];
  bikeDocked?: boolean;
  scooterDocked?: boolean;
  skipAgents?: boolean;
}

/**
 * Resolves a commuter's desired (x, z) against all static object hitboxes, docked vehicles,
 * and other active commuters so no model can ever phase through another object or person.
 */
export function resolveCommuterHitbox(
  desiredX: number,
  desiredZ: number,
  options: HitboxResolveOptions
): [number, number] {
  const {
    agentId,
    radius = 0.24,
    ignoreIds = [],
    bikeDocked = false,
    scooterDocked = false,
    skipAgents = false,
  } = options;

  let x = desiredX;
  let z = desiredZ;

  // 2 relaxation passes handle corner overlaps cleanly
  for (let pass = 0; pass < 2; pass++) {
    for (const box of STATIC_AABB_HITBOXES) {
      if (ignoreIds.includes(box.id)) continue;
      [x, z] = pushOutOfAabb(x, z, radius, box);
    }

    if (bikeDocked && !ignoreIds.includes('docked_bike')) {
      [x, z] = pushOutOfAabb(x, z, radius, DOCKED_BIKE_HITBOX);
    }
    if (scooterDocked && !ignoreIds.includes('docked_scooter')) {
      [x, z] = pushOutOfAabb(x, z, radius, DOCKED_SCOOTER_HITBOX);
    }

    for (const c of STATIC_CIRCLE_HITBOXES) {
      if (ignoreIds.includes(c.id)) continue;
      [x, z] = pushOutOfCircle(x, z, radius, c.x, c.z, c.r);
    }

    if (!skipAgents) {
      (Object.keys(LIVE_AGENT_POSITIONS) as CommuterAgentId[]).forEach((otherId) => {
        if (otherId === agentId) return;
        const other = LIVE_AGENT_POSITIONS[otherId];
        if (!other.active) return;
        [x, z] = pushOutOfCircle(x, z, radius, other.x, other.z, 0.28);
      });
    }
  }

  return [x, z];
}
