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

export type CommuterAgentId = 'bike' | 'scooter' | 'laptop' | 'phone';

/**
 * Physical 2D static obstacle hitboxes (in Station Local Space: <EcoChargeStation> at [0, -1.1, 0]).
 * Every commuter body hitbox (radius = 0.27m) is resolved against these obstacles every frame
 * so NO avatar can ever clip or phase through walls, bays, kiosks, bollards, or furniture.
 */
export const STATIC_AABB_HITBOXES: AabbHitbox[] = [
  { id: 'kiosk', minX: -0.56, maxX: 0.56, minZ: -0.38, maxZ: 0.36 },
  { id: 'bike_wall_L', minX: -1.86, maxX: -1.72, minZ: -0.54, maxZ: 0.36 },
  { id: 'bike_wall_R', minX: -1.16, maxX: -1.02, minZ: -0.54, maxZ: 0.36 },
  { id: 'scooter_wall_L', minX: 1.02, maxX: 1.15, minZ: -0.46, maxZ: 0.38 },
  { id: 'scooter_wall_R', minX: 1.57, maxX: 1.70, minZ: -0.46, maxZ: 0.38 },
  { id: 'totem', minX: -3.32, maxX: -2.52, minZ: 0.16, maxZ: 0.56 },
  { id: 'locker', minX: 2.14, maxX: 3.22, minZ: -0.34, maxZ: 0.26 },
  { id: 'oak_stool_desk', minX: -0.68, maxX: -0.18, minZ: 0.54, maxZ: 1.32 },
  { id: 'smart_bin', minX: 4.02, maxX: 4.48, minZ: -0.78, maxZ: -0.32 },
  { id: 'planter_L', minX: -3.38, maxX: -2.52, minZ: 0.58, maxZ: 1.24 },
  { id: 'planter_R', minX: 2.52, maxX: 3.38, minZ: 0.58, maxZ: 1.24 },
];

export const STATIC_CIRCLE_HITBOXES: CircleHitbox[] = [
  // 6 cycle-lane bollards (InstancedHardware.tsx at z = 2.08)
  { id: 'bollard_0', x: -6.1, z: 2.08, r: 0.14 },
  { id: 'bollard_1', x: -4.65, z: 2.08, r: 0.14 },
  { id: 'bollard_2', x: -3.55, z: 2.08, r: 0.14 },
  { id: 'bollard_3', x: 3.55, z: 2.08, r: 0.14 },
  { id: 'bollard_4', x: 4.65, z: 2.08, r: 0.14 },
  { id: 'bollard_5', x: 6.1, z: 2.08, r: 0.14 },
  // 4 courtyard tree planters
  { id: 'tree_0', x: -6.1, z: -2.7, r: 0.95 },
  { id: 'tree_1', x: 6.1, z: -2.7, r: 0.95 },
  { id: 'tree_2', x: -7.5, z: 2.1, r: 0.95 },
  { id: 'tree_3', x: 7.5, z: 2.1, r: 0.95 },
];

export const DOCKED_BIKE_HITBOX: AabbHitbox = {
  id: 'docked_bike',
  minX: -1.62,
  maxX: -1.26,
  minZ: -0.72,
  maxZ: 1.00,
};

export const DOCKED_SCOOTER_HITBOX: AabbHitbox = {
  id: 'docked_scooter',
  minX: 1.20,
  maxX: 1.52,
  minZ: -0.50,
  maxZ: 0.84,
};

// Live dynamic agent registry (updated every frame by UseScenarios with zero React allocations)
export const LIVE_AGENT_POSITIONS: Record<
  CommuterAgentId,
  { x: number; z: number; active: boolean }
> = {
  bike: { x: -13.8, z: 2.96, active: false },
  scooter: { x: 13.8, z: 2.86, active: false },
  laptop: { x: -13.2, z: 3.38, active: false },
  phone: { x: 13.0, z: 3.34, active: false },
};

// Shared 60fps Payment Terminal & Locker Reader live feedback state
export const LIVE_PAYMENT_STATE = {
  kioskActive: false,
  kioskMethod: 'nfc' as 'card' | 'nfc',
  kioskApproved: false,
  kioskCardInsert: 0, // 0..1 depth of card inserted in Kiosk card reader slot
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
    radius = 0.25,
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
