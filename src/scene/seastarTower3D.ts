import * as THREE from 'three';
import { mergeSolidSubtreeToVertexColors } from './meshBatching';
import { disposeObjectTree } from './projectVesselTypes';
import type { HarborTexturePack } from './textures';

export const SEASTAR_TOWER_FLOORS = 7;
export const SEASTAR_TOWER_FLOOR_HEIGHT = 3.55;
export const SEASTAR_TOWER_POSITION = {
  x: 0,
  y: 1.56,
  z: -68,
} as const;

export const SEASTAR_TOWER_FOOTPRINT = {
  minX: -19,
  maxX: 19,
  minZ: -80,
  maxZ: -56,
} as const;

export interface SeastarTowerHandle {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  floorCount: number;
  totalHeight: number;
  setThemeMode: (sunset: boolean) => void;
  update: (dt: number, elapsed: number, reducedMotion?: boolean) => void;
  dispose: () => void;
}

function createSeastarTowerSignTexture(): THREE.CanvasTexture | null {
  try {
    let canvas: HTMLCanvasElement | OffscreenCanvas | null = null;
    let ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;

    if (typeof OffscreenCanvas !== 'undefined') {
      const off = new OffscreenCanvas(1024, 224);
      const offCtx = off.getContext('2d');
      if (offCtx) {
        canvas = off;
        ctx = offCtx;
      }
    }
    if (!canvas && typeof document !== 'undefined') {
      const el = document.createElement('canvas');
      el.width = 1024;
      el.height = 224;
      canvas = el;
      ctx = el.getContext('2d');
    }
    if (!canvas || !ctx) return null;

    // Deep maritime glass facade backdrop
    const bg = ctx.createLinearGradient(0, 0, 1024, 224);
    bg.addColorStop(0, '#041428');
    bg.addColorStop(0.5, '#082545');
    bg.addColorStop(1, '#041428');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 224);

    // Luminous cyan architectural trim top & bottom
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 0, 1024, 10);
    ctx.fillRect(0, 214, 1024, 10);

    // Geometric cyber-naval emblem chevron on left
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(46, 112);
    ctx.lineTo(106, 54);
    ctx.lineTo(132, 54);
    ctx.lineTo(74, 112);
    ctx.lineTo(132, 170);
    ctx.lineTo(106, 170);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(96, 112);
    ctx.lineTo(146, 64);
    ctx.lineTo(166, 64);
    ctx.lineTo(118, 112);
    ctx.lineTo(166, 160);
    ctx.lineTo(146, 160);
    ctx.closePath();
    ctx.fill();

    // Primary Title: SEASTAR 7F
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 84px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SEASTAR', 194, 96);

    // 7F Pill badge
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(622, 52, 134, 86);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4;
    ctx.strokeRect(624, 54, 130, 82);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 56px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('7F', 689, 98);

    // Subtitle
    ctx.fillStyle = '#bae6fd';
    ctx.font = '700 28px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FUTURE SHIP DESIGN HQ · 7-STORY TOWER', 196, 168);

    // Right status accent bar
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(962, 42, 16, 140);

    const tex = new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Builds the landmark 7-story futuristic SEASTAR Headquarters Tower ("씨스타 7층 미래지향적 건물"):
 * - Grounded flush on the rear central shipyard apron (x=0, y=1.56, z=-68)
 * - 7 clearly legible cantilevered glass & brushed-titanium floors (1F..7F)
 * - Sculptural ground atrium lobby canopy (1F), biophilic recessed sky terraces (4F & 6F),
 *   parametric diagonal exo-skeleton ribs, illuminated cyan floor-rim LED bands,
 *   cantilevered 7F panoramic sky-deck with aerodynamic winged crown roof,
 *   rooftop helipad with H-ring, and twin communication spires with aviation beacons.
 */
export function buildSeastarFuturisticTower3D(
  textures?: Pick<HarborTexturePack, 'curtainWall'> | null,
  lowSpec = false,
): SeastarTowerHandle {
  const group = new THREE.Group();
  group.name = 'seastar_futuristic_tower_7f';
  group.position.set(
    SEASTAR_TOWER_POSITION.x,
    SEASTAR_TOWER_POSITION.y,
    SEASTAR_TOWER_POSITION.z,
  );

  // Materials — zero undefined texture keys (preserving 0 Three.js console warnings)
  const titaniumWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe6eef6,
    roughness: 0.28,
    metalness: 0.42,
  });
  const silverFrameMat = new THREE.MeshStandardMaterial({
    color: 0xb8c7d9,
    roughness: 0.34,
    metalness: 0.58,
  });
  const darkPlinthMat = new THREE.MeshStandardMaterial({
    color: 0x1b2838,
    roughness: 0.56,
    metalness: 0.34,
  });
  const deepSteelMat = new THREE.MeshStandardMaterial({
    color: 0x122236,
    roughness: 0.44,
    metalness: 0.46,
  });

  const glassMatParams: THREE.MeshPhysicalMaterialParameters = {
    color: 0x74c6f7,
    roughness: 0.1,
    metalness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    reflectivity: 0.95,
    envMapIntensity: 1.45,
    emissive: new THREE.Color(0x0c3c66),
    emissiveIntensity: 0.42,
  };
  if (textures?.curtainWall) {
    glassMatParams.map = textures.curtainWall;
  }
  const glassFacadeMat = new THREE.MeshPhysicalMaterial(glassMatParams);

  const atriumGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xa5e4ff,
    roughness: 0.08,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 0.95,
    envMapIntensity: 1.4,
    emissive: new THREE.Color(0x0ea5e9),
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.84,
  });

  const cyanLedMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.1,
  });

  const warmInteriorGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: new THREE.Color(0xf59e0b),
    emissiveIntensity: 0.68,
    roughness: 0.3,
  });

  const forecourtGraniteMat = new THREE.MeshStandardMaterial({
    color: 0x162231,
    roughness: 0.28,
    metalness: 0.22,
    envMapIntensity: 1.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const skyGardenGreenMat = new THREE.MeshStandardMaterial({
    color: 0x1e7a56,
    roughness: 0.82,
    metalness: 0.04,
  });

  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: new THREE.Color(0xef4444),
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });

  const helipadMat = new THREE.MeshStandardMaterial({
    color: 0x26384d,
    roughness: 0.74,
    metalness: 0.18,
  });
  const helipadMarkMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0.55,
    roughness: 0.32,
  });

  // 0. Dark Granite Reflective Forecourt Apron, Ground Podium Plinth & Plaza Bollards
  const forecourt = new THREE.Mesh(new THREE.BoxGeometry(39.4, 0.08, 26.0), forecourtGraniteMat);
  forecourt.position.set(0, 0.04, 1.8);
  forecourt.receiveShadow = true;
  group.add(forecourt);

  const podium = new THREE.Mesh(new THREE.BoxGeometry(34.5, 0.75, 20.5), darkPlinthMat);
  podium.position.set(0, 0.375, 0);
  podium.receiveShadow = true;
  podium.castShadow = !lowSpec;
  group.add(podium);

  const podiumGlowTrim = new THREE.Mesh(new THREE.BoxGeometry(34.8, 0.16, 20.8), cyanLedMat);
  podiumGlowTrim.position.set(0, 0.72, 0);
  group.add(podiumGlowTrim);

  // Illuminated architectural plaza bollards flanking the grand 1F approach
  for (const bx of [-11.5, -5.8, 5.8, 11.5]) {
    const bollardPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.05, 8), darkPlinthMat);
    bollardPost.position.set(bx, 0.54, 13.4);
    group.add(bollardPost);

    const bollardLens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 8), warmInteriorGlowMat);
    bollardLens.position.set(bx, 1.12, 13.4);
    group.add(bollardLens);
  }

  // Sculptural cantilevered entrance canopy facing harbor (+Z)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.42, 5.2), titaniumWhiteMat);
  canopy.position.set(0, 4.35, 10.6);
  canopy.castShadow = !lowSpec;
  group.add(canopy);
  const canopyGlow = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 0.22), cyanLedMat);
  canopyGlow.position.set(0, 4.18, 13.18);
  group.add(canopyGlow);
  for (const sx of [-6.4, 6.4]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.85, 8), silverFrameMat);
    strut.position.set(sx, 2.35, 11.8);
    strut.rotation.x = -0.18;
    group.add(strut);
  }

  // 1. Seven Distinct Futuristic Floors (1F through 7F)
  // Carefully stepped, gently sculpted futuristic profile with cantilevered 7F panoramic penthouse
  const floorSpecs = [
    { floor: 1, w: 30.8, d: 17.6, h: 4.1, zOff: 0.0, skyGarden: false, isLobby: true, isPenthouse: false },
    { floor: 2, w: 29.2, d: 16.4, h: SEASTAR_TOWER_FLOOR_HEIGHT, zOff: -0.25, skyGarden: false, isLobby: false, isPenthouse: false },
    { floor: 3, w: 27.6, d: 15.6, h: SEASTAR_TOWER_FLOOR_HEIGHT, zOff: -0.1, skyGarden: false, isLobby: false, isPenthouse: false },
    { floor: 4, w: 26.2, d: 15.0, h: SEASTAR_TOWER_FLOOR_HEIGHT, zOff: 0.35, skyGarden: true, isLobby: false, isPenthouse: false },
    { floor: 5, w: 25.0, d: 14.4, h: SEASTAR_TOWER_FLOOR_HEIGHT, zOff: 0.1, skyGarden: false, isLobby: false, isPenthouse: false },
    { floor: 6, w: 23.8, d: 13.8, h: SEASTAR_TOWER_FLOOR_HEIGHT, zOff: 0.45, skyGarden: true, isLobby: false, isPenthouse: false },
    { floor: 7, w: 26.6, d: 15.4, h: 4.05, zOff: 0.9, skyGarden: false, isLobby: false, isPenthouse: true },
  ] as const;

  let curY = 0.75;
  for (const spec of floorSpecs) {
    const floorGroup = new THREE.Group();
    floorGroup.name = `seastar_tower_floor_${spec.floor}f`;
    floorGroup.userData.floorNumber = spec.floor;

    // Interior recessed architectural core (gives subtle depth behind glass)
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w - 1.5, spec.h - 0.55, spec.d - 1.5),
      spec.isLobby ? warmInteriorGlowMat : deepSteelMat,
    );
    core.position.set(0, curY + spec.h * 0.5, spec.zOff);
    floorGroup.add(core);

    // Subtle warm interior ceiling light strip on alternating upper floors for architectural depth
    if (!spec.isLobby && (spec.floor === 2 || spec.floor === 3 || spec.floor === 5 || spec.floor === 7)) {
      const ceilingLightBand = new THREE.Mesh(
        new THREE.BoxGeometry(spec.w - 1.9, 0.24, spec.d - 1.9),
        warmInteriorGlowMat,
      );
      ceilingLightBand.position.set(0, curY + spec.h - 0.72, spec.zOff);
      floorGroup.add(ceilingLightBand);
    }

    // Panoramic glass curtain-wall shell
    const glassShell = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w, spec.h - 0.46, spec.d),
      spec.isLobby ? atriumGlassMat : glassFacadeMat,
    );
    glassShell.position.set(0, curY + spec.h * 0.5, spec.zOff);
    glassShell.castShadow = !lowSpec;
    glassShell.receiveShadow = true;
    floorGroup.add(glassShell);

    // Sculpted futuristic white-titanium horizontal floor-plate slab & cantilevered louver rim
    // (Makes all 7 floors immediately countable from any harbor distance!)
    const slabOverhang = spec.isPenthouse ? 1.5 : 0.95;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w + slabOverhang, 0.48, spec.d + slabOverhang),
      titaniumWhiteMat,
    );
    slab.position.set(0, curY + spec.h - 0.16, spec.zOff);
    slab.castShadow = !lowSpec;
    slab.receiveShadow = true;
    floorGroup.add(slab);

    // Continuous luminous cyan architectural ribbon along the front & sides of every floor slab
    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w + slabOverhang + 0.08, 0.13, spec.d + slabOverhang + 0.08),
      cyanLedMat,
    );
    ledStrip.position.set(0, curY + spec.h - 0.16, spec.zOff);
    floorGroup.add(ledStrip);

    // Vertical sculptural titanium curtain-wall fins along front (+Z) facade
    const finCount = spec.isPenthouse ? 7 : 6;
    for (let fi = 0; fi < finCount; fi += 1) {
      const t = fi / (finCount - 1) - 0.5;
      const fx = t * (spec.w - 2.6);
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, spec.h - 0.35, 0.55),
        silverFrameMat,
      );
      fin.position.set(fx, curY + spec.h * 0.5, spec.zOff + spec.d * 0.5 + 0.18);
      floorGroup.add(fin);
    }

    // Recessed futuristic Sky-Garden Terraces on 4F & 6F
    if (spec.skyGarden) {
      for (const side of [-1, 1]) {
        const planter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.52, 2.2), darkPlinthMat);
        planter.position.set(side * (spec.w * 0.36), curY + 0.35, spec.zOff + spec.d * 0.5 + 0.72);
        floorGroup.add(planter);

        const foliage = new THREE.Mesh(
          new THREE.BoxGeometry(3.4, 0.85, 1.8),
          skyGardenGreenMat,
        );
        foliage.position.set(side * (spec.w * 0.36), curY + 0.92, spec.zOff + spec.d * 0.5 + 0.72);
        floorGroup.add(foliage);
      }
    }

    // 1F Grand illuminated glass portal doorway frame facing the quay plaza
    if (spec.isLobby) {
      const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.3, 0.45), titaniumWhiteMat);
      portalFrame.position.set(0, curY + 1.65, spec.zOff + spec.d * 0.5 + 0.14);
      floorGroup.add(portalFrame);
      const portalInner = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.85, 0.52), atriumGlassMat);
      portalInner.position.set(0, curY + 1.45, spec.zOff + spec.d * 0.5 + 0.18);
      floorGroup.add(portalInner);
    }

    group.add(floorGroup);
    curY += spec.h;
  }

  const roofDeckY = curY; // ~26.65m above apron

  // 2. Parametric Sweeping Diagonal Exo-Skeleton Bracing Wings (Port & Starboard)
  // Gives the tower an unmistakable futuristic Neo-Maritime architectural silhouette
  for (const side of [-1, 1]) {
    const wingPillar = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, roofDeckY + 2.2, 2.6),
      titaniumWhiteMat,
    );
    wingPillar.position.set(side * 15.2, roofDeckY * 0.5 + 0.3, 1.2);
    wingPillar.rotation.z = side * 0.13;
    wingPillar.castShadow = !lowSpec;
    group.add(wingPillar);

    const wingAccent = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, roofDeckY + 1.8, 2.75),
      cyanLedMat,
    );
    wingAccent.position.set(side * 15.65, roofDeckY * 0.5 + 0.3, 1.2);
    wingAccent.rotation.z = side * 0.13;
    group.add(wingAccent);

    // Secondary aft diagonal buttress fin
    const aftRib = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, roofDeckY - 1.2, 2.2),
      silverFrameMat,
    );
    aftRib.position.set(side * 14.4, roofDeckY * 0.48, -5.8);
    aftRib.rotation.z = side * 0.09;
    group.add(aftRib);
  }

  // 3. Sculpted Aerodynamic Winged Crown Roof above 7F
  const crownBase = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.85, 16.8), titaniumWhiteMat);
  crownBase.position.set(0, roofDeckY + 0.42, 0.9);
  crownBase.castShadow = !lowSpec;
  group.add(crownBase);

  // Sweeping cantilevered aero-wing canopy floating cleanly above the 7F sky-deck
  const aeroWing = new THREE.Mesh(new THREE.BoxGeometry(33.2, 0.65, 13.8), titaniumWhiteMat);
  aeroWing.position.set(0, roofDeckY + 2.65, 1.4);
  aeroWing.rotation.x = -0.055;
  aeroWing.castShadow = !lowSpec;
  group.add(aeroWing);

  const aeroWingEdge = new THREE.Mesh(new THREE.BoxGeometry(33.4, 0.18, 0.32), cyanLedMat);
  aeroWingEdge.position.set(0, roofDeckY + 2.28, 8.28);
  group.add(aeroWingEdge);

  for (const px of [-11.8, -4.2, 4.2, 11.8]) {
    const crownStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 2.3, 8), silverFrameMat);
    crownStrut.position.set(px, roofDeckY + 1.55, 3.6);
    group.add(crownStrut);
  }

  // 4. Illuminated "SEASTAR 7F" Architectural Facade Signboard mounted on 7F Crown Fascia
  const signTex = createSeastarTowerSignTexture();
  const signMatParams: THREE.MeshStandardMaterialParameters = {
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.15,
    emissive: new THREE.Color(0x0c4a6e),
    emissiveIntensity: 0.55,
  };
  if (signTex) {
    signMatParams.map = signTex;
    signMatParams.emissiveMap = signTex;
  }
  const signMat = new THREE.MeshStandardMaterial(signMatParams);

  const signBackplate = new THREE.Mesh(new THREE.BoxGeometry(17.2, 3.65, 0.55), darkPlinthMat);
  signBackplate.position.set(0, roofDeckY + 1.5, 8.75);
  group.add(signBackplate);

  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(16.6, 3.3), signMat);
  signFace.position.set(0, roofDeckY + 1.5, 9.05);
  group.add(signFace);

  // 5. Rooftop Circular Helipad ("H") + Twin Futuristic Communication Spires with Aviation Beacons
  const helipad = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.8, 0.36, 24), helipadMat);
  helipad.position.set(0, roofDeckY + 3.12, 0.6);
  group.add(helipad);

  const heliRing = new THREE.Mesh(new THREE.TorusGeometry(3.65, 0.14, 8, 28), helipadMarkMat);
  heliRing.rotation.x = Math.PI / 2;
  heliRing.position.set(0, roofDeckY + 3.34, 0.6);
  group.add(heliRing);

  // Crisp H marking on rooftop helipad
  const hLeft = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 2.8), helipadMarkMat);
  hLeft.position.set(-1.1, roofDeckY + 3.34, 0.6);
  const hRight = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 2.8), helipadMarkMat);
  hRight.position.set(1.1, roofDeckY + 3.34, 0.6);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.38), helipadMarkMat);
  hBar.position.set(0, roofDeckY + 3.34, 0.6);
  group.add(hLeft, hRight, hBar);

  // Twin asymmetrical sky spires with red aviation beacons
  const spireSpecs = [
    { x: -11.5, z: -2.4, h: 11.2 },
    { x: 11.5, z: -2.4, h: 8.6 },
  ];
  for (const sp of spireSpecs) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.42, sp.h, 8), silverFrameMat);
    mast.position.set(sp.x, roofDeckY + 2.8 + sp.h * 0.5, sp.z);
    group.add(mast);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), beaconRedMat);
    beacon.position.set(sp.x, roofDeckY + 2.8 + sp.h + 0.25, sp.z);
    group.add(beacon);
  }

  // Batch all static solid titanium/steel/plinth/foliage meshes into 1 draw call
  // while leaving textured glass curtain walls, glowing cyan LED strips, signboard, and beacons intact
  mergeSolidSubtreeToVertexColors(group, {
    lowSpec,
    roughness: 0.34,
    metalness: 0.42,
    castShadow: !lowSpec,
    receiveShadow: !lowSpec,
  });

  // 6. Invisible Clickable Hit Proxy covering the full 7F tower volume
  const totalHeight = roofDeckY + 3.4;
  const hitProxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(36, totalHeight, 22),
    hitProxyMat,
  );
  hitProxy.position.set(
    SEASTAR_TOWER_POSITION.x,
    SEASTAR_TOWER_POSITION.y + totalHeight * 0.5,
    SEASTAR_TOWER_POSITION.z,
  );
  hitProxy.userData.seastarTower = true;

  let sunsetMode = false;

  return {
    group,
    hitProxy,
    floorCount: SEASTAR_TOWER_FLOORS,
    totalHeight,
    setThemeMode: (sunset: boolean) => {
      sunsetMode = sunset;
      glassFacadeMat.emissiveIntensity = sunset ? 0.78 : 0.42;
      atriumGlassMat.emissiveIntensity = sunset ? 0.72 : 0.42;
      warmInteriorGlowMat.emissiveIntensity = sunset ? 1.48 : 0.68;
      signMat.emissiveIntensity = sunset ? 1.15 : 0.55;
      helipadMarkMat.emissiveIntensity = sunset ? 1.1 : 0.55;
      cyanLedMat.emissiveIntensity = sunset ? 1.85 : 1.45;
    },
    update: (_dt: number, elapsed: number, reducedMotion = false) => {
      if (reducedMotion) return;
      const ledBase = sunsetMode ? 1.82 : 1.38;
      cyanLedMat.emissiveIntensity = ledBase + Math.sin(elapsed * 1.9) * 0.28;
      beaconRedMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 3.4) * 0.85;
    },
    dispose: () => {
      disposeObjectTree(group);
      hitProxy.geometry.dispose();
      hitProxyMat.dispose();
      if (signTex) signTex.dispose();
    },
  };
}
