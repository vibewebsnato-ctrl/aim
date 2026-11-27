import * as THREE from 'three';

export interface SkySystem {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  skyMesh: THREE.Mesh;
  starsPoints: THREE.Points;
  update: (
    timeHours: number,
    elapsedSec: number,
    playerX: number,
    playerZ: number,
    scene: THREE.Scene,
    viewDistance: 'medium' | 'high' | 'ultra',
    shadowsEnabled: boolean,
    stormIntensity?: number
  ) => {
    ambientTempC: number;
    isNight: boolean;
    sunIntensity: number;
  };
}

const SKY_VERT = `
  varying vec3 vWorldDirection;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = `
  varying vec3 vWorldDirection;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uTime;
  uniform float uSunGlow;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDirection);
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.52));

    // Sun disc + atmospheric Mie scattering halo
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunDot, 12.0) * 0.35 * uSunGlow;
    col += uSunColor * pow(sunDot, 320.0) * 1.4 * uSunGlow;

    // Wispy high-altitude desert clouds
    if (dir.y > 0.03) {
      vec2 uv = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * 0.008, uTime * 0.003);
      float c = fbm(uv);
      float cloudMask = smoothstep(0.52, 0.82, c) * smoothstep(0.03, 0.25, dir.y);
      vec3 cloudCol = mix(uHorizonColor * 1.08, vec3(1.0, 0.96, 0.9), 0.45 * uSunGlow);
      col = mix(col, cloudCol, cloudMask * 0.42);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSkySystem(scene: THREE.Scene, isSoftwareGl: boolean): SkySystem {
  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(isSoftwareGl ? 512 : 2048, isSoftwareGl ? 512 : 2048);
  const d = 75;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 260;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0x8ec5fc, 0xc28e5c, 0.75);
  scene.add(hemiLight);

  const skyUniforms = {
    uZenithColor: { value: new THREE.Color('#2563eb') },
    uHorizonColor: { value: new THREE.Color('#e8c391') },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
    uSunColor: { value: new THREE.Color('#fff4d4') },
    uTime: { value: 0 },
    uSunGlow: { value: 1.0 },
  };

  const skyGeo = new THREE.SphereGeometry(1580, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  // Night starfield dome
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.12 + Math.random() * 0.88);
    const r = 1480;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xf8fafc,
    size: 2.4,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const starsPoints = new THREE.Points(starGeo, starMat);
  starsPoints.frustumCulled = false;
  scene.add(starsPoints);

  const fogColor = new THREE.Color('#e2b887');
  scene.fog = new THREE.FogExp2(fogColor.getHex(), 0.0022);
  scene.background = fogColor;

  const dayZenith = new THREE.Color('#2b6cb0');
  const dayHorizon = new THREE.Color('#e5c194');
  const sunsetZenith = new THREE.Color('#312e81');
  const sunsetHorizon = new THREE.Color('#ea580c');
  const nightZenith = new THREE.Color('#070b19');
  const nightHorizon = new THREE.Color('#131b2e');

  const daySunCol = new THREE.Color('#fff5dd');
  const sunsetSunCol = new THREE.Color('#fb923c');
  const moonCol = new THREE.Color('#93c5fd');

  const stormDayColor = new THREE.Color('#c78d52');
  const stormNightColor = new THREE.Color('#271c12');
  const tmpZenith = new THREE.Color();
  const tmpHorizon = new THREE.Color();

  return {
    sunLight,
    hemiLight,
    skyMesh,
    starsPoints,
    update(timeHours, elapsedSec, playerX, playerZ, targetScene, viewDistance, shadowsEnabled, stormIntensity = 0) {
      skyMesh.position.set(playerX, 0, playerZ);
      starsPoints.position.set(playerX, 0, playerZ);
      skyUniforms.uTime.value = elapsedSec;

      // Sun angle: 6:00 sunrise (0), 12:00 zenith (PI/2), 18:00 sunset (PI)
      const dayAngle = ((timeHours - 6) / 24) * Math.PI * 2;
      const sunY = Math.sin(dayAngle);
      const sunX = Math.cos(dayAngle) * 0.85;
      const sunZ = 0.42;

      const isNight = sunY < -0.04;
      const sunElevation = Math.max(-1, Math.min(1, sunY));

      if (sunElevation >= 0.25) {
        const t = Math.min(1, (sunElevation - 0.25) / 0.55);
        tmpZenith.lerpColors(sunsetZenith, dayZenith, t);
        tmpHorizon.lerpColors(sunsetHorizon, dayHorizon, t);
        skyUniforms.uSunColor.value.lerpColors(sunsetSunCol, daySunCol, t);
        skyUniforms.uSunGlow.value = 1.0 - stormIntensity * 0.65;
        starMat.opacity = 0;
      } else if (sunElevation >= -0.1) {
        const t = (sunElevation + 0.1) / 0.35;
        tmpZenith.lerpColors(nightZenith, sunsetZenith, t);
        tmpHorizon.lerpColors(nightHorizon, sunsetHorizon, t);
        skyUniforms.uSunColor.value.copy(sunsetSunCol);
        skyUniforms.uSunGlow.value = Math.max(0.15, t) * (1 - stormIntensity * 0.6);
        starMat.opacity = Math.max(0, (1 - t) * 0.85 * (1 - stormIntensity));
      } else {
        tmpZenith.copy(nightZenith);
        tmpHorizon.copy(nightHorizon);
        skyUniforms.uSunColor.value.copy(moonCol);
        skyUniforms.uSunGlow.value = 0.2 * (1 - stormIntensity * 0.7);
        starMat.opacity = 0.9 * (1 - stormIntensity);
      }

      // Blend sky and fog into swirling ochre sandstorm haze
      if (stormIntensity > 0.01) {
        const stormTint = isNight ? stormNightColor : stormDayColor;
        tmpHorizon.lerp(stormTint, stormIntensity * 0.82);
        tmpZenith.lerp(stormTint, stormIntensity * 0.72);
      }

      skyUniforms.uZenithColor.value.copy(tmpZenith);
      skyUniforms.uHorizonColor.value.copy(tmpHorizon);
      skyUniforms.uSunDir.value.set(sunX, isNight ? -sunY * 0.7 : sunY, sunZ).normalize();

      // Match fog color closely to horizon
      if (targetScene.fog instanceof THREE.FogExp2) {
        targetScene.fog.color.copy(tmpHorizon);
        const baseDensity = viewDistance === 'ultra' ? 0.0012 : viewDistance === 'high' ? 0.0018 : 0.0028;
        const stormMult = 1 + stormIntensity * 4.4;
        targetScene.fog.density = (isNight ? baseDensity * 1.3 : baseDensity) * stormMult;
      }

      // Update directional light (tracks player for crisp shadows)
      const lightDir = skyUniforms.uSunDir.value;
      sunLight.position.set(
        playerX + lightDir.x * 110,
        Math.max(12, lightDir.y * 110),
        playerZ + lightDir.z * 110
      );
      sunLight.target.position.set(playerX, 0, playerZ);
      sunLight.target.updateMatrixWorld();

      sunLight.castShadow = shadowsEnabled && !isSoftwareGl;

      if (isNight) {
        sunLight.color.copy(moonCol);
        sunLight.intensity = 0.48 * (1 - stormIntensity * 0.35);
        hemiLight.color.setHex(0x334155);
        hemiLight.groundColor.setHex(0x1c1917);
        hemiLight.intensity = 0.42;
      } else {
        const sunNorm = Math.max(0, Math.min(1, sunElevation));
        sunLight.color.lerpColors(sunsetSunCol, daySunCol, Math.min(1, sunNorm * 2.2));
        sunLight.intensity = (0.85 + sunNorm * 1.55) * (1 - stormIntensity * 0.42);
        hemiLight.color.lerpColors(sunsetHorizon, new THREE.Color(0x93c5fd), Math.min(1, sunNorm * 1.8));
        hemiLight.groundColor.setHex(0xb88655);
        hemiLight.intensity = 0.55 + sunNorm * 0.35;
      }

      // Ambient desert temperature curve: scorching 47°C peak at 14:00, cool 11°C at 03:00
      const heatWave = Math.sin(((timeHours - 8) / 24) * Math.PI * 2);
      const ambientTempC = Math.round(29 + heatWave * 18);

      return {
        ambientTempC,
        isNight,
        sunIntensity: sunLight.intensity,
      };
    },
  };
}
