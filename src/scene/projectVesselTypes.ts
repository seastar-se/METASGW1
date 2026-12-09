import * as THREE from 'three';
import { mergeSolidSubtreeToVertexColors } from './meshBatching';
import type { DecorativeVesselType } from './sceneryCatalog';
import type { HarborTexturePack } from './textures';

export const VESSEL_SILHOUETTE_IDS = [
  'seastar_flagship',
  'lng_carrier',
  'container_ship',
  'vlcc_tanker',
  'bulk_carrier',
  'floating_dock',
  'wtiv_jackup',
  'fpso_offshore',
  'cruise_liner',
  'roro_car_carrier',
  'icebreaker_research',
  'naval_vessel',
  'harbor_tug',
] as const;

export type VesselSilhouetteId = (typeof VESSEL_SILHOUETTE_IDS)[number] | DecorativeVesselType;

export function getVesselSilhouetteByIndex(index: number): VesselSilhouetteId {
  // Prioritize iconic commercial shipbuilding silhouettes for project berths (0..3)
  const primaryOrder: VesselSilhouetteId[] = [
    'lng_carrier',
    'container_ship',
    'vlcc_tanker',
    'bulk_carrier',
    'wtiv_jackup',
    'fpso_offshore',
    'cruise_liner',
    'roro_car_carrier',
    'icebreaker_research',
    'naval_vessel',
  ];
  return primaryOrder[Math.abs(index) % primaryOrder.length];
}

/**
 * Cleanly disposes all geometries and materials inside a replaced 3D vessel group
 * so dynamically updated project berths and pooled infinite chunks have zero GPU memory leaks.
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => materials.add(m));
      } else {
        materials.add(mesh.material);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

/**
 * Creates a sculpted naval hull silhouette in planform using THREE.Shape + ExtrudeGeometry
 * with flared curved bow, smooth parallel midbody, and tapered transom stern (no boxy cubes!).
 * Oriented so bow faces -Z, stern faces +Z, and extrusion runs vertically from yBottom to yBottom + height.
 */
function createSculptedHullLayer(opts: {
  halfBeam: number;
  parallelHalfLen: number;
  bowLen: number;
  sternLen: number;
  height: number;
  yBottom: number;
  bevel?: number;
  mat: THREE.Material;
}): THREE.Mesh {
  const { halfBeam, parallelHalfLen, bowLen, sternLen, height, yBottom, mat } = opts;
  const bevel = opts.bevel ?? 0.24;

  // Shape is in 2D (x, y) -> rotated +90° around X maps shape (x, y) to world (x, yBottom + h, y)
  // Actually rotation.x = Math.PI / 2 maps local +Y -> world +Z and local +Z -> world -Y!
  // So we place bow at shape y = -(parallelHalfLen + bowLen) and extrude depth = height downward,
  // positioning mesh.position.y = yBottom + height.
  const shape = new THREE.Shape();
  const bowZ = -(parallelHalfLen + bowLen);
  const sternZ = parallelHalfLen + sternLen;
  const transomHalfW = halfBeam * 0.62;

  shape.moveTo(0, bowZ);
  // Starboard curved bow flare into parallel midbody
  shape.bezierCurveTo(
    halfBeam * 0.42,
    bowZ + bowLen * 0.26,
    halfBeam * 0.96,
    -parallelHalfLen - bowLen * 0.24,
    halfBeam,
    -parallelHalfLen,
  );
  // Starboard parallel midbody
  shape.lineTo(halfBeam, parallelHalfLen * 0.85);
  // Starboard stern run to transom
  shape.quadraticCurveTo(halfBeam * 0.92, sternZ - sternLen * 0.28, transomHalfW, sternZ);
  // Transom stern
  shape.lineTo(-transomHalfW, sternZ);
  // Port stern run
  shape.quadraticCurveTo(-halfBeam * 0.92, sternZ - sternLen * 0.28, -halfBeam, parallelHalfLen * 0.85);
  // Port parallel midbody
  shape.lineTo(-halfBeam, -parallelHalfLen);
  // Port curved bow flare back to stem
  shape.bezierCurveTo(
    -halfBeam * 0.96,
    -parallelHalfLen - bowLen * 0.24,
    -halfBeam * 0.42,
    bowZ + bowLen * 0.26,
    0,
    bowZ,
  );
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, height),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 2,
    curveSegments: 16,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = yBottom + height;
  return mesh;
}

/**
 * Adds a realistic 3-tier marine hull stack:
 *   1) Anti-fouling crimson boot-top below/at waterline (narrower bilge curvature)
 *   2) Crisp white Plimsoll waterline accent band
 *   3) Flared low-saturation navy/slate freeboard hull + bulbous bow + recessed main deck & gunwale railings
 */
function addCurvedMarineHull(
  g: THREE.Group,
  opts: {
    halfBeam: number;
    parallelHalfLen: number;
    bowLen: number;
    sternLen: number;
    freeboardH: number;
    hullMat: THREE.Material;
    bootMat: THREE.Material;
    deckMat: THREE.Material;
    railMat: THREE.Material;
    includeBulbousBow?: boolean;
  },
): void {
  const {
    halfBeam,
    parallelHalfLen,
    bowLen,
    sternLen,
    freeboardH,
    hullMat,
    bootMat,
    deckMat,
    railMat,
  } = opts;

  // Lower bilge / anti-fouling red waterline hull (slightly tucked inward for realistic bilge curve)
  const lowerHull = createSculptedHullLayer({
    halfBeam: halfBeam * 0.95,
    parallelHalfLen,
    bowLen: bowLen * 0.94,
    sternLen: sternLen * 0.92,
    height: 1.45,
    yBottom: -0.35,
    bevel: 0.26,
    mat: bootMat,
  });
  lowerHull.userData.isShipHull = true;
  g.add(lowerHull);

  // Crisp white Plimsoll waterline boot-top stripe between anti-fouling red & hull freeboard
  const waterlineStripe = createSculptedHullLayer({
    halfBeam: halfBeam * 0.985,
    parallelHalfLen,
    bowLen: bowLen * 0.97,
    sternLen: sternLen * 0.96,
    height: 0.22,
    yBottom: 0.92,
    bevel: 0.04,
    mat: railMat,
  });
  waterlineStripe.userData.isShipHull = true;
  g.add(waterlineStripe);

  // Upper flared freeboard hull
  const upperHull = createSculptedHullLayer({
    halfBeam,
    parallelHalfLen,
    bowLen,
    sternLen,
    height: freeboardH,
    yBottom: 1.05,
    bevel: 0.22,
    mat: hullMat,
  });
  upperHull.userData.isShipHull = true;
  g.add(upperHull);

  // Main deck plate slightly inset with raised bulwark lip
  const deckPlate = createSculptedHullLayer({
    halfBeam: halfBeam * 0.93,
    parallelHalfLen: parallelHalfLen * 0.98,
    bowLen: bowLen * 0.92,
    sternLen: sternLen * 0.94,
    height: 0.16,
    yBottom: 1.05 + freeboardH + 0.16,
    bevel: 0,
    mat: deckMat,
  });
  deckPlate.userData.isShipHull = true;
  g.add(deckPlate);

  // Forecastle raised bow bulwark
  const forecastleY = 1.05 + freeboardH + 0.15;
  const forecastle = createSculptedHullLayer({
    halfBeam: halfBeam * 0.96,
    parallelHalfLen: 0.5,
    bowLen: bowLen * 0.92,
    sternLen: 1.0,
    height: 0.85,
    yBottom: forecastleY,
    bevel: 0.1,
    mat: hullMat,
  });
  forecastle.userData.isShipHull = true;
  g.add(forecastle);

  // Forecastle bow equipment: twin anchor windlass drums, bollards, bow jackstaff mast & hawsepipes
  const bowTipZ = -(parallelHalfLen + bowLen);
  const forecastleTopY = forecastleY + 0.92;
  const bowHardwareMat = bootMat;
  for (const side of [-1, 1]) {
    // Anchor hawsepipe pocket & stowed dark steel stock anchor on port/starboard bow cheeks
    const hawseX = side * (halfBeam * 0.44);
    const hawseZ = -(parallelHalfLen + bowLen * 0.54);
    const hawseY = 1.05 + freeboardH * 0.68;
    const hawsePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.36, 8), bowHardwareMat);
    hawsePipe.rotation.z = side * (Math.PI * 0.42);
    hawsePipe.position.set(hawseX, hawseY, hawseZ);
    hawsePipe.userData.isShipHull = true;
    g.add(hawsePipe);

    const anchorFluke = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 0.58), bowHardwareMat);
    anchorFluke.position.set(hawseX + side * 0.12, hawseY - 0.32, hawseZ + 0.08);
    anchorFluke.rotation.z = side * 0.16;
    anchorFluke.userData.isShipHull = true;
    g.add(anchorFluke);

    // Forecastle mooring winch drum & twin bollards
    if (halfBeam >= 3.4) {
      const windlass = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 8), railMat);
      windlass.rotation.z = Math.PI / 2;
      windlass.position.set(side * (halfBeam * 0.26), forecastleTopY + 0.28, bowTipZ + bowLen * 0.52);
      windlass.userData.isShipHull = true;
      g.add(windlass);

      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.48, 6), bowHardwareMat);
      bollard.position.set(side * (halfBeam * 0.58), forecastleTopY + 0.22, bowTipZ + bowLen * 0.68);
      bollard.userData.isShipHull = true;
      g.add(bollard);

      // Aft quarter mooring chocks / bollards
      const aftBollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.48, 6), bowHardwareMat);
      aftBollard.position.set(side * (halfBeam * 0.62), 1.05 + freeboardH + 0.48, parallelHalfLen + sternLen * 0.62);
      aftBollard.userData.isShipHull = true;
      g.add(aftBollard);
    }
  }

  // Forward bow jackstaff / navigation foremast
  if (halfBeam >= 3.4) {
    const bowMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 2.8, 6), railMat);
    bowMast.position.set(0, forecastleTopY + 1.35, bowTipZ + bowLen * 0.24);
    bowMast.userData.isShipHull = true;
    g.add(bowMast);
    const bowLightArm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), railMat);
    bowLightArm.position.set(0, forecastleTopY + 2.35, bowTipZ + bowLen * 0.24);
    bowLightArm.userData.isShipHull = true;
    g.add(bowLightArm);
  }

  // Thin deck perimeter safety rails + intermediate mid-rail & vertical stanchions along port & starboard midbody
  const railY = 1.05 + freeboardH + 0.72;
  const railLen = parallelHalfLen * 1.78;
  const stanchionCount = Math.max(4, Math.min(10, Math.floor(railLen / 3.8)));
  for (const side of [-1, 1]) {
    const rx = side * (halfBeam * 0.94);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, railLen), railMat);
    topRail.position.set(rx, railY, 0);
    topRail.userData.isShipHull = true;
    g.add(topRail);

    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, railLen), railMat);
    midRail.position.set(rx, railY - 0.28, 0);
    midRail.userData.isShipHull = true;
    g.add(midRail);

    for (let si = 0; si <= stanchionCount; si += 1) {
      const sz = -railLen * 0.5 + (si / stanchionCount) * railLen;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), railMat);
      post.position.set(rx, railY - 0.28, sz);
      post.userData.isShipHull = true;
      g.add(post);
    }

    // Hull side rubbing strake fender rib along midbody
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, parallelHalfLen * 1.68), railMat);
    strake.position.set(side * (halfBeam + 0.06), 1.05 + freeboardH * 0.84, 0);
    strake.userData.isShipHull = true;
    g.add(strake);
  }

  // Bulbous bow projecting at waterline
  if (opts.includeBulbousBow !== false) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(Math.min(1.5, halfBeam * 0.25), 14, 10), bootMat);
    bulb.scale.set(0.82, 0.72, 2.35);
    bulb.position.set(0, 0.24, -(parallelHalfLen + bowLen + 0.55));
    bulb.userData.isShipHull = true;
    g.add(bulb);
  }
}

/**
 * Adds a realistic stepped commercial ship accommodation house with bridge wings,
 * panoramic tinted windows, orange enclosed lifeboats, radar mast, and tapered funnel.
 */
function addCommercialSuperstructure(
  g: THREE.Group,
  opts: {
    zCenter: number;
    deckY: number;
    width: number;
    levels: number;
    whiteMat: THREE.Material;
    glassMat: THREE.Material;
    funnelMat: THREE.Material;
    lifeboatMat: THREE.Material;
    darkSteelMat: THREE.Material;
  },
): void {
  const { zCenter, deckY, width, levels, whiteMat, glassMat, funnelMat, lifeboatMat, darkSteelMat } = opts;
  const levelH = 1.95;
  const superGroup = new THREE.Group();
  superGroup.userData.isShipSuperstructure = true;

  for (let lv = 0; lv < levels; lv += 1) {
    const w = width * (1 - lv * 0.05);
    const l = Math.max(4.4, 7.6 - lv * 0.65);
    const y = deckY + lv * levelH + levelH * 0.5;
    const tier = new THREE.Mesh(new THREE.BoxGeometry(w, levelH - 0.08, l), whiteMat);
    tier.position.set(0, y, zCenter + lv * 0.12);
    superGroup.add(tier);

    // Porthole / cabin window strip on each tier
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.42, l * 0.76), glassMat);
    strip.position.set(0, y + 0.16, zCenter + lv * 0.12 - 0.15);
    superGroup.add(strip);
  }

  const bridgeY = deckY + levels * levelH + 0.85;
  // Navigation bridge + full-beam cantilevered bridge wings
  const bridgeCore = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 1.8, 3.6), whiteMat);
  bridgeCore.position.set(0, bridgeY, zCenter - 0.65);
  superGroup.add(bridgeCore);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(width * 1.42, 1.35, 1.85), whiteMat);
  wing.position.set(0, bridgeY + 0.1, zCenter - 1.25);
  superGroup.add(wing);

  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(width * 1.34, 0.72, 1.95), glassMat);
  bridgeGlass.position.set(0, bridgeY + 0.18, zCenter - 1.3);
  superGroup.add(bridgeGlass);

  // Bridge wing roof overhang & port (red) / starboard (green) navigation light housings
  const wingOverhang = new THREE.Mesh(new THREE.BoxGeometry(width * 1.48, 0.18, 2.15), whiteMat);
  wingOverhang.position.set(0, bridgeY + 0.84, zCenter - 1.25);
  superGroup.add(wingOverhang);

  const portNavMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: new THREE.Color(0xdc2626),
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  const stbdNavMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: new THREE.Color(0x16a34a),
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  const portLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.42), portNavMat);
  portLight.position.set(-(width * 0.72), bridgeY + 0.36, zCenter - 1.55);
  superGroup.add(portLight);
  const stbdLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.42), stbdNavMat);
  stbdLight.position.set(width * 0.72, bridgeY + 0.36, zCenter - 1.55);
  superGroup.add(stbdLight);

  // Bridge roof radar mast + dual X/S-band scanners + twin white VSAT satcom radome spheres
  const mastBaseY = bridgeY + 0.95;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 4.8, 8), whiteMat);
  mast.position.set(0, mastBaseY + 2.4, zCenter - 1.0);
  superGroup.add(mast);

  const crossTree = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 0.18), whiteMat);
  crossTree.position.set(0, mastBaseY + 3.1, zCenter - 1.0);
  superGroup.add(crossTree);

  const primaryRadar = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 0.24), darkSteelMat);
  primaryRadar.position.set(0, mastBaseY + 4.35, zCenter - 1.0);
  superGroup.add(primaryRadar);

  const secondaryRadar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.2), darkSteelMat);
  secondaryRadar.position.set(0, mastBaseY + 3.45, zCenter - 1.38);
  superGroup.add(secondaryRadar);

  // Twin maritime VSAT satcom radomes on bridge roof deck
  for (const side of [-1, 1]) {
    const radomePed = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.55, 8), darkSteelMat);
    radomePed.position.set(side * (width * 0.28), mastBaseY + 0.28, zCenter - 0.75);
    superGroup.add(radomePed);
    const radomeBall = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), whiteMat);
    radomeBall.position.set(side * (width * 0.28), mastBaseY + 0.92, zCenter - 0.75);
    superGroup.add(radomeBall);
  }

  // Enclosed orange davit lifeboats + steel davit cradle arms + lifebuoy rings on port & starboard sides
  for (const side of [-1, 1]) {
    const boatX = side * (width * 0.54 + 0.42);
    const boat = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.85, 6, 10), lifeboatMat);
    boat.rotation.x = Math.PI / 2;
    boat.position.set(boatX, deckY + 2.6, zCenter + 0.8);
    superGroup.add(boat);

    for (const dz of [-0.75, 0.75]) {
      const davit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.14), darkSteelMat);
      davit.position.set(boatX - side * 0.36, deckY + 2.25, zCenter + 0.8 + dz);
      davit.rotation.z = side * 0.24;
      superGroup.add(davit);
    }

    // Orange safety lifebuoy ring mounted on outer bridge wing bulkhead
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 6, 12), lifeboatMat);
    buoy.position.set(side * (width * 0.64), bridgeY - 0.1, zCenter - 2.22);
    superGroup.add(buoy);

    // Exterior diagonal accommodation ladder/stairway run on lower tiers
    const stairRun = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 2.8), darkSteelMat);
    stairRun.position.set(side * (width * 0.52), deckY + levelH * 0.85, zCenter - 1.4);
    stairRun.rotation.x = 0.58;
    superGroup.add(stairRun);
  }

  // Sculpted tapered exhaust funnel casing with dark soot top & twin internal exhaust pipes
  const funnelY = deckY + levels * levelH + 1.5;
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.75, 4.2, 8), funnelMat);
  funnel.scale.set(0.82, 1.0, 1.25);
  funnel.position.set(0, funnelY, zCenter + 2.75);
  superGroup.add(funnel);

  const funnelCap = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.2, 0.65, 8), darkSteelMat);
  funnelCap.scale.set(0.82, 1.0, 1.25);
  funnelCap.position.set(0, deckY + levels * levelH + 3.7, zCenter + 2.75);
  superGroup.add(funnelCap);

  for (const ez of [2.35, 3.15]) {
    const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.85, 8), darkSteelMat);
    exhaustPipe.position.set(0, deckY + levels * levelH + 4.18, zCenter + ez);
    superGroup.add(exhaustPipe);
  }

  g.add(superGroup);
}

/**
 * Builds a high-craft procedural 3D vessel (curved Shape+ExtrudeGeometry hull, PBR marine paint,
 * superstructure, railings, lifeboats, funnel, and vessel-class cargo silhouette).
 * Centered around local (0, 0, 0) with bow facing -Z and waterline at y = 0.
 */
export function buildProjectVessel3D(
  vesselType: VesselSilhouetteId,
  textures: HarborTexturePack,
  windowGlowMat: THREE.MeshStandardMaterial,
  lowSpec = false,
  hullColorHex?: string | null,
): THREE.Group {
  const g = new THREE.Group();
  const glassMat = windowGlowMat.clone();
  glassMat.roughness = 0.12;
  glassMat.metalness = 0.65;
  glassMat.envMapIntensity = 1.45;
  const customHullColor =
    typeof hullColorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hullColorHex.trim())
      ? new THREE.Color(hullColorHex.trim())
      : null;

  // Realistic low-saturation maritime paint palette (Requirement #3), with optional user hull override
  const hullNavy = new THREE.MeshStandardMaterial({
    color: customHullColor ? customHullColor.clone() : 0x19324a,
    roughness: 0.48,
    metalness: 0.28,
  });
  const hullSlate = new THREE.MeshStandardMaterial({
    color: customHullColor ? customHullColor.clone() : 0x2a3b4d,
    roughness: 0.52,
    metalness: 0.26,
  });
  const hullRed = new THREE.MeshStandardMaterial({ color: 0x8b2626, roughness: 0.6, metalness: 0.14 });
  const deckSlate = new THREE.MeshStandardMaterial({ color: 0x415061, roughness: 0.72, metalness: 0.12 });
  const deckGreen = new THREE.MeshStandardMaterial({ color: 0x2f5a4f, roughness: 0.7, metalness: 0.1 });
  const whiteSteel = new THREE.MeshStandardMaterial({ color: 0xcfd8e2, roughness: 0.56, metalness: 0.12 });
  const marineBlue = new THREE.MeshStandardMaterial({ color: 0x1e567d, roughness: 0.48, metalness: 0.24 });
  const craneOchre = new THREE.MeshStandardMaterial({ color: 0xc48f22, roughness: 0.48, metalness: 0.26 });
  const lifeboatOrange = new THREE.MeshStandardMaterial({ color: 0xc4471b, roughness: 0.46, metalness: 0.14 });
  const silverMetal = new THREE.MeshStandardMaterial({ color: 0xb2becb, roughness: 0.4, metalness: 0.38 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x222c38, roughness: 0.56, metalness: 0.52 });

  if (vesselType === 'seastar_flagship') {
    // 0. HERO FLAGSHIP "씨스타호" — Unmistakable Pearl-White Hull + Bold Royal-Blue Sheer Stripe & Domes
    const pureWhiteHull = new THREE.MeshStandardMaterial({
      color: customHullColor ? customHullColor.clone() : 0xf1f5f9,
      roughness: 0.36,
      metalness: 0.14,
    });
    const pureWhiteDetail = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.36, metalness: 0.14 });
    const royalBlueBand = new THREE.MeshStandardMaterial({ color: 0x0f5cc0, roughness: 0.34, metalness: 0.24 });
    const deepBlueBoot = new THREE.MeshStandardMaterial({ color: 0x0b356b, roughness: 0.48, metalness: 0.2 });
    const teakDeck = new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.62, metalness: 0.1 });

    addCurvedMarineHull(g, {
      halfBeam: 5.9,
      parallelHalfLen: 15.2,
      bowLen: 10.8,
      sternLen: 5.2,
      freeboardH: 3.9,
      hullMat: pureWhiteHull,
      bootMat: deepBlueBoot,
      deckMat: teakDeck,
      railMat: royalBlueBand,
    });

    // Signature full-length continuous Royal-Blue Hull Stripe along both sides & bow flare
    const royalStripe = createSculptedHullLayer({
      halfBeam: 6.08,
      parallelHalfLen: 15.2,
      bowLen: 10.6,
      sternLen: 5.1,
      height: 1.05,
      yBottom: 2.35,
      bevel: 0.08,
      mat: royalBlueBand,
    });
    royalStripe.userData.isShipHull = true;
    g.add(royalStripe);

    // Secondary crisp cyan-blue upper sheer accent ribbon
    const sheerRibbon = createSculptedHullLayer({
      halfBeam: 6.05,
      parallelHalfLen: 15.0,
      bowLen: 10.2,
      sternLen: 5.0,
      height: 0.32,
      yBottom: 4.25,
      bevel: 0.04,
      mat: royalBlueBand,
    });
    sheerRibbon.userData.isShipHull = true;
    g.add(sheerRibbon);

    // 4 gleaming pearl-white spherical Moss domes with Royal-Blue base skirts
    const domeGeo = new THREE.SphereGeometry(3.75, 24, 18);
    const collarGeo = new THREE.CylinderGeometry(3.95, 4.15, 2.0, 24);
    const equatorGeo = new THREE.TorusGeometry(3.82, 0.16, 8, 24);
    for (const tz of [-11.8, -3.7, 4.4, 12.5]) {
      const collar = new THREE.Mesh(collarGeo, royalBlueBand);
      collar.position.set(0, 5.55, tz);
      g.add(collar);

      const dome = new THREE.Mesh(domeGeo, pureWhiteDetail);
      dome.position.set(0, 6.65, tz);
      g.add(dome);

      const equator = new THREE.Mesh(equatorGeo, royalBlueBand);
      equator.rotation.x = Math.PI / 2;
      equator.position.set(0, 6.65, tz);
      g.add(equator);
    }

    // Elevated white/blue cryogenic catwalk & dual pipes
    const pipeDeck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 29.0), royalBlueBand);
    pipeDeck.position.set(0, 10.6, 0.2);
    g.add(pipeDeck);

    for (const px of [-0.36, 0.36]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 29.4, 10), pureWhiteDetail);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 10.95, 0.2);
      g.add(pipe);
    }

    addCommercialSuperstructure(g, {
      zCenter: 17.6,
      deckY: 5.1,
      width: 9.4,
      levels: 4,
      whiteMat: pureWhiteDetail,
      glassMat,
      funnelMat: royalBlueBand,
      lifeboatMat: lifeboatOrange,
      darkSteelMat: darkSteel,
    });
  } else if (vesselType === 'lng_carrier') {
    // 1. Standard Moss-Type LNG Carrier (business project ship)
    addCurvedMarineHull(g, {
      halfBeam: 5.9,
      parallelHalfLen: 15.2,
      bowLen: 10.6,
      sternLen: 5.2,
      freeboardH: 3.7,
      hullMat: hullNavy,
      bootMat: hullRed,
      deckMat: deckGreen,
      railMat: whiteSteel,
    });

    const domeGeo = new THREE.SphereGeometry(3.85, 24, 18);
    const collarGeo = new THREE.CylinderGeometry(4.02, 4.18, 1.9, 24);
    const equatorGeo = new THREE.TorusGeometry(3.92, 0.14, 8, 24);
    for (const tz of [-11.8, -3.7, 4.4, 12.5]) {
      const collar = new THREE.Mesh(collarGeo, marineBlue);
      collar.position.set(0, 5.4, tz);
      g.add(collar);

      const dome = new THREE.Mesh(domeGeo, whiteSteel);
      dome.position.set(0, 6.45, tz);
      g.add(dome);

      const equator = new THREE.Mesh(equatorGeo, silverMetal);
      equator.rotation.x = Math.PI / 2;
      equator.position.set(0, 6.45, tz);
      g.add(equator);
    }

    // Elevated cryogenic pipe trunkway + cargo manifold + cryogenic vent masts
    const pipeDeck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 29.0), silverMetal);
    pipeDeck.position.set(0, 10.45, 0.2);
    g.add(pipeDeck);

    for (const px of [-0.36, 0.36]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 29.4, 10), silverMetal);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 10.82, 0.2);
      g.add(pipe);
    }

    // Twin cryogenic relief vent risers between domes
    for (const vz of [-7.75, 8.45]) {
      const ventMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 3.6, 8), whiteSteel);
      ventMast.position.set(0, 12.15, vz);
      g.add(ventMast);
      const ventCap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.45, 8), darkSteel);
      ventCap.position.set(0, 14.1, vz);
      g.add(ventCap);
    }

    const manifold = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.3, 2.4), lifeboatOrange);
    manifold.position.set(4.1, 6.1, 0.4);
    g.add(manifold);
    const manifoldMirror = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 2.0), silverMetal);
    manifoldMirror.position.set(-4.0, 5.85, 0.4);
    g.add(manifoldMirror);

    addCommercialSuperstructure(g, {
      zCenter: 17.6,
      deckY: 4.95,
      width: 9.2,
      levels: 3,
      whiteMat: whiteSteel,
      glassMat,
      funnelMat: marineBlue,
      lifeboatMat: lifeboatOrange,
      darkSteelMat: darkSteel,
    });
  } else if (vesselType === 'container_ship') {
    // 2. Ultra-Large Container Vessel — Sculpted Curved Hull + Corrugated Multi-Color ISO Stacks + Lashing Bridges
    addCurvedMarineHull(g, {
      halfBeam: 5.7,
      parallelHalfLen: 15.6,
      bowLen: 9.8,
      sternLen: 4.8,
      freeboardH: 3.5,
      hullMat: hullNavy,
      bootMat: hullRed,
      deckMat: deckSlate,
      railMat: whiteSteel,
    });

    const cGeo = new THREE.BoxGeometry(2.15, 2.0, 5.7);
    const cMat = lowSpec
      ? new THREE.MeshLambertMaterial({ color: 0xffffff })
      : new THREE.MeshStandardMaterial({
          color: 0xffffff,
          bumpMap: textures.containerRibBump,
          bumpScale: 0.09,
          roughnessMap: textures.containerRibRoughness,
          roughness: 0.68,
          metalness: 0.26,
        });
    // Low-saturation realistic shipping line container palette
    const palette = [0x1e5c8a, 0x8e3333, 0xb87628, 0x2a6b55, 0x354d6e, 0xa84d25];
    const bays = [-12.2, -5.6, 1.0];
    const boxes = new THREE.InstancedMesh(cGeo, cMat, bays.length * 4 * 3);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let idx = 0;
    for (let b = 0; b < bays.length; b += 1) {
      for (let c = 0; c < 4; c += 1) {
        for (let t = 0; t < 3; t += 1) {
          dummy.position.set(-3.45 + c * 2.3, 5.7 + t * 2.05, bays[b]);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          boxes.setMatrixAt(idx, dummy.matrix);
          col.setHex(palette[(b * 5 + c * 3 + t * 2) % palette.length]);
          boxes.setColorAt(idx, col);
          idx += 1;
        }
      }
    }
    boxes.instanceMatrix.needsUpdate = true;
    if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
    boxes.computeBoundingSphere();
    g.add(boxes);

    // Lashing bridges & twin deck cranes between bays
    for (const cz of [-8.9, -2.3]) {
      const lashing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.8, 0.55), darkSteel);
      lashing.position.set(0, 6.6, cz);
      g.add(lashing);

      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.65, 7.6, 10), craneOchre);
      ped.position.set(0, 8.6, cz);
      g.add(ped);
      const jib = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 9.2), craneOchre);
      jib.position.set(0, 12.3, cz - 3.6);
      jib.rotation.x = 0.26;
      g.add(jib);
    }

    addCommercialSuperstructure(g, {
      zCenter: 13.6,
      deckY: 4.75,
      width: 9.0,
      levels: 4,
      whiteMat: whiteSteel,
      glassMat,
      funnelMat: hullRed,
      lifeboatMat: lifeboatOrange,
      darkSteelMat: darkSteel,
    });
  } else if (vesselType === 'bulk_carrier') {
    // 3. General Cargo / Handymax Bulk Carrier — 4 Hatched Holds + 4 Articulated Deck Cranes
    addCurvedMarineHull(g, {
      halfBeam: 5.5,
      parallelHalfLen: 14.8,
      bowLen: 9.2,
      sternLen: 4.6,
      freeboardH: 3.4,
      hullMat: hullSlate,
      bootMat: hullRed,
      deckMat: deckGreen,
      railMat: whiteSteel,
    });

    // 4 raised cargo hatch coamings + corrugated hatch covers + hydraulic securing cleats
    for (const hz of [-12.0, -5.2, 1.6, 8.4]) {
      const coaming = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.25, 5.2), hullRed);
      coaming.position.set(0, 5.25, hz);
      g.add(coaming);
      const cover = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.3, 4.9), darkSteel);
      cover.position.set(0, 5.95, hz);
      g.add(cover);
      const centerSeam = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.14, 0.22), whiteSteel);
      centerSeam.position.set(0, 6.14, hz);
      g.add(centerSeam);
    }

    // 3 Centerline Cargo Deck Cranes with angled jibs, crane houses, hoist wires & hook blocks
    for (const cz of [-8.6, -1.8, 5.0]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 6.2, 10), craneOchre);
      post.position.set(0, 7.7, cz);
      g.add(post);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 1.8), whiteSteel);
      cab.position.set(0, 10.6, cz + 0.2);
      g.add(cab);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 10.6), craneOchre);
      boom.position.set(0, 12.6, cz - 4.4);
      boom.rotation.x = 0.34;
      g.add(boom);
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.8, 6), darkSteel);
      wire.position.set(0, 11.7, cz - 8.6);
      g.add(wire);
      const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.44), lifeboatOrange);
      hookBlock.position.set(0, 9.25, cz - 8.6);
      g.add(hookBlock);
    }

    addCommercialSuperstructure(g, {
      zCenter: 15.6,
      deckY: 4.65,
      width: 8.6,
      levels: 3,
      whiteMat: whiteSteel,
      glassMat,
      funnelMat: marineBlue,
      lifeboatMat: lifeboatOrange,
      darkSteelMat: darkSteel,
    });
  } else if (vesselType === 'floating_dock') {
    // 4. Monumental Floating Dry Dock (FD-01) — Wide Open Ballast Deck, Twin Towering Wing Walls, Rib Buttresses, 2 Cranes & Inner Hull
    const dockSteel = new THREE.MeshStandardMaterial({
      color: customHullColor ? customHullColor.clone().multiplyScalar(0.82) : 0x3b4d63,
      roughness: 0.52,
      metalness: 0.38,
    });
    const dockWallLight = new THREE.MeshStandardMaterial({
      color: customHullColor ? customHullColor.clone() : 0x526780,
      roughness: 0.48,
      metalness: 0.34,
    });
    const dockDeckConcrete = new THREE.MeshStandardMaterial({ color: 0x6c7c8e, roughness: 0.78, metalness: 0.14 });
    const hazardYellow = new THREE.MeshStandardMaterial({ color: 0xebb320, roughness: 0.4, metalness: 0.2 });

    // Broad submerged ballast pontoon barge (unmistakably wide rectangular dry-dock footprint)
    const pontoon = new THREE.Mesh(new THREE.BoxGeometry(23.4, 2.3, 51.0), dockSteel);
    pontoon.position.set(0, 0.75, 0);
    g.add(pontoon);

    // Wide bright open dry-dock working deck plate
    const floorPlate = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.32, 49.4), dockDeckConcrete);
    floorPlate.position.set(0, 1.98, 0);
    g.add(floorPlate);

    // Longitudinal yellow safety guide lanes on wide dock deck
    for (const lx of [-6.8, 6.8]) {
      const lane = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 48.2), hazardYellow);
      lane.position.set(lx, 2.18, 0);
      g.add(lane);
    }

    // Twin towering port & starboard wing walls + external structural steel ribs + 2 rail-mounted dock cranes
    for (const side of [-1, 1]) {
      const wallX = side * 10.1;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(3.0, 11.0, 50.0), dockWallLight);
      wall.position.set(wallX, 6.9, 0);
      g.add(wall);

      // External vertical steel stiffening ribs along wing walls for unmistakable dry-dock architecture
      for (let rz = -22; rz <= 22; rz += 5.5) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.55, 10.6, 0.65), dockSteel);
        rib.position.set(wallX + side * 1.55, 6.8, rz);
        g.add(rib);
      }

      const waterlineBand = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.55, 50.3), hullRed);
      waterlineBand.position.set(wallX, 1.48, 0);
      g.add(waterlineBand);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.46, 50.3), hazardYellow);
      topRail.position.set(wallX, 12.55, 0);
      g.add(topRail);

      // Rail-mounted dock jib crane (1 on Port wall, 1 on Starboard wall = 2 dock cranes!)
      const craneZ = side < 0 ? -10.0 : 9.0;
      const craneGroup = new THREE.Group();
      craneGroup.position.set(wallX, 12.75, craneZ);

      const gantry = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.0, 3.8), marineBlue);
      gantry.position.set(0, 1.5, 0);
      craneGroup.add(gantry);

      const craneCab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.7), whiteSteel);
      craneCab.position.set(0, 4.05, 0);
      craneGroup.add(craneCab);

      const boomPivot = new THREE.Group();
      boomPivot.position.set(-side * 0.4, 4.6, 0);
      boomPivot.rotation.y = side < 0 ? -0.52 : Math.PI - 0.52;
      const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.76, 16.0), craneOchre);
      craneBoom.position.set(0, 3.8, -6.5);
      craneBoom.rotation.x = 0.52;
      boomPivot.add(craneBoom);
      craneGroup.add(boomPivot);

      g.add(craneGroup);
    }

    // Dockmaster Control Room on Port Aft Wing Wall
    const ctrl = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.8, 5.0), whiteSteel);
    ctrl.position.set(-10.1, 14.1, 19.2);
    g.add(ctrl);
    const ctrlWin = new THREE.Mesh(new THREE.BoxGeometry(3.74, 0.96, 4.0), glassMat);
    ctrlWin.position.set(-10.1, 14.3, 19.2);
    g.add(ctrlWin);

    // Keel & bilge timber/steel blocks along wide dry-dock floor
    for (let k = -16; k <= 16; k += 4) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.15, 1.35), darkSteel);
      block.position.set(0, 2.65, k);
      g.add(block);
    }

    // Curved vessel under construction resting on the keel blocks inside FD-01!
    const innerVessel = new THREE.Group();
    innerVessel.position.set(0, 3.3, 0);
    addCurvedMarineHull(innerVessel, {
      halfBeam: 4.5,
      parallelHalfLen: 10.5,
      bowLen: 7.4,
      sternLen: 3.8,
      freeboardH: 3.1,
      hullMat: hullNavy,
      bootMat: hullRed,
      deckMat: deckSlate,
      railMat: whiteSteel,
    });
    addCommercialSuperstructure(innerVessel, {
      zCenter: 9.2,
      deckY: 4.25,
      width: 6.8,
      levels: 3,
      whiteMat: whiteSteel,
      glassMat,
      funnelMat: marineBlue,
      lifeboatMat: lifeboatOrange,
      darkSteelMat: darkSteel,
    });
    g.add(innerVessel);
  } else if (vesselType === 'vlcc_tanker') {
    // 5. 300K DWT VLCC Tanker — Broad Curved Hull, Crimson Deck, Pipe Rack & Hose Cranes
    const tankerDeck = new THREE.MeshStandardMaterial({ color: 0x732626, roughness: 0.66, metalness: 0.14 });
    addCurvedMarineHull(g, {
      halfBeam: 6.8,
      parallelHalfLen: 16.5,
      bowLen: 9.2,
      sternLen: 4.8,
      freeboardH: 3.4,
      hullMat: hullNavy,
      bootMat: hullRed,
      deckMat: tankerDeck,
      railMat: whiteSteel,
    });

    for (const px of [-2.4, -1.2, 1.2, 2.4]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 29.0, 8), silverMetal);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 4.95, -2.2);
      g.add(pipe);
    }
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 30.0), craneOchre);
    catwalk.position.set(0, 5.5, -1.8);
    g.add(catwalk);

    const manifold = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.4, 3.0), silverMetal);
    manifold.position.set(0, 5.3, -1.5);
    g.add(manifold);
    for (const sx of [-4.6, 4.6]) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 5.2, 10), craneOchre);
      ped.position.set(sx, 7.2, -1.5);
      g.add(ped);
      const jib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 6.8), craneOchre);
      jib.position.set(sx, 9.9, -4.3);
      jib.rotation.x = 0.34;
      g.add(jib);
    }

    addCommercialSuperstructure(g, {
      zCenter: 16.2,
      deckY: 4.65,
      width: 10.6,
      levels: 3,
      whiteMat: whiteSteel,
      glassMat,
      funnelMat: hullRed,
      lifeboatMat: lifeboatOrange,
      darkSteelMat: darkSteel,
    });
  } else if (vesselType === 'harbor_tug') {
    // 6. Compact Harbor Assist Tugboat (for decorative harbor scenery)
    const tugRed = new THREE.MeshStandardMaterial({
      color: customHullColor ? customHullColor.clone() : 0x992b2b,
      roughness: 0.48,
      metalness: 0.22,
    });
    addCurvedMarineHull(g, {
      halfBeam: 2.6,
      parallelHalfLen: 3.4,
      bowLen: 3.1,
      sternLen: 2.2,
      freeboardH: 1.55,
      hullMat: tugRed,
      bootMat: darkSteel,
      deckMat: deckSlate,
      railMat: whiteSteel,
      includeBulbousBow: false,
    });
    // Heavy black rubber bow fender
    const bowFender = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.32, 8, 14, Math.PI), darkSteel);
    bowFender.rotation.x = Math.PI / 2;
    bowFender.rotation.z = Math.PI;
    bowFender.position.set(0, 2.2, -5.7);
    g.add(bowFender);

    const wheelhouse = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 3.6), whiteSteel);
    wheelhouse.position.set(0, 3.9, -0.4);
    g.add(wheelhouse);
    const tugWin = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.85, 2.6), glassMat);
    tugWin.position.set(0, 4.35, -0.8);
    g.add(tugWin);
    for (const sx of [-0.95, 0.95]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 2.4, 8), darkSteel);
      stack.position.set(sx, 4.6, 1.8);
      g.add(stack);
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 6), craneOchre);
    mast.position.set(0, 6.4, -0.6);
    g.add(mast);
  } else if (vesselType === 'wtiv_jackup') {
    const tealHull = new THREE.MeshStandardMaterial({
      color: customHullColor ? customHullColor.clone() : 0x1e5c57,
      roughness: 0.48,
      metalness: 0.24,
    });
    addCurvedMarineHull(g, {
      halfBeam: 7.0,
      parallelHalfLen: 15.5,
      bowLen: 6.8,
      sternLen: 4.0,
      freeboardH: 3.1,
      hullMat: tealHull,
      bootMat: hullRed,
      deckMat: deckSlate,
      railMat: whiteSteel,
      includeBulbousBow: false,
    });
    for (const [lx, lz] of [[-5.8, -11.0], [5.8, -11.0], [-5.8, 12.0], [5.8, 12.0]]) {
      const jh = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.4, 2.8), darkSteel);
      jh.position.set(lx, 5.8, lz);
      g.add(jh);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 20.5, 6), craneOchre);
      leg.position.set(lx, 12.8, lz);
      g.add(leg);
    }
    for (const bx of [-2.2, 0, 2.2]) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.8, 5.8, 12), whiteSteel);
      seg.position.set(bx, 7.2, 2.0);
      g.add(seg);
    }
    const cBase = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 5.8, 12), lifeboatOrange);
    cBase.position.set(4.3, 7.0, 8.2);
    g.add(cBase);
    const cBoom = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 17.5), lifeboatOrange);
    cBoom.position.set(3.2, 14.8, 1.6);
    cBoom.rotation.x = 0.6;
    g.add(cBoom);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(11.6, 5.4, 5.8), whiteSteel);
    bridge.position.set(0, 7.0, -14.5);
    g.add(bridge);
    const win = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.8, 1.8), glassMat);
    win.position.set(0, 8.8, -16.9);
    g.add(win);
    const heli = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.6, 0.35, 8),
      new THREE.MeshStandardMaterial({ color: 0x266b43, roughness: 0.56 }),
    );
    heli.position.set(0, 10.0, -19.8);
    g.add(heli);
  } else if (vesselType === 'fpso_offshore') {
    addCurvedMarineHull(g, {
      halfBeam: 6.9,
      parallelHalfLen: 17.2,
      bowLen: 7.4,
      sternLen: 4.2,
      freeboardH: 3.7,
      hullMat: hullNavy,
      bootMat: hullRed,
      deckMat: deckSlate,
      railMat: whiteSteel,
    });
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 8.4, 14), craneOchre);
    turret.position.set(0, 5.6, -23.5);
    g.add(turret);
    const modColors = [0x265b80, 0x45566b, 0xa86e28, 0x26655c];
    for (let i = 0; i < 4; i += 1) {
      const mz = -11.5 + i * 7.0;
      const proc = new THREE.Mesh(
        new THREE.BoxGeometry(11.0, 4.4 + (i % 2) * 1.2, 5.4),
        new THREE.MeshStandardMaterial({ color: modColors[i], roughness: 0.52, metalness: 0.28 }),
      );
      proc.position.set(0, 7.1 + (i % 2) * 0.5, mz);
      g.add(proc);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 4.4, 12), silverMetal);
      tank.rotation.z = Math.PI / 2;
      tank.position.set(0, 10.3, mz);
      g.add(tank);
    }
    const flareBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.85, 18.0, 6), lifeboatOrange);
    flareBoom.position.set(-5.2, 13.5, -18.0);
    flareBoom.rotation.x = -0.36;
    flareBoom.rotation.z = 0.22;
    g.add(flareBoom);
    addCommercialSuperstructure(g, {
      zCenter: 16.5,
      deckY: 4.95,
      width: 11.2,
      levels: 3,
      whiteMat: whiteSteel,
      glassMat,
      funnelMat: marineBlue,
      lifeboatMat: lifeboatOrange,
      darkSteelMat: darkSteel,
    });
  } else if (vesselType === 'cruise_liner') {
    const cruiseHullMat = customHullColor
      ? new THREE.MeshStandardMaterial({ color: customHullColor.clone(), roughness: 0.44, metalness: 0.2 })
      : whiteSteel;
    addCurvedMarineHull(g, {
      halfBeam: 5.8,
      parallelHalfLen: 15.8,
      bowLen: 10.2,
      sternLen: 4.8,
      freeboardH: 3.3,
      hullMat: cruiseHullMat,
      bootMat: marineBlue,
      deckMat: deckSlate,
      railMat: whiteSteel,
    });
    const tiers = [
      { w: 10.8, h: 2.2, l: 31.0, y: 5.5, z: 0.8 },
      { w: 10.0, h: 2.1, l: 27.0, y: 7.7, z: 1.4 },
      { w: 9.2, h: 2.0, l: 22.0, y: 9.8, z: 1.8 },
      { w: 8.0, h: 1.7, l: 16.0, y: 11.6, z: 1.2 },
    ];
    for (const t of tiers) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.l), whiteSteel);
      block.position.set(0, t.y, t.z);
      g.add(block);
      const band = new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.14, 0.68, t.l - 1.2), glassMat);
      band.position.set(0, t.y + 0.2, t.z);
      g.add(band);
    }
    for (const fz of [5.5, 9.8]) {
      const fun = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 3.8, 8), marineBlue);
      fun.position.set(0, 14.0, fz);
      fun.rotation.x = -0.18;
      g.add(fun);
    }
  } else if (vesselType === 'roro_car_carrier') {
    const roroHullMat = customHullColor
      ? new THREE.MeshStandardMaterial({ color: customHullColor.clone(), roughness: 0.46, metalness: 0.24 })
      : marineBlue;
    addCurvedMarineHull(g, {
      halfBeam: 6.0,
      parallelHalfLen: 15.8,
      bowLen: 8.6,
      sternLen: 4.4,
      freeboardH: 8.2,
      hullMat: roroHullMat,
      bootMat: hullRed,
      deckMat: whiteSteel,
      railMat: whiteSteel,
    });
    const wheelhouse = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.8, 4.4), whiteSteel);
    wheelhouse.position.set(0, 10.4, -14.2);
    g.add(wheelhouse);
    const win = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.78, 4.55), glassMat);
    win.position.set(0, 10.55, -14.25);
    g.add(win);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(4.0, 7.6, 0.55), craneOchre);
    ramp.position.set(3.2, 4.8, 20.6);
    ramp.rotation.x = 0.28;
    ramp.rotation.y = 0.2;
    g.add(ramp);
  } else if (vesselType === 'icebreaker_research') {
    const polarRed = new THREE.MeshStandardMaterial({
      color: customHullColor ? customHullColor.clone() : 0xa62c2c,
      roughness: 0.46,
      metalness: 0.2,
    });
    addCurvedMarineHull(g, {
      halfBeam: 5.6,
      parallelHalfLen: 13.8,
      bowLen: 9.8,
      sternLen: 4.6,
      freeboardH: 3.4,
      hullMat: polarRed,
      bootMat: darkSteel,
      deckMat: deckSlate,
      railMat: whiteSteel,
    });
    addCommercialSuperstructure(g, {
      zCenter: -4.8,
      deckY: 4.65,
      width: 9.0,
      levels: 2,
      whiteMat: whiteSteel,
      glassMat,
      funnelMat: polarRed,
      lifeboatMat: lifeboatOrange,
      darkSteelMat: darkSteel,
    });
    const heliPad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.0, 4.0, 0.36, 16),
      new THREE.MeshStandardMaterial({ color: 0xc25d27, roughness: 0.52 }),
    );
    heliPad.position.set(0, 4.9, 9.2);
    g.add(heliPad);
    for (const sx of [-3.4, 3.4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.2, 0.55), craneOchre);
      leg.position.set(sx, 7.6, 16.0);
      leg.rotation.x = 0.22;
      g.add(leg);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.6, 0.6), craneOchre);
    cross.position.set(0, 10.5, 16.6);
    g.add(cross);
  } else {
    // Naval / Coast Guard Patrol Vessel
    const navalGrey = new THREE.MeshStandardMaterial({
      color: customHullColor ? customHullColor.clone() : 0x5c6b7a,
      roughness: 0.5,
      metalness: 0.28,
    });
    addCurvedMarineHull(g, {
      halfBeam: 4.4,
      parallelHalfLen: 14.5,
      bowLen: 11.0,
      sternLen: 4.4,
      freeboardH: 3.0,
      hullMat: navalGrey,
      bootMat: darkSteel,
      deckMat: darkSteel,
      railMat: navalGrey,
    });
    // Modern stepped naval frigate / coast guard patrol vessel superstructure
    const navalSuper = new THREE.Group();
    navalSuper.userData.isShipSuperstructure = true;

    // Lower angled stealth deckhouse & hangar module
    const lowerHouse = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.0, 14.2), navalGrey);
    lowerHouse.position.set(0, 5.6, -1.2);
    navalSuper.add(lowerHouse);

    // Upper forward bridge deck with panoramic dark navigation windows
    const upperBridge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.3, 6.2), navalGrey);
    upperBridge.position.set(0, 8.15, -4.6);
    navalSuper.add(upperBridge);

    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(5.76, 0.72, 2.6), glassMat);
    bridgeWin.position.set(0, 8.45, -6.55);
    navalSuper.add(bridgeWin);

    // Phased-array Aegis-style octagonal sensor panels on forward bridge cheeks
    for (const side of [-1, 1]) {
      const arrayPanel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 1.35), darkSteel);
      arrayPanel.position.set(side * 2.86, 8.05, -3.6);
      navalSuper.add(arrayPanel);
    }

    // Tapered integrated naval sensor mast with cross-yardarms & rotating bar radar
    const mastLower = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.6, 2.3), navalGrey);
    mastLower.position.set(0, 11.0, -3.8);
    navalSuper.add(mastLower);

    const mastUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.52, 4.4, 8), darkSteel);
    mastUpper.position.set(0, 14.8, -3.8);
    navalSuper.add(mastUpper);

    const yardArm = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 0.2), darkSteel);
    yardArm.position.set(0, 14.3, -3.8);
    navalSuper.add(yardArm);

    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.34), whiteSteel);
    radarBar.position.set(0, 16.95, -3.8);
    navalSuper.add(radarBar);

    // Twin white satcom radomes + aft exhaust funnel casing
    for (const rz of [-1.2, 2.6]) {
      const domeBall = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), whiteSteel);
      domeBall.position.set(0, 7.85, rz);
      navalSuper.add(domeBall);
    }
    const funnel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 3.6), darkSteel);
    funnel.position.set(0, 8.3, 0.9);
    navalSuper.add(funnel);
    g.add(navalSuper);

    // Forward compact naval deck turret & aft helicopter landing deck ("H")
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 1.15, 8), navalGrey);
    turretBase.position.set(0, 4.85, -13.6);
    g.add(turretBase);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.1, 6), darkSteel);
    barrel.rotation.x = Math.PI / 2 - 0.18;
    barrel.position.set(0, 5.28, -15.4);
    g.add(barrel);

    const helideckMark = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.35, 20), whiteSteel);
    helideckMark.rotation.x = -Math.PI / 2;
    helideckMark.position.set(0, 4.44, 11.4);
    g.add(helideckMark);
  }

  // Separate tall upper superstructure & deckhouses into a dedicated subtree
  // so occluding ship superstructures can fade cleanly to opacity 0.25 without affecting lower hulls.
  const superstructureGroup = new THREE.Group();
  superstructureGroup.name = 'ship_superstructure';
  superstructureGroup.userData.isShipSuperstructure = true;

  g.updateMatrixWorld(true);
  const childBox = new THREE.Box3();
  const childrenSnapshot = [...g.children];
  for (const child of childrenSnapshot) {
    if (child.userData?.isShipHull) continue;
    if (child.userData?.isShipSuperstructure) {
      superstructureGroup.add(child);
      continue;
    }
    // Check nested superstructure (e.g. innerVessel inside floating_dock)
    const nestedSuper = child.children.find((sub) => sub.userData?.isShipSuperstructure);
    if (nestedSuper) {
      nestedSuper.position.add(child.position);
      superstructureGroup.add(nestedSuper);
      continue;
    }
    childBox.setFromObject(child);
    if (!childBox.isEmpty() && (childBox.min.y >= 4.1 || childBox.max.y >= 11.5)) {
      superstructureGroup.add(child);
    }
  }

  if (superstructureGroup.children.length > 0) {
    g.add(superstructureGroup);
    mergeSolidSubtreeToVertexColors(superstructureGroup, {
      lowSpec,
      roughness: 0.42,
      metalness: 0.3,
      castShadow: !lowSpec,
      receiveShadow: !lowSpec,
    });
  }

  mergeSolidSubtreeToVertexColors(g, {
    lowSpec,
    roughness: 0.42,
    metalness: 0.3,
    castShadow: !lowSpec,
    receiveShadow: !lowSpec,
  });

  g.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = !lowSpec;
      mesh.receiveShadow = !lowSpec;
    }
  });

  return g;
}

/**
 * Builds a sleek 3D LiDAR / point-cloud scan shell around any vessel group (Requirement #10)
 * toggled on vessel selection for an authentic digital-twin inspection feel.
 */
export function buildVesselScanPointCloud(vesselRoot: THREE.Object3D, colorHex = 0x38bdf8): THREE.Points {
  vesselRoot.updateMatrixWorld(true);
  const invRoot = vesselRoot.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const pts: number[] = [];

  vesselRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return;
    const posAttr = mesh.geometry.getAttribute('position');
    if (!posAttr) return;
    relMat.multiplyMatrices(invRoot, mesh.matrixWorld);

    // Subsample evenly so scan point-cloud stays crisp & fast (~900–1400 glowing scan points)
    const stride = Math.max(1, Math.floor(posAttr.count / 650));
    for (let i = 0; i < posAttr.count; i += stride) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(relMat);
      pts.push(v.x, v.y + 0.12, v.z);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.PointsMaterial({
    color: colorHex,
    size: 0.42,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const cloud = new THREE.Points(geo, mat);
  cloud.visible = false;
  cloud.renderOrder = 4;
  return cloud;
}
