// Seasons, and the sky that is seen from the bay.
import * as THREE from 'three';
import { season } from './mat';
import { sunPath } from './water';
import type { Season } from '../types';

type RGB = [number, number, number];
export interface Look {
  a: RGB; b: RGB; c: RGB; pine: RGB; crop: RGB; cropSize: number; grass: RGB; blade: RGB; snow: number; bare: number;
  sun: number; sunPow: number; haze: number; hemiSky: number; hemiGround: number; skyLow: number; skyTop: number; far: RGB;
}
const LOOKS: Record<Season, Look> = {
  spring: { a: [0.2, 0.38, 0.09], b: [0.16, 0.33, 0.09], c: [0.33, 0.48, 0.12], pine: [0.11, 0.21, 0.11], crop: [0.42, 0.66, 0.12], cropSize: 0.45, grass: [1.02, 1.14, 0.88], blade: [1.05, 1.2, 0.85], snow: 0, bare: 0, sun: 0xffc98e, sunPow: 4.9, haze: 0xd4c6ac, hemiSky: 0x9fbbe8, hemiGround: 0x77603a, skyLow: 0xf0cf9e, skyTop: 0x4a74b4, far: [0.11, 0.15, 0.05] },
  summer: { a: [0.11, 0.23, 0.065], b: [0.16, 0.28, 0.07], c: [0.24, 0.36, 0.085], pine: [0.12, 0.2, 0.11], crop: [0.4, 0.52, 0.08], cropSize: 1, grass: [1, 1, 1], blade: [1, 1, 1], snow: 0, bare: 0, sun: 0xffbc6a, sunPow: 5.3, haze: 0xd9c2a0, hemiSky: 0x9db4e4, hemiGround: 0x7a5a34, skyLow: 0xf3c48a, skyTop: 0x41649f, far: [0.045, 0.075, 0.03] },
  autumn: { a: [0.95, 0.16, 0.02], b: [0.92, 0.44, 0.035], c: [1.0, 0.68, 0.05], pine: [0.12, 0.18, 0.09], crop: [0.95, 0.62, 0.13], cropSize: 1, grass: [1.14, 0.95, 0.66], blade: [1.38, 1.0, 0.62], snow: 0, bare: 0, sun: 0xffae58, sunPow: 5.2, haze: 0xd6b38c, hemiSky: 0x9aaedd, hemiGround: 0x84542a, skyLow: 0xf2b474, skyTop: 0x45609a, far: [0.19, 0.1, 0.03] },
  winter: { a: [0.3, 0.2, 0.12], b: [0.3, 0.2, 0.12], c: [0.3, 0.2, 0.12], pine: [0.09, 0.15, 0.11], crop: [0.55, 0.4, 0.16], cropSize: 0.34, grass: [1.1, 0.95, 0.85], blade: [2.4, 1.85, 1.35], snow: 1, bare: 1, sun: 0xffd3a6, sunPow: 3.3, haze: 0xbdc1ce, hemiSky: 0x94b4f4, hemiGround: 0x7c88ac, skyLow: 0xe9c5a8, skyTop: 0x54709c, far: [0.3, 0.33, 0.4] },
};
const ORDER: Season[] = ['spring', 'summer', 'autumn', 'winter'];

const A = new THREE.Color(), B = new THREE.Color();
const mix = (x: number, y: number, k: number) => x + (y - x) * k;
const mixRGB = (out: THREE.Color, x: RGB, y: RGB, k: number) => out.setRGB(mix(x[0], y[0], k), mix(x[1], y[1], k), mix(x[2], y[2], k));
const mixHex = (out: THREE.Color, x: number, y: number, k: number) => out.copy(A.set(x)).lerp(B.set(y), k);

export interface Outputs {
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; fog: THREE.Fog; background: THREE.Color;
  sky: THREE.ShaderMaterial; far: THREE.Color; blades: THREE.Color; winterness: number; bare: number;
}

/** each season holds, then turns into the next over its last third; changes are smoothed over time */
export class Year {
  private at = -1;
  private goal = 1;
  set(s: Season, t: number) {
    const k = THREE.MathUtils.smoothstep(t, 0.7, 1);
    this.goal = ORDER.indexOf(s) + k;
    if (this.at < 0) this.at = this.goal;
  }
  update(dt: number, out: Outputs) {
    let d = this.goal - this.at;
    if (d > 2) d -= 4;
    if (d < -2) d += 4;
    this.at = (this.at + d * Math.min(1, dt * 0.8) + 4) % 4;
    if (Math.abs(d) < 0.002) this.at = this.goal % 4;
    const i = Math.floor(this.at) % 4, k = this.at - Math.floor(this.at);
    const x = LOOKS[ORDER[i]], y = LOOKS[ORDER[(i + 1) % 4]];
    mixRGB(season.uLeafA.value, x.a, y.a, k); mixRGB(season.uLeafB.value, x.b, y.b, k); mixRGB(season.uLeafC.value, x.c, y.c, k);
    mixRGB(season.uPine.value, x.pine, y.pine, k); mixRGB(season.uCrop.value, x.crop, y.crop, k); mixRGB(season.uGrass.value, x.grass, y.grass, k);
    season.uCropSize.value = mix(x.cropSize, y.cropSize, k);
    season.uSnow.value = mix(x.snow, y.snow, k);
    const bare = mix(x.bare, y.bare, k);
    season.uBare.value = bare > 0.5 ? 1 : 0;
    mixRGB(out.blades, x.blade, y.blade, k);
    mixRGB(out.far, x.far, y.far, k);
    mixHex(out.sun.color, x.sun, y.sun, k);
    out.sun.intensity = mix(x.sunPow, y.sunPow, k);
    mixHex(out.fog.color, x.haze, y.haze, k);
    out.background.copy(out.fog.color);
    mixHex(out.hemi.color, x.hemiSky, y.hemiSky, k);
    mixHex(out.hemi.groundColor, x.hemiGround, y.hemiGround, k);
    mixHex(out.sky.uniforms.low.value as THREE.Color, x.skyLow, y.skyLow, k);
    mixHex(out.sky.uniforms.top.value as THREE.Color, x.skyTop, y.skyTop, k);
    (out.sky.uniforms.haze.value as THREE.Color).copy(out.fog.color);
    sunPath.uPathK.value = mix(1, 0.55, season.uSnow.value);
    out.winterness = season.uSnow.value;
    out.bare = season.uBare.value;
  }
}

/** direction of the evening sun as painted in the sky and laid on the water */
export const EVENING = new THREE.Vector3(-0.74, 0.15, -0.66).normalize();

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { sun: { value: EVENING }, low: { value: new THREE.Color(0xf3c48a) }, top: { value: new THREE.Color(0x41649f) }, haze: { value: new THREE.Color(0xd9c2a0) } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 sun, low, top, haze; varying vec3 d;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){ vec3 v = normalize(d);
        float y = max(v.y, 0.0);
        vec3 c = mix(low, mix(low, top, 0.55), smoothstep(0.02, 0.16, y));
        c = mix(c, top, smoothstep(0.12, 0.5, y));
        float s = max(dot(v, sun), 0.0);
        c += vec3(0.5, 0.26, 0.08) * pow(s, 6.0);
        // long evening clouds, lit from below
        vec2 q = vec2(atan(v.x, -v.z) * 3.2, v.y * 22.0);
        float cl = n(q) * 0.55 + n(q * 2.3 + 7.0) * 0.3 + n(q * 5.1) * 0.15;
        float band = smoothstep(0.52, 0.78, cl) * smoothstep(0.035, 0.1, y) * (1.0 - smoothstep(0.3, 0.55, y));
        vec3 lit = mix(mix(top, vec3(1.0), 0.35), vec3(1.15, 0.66, 0.4), 0.35 + 0.65 * pow(s, 2.0));
        c = mix(c, lit, band * 0.85);
        c += vec3(1.0, 0.8, 0.5) * (smoothstep(0.99978, 0.99988, dot(v, sun)) * 1.4 + pow(s, 600.0) * 0.45);
        c = mix(haze, c, smoothstep(-0.01, 0.07, v.y));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 40, 24), mat);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return { mesh, mat };
}
