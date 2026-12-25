// Golden late afternoon: a low warm sun with a tight soft shadow, cool sky fill, a painted sky for
// reflections, warm haze, and a filmic tone curve with a small grade built into the materials.
import * as THREE from 'three';

export const HAZE = 0xd9c2a0;
export const SUN_DIR = new THREE.Vector3(-0.8, 0.5, 0.3).normalize();

/** must run before any material compiles */
export function installGrade() {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `vec3 CustomToneMapping( vec3 color ) {
      vec3 c = color * toneMappingExposure;
      // filmic shoulder that keeps hue better than a per channel curve
      float peak = max(c.r, max(c.g, c.b));
      vec3 perChannel = (c * (2.35 * c + 0.03)) / (c * (2.3 * c + 0.62) + 0.13);
      float mp = (peak * (2.35 * peak + 0.03)) / (peak * (2.3 * peak + 0.62) + 0.13);
      vec3 keepHue = c * (mp / max(peak, 1e-4));
      vec3 o = mix(keepHue, perChannel, 0.65);
      float l = dot(o, vec3(0.2126, 0.7152, 0.0722));
      // cool shadows, warm lights, a touch more colour
      o *= mix(vec3(0.95, 0.97, 1.08), vec3(1.09, 1.0, 0.86), smoothstep(0.02, 0.45, l));
      o = mix(vec3(dot(o, vec3(0.2126, 0.7152, 0.0722))), o, 1.06);
      return clamp(o, 0.0, 1.0);
    }`,
  );
}

function skyScene() {
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { sun: { value: SUN_DIR } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 sun; varying vec3 d;
      void main(){ vec3 v = normalize(d);
        vec3 c = mix(vec3(0.95, 0.72, 0.48), vec3(0.42, 0.56, 0.82), smoothstep(0.0, 0.35, v.y));
        c = mix(c, vec3(0.2, 0.32, 0.62), smoothstep(0.35, 1.0, v.y));
        c = mix(c, vec3(0.2, 0.17, 0.1), smoothstep(0.0, -0.12, v.y));
        float s = max(dot(v, sun), 0.0);
        c += vec3(1.0, 0.72, 0.4) * (pow(s, 8.0) * 0.7 + pow(s, 300.0) * 6.0);
        // a bright cloud bank ahead for the water to mirror
        c += vec3(0.7, 0.55, 0.4) * smoothstep(0.25, 0.0, abs(v.y - 0.5)) * smoothstep(0.2, 1.0, -v.z);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), mat));
  return scene;
}

export function makeRenderer(canvas: HTMLCanvasElement, preserve: boolean) {
  installGrade();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: preserve });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  return renderer;
}

/** lights, sky reflections and haze; `area` is the ground the shadow map has to cover */
export function lightScene(renderer: THREE.WebGLRenderer, scene: THREE.Scene, area: THREE.Box3, camDist: number) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(skyScene(), 0.02).texture;
  scene.environmentIntensity = 0.62;
  pmrem.dispose();
  scene.background = new THREE.Color(HAZE);
  scene.fog = new THREE.Fog(HAZE, camDist + 3, camDist + 68);

  const sun = new THREE.DirectionalLight(0xffbc6a, 5.3);
  const centre = area.getCenter(new THREE.Vector3());
  sun.position.copy(centre).addScaledVector(SUN_DIR, 60);
  sun.target.position.copy(centre);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3.2;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  // fit the shadow box to the area as seen from the sun
  const look = new THREE.Matrix4().lookAt(sun.position, centre, new THREE.Vector3(0, 1, 0)).setPosition(sun.position).invert();
  const fit = new THREE.Box3();
  for (let i = 0; i < 8; i++) {
    fit.expandByPoint(new THREE.Vector3(i & 1 ? area.max.x : area.min.x, i & 2 ? area.max.y : area.min.y, i & 4 ? area.max.z : area.min.z).applyMatrix4(look));
  }
  const cam = sun.shadow.camera;
  cam.left = fit.min.x; cam.right = fit.max.x; cam.bottom = fit.min.y; cam.top = fit.max.y;
  cam.near = Math.max(1, -fit.max.z - 2); cam.far = -fit.min.z + 2;
  cam.updateProjectionMatrix();
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0x9db4e4, 0x7a5a34, 0.85));
  return sun;
}
