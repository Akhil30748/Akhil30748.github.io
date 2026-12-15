// The AI model under test: an original android bust. Its shape was sculpted from distance
// functions and saved as one half in assets/data/head.bin; this file mirrors it, adds the neck,
// side discs and studio lighting, and draws the 960 test results on the visor.
import * as THREE from "./assets/vendor/three.module.min.js";

async function loadParts() {
  const r = await fetch("assets/data/head.bin?v=6");
  if (!r.ok) throw new Error("head " + r.status);
  const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), parts = {};
  for (const e of JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))) {
    const at = e.at.map((o) => 4 + n + o), geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Int16Array(buf, at[0], e.verts * 3), 3, true));
    geo.setAttribute("normal", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(buf, at[1], e.verts * 4), 4), 3, 0, true));
    geo.setIndex(new THREE.BufferAttribute(e.wide ? new Uint32Array(buf, at[2], e.tris * 3) : new Uint16Array(buf, at[2], e.tris * 3), 1));
    parts[e.name] = { geo, scale: e.scale };
  }
  return parts;
}

// A dark studio: soft white panels above, thin strips for long reflections, orange light from behind.
function studio(renderer) {
  const room = new THREE.Scene(), gen = new THREE.PMREMGenerator(renderer);
  const panel = (w, h, x, y, z, color, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  room.background = new THREE.Color(0x020203);
  panel(7, 2.4, -2, 9, 4, 0xdfe8f5, 9);
  panel(0.7, 11, -9, 2, 3, 0xe8eef8, 13);
  panel(0.4, 9, 7.5, 3, 6, 0xffffff, 10);
  panel(6, 6, 8, -1, -6, 0xff4a12, 9);
  panel(0.8, 12, -6, 0, -8, 0xff5a1c, 16);
  panel(9, 1, 1, -8, 3, 0xff5a1c, 3.2);
  panel(3, 0.5, 3, 6, 8, 0xffffff, 5);
  const map = gen.fromScene(room, 0.012).texture;
  room.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
  gen.dispose();
  return map;
}

export async function android(renderer, { cols, rows }) {
  const parts = await loadParts(), env = studio(renderer), bust = new THREE.Group(), head = new THREE.Group();
  const lacquer = new THREE.MeshPhysicalMaterial({ color: 0x060607, metalness: 0.15, roughness: 0.17, clearcoat: 1, clearcoatRoughness: 0.03, envMap: env, envMapIntensity: 1.05 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bfc8, metalness: 1, roughness: 0.16, envMap: env, envMapIntensity: 1.1 });
  const dark = new THREE.MeshPhysicalMaterial({ color: 0x0b0b0d, metalness: 0.6, roughness: 0.3, clearcoat: 0.6, envMap: env, envMapIntensity: 0.9 });
  const hot = new THREE.MeshBasicMaterial({ color: 0xff6a2b });

  const tests = new Float32Array(cols * rows), map = new THREE.DataTexture(tests, cols, rows, THREE.RedFormat, THREE.FloatType);
  map.needsUpdate = true;
  const uniforms = { uTests: { value: map }, uFront: { value: 2 }, uTime: { value: 0 }, uOn: { value: 1 } };
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x020202, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMap: env, envMapIntensity: 0.85 });
  glass.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpot; uniform sampler2D uTests; uniform float uFront, uTime, uOn, uSide;")
      .replace("#include <emissivemap_fragment>", `
        vec3 q = vSpot * ${parts.visor.scale.toFixed(6)};
        vec2 uv = vec2(uSide * atan(q.x, q.z + 0.25) / 2.1 + 0.5, (q.y + 0.33) / 0.80);
        vec2 grid = uv * vec2(${cols}.0, ${rows}.0), cell = floor(grid), f = fract(grid) - 0.5;
        float inside = step(0.0, cell.x) * step(cell.x, ${cols - 1}.0) * step(0.0, cell.y) * step(cell.y, ${rows - 1}.0);
        float fail = texture2D(uTests, (cell + 0.5) / vec2(${cols}.0, ${rows}.0)).r, done = smoothstep(0.0, 0.05, uFront - uv.x);
        float spot = smoothstep(0.38, 0.20, length(f * vec2(1.25, 0.95)));
        float twinkle = 0.72 + 0.28 * sin(uTime * 3.0 + cell.x * 1.7 + cell.y * 2.3);
        vec3 tone = mix(vec3(0.62, 0.70, 0.82), vec3(1.0, 0.17, 0.025), fail);
        float scan = exp(-pow((uv.x - uFront) * 26.0, 2.0));
        totalEmissiveRadiance += uOn * inside * (tone * spot * (0.04 + done * twinkle * mix(0.62, 0.95, fail)) + vec3(1.0, 0.45, 0.2) * scan * 1.6);
        totalEmissiveRadiance += uOn * vec3(1.0, 0.16, 0.03) * 0.03 * done * fail * inside;`);
  };
  // Panel lines are drawn in the material, so they stay sharp at any distance. Each rule returns the
  // distance to a line on the surface; the third number says how brightly it glows.
  const lined = (scale, rules) => {
    const m = lacquer.clone();
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = uniforms.uTime;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vSpot; uniform float uTime;
        float line(float d, float w) { float f = fwidth(d) + 1e-5; return 1.0 - smoothstep(w, w + f * 1.5, abs(d)); }`)
        .replace("#include <opaque_fragment>", `#include <opaque_fragment>
          vec3 q = vSpot * ${scale.toFixed(6)}; float seam = 0.0, heat = 0.0, l;
          ${rules}
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.004), seam);
          gl_FragColor.rgb += vec3(1.0, 0.16, 0.025) * heat;`);
    };
    return m;
  };
  const skin = lined(parts.shell.scale, `
    l = step(0.60, q.y) * step(0.0, q.y); float crown = q.x - (0.30 + 0.16 * clamp((0.6 - q.z) / 1.8, 0.0, 1.0));
    seam = max(seam, l * line(crown, 0.010));
    heat += l * line(crown, 0.0028) * (0.35 + 1.4 * pow(max(0.0, sin(q.z * 2.2 - uTime * 1.3)), 10.0));
    l = step(q.y, -0.24) * step(-0.62, q.z); float jaw = (q.y + 0.60) - 0.30 * (0.42 - q.z) - 0.10 * q.x;
    seam = max(seam, l * line(jaw, 0.009));
    l = step(-0.5, q.y); float nape = q.z + 0.56 + 0.22 * (q.y - 0.3) * (q.y - 0.3);
    seam = max(seam, l * line(nape, 0.009));
    for (int i = 0; i < 3; i++) { vec2 e = vec2((q.x - 0.20 + 0.022 * float(i)) / 0.115, (q.y + 0.70 + 0.085 * float(i)) / 0.014); float slot = 1.0 - smoothstep(0.8, 1.15, length(e)); slot *= step(0.3, q.z); seam = max(seam, slot); heat += slot * (0.55 + 0.45 * sin(uTime * 2.4 - float(i) * 0.9)); }`);
  const suit = lined(parts.shoulders.scale, `
    float ring = q.y + 4.15 + 0.12 * q.x; l = step(1.5, q.x); seam = max(seam, l * line(ring, 0.02)); heat += l * line(ring, 0.006) * 0.8;
    float strap = q.x - 0.78 - 0.16 * (q.y + 2.6); l = step(q.y, -2.3) * step(0.0, q.z); seam = max(seam, l * line(strap, 0.012)); heat += l * line(strap, 0.0035) * 0.5;
    float chest = q.y + 3.9 - 0.35 * q.x; seam = max(seam, step(q.x, 1.4) * step(0.0, q.z) * line(chest, 0.012));
    float mid = q.x; seam = max(seam, step(q.y, -2.75) * step(0.0, q.z) * line(mid, 0.008));`);
  const half = (part, material, parent) => {
    for (const side of [1, -1]) {
      const m = new THREE.Mesh(part.geo, material);
      m.scale.set(part.scale * side, part.scale, part.scale);
      if (material === glass) {
        const own = glass.clone(); own.onBeforeCompile = (s) => { glass.onBeforeCompile(s); s.uniforms.uSide = { value: side }; };
        m.material = own;
      }
      parent.add(m);
    }
  };
  half(parts.shell, skin, head); half(parts.visor, glass, head); half(parts.shoulders, suit, bust);

  // Side discs.
  const dials = [];
  for (const side of [1, -1]) {
    const g = new THREE.Group(), put = (geo, mat, x = 0) => { const m = new THREE.Mesh(geo, mat); m.position.z = x; g.add(m); return m; };
    put(new THREE.TorusGeometry(0.335, 0.03, 20, 80), steel, 0.035); put(new THREE.TorusGeometry(0.235, 0.013, 12, 64), hot, 0.03);
    put(new THREE.CylinderGeometry(0.17, 0.2, 0.09, 48).rotateX(Math.PI / 2), lacquer, 0.02); put(new THREE.TorusGeometry(0.1, 0.012, 10, 40), steel, 0.066);
    const dial = new THREE.Group();
    for (let i = 0; i < 24; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.032, 0.01), i % 6 ? steel : hot), a = (i / 24) * Math.PI * 2; b.position.set(Math.cos(a) * 0.283, Math.sin(a) * 0.283, 0.03); b.rotation.z = a - Math.PI / 2; dial.add(b); }
    g.add(dial); dials.push(dial);
    g.position.set(side * 0.83, 0.06, -0.16); g.rotation.y = (side * Math.PI) / 2;
    head.add(g);
  }

  // Neck: ribs around a glowing core, with cables running down to the collar.
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 1.5, 32), new THREE.MeshBasicMaterial({ color: 0xff4a12 }));
  spine.position.set(0, -1.55, -0.3); bust.add(spine);
  for (let i = 0; i < 11; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.36 + 0.008 * i, 0.052, 14, 60), i % 5 === 4 ? steel : dark); r.rotation.x = Math.PI / 2 - 0.1; r.position.set(0, -0.92 - i * 0.118, -0.33 + i * 0.004); bust.add(r); }
  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  const runs = [[[0.3, -0.78, 0.2], [0.5, -1.25, 0.2], [0.46, -1.75, 0.12], [0.6, -2.2, 0.1], 0.05, lacquer], [[0.42, -0.7, 0.02], [0.63, -1.2, 0.0], [0.56, -1.7, -0.04], [0.66, -2.2, -0.1], 0.036, steel], [[0.48, -0.66, -0.2], [0.68, -1.15, -0.26], [0.6, -1.7, -0.3], [0.66, -2.2, -0.36], 0.05, lacquer], [[0.4, -0.62, -0.5], [0.56, -1.15, -0.66], [0.52, -1.7, -0.68], [0.5, -2.2, -0.74], 0.04, dark], [[0.14, -1.06, 0.3], [0.22, -1.4, 0.22], [0.2, -1.8, 0.2], [0.26, -2.2, 0.3], 0.03, steel]];
  for (const side of [1, -1]) for (const [a, b, c, d, r, m] of runs) bust.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, b, c, d].map(([x, y, z]) => P(x * side, y, z))), 40, r, 12), m));
  bust.add(head);

  const key = new THREE.DirectionalLight(0xffffff, 1.4), rim = new THREE.DirectionalLight(0xff5a1c, 3.4), low = new THREE.PointLight(0xff5a1c, 9, 7, 1.8);
  key.position.set(-4, 6, 5); rim.position.set(5, 1, -6); low.position.set(0.9, -1.5, 1.7);
  bust.add(key, rim, low);

  return {
    bust, head, uniforms,
    results(ratio) { for (let i = 0; i < tests.length; i++) tests[i] = ratio[i] <= 1 ? 0 : 1; map.needsUpdate = true; uniforms.uFront.value = -0.05; },
    update(dt, time) { uniforms.uTime.value = time; uniforms.uFront.value = dt ? Math.min(2, uniforms.uFront.value + dt * 0.55) : 2; dials.forEach((d, i) => { d.rotation.z = time * (i ? -0.35 : 0.35); }); },
  };
}
