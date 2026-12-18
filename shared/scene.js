// Signatory Manager by ED&G™ — sign-in background: the ward network.
// The trust sits at the centre, its sites around it and each site's wards
// around those, with light pulses running along the links.
// Still if the person has asked their device for reduced motion.

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const canvas = document.getElementById('scene');
if (canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x0f1b33, 1);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 16);

  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const TEAL = 0x12a0ad, GREEN = 0x4caf50, LIGHT = 0x7fd6de;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0f1b33, 14, 34);
  scene.add(new THREE.AmbientLight(0x9fb1cf, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(5, 8, 10); scene.add(key);
  const rim = new THREE.PointLight(TEAL, 40, 30); rim.position.set(-6, -2, 6); scene.add(rim);
  const fill = new THREE.PointLight(GREEN, 25, 26); fill.position.set(8, 4, 2); scene.add(fill);

  // Faint dust in the background.
  const n = 500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) { pos[i] = (rnd() - 0.5) * 40; pos[i + 1] = (rnd() - 0.5) * 24; pos[i + 2] = (rnd() - 0.5) * 20 - 4; }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: LIGHT, size: 0.05, transparent: true, opacity: 0.6 }));
  scene.add(dust);

  const world = new THREE.Group(); scene.add(world);
  const nodes = [], links = [], pulses = [];
  const node = (p, c, r) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.3, flatShading: true }));
    m.position.copy(p); world.add(m); nodes.push(m); return m;
  };
  const link = (a, b) => {
    const g = new THREE.BufferGeometry().setFromPoints([a.position, b.position]);
    world.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x5d8fb0, transparent: true, opacity: 0.45 })));
    links.push([a, b]);
  };
  const trust = node(new THREE.Vector3(0, 0, 0), 0xffffff, 0.55);
  for (let s = 0; s < 4; s++) {
    const a = s / 4 * Math.PI * 2 + 0.4;
    const site = node(new THREE.Vector3(Math.cos(a) * 3.4, Math.sin(a) * 2.4, Math.sin(a * 2) * 1.2), TEAL, 0.34);
    link(trust, site);
    for (let w = 0; w < 4; w++) {
      const b = a + (w - 1.5) * 0.42;
      const ward = node(new THREE.Vector3(Math.cos(b) * 6, Math.sin(b) * 4.2, (rnd() - 0.5) * 2.5), GREEN, 0.2);
      link(site, ward);
    }
  }
  for (let i = 0; i < 14; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), new THREE.MeshBasicMaterial({ color: LIGHT }));
    p.userData = { l: links[(i * 5) % links.length], o: rnd() };
    world.add(p); pulses.push(p);
  }

  function layout() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const narrow = w < 900;
    world.position.set(narrow ? 0 : 1.2, narrow ? 3.4 : 0, -1);
    world.scale.setScalar(narrow ? 0.5 : 0.85);
  }

  let mx = 0, my = 0;
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clock = new THREE.Clock();
  let raf = 0;

  function draw(t) {
    world.rotation.y = t * 0.08; world.rotation.x = Math.sin(t * 0.2) * 0.15;
    pulses.forEach((p) => { const f = (t * 0.35 + p.userData.o) % 1, [a, b] = p.userData.l; p.position.lerpVectors(a.position, b.position, f); });
    nodes.forEach((m, i) => { m.rotation.y = t * 0.4 + i; });
    dust.rotation.y = t * 0.01;
    camera.position.x += (mx * 1.5 - camera.position.x) * 0.04;
    camera.position.y += (-my - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  }
  function loop() { draw(clock.getElapsedTime()); raf = requestAnimationFrame(loop); }
  function start() { cancelAnimationFrame(raf); if (reduce.matches) draw(3); else loop(); }
  addEventListener('resize', () => { layout(); if (reduce.matches) draw(3); });
  reduce.addEventListener('change', start);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else start(); });
  layout();
  start();
}
