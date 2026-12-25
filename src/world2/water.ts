// Sea and stream: one sheet at a fixed level. Depth comes from the ground height, the rest from the
// standard lighting (sky reflection with fresnel, sun glint) plus two moving ripple maps and shore foam.
import * as THREE from 'three';
import type { Textures } from './textures';
import { clamp } from './noise';
import { WATER_Y, type Field, type Ground } from './terrain';

export const waterTime = { value: 0 };
/** where the low sun lays its road on the sea: a point, the direction towards the sun, width and strength */
export const sunPath = { uPathO: { value: new THREE.Vector2(0, 20) }, uPathD: { value: new THREE.Vector2(-0.8, 0.6) }, uPathK: { value: 1 }, uCalm: { value: 0 }, uIce: { value: 0 } };

export function waterMesh(cfg: Ground, field: Field, tex: Textures, churn: [number, number, number][], extent?: { x0: number; x1: number; z0: number; z1: number }): THREE.Mesh {
  const { x0, x1, z0, z1 } = cfg.bounds;
  const W = Math.min(384, Math.round((x1 - x0) * 3.2)), H = Math.min(512, Math.round((z1 - z0) * 3.2));
  const data = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const h = field.height(x0 + ((i + 0.5) / W) * (x1 - x0), z0 + ((j + 0.5) / H) * (z1 - z0));
    data[(j * W + i) * 4] = clamp((WATER_Y - h) / 1.2) * 255;
    const x = x0 + ((i + 0.5) / W) * (x1 - x0), z = z0 + ((j + 0.5) / H) * (z1 - z0);
    let f = 0;
    for (const [cx, cz, rad] of churn) f = Math.max(f, 1 - Math.hypot(x - cx, (z - cz) * 0.7) / rad);
    data[(j * W + i) * 4 + 1] = clamp(f * 1.4) * 255;
  }
  const depth = new THREE.DataTexture(data, W, H);
  depth.magFilter = depth.minFilter = THREE.LinearFilter;
  depth.needsUpdate = true;

  // past the painted depth the edge texel repeats, so open sea runs on to the horizon
  const e = extent ?? cfg.bounds;
  const g = new THREE.PlaneGeometry(e.x1 - e.x0, e.z1 - e.z0).rotateX(-Math.PI / 2).translate((e.x0 + e.x1) / 2, WATER_Y, (e.z0 + e.z1) / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0, transparent: true, envMapIntensity: 1.1 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tDepth: { value: depth }, tWave: { value: tex.waterNormal }, tNoise: { value: tex.noise }, uTime: waterTime, ...sunPath,
      uBounds: { value: new THREE.Vector4(x0, z0, x1 - x0, z1 - z0) },
    });
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position;');
    s.fragmentShader = 'uniform sampler2D tDepth, tWave, tNoise; uniform float uTime, uPathK, uCalm; uniform vec4 uBounds; uniform vec2 uPathO, uPathD; varying vec3 vW;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 p = vW.xz;
        vec2 dt = texture2D(tDepth, (p - uBounds.xy) / uBounds.zw).rg;
        float d = dt.r;
        if (d <= 0.001) discard;
        vec3 shallow = vec3(0.13, 0.13, 0.065), mid = vec3(0.022, 0.085, 0.085), deep = vec3(0.006, 0.03, 0.05);
        vec3 col = mix(shallow, mid, smoothstep(0.02, 0.35, d));
        col = mix(col, deep, smoothstep(0.35, 0.95, d));
        float n = texture2D(tNoise, p / 3.1 + vec2(uTime * 0.012, 0.0)).b;
        float n2 = texture2D(tNoise, p / 1.3 - vec2(0.0, uTime * 0.021)).g;
        float sea = smoothstep(-1.5, 1.5, p.y - 11.0);
        float edge = 1.0 - smoothstep(0.015, 0.11, d + (n - 0.5) * 0.09);
        float lap = sin(d * 38.0 - uTime * 1.6 + n * 7.0);
        float band = smoothstep(0.8, 1.0, lap) * (1.0 - smoothstep(0.1, 0.34, d)) * smoothstep(0.45, 0.65, n2) * sea;
        float foam = clamp(edge * smoothstep(0.3, 0.62, n2 + 0.08) * mix(0.55, 1.0, sea) + band * 0.8, 0.0, 1.0);
        foam = max(foam, smoothstep(0.55, 0.85, texture2D(tNoise, p / 0.9 + vec2(0.0, -uTime * 0.11)).g * 0.6 + dt.g * 0.65) * dt.g);
        // the open bay reads as deep evening blue, not as the colour of the haze above it
        col = mix(col, vec3(0.008, 0.06, 0.115), uCalm * smoothstep(0.3, 0.8, d));
        col = mix(col, vec3(0.72, 0.7, 0.64), foam);
        diffuseColor.rgb = col;
        diffuseColor.a = max(mix(0.4, 0.97, smoothstep(0.0, 0.34, d)), foam);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // the sun's road: a soft warm band towards the sun with a few small glints inside it
        vec2 rel = p - uPathO;
        float along = dot(rel, uPathD), across = abs(rel.x * uPathD.y - rel.y * uPathD.x);
        float wide = 2.2 + max(along, 0.0) * 0.11;
        float rip = texture2D(tNoise, vec2(p.x / 5.0, p.y / 0.9) + vec2(uTime * 0.01, uTime * 0.03)).g;
        float road = exp(-pow(across / wide + (rip - 0.5) * 0.9, 2.0)) * uPathK * smoothstep(0.15, 0.7, d);
        float g1 = texture2D(tNoise, p / 0.55 + vec2(uTime * 0.035, uTime * 0.02)).b;
        float g2 = texture2D(tNoise, p / 0.41 - vec2(uTime * 0.028, -uTime * 0.031)).b;
        totalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * road * (0.055 + rip * rip * 0.11 + smoothstep(0.66, 0.74, g1 * g2 * 1.25) * mix(0.55, 0.28, uCalm));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.17, 0.3, uCalm), 0.85, foam);')
      .replace('#include <normal_fragment_maps>', `
        vec3 a = texture2D(tWave, p / 3.4 + vec2(uTime * 0.022, uTime * 0.014)).xyz * 2.0 - 1.0;
        vec3 b = texture2D(tWave, p / 1.45 + vec2(-uTime * 0.03, uTime * 0.026)).xyz * 2.0 - 1.0;
        vec3 c = texture2D(tWave, p / 9.0 + vec2(uTime * 0.007, -uTime * 0.012)).xyz * 2.0 - 1.0;
        vec2 wn = a.xy * 0.45 + b.xy * 0.3 + c.xy * 0.5 * sea;
        normal = normalize(normal + (viewMatrix * vec4(wn.x, 0.0, wn.y, 0.0)).xyz * (1.0 - foam) * mix(1.0, clamp(34.0 / length(vViewPosition), 0.16, 0.5), uCalm));`);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}
