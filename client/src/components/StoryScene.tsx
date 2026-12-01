import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Home backdrop, kept very quiet: a few soft glossy shapes in the site's colours drifting
 * slowly on the cream page. Transparent canvas, no floor, no sky; scrolling never moves it.
 */
export default function StoryScene() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return;
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new THREE.HemisphereLight('#fffaf0', '#ffd9c4', 1.2));
    const key = new THREE.DirectionalLight('#ffffff', 1.6);
    key.position.set(3, 5, 6);
    scene.add(key);

    const mat = (color: string) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.3 });
    // [geometry, colour, x, y, z, size]: placed around the edges so the middle stays clear
    const items: [THREE.BufferGeometry, string, number, number, number, number][] = [
      [new THREE.SphereGeometry(1, 64, 48), '#ff6973', -5.2, 2.6, -2, 1.25],
      [new THREE.TorusGeometry(0.8, 0.32, 40, 96), '#00b9be', 5.4, 2.2, -3, 1.1],
      [new RoundedBoxGeometry(1.3, 1.3, 1.3, 6, 0.32), '#ffb0a3', 4.6, -2.8, -1.5, 1],
      [new THREE.SphereGeometry(1, 64, 48), '#f6b73c', -4.4, -2.6, -3.5, 0.7],
      [new THREE.TorusGeometry(0.6, 0.24, 32, 80), '#46425e', -0.8, 3.8, -6, 0.8],
    ];
    const shapes = items.map(([g, c, x, y, z, s], i) => {
      const m = new THREE.Mesh(g, mat(c));
      m.position.set(x, y, z);
      m.scale.setScalar(s);
      m.rotation.set(i, i * 0.7, 0);
      m.userData = { x, y, ph: i * 1.7 };
      scene.add(m);
      return m;
    });

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, 12);
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // on tall screens pull back so the shapes stay at the edges
      camera.position.z = w < h ? 20 : 12;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => { pointer.tx = e.clientX / innerWidth - 0.5; pointer.ty = e.clientY / innerHeight - 0.5; };
    addEventListener('pointermove', onMove, { passive: true });

    const start = performance.now();
    let raf = 0, visible = true;
    const frame = () => {
      const t = still ? 0 : (performance.now() - start) / 1000;
      pointer.x += (pointer.tx - pointer.x) * 0.03;
      pointer.y += (pointer.ty - pointer.y) * 0.03;
      for (const m of shapes) {
        const { x, y, ph } = m.userData as { x: number; y: number; ph: number };
        m.position.x = x + Math.sin(t * 0.25 + ph) * 0.25 - pointer.x * 0.6;
        m.position.y = y + Math.sin(t * 0.4 + ph) * 0.3 + pointer.y * 0.6;
        m.rotation.x += 0.0015;
        m.rotation.y += 0.002;
      }
      renderer.render(scene, camera);
      if (!still && visible) raf = requestAnimationFrame(frame);
    };
    frame();

    const onVis = () => {
      visible = !document.hidden;
      cancelAnimationFrame(raf);
      if (visible && !still) raf = requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      shapes.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} aria-hidden className="pointer-events-none fixed inset-0 [&>canvas]:h-full [&>canvas]:w-full" />;
}
