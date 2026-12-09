import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import {
  buildCoastalMountainRange3D,
  buildHarborSeabirds3D,
  resolveAtmospherePreset,
  sampleCoastalMountainHeight,
} from './coastalLandscape3D';
import { buildSeastarFuturisticTower3D, SEASTAR_TOWER_FLOORS } from './seastarTower3D';

describe('Graphics Upgrade — Atmosphere, Coastal Terrain, Seabirds & Clearcoat Tower', () => {
  it('resolveAtmospherePreset calibrates 3-point lighting, boosted IBL, and tier fog for Day & Sunset', () => {
    const dayHigh = resolveAtmospherePreset(false, 'high');
    const dayLow = resolveAtmospherePreset(false, 'low');
    const sunsetHigh = resolveAtmospherePreset(true, 'high');

    assert.ok(dayHigh.environmentIntensity >= 0.6, 'Day IBL environmentIntensity should be elevated');
    assert.ok(sunsetHigh.environmentIntensity >= 0.5, 'Sunset IBL environmentIntensity should be elevated');
    assert.ok(dayHigh.lights.rimBackIntensity > 0.5, 'Day rim backlight must provide silhouette separation');
    assert.ok(sunsetHigh.lights.rimBackIntensity > 0.5, 'Sunset rim backlight must provide silhouette separation');
    assert.notEqual(dayHigh.lights.sunKeyHex, dayHigh.lights.rimBackHex);
    assert.notEqual(sunsetHigh.lights.sunKeyHex, sunsetHigh.lights.rimBackHex);
    assert.ok(dayHigh.fogFar > dayLow.fogFar, 'High quality fogFar must extend beyond low tier');
    assert.ok(dayHigh.sky.cloudCoverage > 0 && dayHigh.sky.cloudCoverage < 1);
    assert.ok(sunsetHigh.bloomStrength >= dayHigh.bloomStrength);
  });

  it('sampleCoastalMountainHeight grounds perimeter edges below sea level and forms realistic peaks', () => {
    assert.ok(sampleCoastalMountainHeight(-300, -188) < 0);
    assert.ok(sampleCoastalMountainHeight(300, -188) < 0);
    assert.ok(sampleCoastalMountainHeight(0, -108) < 0);
    assert.ok(sampleCoastalMountainHeight(0, -268) < 0);

    let maxHeight = -Infinity;
    for (let x = -220; x <= 220; x += 12) {
      for (let z = -240; z <= -125; z += 10) {
        const h = sampleCoastalMountainHeight(x, z);
        assert.ok(Number.isFinite(h), `Height must be finite at (${x}, ${z})`);
        if (h > maxHeight) maxHeight = h;
      }
    }
    assert.ok(maxHeight >= 25, `Expected coastal mountain peaks >= 25m, got ${maxHeight.toFixed(1)}m`);
  });

  it('buildCoastalMountainRange3D creates a single-draw-call vertex-colored terrain mesh', () => {
    const range = buildCoastalMountainRange3D();
    assert.equal(range.mesh.name, 'coastal_mountain_range');
    const pos = range.mesh.geometry.getAttribute('position');
    const norm = range.mesh.geometry.getAttribute('normal');
    const color = range.mesh.geometry.getAttribute('color');

    assert.ok(pos && pos.count > 1000);
    assert.ok(norm && norm.count === pos.count);
    assert.ok(color && color.count === pos.count);

    for (let i = 0; i < color.count; i += 40) {
      const r = color.getX(i);
      const g = color.getY(i);
      const b = color.getZ(i);
      assert.ok(r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1);
    }

    const mat = range.mesh.material as THREE.MeshStandardMaterial;
    range.setThemeMode(true);
    assert.notEqual(mat.color.getHex(), 0xffffff);
    range.setThemeMode(false);
    assert.equal(mat.color.getHex(), 0xffffff);

    assert.doesNotThrow(() => range.dispose());
  });

  it('buildHarborSeabirds3D animates wingbeats and respects lowSpec & reducedMotion flags', () => {
    const flock = buildHarborSeabirds3D();
    assert.equal(flock.birdCount, 8);
    assert.equal(flock.group.children.length, 8);

    const firstBird = flock.group.children[0];
    const startX = firstBird.position.x;

    flock.update(1.5, false, true);
    assert.equal(flock.group.visible, true);
    assert.equal(firstBird.position.x, startX, 'reducedMotion should freeze bird flight');

    flock.update(2.4, false, false);
    assert.notEqual(firstBird.position.x, startX, 'active update should advance bird orbit');

    flock.update(3.0, true, false);
    assert.equal(flock.group.visible, false, 'lowSpec should hide seabird flock');

    assert.doesNotThrow(() => flock.dispose());
  });

  it('buildSeastarFuturisticTower3D uses clearcoat physical glass and supports sunset theme mode', () => {
    const tower = buildSeastarFuturisticTower3D(null, false);
    assert.equal(tower.floorCount, SEASTAR_TOWER_FLOORS);

    let physicalGlassCount = 0;
    let firstPhysicalGlass: THREE.MeshPhysicalMaterial | null = null;
    tower.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.material instanceof THREE.MeshPhysicalMaterial) {
        physicalGlassCount += 1;
        if (!firstPhysicalGlass) firstPhysicalGlass = mesh.material;
        assert.equal(mesh.material.clearcoat, 1);
      }
    });

    assert.ok(physicalGlassCount >= 7, `Expected >= 7 physical glass meshes, got ${physicalGlassCount}`);
    assert.ok(firstPhysicalGlass);

    const dayEmissive = (firstPhysicalGlass as THREE.MeshPhysicalMaterial).emissiveIntensity;
    tower.setThemeMode(true);
    const sunsetEmissive = (firstPhysicalGlass as THREE.MeshPhysicalMaterial).emissiveIntensity;
    assert.ok(sunsetEmissive > dayEmissive, 'Sunset mode should brighten glass architectural glow');

    tower.setThemeMode(false);
    assert.equal((firstPhysicalGlass as THREE.MeshPhysicalMaterial).emissiveIntensity, dayEmissive);
    assert.doesNotThrow(() => tower.dispose());
  });
});
