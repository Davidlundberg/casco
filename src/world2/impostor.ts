// Far trees: each is a picture of the near tree on two crossed cards, baked once on the device.
// Needles keep their own colour in the picture; broad leaves are baked grey and take the season's.
import * as THREE from 'three';
import { season } from './mat';

export interface Impostor { geo: THREE.BufferGeometry; mat: THREE.Material }

export function makeImpostor(renderer: THREE.WebGLRenderer, near: THREE.BufferGeometry, atlas: THREE.Texture, pine: boolean): Impostor {
  near.computeBoundingBox();
  const box = near.boundingBox!;
  const half = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) * 0.96, top = box.max.y;

  // the picture: albedo only, so that the scene's own light falls on it
  const g = near.clone();
  const col = g.attributes.color as THREE.BufferAttribute, fx = g.attributes.fx as THREE.BufferAttribute;
  const c = col.clone();
  for (let i = 0; i < c.count; i++) {
    const kind = fx.getX(i);
    const tint: [number, number, number] = kind > 0.5 && kind < 1.5 ? [0.12, 0.2, 0.11] : kind < 0.5 ? [0.8, 0.8, 0.8] : [0.55, 0.55, 0.52];
    c.setXYZ(i, Math.min(1, col.getX(i) * tint[0]), Math.min(1, col.getY(i) * tint[1]), Math.min(1, col.getZ(i) * tint[2]));
  }
  g.setAttribute('color', c);
  const bake = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.3, side: THREE.DoubleSide, vertexColors: true });
  const scene = new THREE.Scene();
  // drawn several times a little apart: far off, thin sprays would otherwise vanish and leave a pole
  const spread: [number, number, number][] = pine ? [[0, 0, 0], [0.07, -0.05, -0.1], [-0.07, -0.08, -0.2], [0.04, -0.16, -0.3], [-0.04, -0.24, -0.4]] : [[0, 0, 0]];
  for (const [dx, dy, dz] of spread) {
    const m = new THREE.Mesh(g, bake);
    m.position.set(dx * half, dy, dz);
    scene.add(m);
  }
  const cam = new THREE.OrthographicCamera(-half, half, top, -0.05, 0.1, 50);
  cam.position.set(0, 0, 20);
  const target = new THREE.WebGLRenderTarget(128, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.setClearColor(pine ? 0x16240f : 0x808080, 0);
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(null);
  renderer.setClearColor(clear, alpha);
  bake.dispose(); g.dispose();

  const pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [], idx: number[] = [];
  for (const [ax, az] of [[1, 0], [0, 1]]) {
    const base = pos.length / 3;
    for (const [s, t] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      pos.push(s * half * ax, t * (top + 0.05) - 0.05, s * half * az);
      nor.push(s * ax * 0.5 - az * 0.2, 0.8, s * az * 0.5 + ax * 0.55);
      uv.push((s + 1) / 2, t);
      const k = 0.7 + t * 0.6;
      shade.push(k, k, k);
    }
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();

  const mat = new THREE.MeshLambertMaterial({ map: target.texture, alphaTest: pine ? 0.24 : 0.42, side: THREE.DoubleSide, vertexColors: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSnow: season.uSnow, uLeaf: season.uLeafA, uBare: season.uBare });
    s.fragmentShader = 'uniform float uSnow, uBare; uniform vec3 uLeaf;\n' + s.fragmentShader
      // both faces are lit the same: a card turned away must not go black
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${pine ? `
        float frost = smoothstep(0.035, 0.11, sampledDiffuseColor.g) * (0.35 + 0.65 * vMapUv.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.8), frost * uSnow * 0.55);` : `
        diffuseColor.rgb *= uBare > 0.5 ? vec3(0.2, 0.15, 0.12) : uLeaf * 1.5;
        if (uBare > 0.5 && fract(sin(dot(floor(vMapUv * vec2(90.0, 180.0)), vec2(12.9, 78.2))) * 43758.5) > 0.35) discard;`}`)
      // a little light through the needles
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.14, 0.17, 0.12);');
  };
  mat.customProgramCacheKey = () => 'casco-impostor-' + (pine ? 'pine' : 'broad');
  return { geo, mat };
}
