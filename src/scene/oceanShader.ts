import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import type { QualityTier } from './harborSceneTypes';

export interface OceanWaterSystem {
  group: THREE.Group;
  update: (elapsed: number, cameraTargetX?: number, cameraTargetZ?: number) => void;
  setQualityTier: (tier: QualityTier, reducedMotion: boolean) => void;
  setLowSpec: (lowSpec: boolean) => void;
  isLowSpec: () => boolean;
  setAtmosphere: (opts: {
    sunDir: THREE.Vector3;
    sunColor: number;
    deepColor: number;
    shallowColor: number;
    horizonColor: number;
    fogColor: number;
    fogDensity: number;
  }) => void;
  dispose: () => void;
}

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveHeight;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vWaveCrest;

  vec3 evalWave(vec2 p, float t) {
    float h = 0.0;
    float dHx = 0.0;
    float dHz = 0.0;

    float p1 = dot(p, vec2(0.09, 0.07)) + t * 1.1;
    float a1 = 0.14 * uWaveHeight;
    h += sin(p1) * a1;
    dHx += cos(p1) * a1 * 0.09;
    dHz += cos(p1) * a1 * 0.07;

    float p2 = dot(p, vec2(-0.15, 0.12)) + t * 1.45;
    float a2 = 0.08 * uWaveHeight;
    h += sin(p2) * a2;
    dHx += cos(p2) * a2 * (-0.15);
    dHz += cos(p2) * a2 * 0.12;

    return vec3(h, dHx, dHz);
  }

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vec3 w = evalWave(worldPos.xz, uTime);
    worldPos.y += w.x;

    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(vec3(-w.y, 1.0, -w.z));
    vWaveCrest = clamp(w.x * 3.4 + 0.38, 0.0, 1.0);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyHorizonColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vWaveCrest;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = p * 2.04 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    vec2 uvA = vWorldPos.xz * 0.2 + vec2(uTime * 0.14, uTime * 0.09);
    vec2 uvB = vWorldPos.xz * 0.4 - vec2(uTime * 0.18, -uTime * 0.12);
    float n1 = fbm(uvA);
    float n2 = fbm(uvB);
    float nx = (n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.09;
    float nz = (fbm(uvA + vec2(4.2, 1.9)) - 0.5) * 0.14 + (fbm(uvB + vec2(2.7, 6.1)) - 0.5) * 0.09;
    vec3 N = normalize(vWorldNormal + vec3(nx, 0.0, nz));

    // Shoreline depth gradient & animated foam along infinite coastline (z ~ -2.5)
    float quayDist = abs(vWorldPos.z + 2.5);
    float shallowFactor = smoothstep(42.0, 1.0, quayDist);
    vec3 baseWater = mix(uDeepColor, uShallowColor, shallowFactor * 0.78);

    float cosTheta = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - cosTheta, 4.4);
    vec3 reflectedSky = mix(uSkyHorizonColor * 0.85, uSkyHorizonColor * 1.12, clamp(1.0 - N.y, 0.0, 1.0));
    vec3 color = mix(baseWater, reflectedSky, fresnel * 0.74);

    vec3 H = normalize(L + V);
    float ndh = max(dot(N, H), 0.0);
    color += uSunColor * (pow(ndh, 52.0) * 0.22 + pow(ndh, 320.0) * 1.05);

    float surge = sin(uTime * 1.55 + vWorldPos.x * 0.14) * 0.4;
    float foamNoise = fbm(vWorldPos.xz * 0.7 + vec2(uTime * 0.25, -uTime * 0.18));
    float quayFoamLine = smoothstep(3.0 + surge, 0.0, quayDist);
    float foamMask = clamp(quayFoamLine * smoothstep(0.24, 0.66, foamNoise + 0.26), 0.0, 0.85);
    color = mix(color, vec3(0.95, 0.98, 1.0), foamMask);

    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
  }
`;

const SHORE_SURF_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SHORE_SURF_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uFoamColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  float sHash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.1);
    return fract(p.x * p.y);
  }

  float sNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x),
      mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // Smoothly feather X ends so there is never a hard rectangular seam
    float edgeX = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
    // vUv.y = 0 at quay seawall edge, 1 toward open water
    float wavePhase = sin(vWorldPos.x * 0.22 + uTime * 1.45) * 0.08 + sin(vWorldPos.x * 0.09 - uTime * 0.85) * 0.06;
    float d = clamp(vUv.y + wavePhase, 0.0, 1.0);
    float n1 = sNoise(vec2(vWorldPos.x * 0.45, vWorldPos.z * 0.65 - uTime * 0.48));
    float n2 = sNoise(vec2(vWorldPos.x * 1.15 - uTime * 0.22, vWorldPos.z * 1.4 + uTime * 0.36));
    float foamTex = n1 * 0.62 + n2 * 0.38;

    float wallCrest = smoothstep(0.46, 0.02, d) * smoothstep(0.28, 0.72, foamTex + 0.22);
    float secondaryRipple = smoothstep(0.18, 0.0, abs(d - 0.48 - sin(uTime * 1.2 + vWorldPos.x * 0.16) * 0.1)) * smoothstep(0.42, 0.78, foamTex);
    float alpha = clamp((wallCrest * 0.48 + secondaryRipple * 0.22) * edgeX, 0.0, 0.56);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uFoamColor, alpha);
  }
`;

/**
 * Creates a 3-tier infinite ocean system:
 *   - 'high': Three.js `Water` planar mirror reflections + procedural normal-map waves + organic GLSL coastal surf
 *   - 'medium': Custom GLSL Fresnel + depth gradient + coastline foam shader
 *   - 'low': Lightweight Lambert ocean plane
 * Automatically follows camera focus in 200m snapped increments for an endless horizon.
 */
export function createMaritimeOcean(
  initialTier: QualityTier,
  waterNormals: THREE.CanvasTexture,
  initialReducedMotion = false,
): OceanWaterSystem {
  const group = new THREE.Group();

  // 1) High-tier reflective Three.js Water (bundled locally, zero CDN!)
  const waterGeo = new THREE.PlaneGeometry(6000, 6000);
  const reflectiveWater = new Water(waterGeo, {
    textureWidth: 1024,
    textureHeight: 1024,
    waterNormals,
    sunDirection: new THREE.Vector3(0.55, 0.65, 0.5).normalize(),
    sunColor: 0xfff4dc,
    waterColor: 0x053361,
    distortionScale: 2.15,
    fog: true,
  });
  reflectiveWater.material.uniforms['size'].value = 3.8;
  // Enrich water shading with coastal depth teal-to-navy transition, broken wavelet reflections, and crisp sun sparkle
  reflectiveWater.material.fragmentShader = reflectiveWater.material.fragmentShader.replace(
    'vec3 albedo = mix( ( sunColor * diffuseLight * 0.3 + scatter ) * getShadowMask(), reflectionSample + specularLight, reflectance );',
    'float shoreBand = smoothstep(95.0, -4.0, worldPosition.z) * smoothstep(140.0, 40.0, abs(worldPosition.x)); vec3 coastalTint = mix( waterColor, waterColor * vec3(1.18, 1.58, 1.48), shoreBand * 0.55 ); vec3 deepOcean = coastalTint * (0.92 + 0.62 * max( 0.0, dot( surfaceNormal, eyeDirection ) )) + sunColor * diffuseLight * 0.22; float fresnelTerm = clamp( reflectance * 0.54 + 0.08, 0.08, 0.52 ); vec3 reflBlended = mix( coastalTint * 1.18, reflectionSample, 0.54 ) + specularLight * 0.58; vec3 albedo = mix( deepOcean * getShadowMask(), reflBlended, fresnelTerm );',
  );
  reflectiveWater.rotation.x = -Math.PI / 2;
  reflectiveWater.position.y = -0.04;
  group.add(reflectiveWater);

  // Organic procedural GLSL shoreline surf breaking along the north quay & flanking piers (zero hard box edges)
  const surfUniforms = {
    uTime: { value: 0 },
    uFoamColor: { value: new THREE.Color(0xeef8ff) },
  };
  const foamMat = new THREE.ShaderMaterial({
    uniforms: surfUniforms,
    vertexShader: SHORE_SURF_VERTEX_SHADER,
    fragmentShader: SHORE_SURF_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const shoreFoamGroup = new THREE.Group();
  const northFoamGeo = new THREE.PlaneGeometry(154, 5.2);
  northFoamGeo.rotateX(-Math.PI / 2);
  const northFoamMesh = new THREE.Mesh(northFoamGeo, foamMat);
  northFoamMesh.position.set(0, 0.045, 0.15);
  shoreFoamGroup.add(northFoamMesh);

  const pierFoamGeo = new THREE.PlaneGeometry(39, 3.6);
  pierFoamGeo.rotateX(-Math.PI / 2);
  for (const side of [-1, 1]) {
    const innerPierFoam = new THREE.Mesh(pierFoamGeo, foamMat);
    innerPierFoam.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
    innerPierFoam.position.set(side * 73.1, 0.045, 17.5);
    shoreFoamGroup.add(innerPierFoam);
  }
  group.add(shoreFoamGroup);

  // 2) Medium/Low fallback plane with custom GLSL shader or Lambert
  const fallbackGeo = new THREE.PlaneGeometry(6000, 6000, 64, 64);
  fallbackGeo.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.65, 0.5).normalize() },
    uSunColor: { value: new THREE.Color(0xfff8e7) },
    uDeepColor: { value: new THREE.Color(0x053361) },
    uShallowColor: { value: new THREE.Color(0x0e6a92) },
    uSkyHorizonColor: { value: new THREE.Color(0x7ab8e6) },
    uFogColor: { value: new THREE.Color(0x9ac7ea) },
    uFogDensity: { value: 0.0011 },
    uWaveHeight: { value: 1.0 },
  };

  const shaderMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
    side: THREE.FrontSide,
  });

  const lowSpecMat = new THREE.MeshLambertMaterial({
    color: 0x0e547c,
    side: THREE.FrontSide,
  });

  const fallbackMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.Material> = new THREE.Mesh(
    fallbackGeo,
    shaderMat,
  );
  fallbackMesh.position.y = -0.05;
  group.add(fallbackMesh);

  let currentTier: QualityTier = initialTier;
  let reducedMotion = initialReducedMotion;

  const syncVisibility = () => {
    const useReflective = currentTier === 'high' && !reducedMotion;
    reflectiveWater.visible = useReflective;
    shoreFoamGroup.visible = useReflective;
    fallbackMesh.visible = !useReflective;
    if (!useReflective) {
      fallbackMesh.material = currentTier === 'low' || reducedMotion ? lowSpecMat : shaderMat;
    }
  };
  syncVisibility();

  return {
    group,
    update: (elapsed: number, cameraTargetX = 0, cameraTargetZ = 0) => {
      // Snap ocean center to 200m chunk grid around camera so water extends infinitely without jitter
      const snapX = Math.round(cameraTargetX / 200) * 200;
      const snapZ = Math.round(cameraTargetZ / 200) * 200;
      reflectiveWater.position.x = snapX;
      reflectiveWater.position.z = snapZ;
      fallbackMesh.position.x = snapX;
      fallbackMesh.position.z = snapZ;

      if (reducedMotion || currentTier === 'low') return;
      if (reflectiveWater.visible) {
        reflectiveWater.material.uniforms['time'].value = elapsed * 0.62;
        surfUniforms.uTime.value = elapsed;
      } else {
        uniforms.uTime.value = elapsed;
      }
    },
    setQualityTier: (tier: QualityTier, nextReducedMotion: boolean) => {
      currentTier = tier;
      reducedMotion = nextReducedMotion;
      syncVisibility();
    },
    setLowSpec: (lowSpec: boolean) => {
      currentTier = lowSpec ? 'low' : 'high';
      syncVisibility();
    },
    isLowSpec: () => currentTier === 'low' || reducedMotion,
    setAtmosphere: (opts) => {
      uniforms.uSunDir.value.copy(opts.sunDir).normalize();
      uniforms.uSunColor.value.setHex(opts.sunColor);
      uniforms.uDeepColor.value.setHex(opts.deepColor);
      uniforms.uShallowColor.value.setHex(opts.shallowColor);
      uniforms.uSkyHorizonColor.value.setHex(opts.horizonColor);
      uniforms.uFogColor.value.setHex(opts.fogColor);
      uniforms.uFogDensity.value = opts.fogDensity;
      lowSpecMat.color.setHex(opts.deepColor);
      surfUniforms.uFoamColor.value
        .setHex(opts.sunColor)
        .lerp(new THREE.Color(0xf8fcff), 0.72);

      const wUniforms = reflectiveWater.material.uniforms;
      if (wUniforms['sunDirection']) {
        (wUniforms['sunDirection'].value as THREE.Vector3).copy(opts.sunDir).normalize();
      }
      if (wUniforms['sunColor']) {
        (wUniforms['sunColor'].value as THREE.Color).setHex(opts.sunColor);
      }
      if (wUniforms['waterColor']) {
        (wUniforms['waterColor'].value as THREE.Color).setHex(opts.deepColor);
      }
    },
    dispose: () => {
      waterGeo.dispose();
      reflectiveWater.material.dispose();
      northFoamGeo.dispose();
      pierFoamGeo.dispose();
      foamMat.dispose();
      fallbackGeo.dispose();
      shaderMat.dispose();
      lowSpecMat.dispose();
    },
  };
}
