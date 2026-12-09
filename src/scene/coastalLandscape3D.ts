import * as THREE from 'three';
import type { QualityTier } from './harborSceneTypes';

export interface AtmospherePreset {
  elevationDeg: number;
  azimuthDeg: number;
  fogHex: number;
  fogNear: number;
  fogFar: number;
  oceanFogDensity: number;
  backgroundHex: number;
  sky: {
    zenithHex: number;
    midHex: number;
    horizonHex: number;
    nadirHex: number;
    sunHex: number;
    sunGlow: number;
    cloudLightHex: number;
    cloudShadowHex: number;
    cloudCoverage: number;
  };
  lights: {
    sunKeyHex: number;
    sunKeyIntensity: number;
    rimBackHex: number;
    rimBackIntensity: number;
    hemiSkyHex: number;
    hemiGroundHex: number;
    hemiIntensity: number;
    ambientIntensity: number;
  };
  environmentIntensity: number;
  toneMappingExposure: number;
  bloomStrength: number;
  ocean: {
    sunColor: number;
    deepColor: number;
    shallowColor: number;
    horizonColor: number;
  };
}

/**
 * Pure calibrated 3-point maritime atmosphere & IBL lighting preset resolver.
 * Pairs warm directional sunlight against cool maritime rim + hemisphere sky fill
 * and horizon-matched fog for clear figure-ground separation in both Day & Sunset modes.
 */
export function resolveAtmospherePreset(
  sunset: boolean,
  qualityTier: QualityTier,
): AtmospherePreset {
  const isLowTier = qualityTier === 'low';
  const isMediumTier = qualityTier === 'medium';

  const fogNear = isLowTier
    ? sunset
      ? 220
      : 240
    : isMediumTier
      ? sunset
        ? 440
        : 520
      : sunset
        ? 500
        : 600;
  const fogFar = isLowTier
    ? sunset
      ? 880
      : 960
    : isMediumTier
      ? sunset
        ? 1850
        : 2150
      : sunset
        ? 2150
        : 2450;

  if (sunset) {
    return {
      elevationDeg: 11.5,
      azimuthDeg: 222,
      fogHex: 0xa26658,
      fogNear,
      fogFar,
      oceanFogDensity: isLowTier ? 0.0013 : 0.00022,
      backgroundHex: 0x262242,
      sky: {
        zenithHex: 0x141f46,
        midHex: 0x6c426a,
        horizonHex: 0xf08c48,
        nadirHex: 0x16223b,
        sunHex: 0xffbc68,
        sunGlow: 0.62,
        cloudLightHex: 0xffc68a,
        cloudShadowHex: 0x4b3556,
        cloudCoverage: 0.54,
      },
      lights: {
        sunKeyHex: 0xff933d,
        sunKeyIntensity: 3.05,
        rimBackHex: 0x6ea8ff,
        rimBackIntensity: 0.82,
        hemiSkyHex: 0xe68d62,
        hemiGroundHex: 0x182338,
        hemiIntensity: 0.56,
        ambientIntensity: 0.08,
      },
      environmentIntensity: 0.56,
      toneMappingExposure: 1.08,
      bloomStrength: 0.16,
      ocean: {
        sunColor: 0xffab5c,
        deepColor: 0x0b2140,
        shallowColor: 0x1d4366,
        horizonColor: 0xd9804c,
      },
    };
  }

  return {
    elevationDeg: 38,
    azimuthDeg: 34,
    fogHex: 0x9ac7ea,
    fogNear,
    fogFar,
    oceanFogDensity: isLowTier ? 0.0011 : 0.00016,
    backgroundHex: 0x4594da,
    sky: {
      zenithHex: 0x1356ab,
      midHex: 0x4194dc,
      horizonHex: 0xa5d2f0,
      nadirHex: 0x0a3963,
      sunHex: 0xfff6dd,
      sunGlow: 0.34,
      cloudLightHex: 0xfffdf8,
      cloudShadowHex: 0x7ea6cc,
      cloudCoverage: 0.46,
    },
    lights: {
      sunKeyHex: 0xfff3d8,
      sunKeyIntensity: 3.15,
      rimBackHex: 0x7ac7ff,
      rimBackIntensity: 0.76,
      hemiSkyHex: 0x9bd2fc,
      hemiGroundHex: 0x1d344a,
      hemiIntensity: 0.62,
      ambientIntensity: 0.07,
    },
    environmentIntensity: 0.64,
    toneMappingExposure: 1.1,
    bloomStrength: 0.12,
    ocean: {
      sunColor: 0xfff4dc,
      deepColor: 0x053361,
      shallowColor: 0x0e6a92,
      horizonColor: 0x7ab8e6,
    },
  };
}

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function ridgedFbm2D(x: number, z: number): number {
  let sum = 0;
  let amp = 0.56;
  let freq = 1.0;
  let weight = 1.0;
  for (let i = 0; i < 4; i += 1) {
    const n = valueNoise2D(x * freq, z * freq);
    let ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    ridge = ridge * ridge * weight;
    weight = Math.min(1.0, Math.max(0.2, ridge * 1.65));
    sum += ridge * amp;
    freq *= 2.06;
    amp *= 0.48;
  }
  return sum;
}

/**
 * Pure elevation sampler for the panoramic Busan coastal mountain backdrop behind the shipyard.
 * Returns grounded terrain height (dipping cleanly below sea level at perimeter edges).
 */
export function sampleCoastalMountainHeight(worldX: number, worldZ: number): number {
  // Span: x in [-290, 290], z in [-108, -268]
  const nx = worldX / 290;
  const zT = (-worldZ - 108) / 160; // 0 at harbor rear edge, 1 at far ridge edge
  if (zT <= 0 || zT >= 1 || Math.abs(nx) >= 1) {
    return -2.4;
  }

  // Smooth coastal envelope: rises behind shipyard, peaks around mid-far ridge, dips smoothly to sea on flanks
  const flankFade = Math.pow(Math.max(0, 1 - nx * nx), 0.72);
  const frontRise = THREE.MathUtils.smoothstep(zT, 0.0, 0.34);
  const backDrop = 1.0 - THREE.MathUtils.smoothstep(zT, 0.68, 1.0);
  const envelope = flankFade * frontRise * backDrop;

  // Natural twin coastal massifs + sharp rocky spur ridges framing the 7F SEASTAR HQ valley
  const leftPeak = Math.exp(-Math.pow((worldX + 128) / 72, 2) - Math.pow((worldZ + 168) / 46, 2)) * 46;
  const leftSpur = Math.exp(-Math.pow((worldX + 76) / 34, 2) - Math.pow((worldZ + 148) / 28, 2)) * 20;
  const rightPeak = Math.exp(-Math.pow((worldX - 134) / 78, 2) - Math.pow((worldZ + 174) / 48, 2)) * 49;
  const rightSpur = Math.exp(-Math.pow((worldX - 82) / 36, 2) - Math.pow((worldZ + 150) / 28, 2)) * 22;
  const farCenterPeak = Math.exp(-Math.pow((worldX - 10) / 102, 2) - Math.pow((worldZ + 220) / 42, 2)) * 36;
  const farWestPeak = Math.exp(-Math.pow((worldX + 215) / 58, 2) - Math.pow((worldZ + 154) / 44, 2)) * 31;
  const farEastPeak = Math.exp(-Math.pow((worldX - 220) / 60, 2) - Math.pow((worldZ + 156) / 44, 2)) * 32;

  const macro = leftPeak + leftSpur + rightPeak + rightSpur + farCenterPeak + farWestPeak + farEastPeak;
  const detail = ridgedFbm2D(worldX * 0.022 + 4.3, worldZ * 0.025 - 2.1);
  const fineCrag = ridgedFbm2D(worldX * 0.052 - 1.7, worldZ * 0.054 + 3.2);

  const height = -2.2 + envelope * (8.5 + macro * (0.58 + detail * 0.82) + fineCrag * 6.8);
  return height;
}

export interface CoastalMountainRangeHandle {
  mesh: THREE.Mesh;
  setThemeMode: (sunset: boolean) => void;
  dispose: () => void;
}

/**
 * Builds a single-draw-call sculpted coastal mountain range with realistic granite cliffs,
 * dense Korean coastal pine slopes, and subtle atmospheric haze tinting.
 * Replaces low-poly green sphere domes with rich geological depth.
 */
export function buildCoastalMountainRange3D(): CoastalMountainRangeHandle {
  const width = 580;
  const depth = 160;
  const segX = 128;
  const segZ = 44;
  const centerZ = -188;

  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wz = lz + centerZ;
    const h = sampleCoastalMountainHeight(lx, wz);
    pos.setY(i, h);
  }
  geo.computeVertexNormals();

  // Compute elevation + slope + directional gully-contrast vertex colors (rocky granite vs deep pine valleys)
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cShoreRock = new THREE.Color(0x475563);
  const cPineShadow = new THREE.Color(0x163329);
  const cPineMid = new THREE.Color(0x28543f);
  const cPineSunlit = new THREE.Color(0x3a6b4e);
  const cGranite = new THREE.Color(0x6e7b84);
  const cSummitMist = new THREE.Color(0x527386);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i) + centerZ;
    const nx = norm.getX(i);
    const ny = Math.max(0, Math.min(1, norm.getY(i)));
    const slope = 1.0 - ny; // 0 = flat, 1 = vertical cliff
    const ridgeMask = ridgedFbm2D(x * 0.028 + 4.3, z * 0.03 - 2.1);
    const micro = valueNoise2D(x * 0.095 + 9.2, z * 0.095 - 4.7);

    // Rich pine canopy gradation: dark sheltered valleys -> mid pine -> sunlit upper ridges
    tmp.copy(cPineShadow).lerp(cPineMid, Math.min(1, Math.max(0, (y - 3) / 22)) * 0.72 + micro * 0.28);
    const sunFacing = Math.max(0, Math.min(1, nx * 0.65 + 0.5));
    tmp.lerp(cPineSunlit, sunFacing * ridgeMask * 0.42);

    // Exposed coastal granite crags on steeper ridges & cliff faces
    const rockFactor = THREE.MathUtils.smoothstep(slope, 0.12, 0.34);
    tmp.lerp(cGranite, rockFactor * (0.72 + micro * 0.2));

    // Shoreline basalt/granite toe near water level
    const shoreFactor = 1.0 - THREE.MathUtils.smoothstep(y, 0.2, 5.5);
    tmp.lerp(cShoreRock, shoreFactor * 0.85);

    // Subtle aerial perspective strictly on deeper rear ridges so foreground ridges stay crisp
    const depthFade = THREE.MathUtils.smoothstep(-z, 178, 256);
    const highFade = THREE.MathUtils.smoothstep(y, 32, 58);
    tmp.lerp(cSummitMist, Math.min(0.42, depthFade * 0.32 + highFade * 0.16));

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'coastal_mountain_range';
  mesh.position.set(0, 0, centerZ);
  mesh.castShadow = false;
  mesh.receiveShadow = true;

  return {
    mesh,
    setThemeMode: (sunset: boolean) => {
      mat.color.setHex(sunset ? 0xd4b6a8 : 0xffffff);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface HarborSeabirdsHandle {
  group: THREE.Group;
  birdCount: number;
  update: (elapsed: number, lowSpec: boolean, reducedMotion: boolean) => void;
  dispose: () => void;
}

interface BirdAgent {
  root: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  altitude: number;
  speed: number;
  phase: number;
  flapSpeed: number;
}

/**
 * Builds a graceful flock of coastal seabirds gliding high above the harbor basin.
 * Lightweight procedural geometry (zero external assets, pauses under reducedMotion).
 */
export function buildHarborSeabirds3D(): HarborSeabirdsHandle {
  const group = new THREE.Group();
  group.name = 'harbor_coastal_seabirds';

  const bodyGeo = new THREE.ConeGeometry(0.16, 0.95, 5);
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(0.95, 0.045, 0.28);
  wingGeo.translate(0.46, 0, 0);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.55,
    metalness: 0.04,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.58,
    metalness: 0.04,
  });

  const specs = [
    { cx: -32, cz: 18, rx: 38, rz: 24, alt: 28, speed: 0.24, phase: 0.2, flap: 5.4 },
    { cx: -28, cz: 22, rx: 36, rz: 22, alt: 30.5, speed: 0.24, phase: 0.45, flap: 5.8 },
    { cx: 34, cz: 10, rx: 42, rz: 26, alt: 34, speed: -0.21, phase: 1.5, flap: 5.1 },
    { cx: 38, cz: 14, rx: 40, rz: 25, alt: 35.8, speed: -0.21, phase: 1.78, flap: 5.5 },
    { cx: 0, cz: -18, rx: 56, rz: 30, alt: 41, speed: 0.17, phase: 2.8, flap: 4.7 },
    { cx: 6, cz: -14, rx: 54, rz: 28, alt: 43, speed: 0.17, phase: 3.1, flap: 4.9 },
    { cx: -52, cz: 42, rx: 34, rz: 22, alt: 25.5, speed: -0.26, phase: 4.1, flap: 6.0 },
    { cx: 54, cz: 36, rx: 36, rz: 24, alt: 27, speed: 0.23, phase: 5.2, flap: 5.6 },
  ];

  const birds: BirdAgent[] = [];
  for (const sp of specs) {
    const root = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    root.add(body);

    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(0.06, 0.02, 0.02);
    root.add(rightWing);

    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.scale.x = -1;
    leftWing.position.set(-0.06, 0.02, 0.02);
    root.add(leftWing);

    const x0 = sp.cx + Math.cos(sp.phase) * sp.rx;
    const z0 = sp.cz + Math.sin(sp.phase) * sp.rz;
    root.position.set(x0, sp.alt, z0);
    group.add(root);

    birds.push({
      root,
      leftWing,
      rightWing,
      centerX: sp.cx,
      centerZ: sp.cz,
      radiusX: sp.rx,
      radiusZ: sp.rz,
      altitude: sp.alt,
      speed: sp.speed,
      phase: sp.phase,
      flapSpeed: sp.flap,
    });
  }

  return {
    group,
    birdCount: birds.length,
    update: (elapsed: number, lowSpec: boolean, reducedMotion: boolean) => {
      group.visible = !lowSpec;
      if (lowSpec || reducedMotion) return;

      for (const b of birds) {
        const t = elapsed * b.speed + b.phase;
        const x = b.centerX + Math.cos(t) * b.radiusX;
        const z = b.centerZ + Math.sin(t) * b.radiusZ;
        const dx = -Math.sin(t) * b.radiusX * b.speed;
        const dz = Math.cos(t) * b.radiusZ * b.speed;

        b.root.position.set(x, b.altitude + Math.sin(elapsed * 0.9 + b.phase) * 1.15, z);
        b.root.rotation.y = Math.atan2(dx, dz);
        b.root.rotation.z = (b.speed > 0 ? -1 : 1) * 0.16;

        // Occasional glide mixed with gentle wingbeats
        const glideMix = 0.45 + 0.55 * Math.max(0, Math.sin(elapsed * 0.65 + b.phase * 1.7));
        const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * 0.48 * glideMix + 0.08;
        b.rightWing.rotation.z = flap;
        b.leftWing.rotation.z = -flap;
      }
    },
    dispose: () => {
      bodyGeo.dispose();
      wingGeo.dispose();
      bodyMat.dispose();
      wingMat.dispose();
    },
  };
}
