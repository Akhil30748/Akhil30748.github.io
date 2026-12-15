// 3D hero: a vibrating plate drawn as a finite-element mesh.
// The surface is a superposition of plate mode shapes.
import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";

const canvas = document.getElementById("scene");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x060a13, 9, 24);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
camera.position.set(0, 4.6, 11);

const N = 64, SIZE = 22;
const geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N);
geo.rotateX(-Math.PI / 2);
const pos = geo.attributes.position;
const base = pos.array.slice();
const colors = new Float32Array(pos.count * 3);
geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

const group = new THREE.Group();
group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, opacity: 0.34 })));
group.add(new THREE.Points(geo, new THREE.PointsMaterial({ vertexColors: true, size: 0.055, transparent: true, opacity: 0.95 })));
group.position.y = -1.6;
scene.add(group);

// (m, n, amplitude, angular frequency)
const modes = [[1, 1, 0.55, 0.6], [2, 1, 0.38, 1.05], [2, 3, 0.26, 1.7], [4, 2, 0.18, 2.3], [3, 5, 0.1, 3.1]];
const teal = new THREE.Color(0x2dd4bf), violet = new THREE.Color(0x8b7bff), c = new THREE.Color();

function deform(t) {
  for (let i = 0; i < pos.count; i++) {
    const u = base[i * 3] / SIZE + 0.5, v = base[i * 3 + 2] / SIZE + 0.5;
    let y = 0;
    for (const [m, n, a, w] of modes) y += a * Math.sin(m * Math.PI * u) * Math.sin(n * Math.PI * v) * Math.cos(w * t);
    pos.array[i * 3 + 1] = y * 1.5;
    c.copy(teal).lerp(violet, Math.min(Math.max(y * 0.9 + 0.5, 0), 1));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  pos.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

let mx = 0, my = 0;
addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });

let visible = true;
new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);

const clock = new THREE.Clock();
function frame() {
  if (visible) {
    const t = clock.getElapsedTime();
    deform(t);
    group.rotation.y = t * 0.05 + mx * 0.35;
    camera.position.y += (4.6 - my * 1.6 - camera.position.y) * 0.05;
    camera.lookAt(0, -0.6, 0);
    renderer.render(scene, camera);
  }
  if (!reduce) requestAnimationFrame(frame);
}
deform(0.8);
frame();
