import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import { buildHumanoidEngineerAvatar } from './humanoidAvatar';
import { buildStandardMaterialParams } from './materialParams';

function collectTsFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      collectTsFiles(full, acc);
    } else if ((entry.endsWith('.ts') || entry.endsWith('.tsx')) && !entry.endsWith('.test.ts')) {
      acc.push(full);
    }
  }
  return acc;
}

describe('Stage 16: materialParams & Three.js r187 zero-warning alignment', () => {
  it('1) omits map and bumpMap keys when not provided', () => {
    const out = buildStandardMaterialParams({
      color: 0xf1c29b,
      roughness: 0.52,
      metalness: 0.02,
    });

    assert.equal('map' in out, false, 'map key must not exist when omitted');
    assert.equal('bumpMap' in out, false, 'bumpMap key must not exist when omitted');
    assert.equal('roughnessMap' in out, false, 'roughnessMap key must not exist when omitted');
    assert.equal('metalnessMap' in out, false, 'metalnessMap key must not exist when omitted');
    assert.equal('emissiveMap' in out, false, 'emissiveMap key must not exist when omitted');
    assert.equal('alphaMap' in out, false, 'alphaMap key must not exist when omitted');
    assert.equal(out.color, 0xf1c29b);
    assert.equal(out.roughness, 0.52);
    assert.equal(out.metalness, 0.02);
  });

  it('2) preserves map, bumpMap, and other texture keys verbatim when defined', () => {
    const colorTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const bumpTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    const roughTex = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
    const emissiveTex = new THREE.DataTexture(new Uint8Array([255, 200, 100, 255]), 1, 1);
    const alphaTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);

    const out = buildStandardMaterialParams({
      color: 0x0284c7,
      roughness: 0.48,
      metalness: 0.1,
      map: colorTex,
      bumpMap: bumpTex,
      bumpScale: 0.018,
      roughnessMap: roughTex,
      emissiveMap: emissiveTex,
      alphaMap: alphaTex,
    });

    assert.equal(out.map, colorTex);
    assert.equal(out.bumpMap, bumpTex);
    assert.equal(out.bumpScale, 0.018);
    assert.equal(out.roughnessMap, roughTex);
    assert.equal(out.emissiveMap, emissiveTex);
    assert.equal(out.alphaMap, alphaTex);

    colorTex.dispose();
    bumpTex.dispose();
    roughTex.dispose();
    emissiveTex.dispose();
    alphaTex.dispose();
  });

  it('3) never creates keys when undefined is passed explicitly for texture slots', () => {
    const out = buildStandardMaterialParams({
      color: 0x334155,
      map: undefined,
      bumpMap: undefined,
      roughnessMap: undefined,
      metalnessMap: undefined,
      emissiveMap: undefined,
      alphaMap: undefined,
      normalMap: undefined,
      aoMap: undefined,
      envMap: undefined,
      displacementMap: undefined,
    });

    for (const [k, v] of Object.entries(out)) {
      assert.notEqual(v, undefined, `Parameter key "${k}" must never have value undefined`);
    }
    assert.equal(Object.prototype.hasOwnProperty.call(out, 'map'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(out, 'bumpMap'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(out, 'roughnessMap'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(out, 'metalnessMap'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(out, 'emissiveMap'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(out, 'alphaMap'), false);
  });

  it('4) preserves default bumpScale (0.015) and scalar defaults when unspecified', () => {
    const out = buildStandardMaterialParams({ color: 0x1e293b });

    assert.equal(out.bumpScale, 0.015);
    assert.equal(out.roughness, 0.6);
    assert.equal(out.metalness, 0.05);
    assert.equal(out.emissive, 0x000000);
    assert.equal(out.emissiveIntensity, 0);

    const custom = buildStandardMaterialParams({ color: 0x1e293b, bumpScale: 0.024 });
    assert.equal(custom.bumpScale, 0.024);
  });

  it('5) emits zero THREE.Material undefined-parameter warnings when building humanoid avatar materials', () => {
    const warnings: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map((a) => String(a)).join(' '));
    };

    try {
      const mat = new THREE.MeshStandardMaterial(
        buildStandardMaterialParams({
          color: 0x94a3b8,
          map: undefined,
          bumpMap: undefined,
        }),
      );
      mat.dispose();

      // Build both standard PBR and simplified avatars across multiple unique shirt colors
      const rigA = buildHumanoidEngineerAvatar({
        shirtHex: '#2266aa',
        isCurrentUser: true,
        isPartner: false,
        modelVariantIndex: 0,
      });
      const rigB = buildHumanoidEngineerAvatar({
        shirtHex: '#aa4422',
        isPartner: true,
        modelVariantIndex: 1,
      });
      const rigSimp = buildHumanoidEngineerAvatar({
        shirtHex: '#228855',
        isPartner: false,
        simplifiedMaterial: true,
        modelVariantIndex: 2,
      });

      assert.ok(rigA.group.children.length > 0);
      assert.ok(rigB.group.children.length > 0);
      assert.ok(rigSimp.group.children.length > 0);
    } finally {
      console.warn = origWarn;
    }

    const materialUndefWarnings = warnings.filter((w) =>
      /THREE\.Material:.*has value of undefined/i.test(w),
    );
    assert.equal(
      materialUndefWarnings.length,
      0,
      `Expected 0 THREE.Material undefined-parameter warnings, got: ${materialUndefWarnings.join(' | ')}`,
    );
  });

  it('6) uses THREE.PCFShadowMap and leaves zero PCFSoftShadowMap references in src/', () => {
    const srcRoot = resolve(process.cwd(), 'src');
    const files = collectTsFiles(srcRoot);
    const offending: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      if (text.includes('PCFSoftShadowMap')) {
        offending.push(file);
      }
    }
    assert.deepEqual(offending, [], `PCFSoftShadowMap must not remain in src/: ${offending.join(', ')}`);

    const harborSceneSource = readFileSync(resolve(srcRoot, 'scene', 'HarborScene.ts'), 'utf8');
    assert.ok(
      harborSceneSource.includes('THREE.PCFShadowMap'),
      'HarborScene.ts must configure THREE.PCFShadowMap for three 0.187 compatibility',
    );
  });
});
