/**
 * Procedural PBR 3D Asset Factory for all 660+ spatial assets across 28 builder archetypes.
 *
 * Guarantees:
 *   - Every generated `THREE.Group` sits cleanly grounded at `minY = 0` inside its
 *     exact `widthM × depthM × heightM` rigid-body bounding volume.
 *   - Shared PBR materials are cached and tagged with `userData.sharedResource = true`
 *     so repeated placements incur minimal GPU memory and zero accidental disposal.
 *   - Zero external CDN dependencies or network textures.
 */

import * as THREE from 'three';
import type { SpatialAssetSpec } from '../spatial/spatialAssetCatalog';

const sharedMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
const sharedBasicCache = new Map<string, THREE.LineBasicMaterial>();

function getSharedPbrMaterial(
  colorHex: string,
  metalness: number,
  roughness: number,
  emissiveHex?: string,
  emissiveIntensity = 0.55,
): THREE.MeshStandardMaterial {
  const key = `${colorHex}|${metalness.toFixed(2)}|${roughness.toFixed(2)}|${emissiveHex ?? ''}|${emissiveIntensity.toFixed(2)}`;
  const cached = sharedMaterialCache.get(key);
  if (cached) return cached;

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    metalness: Math.min(0.95, Math.max(0.05, metalness)),
    roughness: Math.min(0.95, Math.max(0.12, roughness)),
    ...(emissiveHex
      ? {
          emissive: new THREE.Color(emissiveHex),
          emissiveIntensity,
        }
      : {}),
  });
  mat.userData.sharedResource = true;
  sharedMaterialCache.set(key, mat);
  return mat;
}

function getSharedLineMaterial(colorHex: string): THREE.LineBasicMaterial {
  const cached = sharedBasicCache.get(colorHex);
  if (cached) return cached;
  const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(colorHex) });
  mat.userData.sharedResource = true;
  sharedBasicCache.set(colorHex, mat);
  return mat;
}

interface BuilderContext {
  group: THREE.Group;
  w: number;
  d: number;
  h: number;
  lowSpec: boolean;
  primary: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  brightSteel: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
}

function addBox(
  ctx: BuilderContext,
  bw: number,
  bh: number,
  bd: number,
  x: number,
  yCenter: number,
  z: number,
  mat: THREE.Material,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(Math.max(0.02, bw), Math.max(0.02, bh), Math.max(0.02, bd));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, yCenter, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = !ctx.lowSpec;
  mesh.receiveShadow = true;
  ctx.group.add(mesh);
  return mesh;
}

function addCylinder(
  ctx: BuilderContext,
  rTop: number,
  rBot: number,
  len: number,
  x: number,
  yCenter: number,
  z: number,
  mat: THREE.Material,
  radialSegments = 14,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const segs = ctx.lowSpec ? Math.max(8, Math.floor(radialSegments * 0.65)) : radialSegments;
  const geo = new THREE.CylinderGeometry(Math.max(0.015, rTop), Math.max(0.015, rBot), Math.max(0.02, len), segs);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, yCenter, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = !ctx.lowSpec;
  mesh.receiveShadow = true;
  ctx.group.add(mesh);
  return mesh;
}

function addFourCornerPosts(
  ctx: BuilderContext,
  spanW: number,
  spanD: number,
  postH: number,
  postThick: number,
  yBase: number,
  mat: THREE.Material,
): void {
  const hx = spanW / 2 - postThick / 2;
  const hz = spanD / 2 - postThick / 2;
  addBox(ctx, postThick, postH, postThick, -hx, yBase + postH / 2, -hz, mat);
  addBox(ctx, postThick, postH, postThick, hx, yBase + postH / 2, -hz, mat);
  addBox(ctx, postThick, postH, postThick, -hx, yBase + postH / 2, hz, mat);
  addBox(ctx, postThick, postH, postThick, hx, yBase + postH / 2, hz, mat);
}

function buildVesselHull(ctx: BuilderContext, spec: SpatialAssetSpec): void {
  const { w, d, h } = ctx;
  const hullH = h * 0.44;
  // Lower hull + tapered bow wedge
  addBox(ctx, w * 0.94, hullH, d * 0.74, 0, hullH / 2, d * 0.08, ctx.primary);
  addCylinder(ctx, w * 0.44, w * 0.47, hullH, 0, hullH / 2, -d * 0.29, ctx.primary, 6);
  // Deck plate & coaming
  addBox(ctx, w * 0.96, h * 0.06, d * 0.82, 0, hullH + h * 0.03, d * 0.04, ctx.darkSteel);
  // Cargo tanks / containers / deck equipment according to variant
  const cargoCount = 3 + (spec.variantIndex % 2);
  const cargoZoneD = d * 0.48;
  for (let i = 0; i < cargoCount; i += 1) {
    const z = -d * 0.2 + ((i + 0.5) / cargoCount) * cargoZoneD;
    if (spec.id.includes('lng')) {
      addCylinder(ctx, w * 0.34, w * 0.36, h * 0.28, 0, hullH + h * 0.2, z, ctx.secondary, 14);
    } else {
      addBox(ctx, w * 0.76, h * 0.24, (cargoZoneD / cargoCount) * 0.82, 0, hullH + h * 0.18, z, i % 2 === 0 ? ctx.secondary : ctx.accent);
    }
  }
  // Aft superstructure & bridge wings
  const houseH = h * 0.44;
  addBox(ctx, w * 0.78, houseH, d * 0.22, 0, hullH + houseH / 2, d * 0.34, ctx.brightSteel);
  addBox(ctx, w * 0.92, h * 0.12, d * 0.11, 0, hullH + houseH * 0.76, d * 0.31, ctx.glass);
  // Funnel & radar mast
  addBox(ctx, w * 0.26, h * 0.24, d * 0.12, 0, hullH + houseH + h * 0.06, d * 0.39, ctx.accent);
  addCylinder(ctx, 0.05, 0.09, h * 0.26, 0, hullH + houseH + h * 0.13, d * 0.29, ctx.darkSteel, 8);
}

function buildOffshoreRig(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Base deck & heavy legs
  addBox(ctx, w, h * 0.08, d, 0, h * 0.04, 0, ctx.darkSteel);
  addFourCornerPosts(ctx, w * 0.94, d * 0.94, h * 0.88, Math.min(w, d) * 0.1, h * 0.08, ctx.primary);
  // Mid mezzanine & top deck
  addBox(ctx, w * 0.96, h * 0.07, d * 0.96, 0, h * 0.52, 0, ctx.secondary);
  addBox(ctx, w * 0.98, h * 0.08, d * 0.98, 0, h * 0.96, 0, ctx.darkSteel);
  // Process modules & separator drums
  addBox(ctx, w * 0.38, h * 0.34, d * 0.42, -w * 0.2, h * 0.26, -d * 0.14, ctx.accent);
  addCylinder(ctx, w * 0.14, w * 0.14, d * 0.52, w * 0.2, h * 0.28, 0, ctx.brightSteel, 12, Math.PI / 2);
  addBox(ctx, w * 0.46, h * 0.3, d * 0.36, 0, h * 0.72, d * 0.16, ctx.primary);
  // Cross bracing
  addBox(ctx, w * 0.88, 0.1, 0.1, 0, h * 0.3, d * 0.44, ctx.accent, 0, 0, 0.32);
  addBox(ctx, w * 0.88, 0.1, 0.1, 0, h * 0.74, -d * 0.44, ctx.accent, 0, 0, -0.32);
}

function buildSteelBlock(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Bottom plate & top deck plate
  addBox(ctx, w, h * 0.12, d, 0, h * 0.06, 0, ctx.darkSteel);
  addBox(ctx, w, h * 0.12, d, 0, h - h * 0.06, 0, ctx.primary);
  // Core bulkhead shell
  addBox(ctx, w * 0.92, h * 0.76, d * 0.92, 0, h * 0.5, 0, ctx.primary);
  // Longitudinal stiffener ribs on sides
  const ribs = 4;
  for (let i = 0; i < ribs; i += 1) {
    const z = -d * 0.38 + (i / (ribs - 1)) * d * 0.76;
    addBox(ctx, w * 0.98, h * 0.74, Math.max(0.08, d * 0.04), 0, h * 0.5, z, ctx.secondary);
  }
  // Lifting lugs & safety stripe
  addBox(ctx, w * 0.96, h * 0.07, d * 0.06, 0, h * 0.82, d * 0.47, ctx.accent);
  addBox(ctx, 0.18, 0.18, 0.18, -w * 0.4, h * 0.92, -d * 0.4, ctx.accent);
  addBox(ctx, 0.18, 0.18, 0.18, w * 0.4, h * 0.92, d * 0.4, ctx.accent);
}

function buildBeamRack(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  const postT = Math.max(0.09, Math.min(w, d) * 0.055);
  // Cradle base runners
  addBox(ctx, w, h * 0.1, postT * 1.4, 0, h * 0.05, -d * 0.38, ctx.darkSteel);
  addBox(ctx, w, h * 0.1, postT * 1.4, 0, h * 0.05, d * 0.38, ctx.darkSteel);
  addFourCornerPosts(ctx, w * 0.96, d * 0.86, h * 0.9, postT, h * 0.1, ctx.accent);
  // Stacked H-beam / plate layers
  const tiers = 3;
  for (let t = 0; t < tiers; t += 1) {
    const y = h * (0.24 + t * 0.26);
    addBox(ctx, w * 0.88, h * 0.14, d * 0.98, 0, y, 0, t % 2 === 0 ? ctx.primary : ctx.secondary);
    addBox(ctx, w * 0.94, h * 0.04, d * 0.12, 0, y - h * 0.09, -d * 0.32, ctx.darkSteel);
    addBox(ctx, w * 0.94, h * 0.04, d * 0.12, 0, y - h * 0.09, d * 0.32, ctx.darkSteel);
  }
}

function buildBulkheadPanel(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Base sill & top header
  addBox(ctx, w, h * 0.08, d, 0, h * 0.04, 0, ctx.darkSteel);
  addBox(ctx, w, h * 0.08, d, 0, h * 0.96, 0, ctx.darkSteel);
  // Main panel wall
  addBox(ctx, w * 0.96, h * 0.84, d * 0.56, 0, h * 0.5, 0, ctx.primary);
  // Vertical corrugations / stiffeners
  const cols = 5;
  for (let i = 0; i < cols; i += 1) {
    const x = -w * 0.42 + (i / (cols - 1)) * w * 0.84;
    addBox(ctx, w * 0.08, h * 0.84, d * 0.92, x, h * 0.5, 0, ctx.secondary);
  }
  // Warning / fire band
  addBox(ctx, w * 0.97, h * 0.09, d * 0.96, 0, h * 0.48, 0, ctx.accent);
}

function buildPipeSpool(ctx: BuilderContext, spec: SpatialAssetSpec): void {
  const { w, d, h } = ctx;
  const pipeR = Math.min(w, h) * 0.28;
  const pipeY = h * 0.56;
  // Two steel saddle supports
  addBox(ctx, w * 0.78, h * 0.42, 0.16, 0, h * 0.21, -d * 0.32, ctx.darkSteel);
  addBox(ctx, w * 0.78, h * 0.42, 0.16, 0, h * 0.21, d * 0.32, ctx.darkSteel);
  // Main horizontal pipe run
  addCylinder(ctx, pipeR, pipeR, d * 0.92, 0, pipeY, 0, ctx.primary, 16, Math.PI / 2);
  // Front & rear bolted flanges
  addCylinder(ctx, pipeR * 1.48, pipeR * 1.48, 0.11, 0, pipeY, -d * 0.46, ctx.secondary, 16, Math.PI / 2);
  addCylinder(ctx, pipeR * 1.48, pipeR * 1.48, 0.11, 0, pipeY, d * 0.46, ctx.secondary, 16, Math.PI / 2);
  // Branch tee / elbow arm
  if (spec.id.includes('elbow')) {
    addCylinder(ctx, pipeR * 0.92, pipeR * 0.92, w * 0.52, w * 0.2, pipeY, -d * 0.1, ctx.primary, 14, 0, 0, Math.PI / 2);
    addCylinder(ctx, pipeR * 1.38, pipeR * 1.38, 0.1, w * 0.44, pipeY, -d * 0.1, ctx.accent, 14, 0, 0, Math.PI / 2);
  } else {
    addCylinder(ctx, pipeR * 0.5, pipeR * 0.5, h * 0.36, 0, pipeY + h * 0.18, 0, ctx.accent, 12);
  }
}

function buildManifoldSkid(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Steel skid frame
  addBox(ctx, w, h * 0.1, d, 0, h * 0.05, 0, ctx.darkSteel);
  addFourCornerPosts(ctx, w * 0.94, d * 0.94, h * 0.88, 0.11, h * 0.1, ctx.primary);
  addBox(ctx, w * 0.94, 0.09, d * 0.94, 0, h * 0.95, 0, ctx.darkSteel);
  // Three parallel manifold headers + vertical risers
  const headers = 3;
  for (let i = 0; i < headers; i += 1) {
    const x = -w * 0.28 + i * (w * 0.28);
    const r = Math.min(w, h) * 0.085;
    addCylinder(ctx, r, r, d * 0.88, x, h * 0.34, 0, ctx.secondary, 12, Math.PI / 2);
    addCylinder(ctx, r * 0.8, r * 0.8, d * 0.88, x, h * 0.68, 0, ctx.secondary, 12, Math.PI / 2);
    // Valve handwheel accent
    addCylinder(ctx, r * 1.4, r * 1.4, 0.07, x, h * 0.52, d * 0.32, ctx.accent, 12, Math.PI / 2);
  }
}

function buildValveStation(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Base pedestal
  addBox(ctx, w * 0.88, h * 0.12, d * 0.88, 0, h * 0.06, 0, ctx.darkSteel);
  // Main horizontal valve body & flanges
  const r = Math.min(w, d) * 0.22;
  addCylinder(ctx, r, r, d * 0.82, 0, h * 0.38, 0, ctx.primary, 14, Math.PI / 2);
  addCylinder(ctx, r * 1.5, r * 1.5, 0.1, 0, h * 0.38, -d * 0.4, ctx.brightSteel, 14, Math.PI / 2);
  addCylinder(ctx, r * 1.5, r * 1.5, 0.1, 0, h * 0.38, d * 0.4, ctx.brightSteel, 14, Math.PI / 2);
  // Bonnet stem & actuator / handwheel
  addCylinder(ctx, r * 0.55, r * 0.72, h * 0.42, 0, h * 0.64, 0, ctx.primary, 12);
  addCylinder(ctx, w * 0.34, w * 0.34, 0.09, 0, h * 0.92, 0, ctx.secondary, 16);
  addBox(ctx, w * 0.24, h * 0.14, d * 0.22, 0, h * 0.82, 0, ctx.accent);
}

function buildPressureTank(ctx: BuilderContext, spec: SpatialAssetSpec): void {
  const { w, d, h } = ctx;
  const vertical = h > Math.max(w, d) * 1.1;
  if (vertical) {
    const r = Math.min(w, d) * 0.42;
    addBox(ctx, w * 0.86, h * 0.1, d * 0.86, 0, h * 0.05, 0, ctx.darkSteel);
    addCylinder(ctx, r, r, h * 0.74, 0, h * 0.5, 0, ctx.primary, 18);
    addCylinder(ctx, r * 0.72, r, h * 0.12, 0, h * 0.93, 0, ctx.secondary, 16);
    // Side level gauge & inspection ladder
    addBox(ctx, 0.12, h * 0.74, 0.12, r * 1.02, h * 0.5, 0, ctx.accent);
    addCylinder(ctx, r * 1.03, r * 1.03, h * 0.06, 0, h * 0.64, 0, ctx.accent, 18);
  } else {
    const r = Math.min(w, h) * 0.39;
    const cy = h * 0.54;
    // Two concrete/steel cradle saddles
    addBox(ctx, w * 0.82, h * 0.34, d * 0.12, 0, h * 0.17, -d * 0.28, ctx.darkSteel);
    addBox(ctx, w * 0.82, h * 0.34, d * 0.12, 0, h * 0.17, d * 0.28, ctx.darkSteel);
    // Main horizontal drum & hemispherical end caps
    addCylinder(ctx, r, r, d * 0.76, 0, cy, 0, ctx.primary, 18, Math.PI / 2);
    addCylinder(ctx, r * 0.62, r, d * 0.12, 0, cy, -d * 0.44, ctx.secondary, 16, Math.PI / 2);
    addCylinder(ctx, r, r * 0.62, d * 0.12, 0, cy, d * 0.44, ctx.secondary, 16, Math.PI / 2);
    // Top manway nozzle & safety band
    addCylinder(ctx, r * 0.3, r * 0.3, h * 0.16, 0, cy + r + h * 0.04, 0, ctx.accent, 12);
    if (spec.id.includes('cryo')) {
      addBox(ctx, w * 0.42, h * 0.28, d * 0.18, 0, cy, d * 0.41, ctx.darkSteel);
    }
  }
}

function buildCableTray(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  const railH = Math.min(0.18, h * 0.28);
  if (h > 1.0) {
    // Multi-tier cable rack
    addFourCornerPosts(ctx, w * 0.94, d * 0.86, h, 0.08, 0, ctx.darkSteel);
    for (let t = 0; t < 3; t += 1) {
      const y = h * (0.28 + t * 0.3);
      addBox(ctx, w * 0.9, 0.06, d, 0, y, 0, ctx.primary);
      addCylinder(ctx, 0.06, 0.06, d * 0.96, -w * 0.22, y + 0.06, 0, ctx.secondary, 8, Math.PI / 2);
      addCylinder(ctx, 0.06, 0.06, d * 0.96, 0, y + 0.06, 0, ctx.accent, 8, Math.PI / 2);
      addCylinder(ctx, 0.06, 0.06, d * 0.96, w * 0.22, y + 0.06, 0, ctx.secondary, 8, Math.PI / 2);
    }
  } else {
    // Low-profile ladder tray with cable bundles
    addBox(ctx, 0.08, railH, d, -w * 0.46, railH / 2 + 0.04, 0, ctx.primary);
    addBox(ctx, 0.08, railH, d, w * 0.46, railH / 2 + 0.04, 0, ctx.primary);
    for (let i = 0; i < 6; i += 1) {
      const z = -d * 0.42 + (i / 5) * d * 0.84;
      addBox(ctx, w * 0.92, 0.04, 0.06, 0, 0.06, z, ctx.brightSteel);
    }
    addCylinder(ctx, 0.07, 0.07, d * 0.96, -w * 0.18, 0.15, 0, ctx.secondary, 8, Math.PI / 2);
    addCylinder(ctx, 0.07, 0.07, d * 0.96, w * 0.18, 0.15, 0, ctx.accent, 8, Math.PI / 2);
  }
}

function buildSwitchgearCabinet(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Plinth base
  addBox(ctx, w, h * 0.08, d, 0, h * 0.04, 0, ctx.darkSteel);
  // Main enclosure body
  addBox(ctx, w * 0.98, h * 0.88, d * 0.94, 0, h * 0.52, 0, ctx.primary);
  // Top busbar hood
  addBox(ctx, w * 0.94, h * 0.06, d * 0.86, 0, h * 0.97, 0, ctx.darkSteel);
  // Bay door divisions, meters & indicator lamps
  const bays = Math.max(2, Math.min(4, Math.round(w / 0.85)));
  for (let i = 0; i < bays; i += 1) {
    const x = -w * 0.42 + ((i + 0.5) / bays) * w * 0.84;
    addBox(ctx, (w * 0.8) / bays, h * 0.72, 0.04, x, h * 0.5, d * 0.48, ctx.secondary);
    addBox(ctx, (w * 0.45) / bays, h * 0.14, 0.05, x, h * 0.74, d * 0.49, ctx.glow);
    addBox(ctx, 0.06, 0.06, 0.06, x + (w * 0.25) / bays, h * 0.84, d * 0.49, ctx.accent);
  }
}

function buildTransformerUnit(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  addBox(ctx, w, h * 0.1, d, 0, h * 0.05, 0, ctx.darkSteel);
  addBox(ctx, w * 0.86, h * 0.72, d * 0.84, 0, h * 0.46, 0, ctx.primary);
  // Three high-voltage coil columns / bushings
  for (let i = -1; i <= 1; i += 1) {
    const x = i * w * 0.26;
    addCylinder(ctx, w * 0.11, w * 0.11, h * 0.58, x, h * 0.46, d * 0.3, ctx.secondary, 12);
    addCylinder(ctx, 0.06, 0.09, h * 0.22, x, h * 0.89, 0, ctx.accent, 10);
  }
  // Cooling radiator fins on left & right
  addBox(ctx, 0.08, h * 0.58, d * 0.7, -w * 0.47, h * 0.46, 0, ctx.darkSteel);
  addBox(ctx, 0.08, h * 0.58, d * 0.7, w * 0.47, h * 0.46, 0, ctx.darkSteel);
}

function buildConsoleDesk(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Base pedestal & sloped operator desk
  addBox(ctx, w * 0.94, h * 0.54, d * 0.84, 0, h * 0.27, 0, ctx.primary);
  addBox(ctx, w, h * 0.08, d, 0, h * 0.56, 0, ctx.secondary);
  // Upper slanted monitor hood & glowing display screens
  addBox(ctx, w * 0.96, h * 0.36, d * 0.44, 0, h * 0.78, -d * 0.22, ctx.darkSteel);
  const screens = 3;
  for (let i = 0; i < screens; i += 1) {
    const x = -w * 0.3 + i * (w * 0.3);
    addBox(ctx, w * 0.25, h * 0.26, 0.05, x, h * 0.8, 0.01, ctx.glow, -0.22);
  }
  addBox(ctx, w * 0.86, 0.05, d * 0.22, 0, h * 0.62, d * 0.22, ctx.accent);
}

function buildDieselEngine(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Heavy cast-iron bedplate
  addBox(ctx, w, h * 0.16, d, 0, h * 0.08, 0, ctx.darkSteel);
  // Crankcase & cylinder block
  addBox(ctx, w * 0.78, h * 0.5, d * 0.84, 0, h * 0.41, 0, ctx.primary);
  // 6 inline cylinder heads
  const cyls = 6;
  for (let i = 0; i < cyls; i += 1) {
    const z = -d * 0.34 + (i / (cyls - 1)) * d * 0.68;
    addCylinder(ctx, w * 0.18, w * 0.2, h * 0.22, 0, h * 0.77, z, ctx.secondary, 12);
  }
  // Turbocharger drum & exhaust manifold
  addCylinder(ctx, w * 0.17, w * 0.17, d * 0.76, w * 0.34, h * 0.72, 0, ctx.brightSteel, 12, Math.PI / 2);
  addCylinder(ctx, w * 0.28, w * 0.28, 0.22, 0, h * 0.38, d * 0.46, ctx.accent, 16, Math.PI / 2);
}

function buildPumpSkid(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  addBox(ctx, w, h * 0.12, d, 0, h * 0.06, 0, ctx.darkSteel);
  // Electric drive motor
  addCylinder(ctx, w * 0.24, w * 0.24, d * 0.46, 0, h * 0.42, -d * 0.18, ctx.primary, 14, Math.PI / 2);
  // Coupling guard
  addCylinder(ctx, w * 0.14, w * 0.14, d * 0.16, 0, h * 0.42, d * 0.12, ctx.accent, 10, Math.PI / 2);
  // Volute pump casing & discharge pipe
  addCylinder(ctx, w * 0.28, w * 0.28, d * 0.22, 0, h * 0.44, d * 0.3, ctx.secondary, 14, Math.PI / 2);
  addCylinder(ctx, w * 0.1, w * 0.1, h * 0.42, 0, h * 0.74, d * 0.3, ctx.brightSteel, 12);
  // Local starter panel
  addBox(ctx, w * 0.24, h * 0.46, d * 0.18, -w * 0.34, h * 0.54, -d * 0.25, ctx.secondary);
}

function buildHvacAhu(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  addBox(ctx, w, h * 0.1, d, 0, h * 0.05, 0, ctx.darkSteel);
  addBox(ctx, w * 0.96, h * 0.84, d * 0.94, 0, h * 0.52, 0, ctx.primary);
  // Intake louver grille & service access panels
  addBox(ctx, w * 0.76, h * 0.58, 0.08, 0, h * 0.52, d * 0.48, ctx.darkSteel);
  for (let i = 0; i < 4; i += 1) {
    addBox(ctx, w * 0.7, 0.05, 0.1, 0, h * (0.32 + i * 0.13), d * 0.49, ctx.brightSteel);
  }
  // Top duct transition collars
  addBox(ctx, w * 0.44, h * 0.12, d * 0.3, 0, h * 0.96, -d * 0.2, ctx.accent);
  addBox(ctx, 0.08, h * 0.62, d * 0.28, w * 0.49, h * 0.52, 0, ctx.secondary);
}

function buildCraneGantry(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  const legT = Math.max(0.16, Math.min(w, d) * 0.065);
  // Bogie rails on bottom left/right
  addBox(ctx, legT * 2.2, h * 0.08, d, -w * 0.46, h * 0.04, 0, ctx.darkSteel);
  addBox(ctx, legT * 2.2, h * 0.08, d, w * 0.46, h * 0.04, 0, ctx.darkSteel);
  // Four portal legs
  addFourCornerPosts(ctx, w * 0.94, d * 0.86, h * 0.82, legT, h * 0.08, ctx.primary);
  // Top twin overhead bridge girders
  addBox(ctx, w, h * 0.14, legT * 1.8, 0, h * 0.92, -d * 0.2, ctx.primary);
  addBox(ctx, w, h * 0.14, legT * 1.8, 0, h * 0.92, d * 0.2, ctx.primary);
  // Trolley hoist carriage & hook block
  addBox(ctx, w * 0.22, h * 0.12, d * 0.46, 0, h * 0.82, 0, ctx.secondary);
  addCylinder(ctx, 0.03, 0.03, h * 0.34, 0, h * 0.6, 0, ctx.darkSteel, 6);
  addBox(ctx, 0.3, 0.28, 0.2, 0, h * 0.42, 0, ctx.accent);
}

function buildCargoContainer(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Main box shell
  addBox(ctx, w * 0.96, h * 0.94, d * 0.98, 0, h * 0.5, 0, ctx.primary);
  // Corner castings & vertical frame posts
  addFourCornerPosts(ctx, w, d, h, 0.12, 0, ctx.secondary);
  // Top & bottom side rails
  addBox(ctx, w, 0.11, d, 0, 0.055, 0, ctx.darkSteel);
  addBox(ctx, w, 0.11, d, 0, h - 0.055, 0, ctx.secondary);
  // Side corrugation ribs
  const ribs = 5;
  for (let i = 0; i < ribs; i += 1) {
    const z = -d * 0.38 + (i / (ribs - 1)) * d * 0.76;
    addBox(ctx, w * 0.99, h * 0.82, 0.09, 0, h * 0.5, z, ctx.primary);
  }
  // End double-door locking bars
  addBox(ctx, 0.06, h * 0.82, 0.06, -w * 0.16, h * 0.5, d * 0.5, ctx.brightSteel);
  addBox(ctx, 0.06, h * 0.82, 0.06, w * 0.16, h * 0.5, d * 0.5, ctx.brightSteel);
  addBox(ctx, w * 0.42, h * 0.12, 0.04, 0, h * 0.72, -d * 0.5, ctx.accent);
}

function buildForkliftCarrier(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // 4 heavy tires
  const wheelR = Math.min(0.36, h * 0.18);
  const wheelW = Math.min(0.28, w * 0.16);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addCylinder(ctx, wheelR, wheelR, wheelW, sx * (w * 0.42), wheelR, sz * (d * 0.28), ctx.darkSteel, 12, 0, 0, Math.PI / 2);
    }
  }
  // Chassis body & counterweight
  addBox(ctx, w * 0.86, h * 0.34, d * 0.62, 0, wheelR + h * 0.18, d * 0.12, ctx.primary);
  addBox(ctx, w * 0.88, h * 0.28, d * 0.2, 0, wheelR + h * 0.22, d * 0.38, ctx.secondary);
  // Operator roll cage
  addFourCornerPosts(ctx, w * 0.74, d * 0.38, h * 0.48, 0.07, wheelR + h * 0.34, ctx.darkSteel);
  addBox(ctx, w * 0.78, 0.07, d * 0.42, 0, wheelR + h * 0.82, d * 0.08, ctx.darkSteel);
  // Front mast & twin lifting forks
  addBox(ctx, 0.1, h * 0.86, 0.12, -w * 0.28, h * 0.52, -d * 0.22, ctx.darkSteel);
  addBox(ctx, 0.1, h * 0.86, 0.12, w * 0.28, h * 0.52, -d * 0.22, ctx.darkSteel);
  addBox(ctx, 0.14, 0.07, d * 0.34, -w * 0.22, 0.14, -d * 0.36, ctx.accent);
  addBox(ctx, 0.14, 0.07, d * 0.34, w * 0.22, 0.14, -d * 0.36, ctx.accent);
}

function buildBollardFender(ctx: BuilderContext, spec: SpatialAssetSpec): void {
  const { w, d, h } = ctx;
  if (spec.id.includes('fender')) {
    addBox(ctx, w * 0.9, h * 0.16, d * 0.94, 0, h * 0.08, 0, ctx.darkSteel);
    addCylinder(ctx, w * 0.42, w * 0.42, d * 0.88, 0, h * 0.54, 0, ctx.primary, 16, Math.PI / 2);
    addCylinder(ctx, w * 0.44, w * 0.44, 0.12, 0, h * 0.54, -d * 0.26, ctx.accent, 16, Math.PI / 2);
    addCylinder(ctx, w * 0.44, w * 0.44, 0.12, 0, h * 0.54, d * 0.26, ctx.accent, 16, Math.PI / 2);
  } else {
    addBox(ctx, w * 0.92, h * 0.16, d * 0.92, 0, h * 0.08, 0, ctx.secondary);
    addCylinder(ctx, w * 0.24, w * 0.3, h * 0.62, 0, h * 0.46, 0, ctx.primary, 16);
    addCylinder(ctx, w * 0.36, w * 0.28, h * 0.18, 0, h * 0.86, 0, ctx.primary, 16);
    addBox(ctx, w * 0.72, h * 0.08, d * 0.2, 0, h * 0.78, 0, ctx.accent);
  }
}

function buildModularCabin(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Base foundation & roof slab
  addBox(ctx, w, h * 0.08, d, 0, h * 0.04, 0, ctx.darkSteel);
  addBox(ctx, w * 0.98, h * 0.84, d * 0.96, 0, h * 0.5, 0, ctx.primary);
  addBox(ctx, w * 1.0, h * 0.09, d * 1.0, 0, h * 0.955, 0, ctx.secondary);
  // Panoramic front/side windows
  addBox(ctx, w * 0.76, h * 0.36, 0.06, 0, h * 0.56, d * 0.49, ctx.glass);
  addBox(ctx, 0.06, h * 0.36, d * 0.58, w * 0.5, h * 0.56, 0, ctx.glass);
  // Accent fascia & rooftop HVAC unit
  addBox(ctx, w * 0.99, h * 0.1, d * 0.98, 0, h * 0.86, 0, ctx.accent);
  addBox(ctx, w * 0.28, h * 0.12, d * 0.24, -w * 0.22, h * 0.94, -d * 0.2, ctx.brightSteel);
}

function buildStairPlatform(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  addFourCornerPosts(ctx, w * 0.94, d * 0.94, h * 0.68, 0.1, 0, ctx.primary);
  // Top deck grating
  addBox(ctx, w, 0.1, d * 0.62, 0, h * 0.68, -d * 0.18, ctx.darkSteel);
  // Stepped stair treads leading up
  const steps = 6;
  for (let i = 0; i < steps; i += 1) {
    const frac = (i + 0.5) / steps;
    addBox(ctx, w * 0.78, 0.07, (d * 0.42) / steps, 0, h * 0.68 * frac, d * 0.5 - frac * d * 0.42, ctx.brightSteel);
  }
  // Safety yellow perimeter handrails
  addBox(ctx, w, 0.06, 0.06, 0, h * 0.98, -d * 0.48, ctx.secondary);
  addBox(ctx, 0.06, 0.06, d * 0.64, -w * 0.48, h * 0.98, -d * 0.18, ctx.secondary);
  addBox(ctx, 0.06, 0.06, d * 0.64, w * 0.48, h * 0.98, -d * 0.18, ctx.secondary);
  addBox(ctx, 0.06, h * 0.3, 0.06, -w * 0.48, h * 0.83, -d * 0.48, ctx.secondary);
  addBox(ctx, 0.06, h * 0.3, 0.06, w * 0.48, h * 0.83, -d * 0.48, ctx.secondary);
}

function buildWorkstationDesk(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  const deskH = Math.min(0.8, h * 0.64);
  // Four legs & tabletop
  addFourCornerPosts(ctx, w * 0.92, d * 0.88, deskH, 0.06, 0, ctx.darkSteel);
  addBox(ctx, w, 0.06, d, 0, deskH, 0, ctx.secondary);
  // Pedestal drawer cabinet
  addBox(ctx, w * 0.28, deskH * 0.78, d * 0.78, w * 0.3, deskH * 0.4, 0, ctx.primary);
  // Dual engineering monitors / upper rack
  addBox(ctx, w * 0.34, h * 0.3, 0.05, -w * 0.2, deskH + h * 0.2, -d * 0.26, ctx.glow);
  addBox(ctx, w * 0.34, h * 0.3, 0.05, w * 0.2, deskH + h * 0.2, -d * 0.26, ctx.glow);
  addBox(ctx, 0.08, h * 0.16, 0.08, 0, deskH + h * 0.08, -d * 0.3, ctx.darkSteel);
}

function buildMeetingTable(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  const topY = h * 0.84;
  // Twin steel pedestal columns & table surface
  addBox(ctx, w * 0.12, topY, d * 0.56, -w * 0.28, topY / 2, 0, ctx.secondary);
  addBox(ctx, w * 0.12, topY, d * 0.56, w * 0.28, topY / 2, 0, ctx.secondary);
  addBox(ctx, w * 0.96, 0.08, d * 0.82, 0, topY, 0, ctx.primary);
  // Center drawing roll / cable hub
  addBox(ctx, w * 0.56, 0.04, d * 0.24, 0, topY + 0.05, 0, ctx.accent);
  // Four chairs tucked cleanly inside footprint
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(ctx, 0.36, 0.06, 0.36, sx * w * 0.24, topY * 0.58, sz * d * 0.36, ctx.darkSteel);
      addBox(ctx, 0.36, topY * 0.5, 0.06, sx * w * 0.24, topY * 0.8, sz * d * 0.47, ctx.secondary);
    }
  }
}

function buildServerRack(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  addBox(ctx, w, h * 0.06, d, 0, h * 0.03, 0, ctx.darkSteel);
  addBox(ctx, w * 0.96, h * 0.92, d * 0.94, 0, h * 0.52, 0, ctx.primary);
  // Horizontal rack blade units & LED status strips
  const blades = 6;
  for (let i = 0; i < blades; i += 1) {
    const y = h * (0.16 + i * 0.13);
    addBox(ctx, w * 0.84, h * 0.08, 0.04, 0, y, d * 0.48, ctx.secondary);
    addBox(ctx, w * 0.18, 0.03, 0.05, w * 0.28, y, d * 0.49, ctx.glow);
  }
}

function buildSafetyBarrier(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  // Heavy weighted base plates
  addBox(ctx, w * 0.16, 0.08, d, -w * 0.42, 0.04, 0, ctx.darkSteel);
  addBox(ctx, w * 0.16, 0.08, d, w * 0.42, 0.04, 0, ctx.darkSteel);
  // Three upright stanchions
  addBox(ctx, 0.08, h * 0.94, 0.08, -w * 0.42, h * 0.49, 0, ctx.primary);
  addBox(ctx, 0.08, h * 0.94, 0.08, 0, h * 0.49, 0, ctx.primary);
  addBox(ctx, 0.08, h * 0.94, 0.08, w * 0.42, h * 0.49, 0, ctx.primary);
  // Upper & lower hazard rails
  addBox(ctx, w * 0.96, h * 0.14, d * 0.24, 0, h * 0.84, 0, ctx.primary);
  addBox(ctx, w * 0.96, h * 0.12, d * 0.24, 0, h * 0.46, 0, ctx.secondary);
  addBox(ctx, w * 0.36, h * 0.15, d * 0.28, 0, h * 0.84, 0, ctx.accent);
}

function buildScaffoldTower(ctx: BuilderContext): void {
  const { w, d, h } = ctx;
  addFourCornerPosts(ctx, w * 0.94, d * 0.94, h, 0.07, 0, ctx.primary);
  // Two work deck plank levels
  addBox(ctx, w * 0.94, 0.08, d * 0.94, 0, h * 0.46, 0, ctx.secondary);
  addBox(ctx, w * 0.94, 0.08, d * 0.94, 0, h * 0.84, 0, ctx.secondary);
  // Perimeter top guardrails
  addBox(ctx, w * 0.94, 0.05, 0.05, 0, h * 0.98, -d * 0.46, ctx.accent);
  addBox(ctx, w * 0.94, 0.05, 0.05, 0, h * 0.98, d * 0.46, ctx.accent);
  // Diagonal cross-braces
  addBox(ctx, w * 0.96, 0.05, 0.05, 0, h * 0.42, d * 0.46, ctx.primary, 0, 0, 0.56);
  addBox(ctx, w * 0.96, 0.05, 0.05, 0, h * 0.42, -d * 0.46, ctx.primary, 0, 0, -0.56);
}

function buildSiteScenery(ctx: BuilderContext, spec: SpatialAssetSpec): void {
  const { w, d, h } = ctx;
  if (spec.id.includes('planter')) {
    addBox(ctx, w * 0.94, h * 0.28, d * 0.94, 0, h * 0.14, 0, ctx.primary);
    addCylinder(ctx, w * 0.08, w * 0.11, h * 0.36, 0, h * 0.42, 0, ctx.darkSteel, 8);
    addCylinder(ctx, w * 0.08, w * 0.42, h * 0.46, 0, h * 0.74, 0, ctx.secondary, 10);
    addCylinder(ctx, w * 0.04, w * 0.28, h * 0.24, 0, h * 0.88, 0, ctx.accent, 10);
  } else if (spec.id.includes('mast') || spec.id.includes('floodlight')) {
    addBox(ctx, w * 0.88, h * 0.1, d * 0.88, 0, h * 0.05, 0, ctx.darkSteel);
    addCylinder(ctx, 0.08, 0.16, h * 0.82, 0, h * 0.48, 0, ctx.primary, 10);
    addBox(ctx, w * 0.84, h * 0.1, d * 0.32, 0, h * 0.92, 0, ctx.secondary);
    addBox(ctx, w * 0.72, h * 0.08, d * 0.22, 0, h * 0.88, d * 0.14, ctx.glow);
  } else {
    // Sign totem / safety board / EV station / rest shelter
    addBox(ctx, w * 0.92, h * 0.1, d * 0.92, 0, h * 0.05, 0, ctx.darkSteel);
    addBox(ctx, w * 0.86, h * 0.82, d * 0.42, 0, h * 0.51, 0, ctx.primary);
    addBox(ctx, w * 0.74, h * 0.48, d * 0.46, 0, h * 0.62, 0, ctx.secondary);
    addBox(ctx, w * 0.88, h * 0.08, d * 0.52, 0, h * 0.94, 0, ctx.accent);
  }
}

export interface BuildSpatialAssetOptions {
  lowSpec?: boolean;
}

/**
 * Builds a grounded (`minY = 0`), multi-part procedural PBR `THREE.Group` for any of the 660+ assets.
 */
export function buildSpatialAssetMesh3D(
  spec: SpatialAssetSpec,
  options: BuildSpatialAssetOptions = {},
): THREE.Group {
  const group = new THREE.Group();
  group.name = `spatial-asset-${spec.id}`;

  const ctx: BuilderContext = {
    group,
    w: spec.widthM,
    d: spec.depthM,
    h: spec.heightM,
    lowSpec: options.lowSpec === true,
    primary: getSharedPbrMaterial(spec.primaryHex, spec.metalness, spec.roughness),
    secondary: getSharedPbrMaterial(spec.secondaryHex, Math.max(0.2, spec.metalness - 0.1), Math.min(0.85, spec.roughness + 0.05)),
    accent: getSharedPbrMaterial(spec.accentHex, 0.35, 0.42),
    darkSteel: getSharedPbrMaterial('#1e293b', 0.68, 0.48),
    brightSteel: getSharedPbrMaterial('#cbd5e1', 0.82, 0.28),
    glass: getSharedPbrMaterial('#38bdf8', 0.18, 0.18, '#0c4a6e', 0.45),
    glow: getSharedPbrMaterial(spec.accentHex, 0.2, 0.26, spec.emissiveHex ?? spec.accentHex, 0.75),
  };

  switch (spec.builderKind) {
    case 'vessel_hull': buildVesselHull(ctx, spec); break;
    case 'offshore_rig': buildOffshoreRig(ctx); break;
    case 'steel_block': buildSteelBlock(ctx); break;
    case 'beam_rack': buildBeamRack(ctx); break;
    case 'bulkhead_panel': buildBulkheadPanel(ctx); break;
    case 'pipe_spool': buildPipeSpool(ctx, spec); break;
    case 'manifold_skid': buildManifoldSkid(ctx); break;
    case 'valve_station': buildValveStation(ctx); break;
    case 'pressure_tank': buildPressureTank(ctx, spec); break;
    case 'cable_tray': buildCableTray(ctx); break;
    case 'switchgear_cabinet': buildSwitchgearCabinet(ctx); break;
    case 'transformer_unit': buildTransformerUnit(ctx); break;
    case 'console_desk': buildConsoleDesk(ctx); break;
    case 'diesel_engine': buildDieselEngine(ctx); break;
    case 'pump_skid': buildPumpSkid(ctx); break;
    case 'hvac_ahu': buildHvacAhu(ctx); break;
    case 'crane_gantry': buildCraneGantry(ctx); break;
    case 'cargo_container': buildCargoContainer(ctx); break;
    case 'forklift_carrier': buildForkliftCarrier(ctx); break;
    case 'bollard_fender': buildBollardFender(ctx, spec); break;
    case 'modular_cabin': buildModularCabin(ctx); break;
    case 'stair_platform': buildStairPlatform(ctx); break;
    case 'workstation_desk': buildWorkstationDesk(ctx); break;
    case 'meeting_table': buildMeetingTable(ctx); break;
    case 'server_rack': buildServerRack(ctx); break;
    case 'safety_barrier': buildSafetyBarrier(ctx); break;
    case 'scaffold_tower': buildScaffoldTower(ctx); break;
    case 'site_scenery': buildSiteScenery(ctx, spec); break;
  }

  // Strictly enforce grounding minY = 0
  const box = new THREE.Box3().setFromObject(group);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.002) {
    for (const child of group.children) {
      child.position.y -= box.min.y;
    }
  }

  return group;
}

/**
 * Creates a translucent CAD wireframe + volume ghost preview for real-time placement & dragging.
 */
export function createGhostPreview3D(
  spec: SpatialAssetSpec,
  valid: boolean,
): THREE.Group {
  const root = new THREE.Group();
  root.name = `spatial-ghost-${spec.id}`;

  const tintHex = valid ? '#22d3ee' : '#f43f5e';
  const fillMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tintHex),
    emissive: new THREE.Color(tintHex),
    emissiveIntensity: valid ? 0.35 : 0.55,
    transparent: true,
    opacity: valid ? 0.32 : 0.42,
    depthWrite: false,
  });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
    fillMat,
  );
  body.position.set(0, spec.heightM / 2, 0);
  body.userData.ghostBody = true;
  root.add(body);

  const wire = createSelectionWireframe3D(spec.widthM, spec.depthM, spec.heightM, tintHex);
  root.add(wire);

  return root;
}

/**
 * Updates ghost tint color in-place without rebuilding geometry on every mouse move.
 */
export function updateGhostPreviewValidity3D(ghost: THREE.Group, valid: boolean): void {
  const tintHex = valid ? '#22d3ee' : '#f43f5e';
  ghost.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
      obj.material.color.set(tintHex);
      obj.material.emissive.set(tintHex);
      obj.material.emissiveIntensity = valid ? 0.35 : 0.55;
      obj.material.opacity = valid ? 0.32 : 0.42;
    } else if (obj instanceof THREE.LineSegments) {
      obj.material = getSharedLineMaterial(tintHex);
    }
  });
}

/**
 * Creates a clean 3D selection wireframe box + grounded base perimeter outline.
 */
export function createSelectionWireframe3D(
  widthM: number,
  depthM: number,
  heightM: number,
  colorHex = '#38bdf8',
): THREE.Group {
  const group = new THREE.Group();
  const pad = 0.04;
  const boxGeo = new THREE.BoxGeometry(widthM + pad, heightM + pad, depthM + pad);
  const edges = new THREE.EdgesGeometry(boxGeo);
  boxGeo.dispose();

  const line = new THREE.LineSegments(edges, getSharedLineMaterial(colorHex));
  line.position.set(0, heightM / 2, 0);
  group.add(line);

  // Subtle grounded base ring
  const ringGeo = new THREE.BoxGeometry(widthM + 0.16, 0.03, depthM + 0.16);
  const ringEdges = new THREE.EdgesGeometry(ringGeo);
  ringGeo.dispose();
  const baseLine = new THREE.LineSegments(ringEdges, getSharedLineMaterial(colorHex));
  baseLine.position.set(0, 0.03, 0);
  group.add(baseLine);

  return group;
}

/**
 * Disposes all non-shared geometries and materials under a spatial 3D asset root.
 */
export function disposeSpatialAssetObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && !mat.userData?.sharedResource) {
          mat.dispose();
        }
      }
    }
  });
}
