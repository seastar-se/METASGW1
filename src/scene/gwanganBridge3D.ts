/**
 * Realistic 3D Busan Gwangan Diamond Bridge (광안대교) Far-Sea Horizon Landmark.
 *
 * Coordinate convention of this harbor world:
 *   - Land / Quay / Mountains / Inland chunks: `z <= -2.5` (`-Z` side)
 *   - Open Sea / Harbor Basin / Outer Bay:     `z > -2.5`  (`+Z` side)
 *
 * Composite multi-part maritime suspension bridge spanning far out across the open sea
 * (`z = +360m`, `x ∈ [-360m, +360m]` — completely over deep open ocean, well past the
 * quay, piers, business berths, patrol boats, and cruising channel traffic):
 *   1) Twin monumental H-shaped diamond steel suspension towers (`height = 72m`) on seabed caissons
 *      with 4 horizontal crossbeams, portal caps, and red crown aviation beacons.
 *   2) Double-deck steel truss & girder roadway (upper & lower decks + side guardrails + truss web).
 *   3) Sweeping parabolic catenary main suspension cables (`TubeGeometry`) from west anchorage ->
 *      west pylon -> central main span -> east pylon -> east anchorage.
 *   4) Vertical steel suspender hanger cables (`InstancedMesh`) connecting main cables to upper deck.
 *   5) East & West approach viaduct piers rooted into the seabed.
 *   6) Iconic Gwangan Diamond Bridge architectural LED light strings (cyan/cobalt/gold) +
 *      roadway deck lamps dynamically intensifying in sunset/night lighting.
 */

import * as THREE from 'three';

export const GWANGAN_BRIDGE_CONFIG = Object.freeze({
  /** Far open-sea Z position (+Z is open sea; land/quay is z <= -2.5). */
  z: 360,
  totalHalfSpanX: 360,
  towerHalfSpanX: 124,
  deckLowerY: 18.5,
  deckUpperY: 23.0,
  towerTopY: 72.0,
  bridgeHalfWidthZ: 6.2,
});

export interface GwanganBridgeRuntime {
  group: THREE.Group;
  setThemeMode: (dark: boolean) => void;
  update: (elapsed: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

/**
 * Computes the vertical elevation of the Gwangan Bridge main catenary cable at world X.
 */
export function sampleGwanganCableY(x: number): number {
  const { towerHalfSpanX, towerTopY, deckUpperY, totalHalfSpanX } = GWANGAN_BRIDGE_CONFIG;
  const ax = Math.abs(x);
  const lowPointY = deckUpperY + 3.6;

  if (ax <= towerHalfSpanX) {
    // Center main suspension parabolic catenary dipping to lowPointY at x=0
    const u = ax / towerHalfSpanX;
    return lowPointY + (towerTopY - 2.0 - lowPointY) * u * u;
  }
  // Side span curving smoothly down from tower saddle to approach anchorage
  const sideSpan = Math.max(1, totalHalfSpanX - towerHalfSpanX - 48);
  const t = Math.min(1, (ax - towerHalfSpanX) / sideSpan);
  const sag = Math.sin(t * Math.PI) * 6.0;
  return (towerTopY - 2.0) * (1 - t) + (deckUpperY + 1.4) * t - sag;
}

export function buildGwanganBridge3D(): GwanganBridgeRuntime {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  root.name = 'GwanganDiamondBridge';
  root.position.set(0, 0, GWANGAN_BRIDGE_CONFIG.z);
  root.userData = { isSceneryOnly: true };

  const {
    totalHalfSpanX,
    towerHalfSpanX,
    deckLowerY,
    deckUpperY,
    towerTopY,
    bridgeHalfWidthZ,
  } = GWANGAN_BRIDGE_CONFIG;

  // Realistic structural steel, weathered sea-caisson concrete, asphalt deck & architectural LED materials
  const steelTowerMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.38,
    metalness: 0.56,
  });
  const trussSteelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.46,
    metalness: 0.62,
  });
  const deckAsphaltMat = new THREE.MeshStandardMaterial({
    color: 0x2b3441,
    roughness: 0.86,
    metalness: 0.08,
  });
  const caissonConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x7c8794,
    roughness: 0.9,
    metalness: 0.04,
  });
  const cableSteelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.34,
    metalness: 0.72,
  });
  const ledCyanMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.1,
    fog: false,
  });
  const ledWarmMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
    roughness: 0.22,
    metalness: 0.1,
    fog: false,
  });
  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.8,
    roughness: 0.25,
    fog: false,
  });

  disposables.push(
    steelTowerMat,
    trussSteelMat,
    deckAsphaltMat,
    caissonConcreteMat,
    cableSteelMat,
    ledCyanMat,
    ledWarmMat,
    beaconRedMat,
  );

  const totalSpanLen = totalHalfSpanX * 2;
  const deckWidth = bridgeHalfWidthZ * 2;

  // 1) Double-Deck Roadway (Upper Deck + Lower Deck + Side Fascia Girders)
  const deckGeo = new THREE.BoxGeometry(totalSpanLen, 0.95, deckWidth);
  disposables.push(deckGeo);

  const upperDeck = new THREE.Mesh(deckGeo, deckAsphaltMat);
  upperDeck.position.set(0, deckUpperY, 0);
  root.add(upperDeck);

  const lowerDeck = new THREE.Mesh(deckGeo, deckAsphaltMat);
  lowerDeck.position.set(0, deckLowerY, 0);
  root.add(lowerDeck);

  const fasciaGeo = new THREE.BoxGeometry(totalSpanLen, 0.72, 0.45);
  disposables.push(fasciaGeo);
  for (const sy of [deckLowerY, deckUpperY]) {
    for (const sz of [-bridgeHalfWidthZ, bridgeHalfWidthZ]) {
      const fascia = new THREE.Mesh(fasciaGeo, steelTowerMat);
      fascia.position.set(0, sy + 0.15, sz);
      root.add(fascia);
    }
  }

  // Double-deck Warren truss vertical & diagonal bracing between lower & upper decks (InstancedMesh)
  const trussCountPerSide = 56;
  const trussVertGeo = new THREE.BoxGeometry(0.46, deckUpperY - deckLowerY + 0.25, 0.46);
  const trussDiagGeo = new THREE.BoxGeometry(0.36, 7.6, 0.36);
  disposables.push(trussVertGeo, trussDiagGeo);

  const trussVertInst = new THREE.InstancedMesh(
    trussVertGeo,
    trussSteelMat,
    trussCountPerSide * 2,
  );
  const trussDiagInst = new THREE.InstancedMesh(
    trussDiagGeo,
    trussSteelMat,
    trussCountPerSide * 2,
  );
  const dummy = new THREE.Object3D();
  const midDeckY = (deckLowerY + deckUpperY) * 0.5;
  let tvIdx = 0;
  let tdIdx = 0;
  for (const sz of [-bridgeHalfWidthZ + 0.15, bridgeHalfWidthZ - 0.15]) {
    for (let i = 0; i < trussCountPerSide; i += 1) {
      const x = -totalHalfSpanX + 12 + (i / (trussCountPerSide - 1)) * (totalSpanLen - 24);
      dummy.position.set(x, midDeckY, sz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trussVertInst.setMatrixAt(tvIdx++, dummy.matrix);

      dummy.position.set(x + 3.2, midDeckY, sz);
      dummy.rotation.set(0, 0, i % 2 === 0 ? 0.94 : -0.94);
      dummy.updateMatrix();
      trussDiagInst.setMatrixAt(tdIdx++, dummy.matrix);
    }
  }
  trussVertInst.instanceMatrix.needsUpdate = true;
  trussDiagInst.instanceMatrix.needsUpdate = true;
  trussVertInst.computeBoundingSphere();
  trussDiagInst.computeBoundingSphere();
  root.add(trussVertInst, trussDiagInst);

  // 2) Twin Monumental Gwangan Suspension Towers (West & East H-Frame Pylons)
  const caissonGeo = new THREE.BoxGeometry(16.0, 8.4, deckWidth + 10.0);
  const legGeo = new THREE.BoxGeometry(3.6, towerTopY, 3.4);
  const crossBeamGeo = new THREE.BoxGeometry(2.9, 2.8, deckWidth + 5.2);
  const crownCapGeo = new THREE.BoxGeometry(4.4, 2.4, 4.2);
  const beaconGeo = new THREE.SphereGeometry(0.76, 10, 10);
  disposables.push(caissonGeo, legGeo, crossBeamGeo, crownCapGeo, beaconGeo);

  for (const sx of [-1, 1]) {
    const tx = sx * towerHalfSpanX;
    const towerGroup = new THREE.Group();
    towerGroup.name = sx < 0 ? 'gwangan_tower_west' : 'gwangan_tower_east';
    towerGroup.position.set(tx, 0, 0);

    // Marine concrete caisson foundation rooted below sea surface (y = -3.0..+5.4)
    const caisson = new THREE.Mesh(caissonGeo, caissonConcreteMat);
    caisson.position.y = 1.2;
    towerGroup.add(caisson);

    // Twin vertical tapered-look steel legs (front & back of deck)
    for (const sz of [-1, 1]) {
      const legZ = sz * (bridgeHalfWidthZ + 2.3);
      const leg = new THREE.Mesh(legGeo, steelTowerMat);
      leg.position.set(0, towerTopY * 0.5, legZ);
      towerGroup.add(leg);

      // Tower saddle crown & red aviation warning beacon
      const cap = new THREE.Mesh(crownCapGeo, trussSteelMat);
      cap.position.set(0, towerTopY + 0.6, legZ);
      towerGroup.add(cap);

      const beacon = new THREE.Mesh(beaconGeo, beaconRedMat);
      beacon.position.set(0, towerTopY + 2.4, legZ);
      towerGroup.add(beacon);
    }

    // 4 signature horizontal crossbeams tying the twin legs together
    for (const by of [deckLowerY - 2.8, deckUpperY + 10.5, 49.5, towerTopY - 4.0]) {
      const beam = new THREE.Mesh(crossBeamGeo, steelTowerMat);
      beam.position.set(0, by, 0);
      towerGroup.add(beam);
    }

    // Glowing architectural LED vertical strip accents on tower face
    const towerLedGeo = new THREE.BoxGeometry(0.45, towerTopY - 12, 0.45);
    disposables.push(towerLedGeo);
    for (const sz of [-1, 1]) {
      const led = new THREE.Mesh(towerLedGeo, ledCyanMat);
      led.position.set(0, towerTopY * 0.5 + 3, sz * (bridgeHalfWidthZ + 3.85));
      towerGroup.add(led);
    }

    root.add(towerGroup);
  }

  // 3) Parabolic Catenary Main Suspension Cables (Front & Back pairs using TubeGeometry)
  const cableEndX = totalHalfSpanX - 48;
  const cableSamples = 76;
  for (const sz of [-1, 1]) {
    const cz = sz * (bridgeHalfWidthZ + 2.2);
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= cableSamples; i += 1) {
      const x = -cableEndX + (i / cableSamples) * (cableEndX * 2);
      points.push(new THREE.Vector3(x, sampleGwanganCableY(x), cz));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const cableGeo = new THREE.TubeGeometry(curve, 80, 0.58, 8, false);
    const cableMesh = new THREE.Mesh(cableGeo, cableSteelMat);
    cableMesh.name = sz < 0 ? 'gwangan_main_cable_north' : 'gwangan_main_cable_south';
    root.add(cableMesh);
    disposables.push(cableGeo);

    // Parallel glowing Gwangan Diamond LED cable accent tube
    const ledPoints = points.map((p) => new THREE.Vector3(p.x, p.y - 0.62, p.z + sz * 0.38));
    const ledCurve = new THREE.CatmullRomCurve3(ledPoints);
    const ledTubeGeo = new THREE.TubeGeometry(ledCurve, 72, 0.28, 6, false);
    const ledTubeMesh = new THREE.Mesh(ledTubeGeo, ledCyanMat);
    root.add(ledTubeMesh);
    disposables.push(ledTubeGeo);
  }

  // 4) Vertical Steel Suspender Hanger Cables (InstancedMesh)
  const hangerXs: number[] = [];
  for (let x = -cableEndX + 12; x <= cableEndX - 12; x += 12.0) {
    if (Math.abs(Math.abs(x) - towerHalfSpanX) < 6.5) continue;
    hangerXs.push(x);
  }
  const unitHangerGeo = new THREE.CylinderGeometry(0.13, 0.13, 1.0, 5);
  disposables.push(unitHangerGeo);
  const hangerInst = new THREE.InstancedMesh(unitHangerGeo, cableSteelMat, hangerXs.length * 2);
  let hIdx = 0;
  for (const sz of [-1, 1]) {
    const hz = sz * (bridgeHalfWidthZ + 2.1);
    for (const hx of hangerXs) {
      const topY = sampleGwanganCableY(hx);
      const len = Math.max(0.8, topY - deckUpperY);
      dummy.position.set(hx, deckUpperY + len * 0.5, hz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      hangerInst.setMatrixAt(hIdx++, dummy.matrix);
    }
  }
  hangerInst.instanceMatrix.needsUpdate = true;
  hangerInst.computeBoundingSphere();
  root.add(hangerInst);

  // 5) Concrete Approach Viaduct Piers & Anchorages rooted into seabed
  const pierXs = [-332, -296, -258, -218, 218, 258, 296, 332];
  const pierGeo = new THREE.BoxGeometry(4.6, deckLowerY + 4.0, deckWidth + 2.6);
  disposables.push(pierGeo);
  const pierInst = new THREE.InstancedMesh(pierGeo, caissonConcreteMat, pierXs.length);
  pierXs.forEach((px, idx) => {
    dummy.position.set(px, (deckLowerY - 4.0) * 0.5, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pierInst.setMatrixAt(idx, dummy.matrix);
  });
  pierInst.instanceMatrix.needsUpdate = true;
  pierInst.computeBoundingSphere();
  root.add(pierInst);

  // 6) Glowing Roadway Deck Lamps along the full span (InstancedMesh)
  const lampCount = 36;
  const lampGeo = new THREE.SphereGeometry(0.52, 7, 7);
  disposables.push(lampGeo);
  const lampInst = new THREE.InstancedMesh(lampGeo, ledWarmMat, lampCount * 2);
  let lIdx = 0;
  for (const sz of [-bridgeHalfWidthZ + 0.6, bridgeHalfWidthZ - 0.6]) {
    for (let i = 0; i < lampCount; i += 1) {
      const lx = -totalHalfSpanX + 16 + (i / (lampCount - 1)) * (totalSpanLen - 32);
      dummy.position.set(lx, deckUpperY + 2.2, sz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampInst.setMatrixAt(lIdx++, dummy.matrix);
    }
  }
  lampInst.instanceMatrix.needsUpdate = true;
  lampInst.computeBoundingSphere();
  root.add(lampInst);

  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = false;
      m.receiveShadow = false;
    }
  });

  let isDarkTheme = false;

  return {
    group: root,
    setThemeMode: (dark: boolean) => {
      isDarkTheme = dark;
      ledCyanMat.emissiveIntensity = dark ? 2.2 : 1.15;
      ledWarmMat.emissiveIntensity = dark ? 2.1 : 1.05;
      beaconRedMat.emissiveIntensity = dark ? 2.4 : 1.5;
    },
    update: (elapsed: number, reducedMotion: boolean) => {
      if (reducedMotion) return;
      const baseCyan = isDarkTheme ? 2.05 : 1.1;
      ledCyanMat.emissiveIntensity = baseCyan + Math.sin(elapsed * 1.15) * 0.25;
      beaconRedMat.emissiveIntensity = (isDarkTheme ? 2.2 : 1.45) + Math.sin(elapsed * 3.0) * 0.55;
    },
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
