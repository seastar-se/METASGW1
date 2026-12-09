/**
 * Standalone interactive 3D Ship Asset Preview Controller for AdminHarborModal.
 *
 * Features:
 *   - Renders the exact `buildProjectVessel3D(...)` composite mesh with optional custom `hullColorHex`.
 *   - Full 360-degree interactive pointer drag rotation (unrestricted horizontal yaw, clamped pitch).
 *   - Mouse wheel & button zoom, auto-rotate toggle, and view reset.
 *   - Clean 3-point maritime studio lighting + subtle turntable ring + software-GL safe pacing.
 *   - Complete Three.js GPU resource disposal on model swap and unmount.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  buildProjectVessel3D,
  disposeObjectTree,
  type VesselSilhouetteId,
} from './projectVesselTypes';
import { createHarborTextures, type HarborTexturePack } from './textures';

export interface ShipAssetPreviewInitOptions {
  vesselType: VesselSilhouetteId;
  hullColorHex?: string | null;
  autoRotate?: boolean;
  onAngleChange?: (yawDeg: number) => void;
  onWebGLUnavailable?: () => void;
}

export interface ShipAssetPreviewHandle {
  updateModel: (vesselType: VesselSilhouetteId, hullColorHex?: string | null) => void;
  setAutoRotate: (enabled: boolean) => void;
  resetView: () => void;
  zoomBy: (factor: number) => void;
  getYawDeg: () => number;
  dispose: () => void;
}

const DEFAULT_YAW_RAD = THREE.MathUtils.degToRad(36);
const DEFAULT_PITCH_RAD = 0.42;
const MIN_PITCH_RAD = 0.16;
const MAX_PITCH_RAD = 1.28;
const MIN_ZOOM_SCALE = 0.62;
const MAX_ZOOM_SCALE = 1.85;

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '').toLowerCase();
    return (
      renderer.includes('swiftshader') ||
      renderer.includes('llvmpipe') ||
      renderer.includes('software') ||
      renderer.includes('mesa')
    );
  } catch {
    return false;
  }
}

export function normalizePreviewYawDeg(rad: number): number {
  const raw = THREE.MathUtils.radToDeg(rad) % 360;
  return Math.round((raw + 360) % 360);
}

export function createShipAssetPreviewController(
  container: HTMLElement,
  options: ShipAssetPreviewInitOptions,
): ShipAssetPreviewHandle {
  let disposed = false;
  let contextLost = false;
  let renderer: THREE.WebGLRenderer;

  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'default',
    });
  } catch {
    options.onWebGLUnavailable?.();
    return {
      updateModel: () => {},
      setAutoRotate: () => {},
      resetView: () => {},
      zoomBy: () => {},
      getYawDeg: () => 0,
      dispose: () => {},
    };
  }

  const isSoftwareGl = detectSoftwareGl(renderer.getContext());
  const width = Math.max(200, container.clientWidth || 320);
  const height = Math.max(150, container.clientHeight || 200);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.style.cursor = 'grab';
  renderer.domElement.setAttribute('data-testid', 'ship-asset-preview-canvas');

  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b192c);

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.25, 450);

  // Subtle environment reflections on hardware GPU
  let envRT: THREE.WebGLRenderTarget | null = null;
  if (!isSoftwareGl) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.45;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      envRT = null;
    }
  }

  // 3-point maritime studio lighting
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
  keyLight.position.set(28, 38, 30);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
  rimLight.position.set(-30, 18, -26);
  scene.add(rimLight);

  // Subtle dark studio water/turntable stage below ship
  const stageGroup = new THREE.Group();
  const stageDiscGeo = new THREE.CylinderGeometry(24, 24.5, 0.35, 48);
  const stageDiscMat = new THREE.MeshStandardMaterial({
    color: 0x0f2744,
    roughness: 0.72,
    metalness: 0.22,
  });
  const stageDisc = new THREE.Mesh(stageDiscGeo, stageDiscMat);
  stageDisc.position.y = -0.35;
  stageGroup.add(stageDisc);

  const stageRingGeo = new THREE.RingGeometry(23.5, 24.3, 64);
  const stageRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });
  const stageRing = new THREE.Mesh(stageRingGeo, stageRingMat);
  stageRing.rotation.x = -Math.PI / 2;
  stageRing.position.y = -0.14;
  stageGroup.add(stageRing);
  scene.add(stageGroup);

  const textures: HarborTexturePack = createHarborTextures(
    renderer.capabilities.getMaxAnisotropy(),
  );
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.35,
  });

  const vesselPivot = new THREE.Group();
  vesselPivot.name = 'ShipAssetPreviewPivot';
  scene.add(vesselPivot);

  let currentVesselMesh: THREE.Group | null = null;
  let currentVesselType: VesselSilhouetteId = options.vesselType;
  let currentHullHex: string | null = options.hullColorHex ?? null;

  let yawRad = DEFAULT_YAW_RAD;
  let pitchRad = DEFAULT_PITCH_RAD;
  let zoomScale = 1.0;
  let baseDistance = 48;
  let targetCenterY = 4.2;
  let autoRotate = options.autoRotate ?? true;

  let dragging = false;
  let activePointerId: number | null = null;
  let lastClientX = 0;
  let lastClientY = 0;
  let lastEmitDeg = -1;

  let rafId = 0;
  let softTimerId = 0;
  let lastFrameMs = performance.now();

  const updateCameraFromOrbit = () => {
    const dist = baseDistance * zoomScale;
    const horiz = dist * Math.cos(pitchRad);
    camera.position.set(
      Math.sin(yawRad) * horiz,
      targetCenterY + Math.sin(pitchRad) * dist,
      Math.cos(yawRad) * horiz,
    );
    camera.lookAt(0, targetCenterY, 0);

    const deg = normalizePreviewYawDeg(yawRad);
    if (deg !== lastEmitDeg) {
      lastEmitDeg = deg;
      options.onAngleChange?.(deg);
    }
  };

  const renderOnce = () => {
    if (disposed || contextLost) return;
    updateCameraFromOrbit();
    renderer.render(scene, camera);
  };

  const mountVessel = (vesselType: VesselSilhouetteId, hullColorHex: string | null) => {
    if (currentVesselMesh) {
      vesselPivot.remove(currentVesselMesh);
      disposeObjectTree(currentVesselMesh);
      currentVesselMesh = null;
    }

    currentVesselType = vesselType;
    currentHullHex = hullColorHex;

    const built = buildProjectVessel3D(
      vesselType,
      textures,
      windowGlowMat,
      isSoftwareGl,
      hullColorHex,
    );
    vesselPivot.add(built);
    currentVesselMesh = built;

    // Auto-frame camera cleanly to bounding box of the selected ship archetype
    const box = new THREE.Box3().setFromObject(built);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    built.position.set(-center.x, -box.min.y, -center.z);
    const radius = Math.max(6, Math.hypot(size.x, size.y, size.z) * 0.5);
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    baseDistance = (radius / Math.sin(fovRad * 0.5)) * 0.92;
    targetCenterY = Math.max(2.0, size.y * 0.42);

    // Resize turntable to suit vessel footprint
    const stageScale = Math.max(0.45, Math.min(1.5, Math.max(size.x, size.z) / 42));
    stageGroup.scale.set(stageScale, 1, stageScale);

    renderOnce();
  };

  const scheduleLoop = () => {
    if (disposed || contextLost || !autoRotate || dragging) return;
    if (isSoftwareGl) {
      window.clearTimeout(softTimerId);
      softTimerId = window.setTimeout(() => {
        rafId = requestAnimationFrame(tick);
      }, 90);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  };

  const stopLoop = () => {
    cancelAnimationFrame(rafId);
    window.clearTimeout(softTimerId);
  };

  const tick = () => {
    if (disposed || contextLost) return;
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.004, (now - lastFrameMs) / 1000));
    lastFrameMs = now;

    if (autoRotate && !dragging) {
      yawRad = (yawRad + dt * 0.42) % (Math.PI * 2);
      renderOnce();
      scheduleLoop();
    }
  };

  // Interactive 360-degree pointer drag rotation
  const handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragging = true;
    activePointerId = e.pointerId;
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    stopLoop();
    renderer.domElement.style.cursor = 'grabbing';
    try {
      renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic PointerEvent in headless tests without active pointerId
    }
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    const dx = e.clientX - lastClientX;
    const dy = e.clientY - lastClientY;
    lastClientX = e.clientX;
    lastClientY = e.clientY;

    // Unrestricted 360-degree horizontal rotation + smooth clamped vertical tilt
    yawRad -= dx * 0.011;
    pitchRad = THREE.MathUtils.clamp(pitchRad + dy * 0.008, MIN_PITCH_RAD, MAX_PITCH_RAD);
    renderOnce();
  };

  const handlePointerEnd = (e: PointerEvent) => {
    if (!dragging) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
    renderer.domElement.style.cursor = 'grab';
    try {
      renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }
    if (autoRotate) {
      lastFrameMs = performance.now();
      scheduleLoop();
    }
  };

  const handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.09 : 0.91;
    zoomScale = THREE.MathUtils.clamp(zoomScale * factor, MIN_ZOOM_SCALE, MAX_ZOOM_SCALE);
    renderOnce();
  };

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    stopLoop();
  };

  const handleContextRestored = () => {
    if (disposed) return;
    contextLost = false;
    renderOnce();
    if (autoRotate) {
      lastFrameMs = performance.now();
      scheduleLoop();
    }
  };

  const handleResize = () => {
    if (disposed) return;
    const w = Math.max(200, container.clientWidth || 320);
    const h = Math.max(150, container.clientHeight || 200);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderOnce();
  };

  renderer.domElement.addEventListener('pointerdown', handlePointerDown);
  renderer.domElement.addEventListener('pointermove', handlePointerMove);
  renderer.domElement.addEventListener('pointerup', handlePointerEnd);
  renderer.domElement.addEventListener('pointercancel', handlePointerEnd);
  renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);

  mountVessel(currentVesselType, currentHullHex);
  if (autoRotate) {
    lastFrameMs = performance.now();
    scheduleLoop();
  }

  return {
    updateModel: (vesselType: VesselSilhouetteId, hullColorHex?: string | null) => {
      const normalizedHex = hullColorHex ?? null;
      if (vesselType === currentVesselType && normalizedHex === currentHullHex) return;
      mountVessel(vesselType, normalizedHex);
    },
    setAutoRotate: (enabled: boolean) => {
      autoRotate = enabled;
      stopLoop();
      if (autoRotate && !dragging) {
        lastFrameMs = performance.now();
        scheduleLoop();
      }
    },
    resetView: () => {
      yawRad = DEFAULT_YAW_RAD;
      pitchRad = DEFAULT_PITCH_RAD;
      zoomScale = 1.0;
      renderOnce();
    },
    zoomBy: (factor: number) => {
      zoomScale = THREE.MathUtils.clamp(zoomScale * factor, MIN_ZOOM_SCALE, MAX_ZOOM_SCALE);
      renderOnce();
    },
    getYawDeg: () => normalizePreviewYawDeg(yawRad),
    dispose: () => {
      disposed = true;
      stopLoop();
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerEnd);
      renderer.domElement.removeEventListener('pointercancel', handlePointerEnd);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      if (currentVesselMesh) {
        vesselPivot.remove(currentVesselMesh);
        disposeObjectTree(currentVesselMesh);
        currentVesselMesh = null;
      }
      stageDiscGeo.dispose();
      stageDiscMat.dispose();
      stageRingGeo.dispose();
      stageRingMat.dispose();
      windowGlowMat.dispose();
      textures.dispose();
      if (envRT) {
        envRT.dispose();
        envRT = null;
      }
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
