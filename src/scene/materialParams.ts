import type * as THREE from 'three';

/**
 * Pure material parameter input for `buildStandardMaterialParams`.
 * Texture map slots are omitted from the resulting Three.js parameters object
 * whenever their value is `undefined` or `null`, preventing Three.js r187+
 * `THREE.Material: parameter '...' has value of undefined.` console warnings.
 */
export interface StandardMaterialInput {
  color: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  bumpScale?: number;
  map?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  roughnessMap?: THREE.Texture | null;
  metalnessMap?: THREE.Texture | null;
  emissiveMap?: THREE.Texture | null;
  alphaMap?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  aoMap?: THREE.Texture | null;
  envMap?: THREE.Texture | null;
  displacementMap?: THREE.Texture | null;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  depthWrite?: boolean;
  fog?: boolean;
  flatShading?: boolean;
  wireframe?: boolean;
  vertexColors?: boolean;
  polygonOffset?: boolean;
  polygonOffsetFactor?: number;
  polygonOffsetUnits?: number;
}

const TEXTURE_MAP_KEYS = [
  'map',
  'bumpMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'alphaMap',
  'normalMap',
  'aoMap',
  'envMap',
  'displacementMap',
] as const;

const OPTIONAL_SCALAR_KEYS = [
  'transparent',
  'opacity',
  'side',
  'depthWrite',
  'fog',
  'flatShading',
  'wireframe',
  'vertexColors',
  'polygonOffset',
  'polygonOffsetFactor',
  'polygonOffsetUnits',
] as const;

/**
 * Assembles clean `THREE.MeshStandardMaterialParameters` without any `undefined` keys.
 * Preserves exact scalar defaults (`roughness: 0.6`, `metalness: 0.05`, `emissive: 0x000000`,
 * `emissiveIntensity: 0`, `bumpScale: 0.015`) and includes texture map keys ONLY when defined.
 */
export function buildStandardMaterialParams(
  params: StandardMaterialInput,
): THREE.MeshStandardMaterialParameters {
  const out: THREE.MeshStandardMaterialParameters = {
    color: params.color,
    roughness: params.roughness ?? 0.6,
    metalness: params.metalness ?? 0.05,
    emissive: params.emissive ?? 0x000000,
    emissiveIntensity: params.emissiveIntensity ?? 0,
    bumpScale: params.bumpScale ?? 0.015,
  };

  for (const key of TEXTURE_MAP_KEYS) {
    const tex = params[key];
    if (tex !== undefined && tex !== null) {
      out[key] = tex;
    }
  }

  for (const key of OPTIONAL_SCALAR_KEYS) {
    const val = params[key];
    if (val !== undefined) {
      (out as Record<string, unknown>)[key] = val;
    }
  }

  return out;
}
