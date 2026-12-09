/**
 * Animated Small Harbor Patrol & Service Boats (Moving Back-and-Forth in Open Basin).
 *
 * Spawns 3 composite multi-part small boats (Pilot Launch, Survey Boat, Harbor Skiff —
 * 7 distinct parts each: sculpted V-hull, dark rub-rail, wheelhouse cabin, tinted windshield,
 * radar mast with beacon, stern outboard, and animated translucent stern wake trail)
 * cruising back-and-forth along collision-free foreground harbor channels.
 */

import * as THREE from 'three';

export interface PatrolBoatRouteSpec {
  id: string;
  labelKo: string;
  hullColorHex: number;
  cabinColorHex: number;
  accentColorHex: number;
  centerX: number;
  centerZ: number;
  amplitudeX: number;
  amplitudeZ: number;
  speedRadPerSec: number;
  phase: number;
  scale: number;
}

export const HARBOR_PATROL_BOAT_ROUTES: readonly PatrolBoatRouteSpec[] = [
  {
    id: 'patrol-pilot-01',
    labelKo: '항만 도선정',
    hullColorHex: 0x1d4ed8,
    cabinColorHex: 0xf1f5f9,
    accentColorHex: 0xf97316,
    centerX: 0,
    centerZ: 64,
    amplitudeX: 54,
    amplitudeZ: 5.5,
    speedRadPerSec: 0.24,
    phase: 0.0,
    scale: 1.0,
  },
  {
    id: 'patrol-survey-02',
    labelKo: '해양 측량정',
    hullColorHex: 0xc2410c,
    cabinColorHex: 0xf8fafc,
    accentColorHex: 0x38bdf8,
    centerX: 38,
    centerZ: 55,
    amplitudeX: 22,
    amplitudeZ: 7.5,
    speedRadPerSec: 0.31,
    phase: 2.1,
    scale: 0.88,
  },
  {
    id: 'patrol-skiff-03',
    labelKo: '항구 지원정',
    hullColorHex: 0x0f766e,
    cabinColorHex: 0xe2e8f0,
    accentColorHex: 0xfacc15,
    centerX: -40,
    centerZ: 56,
    amplitudeX: 21,
    amplitudeZ: 6.5,
    speedRadPerSec: 0.28,
    phase: 4.2,
    scale: 0.86,
  },
];

interface PatrolBoatInstance {
  spec: PatrolBoatRouteSpec;
  root: THREE.Group;
  wakeRings: THREE.Mesh[];
  beaconMat: THREE.MeshStandardMaterial;
}

export interface HarborPatrolBoatsRuntime {
  group: THREE.Group;
  boats: ReadonlyArray<{ id: string; root: THREE.Group }>;
  update: (dt: number, elapsed: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

function buildSmallBoatHullGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Bow at -Z (y = -4.2), stern transom at +Z (y = +3.2), halfBeam = 1.45
  shape.moveTo(0, -4.3);
  shape.bezierCurveTo(0.85, -3.5, 1.45, -1.8, 1.45, -0.4);
  shape.lineTo(1.38, 2.8);
  shape.quadraticCurveTo(1.3, 3.25, 0.95, 3.3);
  shape.lineTo(-0.95, 3.3);
  shape.quadraticCurveTo(-1.3, 3.25, -1.38, 2.8);
  shape.lineTo(-1.45, -0.4);
  shape.bezierCurveTo(-1.45, -1.8, -0.85, -3.5, 0, -4.3);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.15,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

export function buildHarborPatrolBoats(): HarborPatrolBoatsRuntime {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();
  group.name = 'HarborPatrolBoatsRoot';
  group.userData = { isSceneryOnly: true };

  const sharedHullGeo = buildSmallBoatHullGeometry();
  const deckGeo = new THREE.BoxGeometry(2.3, 0.18, 5.4);
  const cabinGeo = new THREE.BoxGeometry(1.9, 1.25, 2.5);
  const roofGeo = new THREE.BoxGeometry(2.1, 0.16, 2.75);
  const windshieldGeo = new THREE.BoxGeometry(1.75, 0.62, 0.2);
  const mastGeo = new THREE.CylinderGeometry(0.05, 0.07, 1.45, 6);
  const beaconGeo = new THREE.SphereGeometry(0.14, 8, 8);
  const outboardGeo = new THREE.BoxGeometry(0.45, 0.85, 0.52);
  const wakeGeo = new THREE.RingGeometry(0.55, 1.25, 18);
  wakeGeo.rotateX(-Math.PI / 2);

  disposables.push(
    sharedHullGeo,
    deckGeo,
    cabinGeo,
    roofGeo,
    windshieldGeo,
    mastGeo,
    beaconGeo,
    outboardGeo,
    wakeGeo,
  );

  const darkRubMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.18,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.65,
  });
  const mastMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.32,
    metalness: 0.72,
  });
  disposables.push(darkRubMat, glassMat, mastMat);

  const instances: PatrolBoatInstance[] = [];

  for (const spec of HARBOR_PATROL_BOAT_ROUTES) {
    const boatRoot = new THREE.Group();
    boatRoot.name = `patrol_boat:${spec.id}`;
    boatRoot.scale.setScalar(spec.scale);

    const hullMat = new THREE.MeshStandardMaterial({
      color: spec.hullColorHex,
      roughness: 0.44,
      metalness: 0.22,
    });
    const cabinMat = new THREE.MeshStandardMaterial({
      color: spec.cabinColorHex,
      roughness: 0.52,
      metalness: 0.12,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: spec.accentColorHex,
      roughness: 0.4,
      metalness: 0.18,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: spec.accentColorHex,
      emissive: spec.accentColorHex,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    disposables.push(hullMat, cabinMat, accentMat, beaconMat);

    // 1) Sculpted V-hull
    const hull = new THREE.Mesh(sharedHullGeo, hullMat);
    hull.position.y = 1.02;
    boatRoot.add(hull);

    // 2) Deck & dark rub-rail trim
    const deck = new THREE.Mesh(deckGeo, darkRubMat);
    deck.position.set(0, 1.18, 0.2);
    boatRoot.add(deck);

    // 3) Wheelhouse cabin + accent stripe + overhang roof
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, 1.85, -0.35);
    boatRoot.add(cabin);

    const roof = new THREE.Mesh(roofGeo, accentMat);
    roof.position.set(0, 2.52, -0.35);
    boatRoot.add(roof);

    // 4) Tinted panoramic windshield
    const windshield = new THREE.Mesh(windshieldGeo, glassMat);
    windshield.position.set(0, 2.02, -1.56);
    boatRoot.add(windshield);

    // 5) Radar mast + navigation beacon
    const mast = new THREE.Mesh(mastGeo, mastMat);
    mast.position.set(0, 3.25, -0.2);
    boatRoot.add(mast);

    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 4.02, -0.2);
    boatRoot.add(beacon);

    // 6) Stern outboard motor unit
    const outboard = new THREE.Mesh(outboardGeo, darkRubMat);
    outboard.position.set(0, 0.95, 3.55);
    boatRoot.add(outboard);

    // 7) Trailing translucent sea-foam wake ripples behind stern
    const wakeRings: THREE.Mesh[] = [];
    for (let w = 0; w < 3; w += 1) {
      const wakeMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.42 - w * 0.11,
        depthWrite: false,
      });
      disposables.push(wakeMat);
      const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
      wakeMesh.position.set(0, 0.08, 4.4 + w * 2.1);
      wakeMesh.scale.set(0.85 + w * 0.42, 1, 1.2 + w * 0.55);
      boatRoot.add(wakeMesh);
      wakeRings.push(wakeMesh);
    }

    boatRoot.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.receiveShadow = false;
      }
    });

    // Place at initial t = 0 position & heading
    const x0 = spec.centerX + Math.sin(spec.phase) * spec.amplitudeX;
    const z0 = spec.centerZ + Math.sin(spec.phase * 2) * spec.amplitudeZ;
    const vx0 = Math.cos(spec.phase) * spec.amplitudeX * spec.speedRadPerSec;
    const vz0 = Math.cos(spec.phase * 2) * 2 * spec.amplitudeZ * spec.speedRadPerSec;
    boatRoot.position.set(x0, 0.06, z0);
    // Boat bow faces local -Z -> yaw = atan2(-vx, -vz)
    boatRoot.rotation.y = Math.atan2(-vx0, -vz0);

    group.add(boatRoot);
    instances.push({ spec, root: boatRoot, wakeRings, beaconMat });
  }

  let simTime = 0;

  return {
    group,
    boats: instances.map((b) => ({ id: b.spec.id, root: b.root })),
    update: (dt: number, elapsed: number, reducedMotion: boolean) => {
      if (reducedMotion) return;
      const clampedDt = Math.min(Math.max(dt, 0), 0.1);
      simTime += clampedDt;

      for (const item of instances) {
        const { spec, root, wakeRings, beaconMat } = item;
        const t = simTime * spec.speedRadPerSec + spec.phase;
        // Smooth figure-8 back-and-forth patrol path across open water channel
        const x = spec.centerX + Math.sin(t) * spec.amplitudeX;
        const z = spec.centerZ + Math.sin(t * 2) * spec.amplitudeZ;
        const vx = Math.cos(t) * spec.amplitudeX * spec.speedRadPerSec;
        const vz = Math.cos(t * 2) * 2 * spec.amplitudeZ * spec.speedRadPerSec;

        root.position.set(x, 0.06 + Math.sin(elapsed * 2.4 + spec.phase) * 0.12, z);
        if (vx * vx + vz * vz > 1e-6) {
          root.rotation.y = Math.atan2(-vx, -vz);
        }
        // Subtle hull pitch & roll riding harbor swell
        root.rotation.x = Math.sin(elapsed * 2.1 + spec.phase) * 0.032;
        root.rotation.z = Math.cos(elapsed * 1.7 + spec.phase) * 0.042;

        // Animated trailing foam wake expansion
        for (let w = 0; w < wakeRings.length; w += 1) {
          const cycle = (simTime * 1.2 + w * 0.33 + spec.phase) % 1;
          const ring = wakeRings[w];
          ring.position.z = 3.9 + cycle * 6.4;
          const spread = 0.7 + cycle * 1.35;
          ring.scale.set(spread, 1, spread * 1.25);
          (ring.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * 0.44;
        }

        beaconMat.emissiveIntensity = 1.25 + Math.sin(elapsed * 3.8 + spec.phase) * 0.45;
      }
    },
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
