// The two shared materials of the built world: every painted surface in one texture array,
// every leaf, needle, bark and twig in one atlas. Season uniforms repaint both without new textures.
import * as THREE from 'three';
import { wind } from './foliage';

export const season = {
  uSnow: { value: 0 }, uBare: { value: 0 }, uNight: { value: 0 },
  uLeafA: { value: new THREE.Color() }, uLeafB: { value: new THREE.Color() }, uLeafC: { value: new THREE.Color() },
  uPine: { value: new THREE.Color() }, uCrop: { value: new THREE.Color() }, uCropSize: { value: 1 },
  uGrass: { value: new THREE.Color(1, 1, 1) },
};

const LAYERS = ['shingles', 'clapboard', 'logs', 'planks', 'brick', 'stone', 'bark'] as const;
/** material name -> texture layer, roughness, metalness, glow */
export const SURF: Record<string, [number, number, number, number]> = {
  shingle: [0, 1, 0, 0], clapboard: [1, 1, 0, 0], logs: [2, 1, 0, 0], planks: [3, 1, 0, 0], brick: [4, 1, 0, 0], stone: [5, 1, 0, 0],
  bark: [6, 1, 0, 0], barkFar: [6, 1, 0, 0], paint: [7, 0.75, 0, 0], glass: [7, 0.08, 0.45, 0], iron: [7, 0.5, 0.45, 0], cloth: [7, 0.92, 0, 0], folk: [7, 0.92, 0, -1], ember: [7, 1, 0, 1],
};

function resample(src: Uint8Array, from: number, to: number): Uint8Array {
  if (from === to) return src;
  const out = new Uint8Array(to * to * 4), k = from / to;
  for (let y = 0; y < to; y++) for (let x = 0; x < to; x++) {
    const x0 = Math.floor(x * k), y0 = Math.floor(y * k), x1 = Math.min(from - 1, x0 + (k > 1 ? 1 : 0)), y1 = Math.min(from - 1, y0 + (k > 1 ? 1 : 0));
    for (let c = 0; c < 4; c++) out[(y * to + x) * 4 + c] = (src[(y0 * from + x0) * 4 + c] + src[(y0 * from + x1) * 4 + c] + src[(y1 * from + x0) * 4 + c] + src[(y1 * from + x1) * 4 + c]) / 4;
  }
  return out;
}
/** a smaller copy of a painted texture, freeing the full one */
export function shrink(t: THREE.DataTexture, size: number) {
  const img = t.image as { data: Uint8Array; width: number; height: number };
  t.image = { data: resample(img.data, img.width, size), width: size, height: size } as typeof t.image;
  t.needsUpdate = true;
}

type Painted = Record<(typeof LAYERS)[number], { map: THREE.DataTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture }>;

export function surfaceArrays(tex: Painted, aniso: number) {
  const n = LAYERS.length + 1;
  const make = (size: number, srgb: boolean, fill: (layer: number, out: Uint8Array) => void) => {
    const data = new Uint8Array(size * size * 4 * n);
    for (let i = 0; i < n; i++) fill(i, data.subarray(i * size * size * 4, (i + 1) * size * size * 4));
    const t = new THREE.DataArrayTexture(data, size, size, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const px = (t: THREE.DataTexture) => (t.image as { data: Uint8Array; width: number });
  const alb = make(512, true, (i, out) => {
    if (i === LAYERS.length) return void out.fill(255);
    const d = px(tex[LAYERS[i]].map); out.set(resample(d.data, d.width, 512));
  });
  // normal in rgb, roughness in alpha, at half size
  const nrm = make(256, false, (i, out) => {
    if (i === LAYERS.length) { for (let k = 0; k < out.length; k += 4) out.set([128, 128, 255, 255], k); return; }
    const a = px(tex[LAYERS[i]].normalMap), r = px(tex[LAYERS[i]].roughnessMap);
    out.set(resample(a.data, a.width, 256));
    const rr = resample(r.data, r.width, 256);
    for (let k = 0; k < out.length; k += 4) out[k + 3] = rr[k + 1];
  });
  for (const l of LAYERS) { tex[l].map.dispose(); tex[l].normalMap.dispose(); tex[l].roughnessMap.dispose(); }
  return { alb, nrm };
}

export function surfaceMaterial(arrays: ReturnType<typeof surfaceArrays>, noise: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 0.6, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tAlb: { value: arrays.alb }, tNrm: { value: arrays.nrm }, tSnowN: { value: noise }, uSnow: season.uSnow });
    s.vertexShader = 'attribute vec4 surf; varying vec4 vSurf; varying vec2 vAt; varying vec3 vAtW;\n' + s.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vSurf = surf; vAt = uv;\n vAtW = (modelMatrix * vec4(position, 1.0)).xyz;')
      ;
    s.defines = { ...s.defines, USE_UV: '' };
    s.fragmentShader = 'precision highp sampler2DArray; uniform sampler2DArray tAlb, tNrm; uniform sampler2D tSnowN; uniform float uSnow; varying vec4 vSurf; varying vec2 vAt; varying vec3 vAtW;\n' + s.fragmentShader
      // a full tree shadow on shingles reads as soot, so roofs (layer 0) take a third of it
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll('directionalLightShadow.shadowIntensity', '(directionalLightShadow.shadowIntensity * (vSurf.x < 0.5 ? 0.35 : 1.0))'))
      .replace('#include <map_fragment>', `
        float layer = floor(vSurf.x + 0.5);
        diffuseColor.rgb *= texture(tAlb, vec3(vAt, layer)).rgb;
        vec4 nr = texture(tNrm, vec3(vAt, layer));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.y * nr.a;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.z;')
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vAt), st1 = dFdy(vAt);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
          float det = max(dot(T, T), dot(B, B));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          vec3 tn = nr.xyz * 2.0 - 1.0;
          normal = normalize(T * (tn.x * sc) + B * (tn.y * sc) + normal * tn.z);
        }
        if (uSnow > 0.001) {
          float up = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
          float n = texture2D(tSnowN, vAtW.xz / 2.3 + vAtW.y * 0.17).b;
          float snow = smoothstep(0.42, 0.66, up * 0.9 + (n - 0.5) * 0.55) * uSnow * step(abs(vSurf.w), 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.78, 0.86), snow);
          roughnessFactor = mix(roughnessFactor, 0.8, snow);
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += max(vSurf.w, 0.0) * diffuseColor.rgb * 3.5;');
  };
  m.customProgramCacheKey = () => 'casco-surface';
  m.userData.arrays = [arrays.alb, arrays.nrm];
  return m;
}

/** kind: 0 broad leaf, 1 needle, 2 bark, 3 garden crop. hue: which of the three autumn colours */
export function foliageMaterial(atlas: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.3 });
  m.alphaToCoverage = true;
  const vertex = (s: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, { uBare: season.uBare, uWind: wind, uCropSize: season.uCropSize });
    s.vertexShader = 'attribute vec3 fx; uniform float uBare, uWind, uCropSize;\n' + s.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        if (fx.x < 0.5 && uBare > 0.5) vMapUv += vec2(0.5, 0.5);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (fx.x > 2.5) transformed *= uCropSize;
        float ph = position.y * 0.4;
        #ifdef USE_INSTANCING
          ph += instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.7;
        #endif
        float gust = sin(uWind * 1.3 + ph) * 0.7 + sin(uWind * 2.9 + ph * 2.3) * 0.3;
        transformed.x += gust * fx.z * 0.07; transformed.z += gust * fx.z * 0.035;`);
  };
  m.onBeforeCompile = (s) => {
    vertex(s);
    Object.assign(s.uniforms, { uSnow: season.uSnow, uLeafA: season.uLeafA, uLeafB: season.uLeafB, uLeafC: season.uLeafC, uPine: season.uPine, uCrop: season.uCrop });
    s.vertexShader = 'uniform vec3 uLeafA, uLeafB, uLeafC, uPine, uCrop; varying float vKind;\n' + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      vKind = fx.x;
      if (fx.x < 0.5) vColor.rgb *= uBare > 0.5 ? vec3(0.22, 0.16, 0.12) : (fx.y < 0.5 ? uLeafA : fx.y < 1.5 ? uLeafB : uLeafC);
      else if (fx.x < 1.5) vColor.rgb *= uPine;
      else if (fx.x > 2.5) vColor.rgb *= uCrop;`);
    s.fragmentShader = 'uniform float uSnow; varying float vKind;\n' + s.fragmentShader
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.2; material.specularF90 = 0.08;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);
        if (uSnow > 0.001 && vKind > 0.5) {
          float up = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
          float frost = vKind < 1.5 ? 0.22 + 0.62 * smoothstep(0.5, 0.95, up) : 0.85 * smoothstep(0.66, 0.95, up);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.68, 0.74, 0.86), frost * uSnow);
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (vKind < 1.5 || vKind > 2.5) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.1, 0.15, 0.11);`);
  };
  m.customProgramCacheKey = () => 'casco-foliage';
  const depth = new THREE.MeshDepthMaterial({ map: atlas, alphaTest: 0.45, side: THREE.DoubleSide });
  depth.onBeforeCompile = vertex;
  depth.customProgramCacheKey = () => 'casco-foliage-depth';
  return { material: m, depth };
}
