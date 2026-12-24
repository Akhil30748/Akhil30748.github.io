// A small reader for the one human model the site uses (assets/models/Xbot.glb, from the three.js
// examples). It reads the binary glTF file directly: one skeleton, two skinned meshes, seven
// motion-captured clips. Each call to spawn() makes an independent person who shares the geometry.
import * as THREE from "./assets/vendor/three.module.min.js";

const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const clean = (name) => THREE.PropertyBinding.sanitizeNodeName(name || "node");

const SIZE = 2930032;   // bytes in the model file, for the progress report when the server does not say

export async function loadHuman(url, onProgress = () => {}) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("model not found");
  let file;
  if (response.body && response.body.getReader) {
    // read it in pieces, so the page can show how far along it is
    const reader = response.body.getReader(), parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      onProgress(Math.min(1, got / SIZE));
    }
    const whole = new Uint8Array(got);
    let at = 0;
    for (const part of parts) { whole.set(part, at); at += part.length; }
    file = whole.buffer;
  } else file = await response.arrayBuffer();
  const view = new DataView(file);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("not a glb file");
  const jsonLength = view.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, jsonLength)));
  const bin = 20 + jsonLength + 8;

  const read = (index) => {
    const a = gltf.accessors[index], v = gltf.bufferViews[a.bufferView], Type = TYPES[a.componentType], n = SIZES[a.type];
    const from = bin + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new Type(file.slice(from, from + a.count * n * Type.BYTES_PER_ELEMENT));   // a copy, so alignment never matters
  };

  // the two meshes, built once and shared by everybody
  const shapes = gltf.meshes.map((mesh) => {
    const p = mesh.primitives[0], g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(read(p.attributes.POSITION), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(read(p.attributes.NORMAL), 3));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(read(p.attributes.JOINTS_0), 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(read(p.attributes.WEIGHTS_0), 4));
    g.setIndex(new THREE.BufferAttribute(read(p.indices), 1));
    return g;
  });
  const skin = gltf.skins[0], joints = new Set(skin.joints), inverse = read(skin.inverseBindMatrices);

  // the clips, with the hips held over one spot so a walk never drifts away from where the page puts it
  const clips = {};
  for (const animation of gltf.animations) {
    const tracks = [];
    for (const channel of animation.channels) {
      const sampler = animation.samplers[channel.sampler], node = gltf.nodes[channel.target.node], name = clean(node.name);
      const times = read(sampler.input), values = read(sampler.output), path = channel.target.path;
      if (path === "rotation") tracks.push(new THREE.QuaternionKeyframeTrack(name + ".quaternion", times, values));
      else if (path === "translation") {
        if (name.endsWith("Hips")) for (let i = 3; i < values.length; i += 3) { values[i] = values[0]; values[i + 2] = values[2]; }
        tracks.push(new THREE.VectorKeyframeTrack(name + ".position", times, values));
      }
    }
    clips[animation.name] = new THREE.AnimationClip(animation.name, -1, tracks);
  }

  // Clothes are painted onto the body by where each point sits in the rest pose (arms out, in metres):
  // shoes, trousers, a top or a jacket over a shirt, and skin for the head, neck and hands.
  const wardrobe = new Map(), tint = new THREE.Color();
  function wear(o) {
    const zone = (x, y, z) => {
      const ax = Math.abs(x);
      if (y < 0.09) return o.shoes;
      if (y < 1.04) return o.trousers;
      if (ax > 0.7) return o.skin;                                     // hands
      if (y > 1.5 && ax < 0.16) return o.skin;                         // neck and head
      if (o.sleeves === "short" && ax > 0.34) return o.skin;
      if (o.shirt !== undefined && z > 0.02 && y > 1.1 && y <= 1.5) {     // the open front of a jacket
        if (o.tie !== undefined && ax < 0.022 && y < 1.47) return o.tie;
        if (ax < (y - 1.1) * 0.27) return o.shirt;
      }
      return o.top;
    };
    return shapes.map((g, k) => {
      const p = g.getAttribute("position"), colors = new Float32Array(p.count * 3), shade = k === 0 ? 0.82 : 1;
      for (let i = 0; i < p.count; i++) { tint.setHex(zone(p.getX(i), p.getY(i), p.getZ(i))).multiplyScalar(shade); colors[i * 3] = tint.r; colors[i * 3 + 1] = tint.g; colors[i * 3 + 2] = tint.b; }
      const dressed = g.clone();
      dressed.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      return dressed;
    });
  }
  const outfitShapes = (o) => { const key = JSON.stringify(o); if (!wardrobe.has(key)) wardrobe.set(key, wear(o)); return wardrobe.get(key); };

  /** Hair, brows and eyes, in the head bone's own space (centimetres). */
  function face(o) {
    const g = new THREE.Group(), hair = new THREE.MeshStandardMaterial({ color: o.hair ?? 0x14100e, roughness: 0.7, metalness: 0.05 }), dark = new THREE.MeshBasicMaterial({ color: 0x120e0c });
    const add = (geometry, material, x, y, z, sx, sy, sz, rx = 0, rz = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, 0, rz); g.add(m); return m; };
    const dome = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), round = new THREE.SphereGeometry(1, 16, 12);
    add(dome, hair, 0, 10.4, 1.0, 9.7, 11.9, 13.6, -0.34);                    // the main shape, lower at the back
    if (o.style === "bun") { add(round, hair, 0, 12.5, -14.5, 4.8, 4.8, 4.6); add(round, hair, 0, 7, -7.5, 9.3, 8.5, 7); }
    else { add(round, hair, 1.4, 20.6, 6.4, 7.6, 3.1, 7, -0.22, -0.14); add(round, hair, -6.2, 18.2, 3, 3.8, 3.9, 8, 0, 0.5); }   // swept up and to one side
    if (o.beard) add(new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), hair, 0, 3.6, 2.4, 9.1, 6.4, 12.1, 0.1);
    for (const side of [-1, 1]) {
      add(round, dark, side * 3.07, 6.5, 13.1, 1.05, 0.55, 0.45);             // eyes, where the model's own eye bones are
      add(new THREE.BoxGeometry(1, 1, 1), hair, side * 3.2, 8.5, 13.0, 3, 0.5, 0.6, 0, side * -0.08);
    }
    if (o.bindi) add(round, new THREE.MeshBasicMaterial({ color: 0xd9415a }), 0, 9.8, 13.6, 0.42, 0.42, 0.2);
    return g;
  }

  /** One person. Give `outfit` for clothes, hair and a face; without it the body is two plain colours. */
  function spawn({ surface = 0x7fb8a6, joints: jointColor = 0x1c3b33, height = 2.95, outfit = null } = {}) {
    const paint = outfit ? [
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 }),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.05 }),
    ] : [
      new THREE.MeshStandardMaterial({ color: jointColor, roughness: 0.5, metalness: 0.45 }),
      new THREE.MeshStandardMaterial({ color: surface, roughness: 0.42, metalness: 0.2 }),
    ];
    const cut = outfit ? outfitShapes(outfit) : shapes;
    const made = gltf.nodes.map((node, i) => {
      const o = joints.has(i) ? new THREE.Bone() : node.mesh !== undefined ? new THREE.SkinnedMesh(cut[node.mesh], paint[node.mesh]) : new THREE.Object3D();
      o.name = clean(node.name);
      if (node.translation) o.position.fromArray(node.translation);
      if (node.rotation) o.quaternion.fromArray(node.rotation);
      if (node.scale) o.scale.fromArray(node.scale);
      return o;
    });
    gltf.nodes.forEach((node, i) => (node.children || []).forEach((child) => made[i].add(made[child])));
    const skeleton = new THREE.Skeleton(skin.joints.map((i) => made[i]), skin.joints.map((_, k) => new THREE.Matrix4().fromArray(inverse, k * 16)));
    const identity = new THREE.Matrix4();
    made.forEach((o) => { if (o.isSkinnedMesh) { o.bind(skeleton, identity); o.frustumCulled = false; } });

    const model = new THREE.Group();
    (gltf.scenes[gltf.scene || 0].nodes).forEach((i) => model.add(made[i]));
    model.scale.setScalar(height / 1.806);
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body); body.add(model);

    const bones = {};
    made.forEach((o) => { if (o.isBone) bones[o.name.replace("mixamorig", "")] = o; });
    if (outfit) bones.Head.add(face(outfit));
    /** Change clothes. */
    const dress = (o) => { const next = outfitShapes(o); made.forEach((m) => { if (m.isSkinnedMesh) m.geometry = next[gltf.nodes[made.indexOf(m)].mesh]; }); };
    const mixer = new THREE.AnimationMixer(model), actions = {};
    for (const name in clips) { actions[name] = mixer.clipAction(clips[name]); actions[name].play(); actions[name].setEffectiveWeight(0); }
    actions.idle.setEffectiveWeight(1);

    // Point a bone along a direction given in world space, by `weight`. Call parent bones first.
    const q = new THREE.Quaternion(), want = new THREE.Vector3(), along = new THREE.Vector3(), target = new THREE.Quaternion();
    function aim(name, x, y, z, weight) {
      if (weight <= 0.001) return;
      const bone = bones[name], child = bone.children.find((c) => c.isBone);
      bone.parent.updateWorldMatrix(true, false);
      bone.parent.getWorldQuaternion(q).invert();
      want.set(x, y, z).normalize().applyQuaternion(q);
      along.copy(child.position).normalize();
      bone.quaternion.slerp(target.setFromUnitVectors(along, want), Math.min(1, weight));
    }
    /** Where a bone is in the world right now. */
    const at = (name, into) => { bones[name].updateWorldMatrix(true, false); return into.setFromMatrixPosition(bones[name].matrixWorld); };
    return { root, body, bones, mixer, actions, aim, at, paint, dress };
  }
  return { spawn };
}
