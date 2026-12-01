import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Home backdrop: a little storybook sky. The camera drifts along a loop past floating
 * islands, each carrying a glossy toy from one of the games, while the sky slowly goes
 * from dawn to day to dusk and back. Scrolling pushes the story forward; the pointer tilts it.
 */
const PALETTE = ['#ff6973', '#15788c', '#ffb0a3', '#f6b73c', '#00b9be', '#46425e', '#c58cf0'];

// sky stops: [top, bottom] over the day
const SKY: [string, string][] = [
  ['#ffd6c9', '#fff4dc'], // dawn
  ['#bfe9ef', '#fff6e2'], // day
  ['#ffc4a8', '#ffe9c6'], // golden hour
  ['#d9c4f2', '#ffe2d6'], // dusk
];

function toy(kind: number, color: string): THREE.Object3D {
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.4 });
  const g = new THREE.Group();
  switch (kind % 6) {
    case 0: { // die
      g.add(new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 4, 0.18), mat));
      const pip = new THREE.MeshStandardMaterial({ color: '#fff8e6', roughness: 0.4 });
      for (const [x, y] of [[0, 0], [0.26, 0.26], [-0.26, -0.26]]) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), pip);
        p.position.set(x, y, 0.5);
        g.add(p);
      }
      break;
    }
    case 1: { // chess pawn
      const pts = [[0, 0], [0.5, 0], [0.5, 0.12], [0.32, 0.22], [0.2, 0.7], [0.32, 0.78], [0.16, 0.86], [0.3, 1.05], [0.26, 1.28], [0, 1.36]].map(([x, y]) => new THREE.Vector2(x, y));
      const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), mat);
      m.position.y = -0.65;
      g.add(m);
      break;
    }
    case 2: { // globe with a ring
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 40, 28), mat));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.05, 12, 60), new THREE.MeshPhysicalMaterial({ color: '#f6b73c', clearcoat: 1, roughness: 0.2, metalness: 0.4 }));
      ring.rotation.x = 1.2;
      g.add(ring);
      break;
    }
    case 3: { // flag
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 12), new THREE.MeshPhysicalMaterial({ color: '#fff8e6', clearcoat: 1 }));
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5, 12, 4), new THREE.MeshPhysicalMaterial({ color, clearcoat: 1, roughness: 0.3, side: THREE.DoubleSide }));
      flag.position.set(0.42, 0.5, 0);
      flag.userData.wave = true;
      g.add(pole, flag);
      break;
    }
    case 4: { // trophy
      const cup = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.3, 0], [0.3, 0.08], [0.08, 0.16], [0.08, 0.5], [0.45, 0.7], [0.5, 1.1], [0.44, 1.12], [0, 0.82]].map(([x, y]) => new THREE.Vector2(x, y)), 40), new THREE.MeshPhysicalMaterial({ color: '#f6b73c', metalness: 0.6, roughness: 0.18, clearcoat: 1 }));
      cup.position.y = -0.55;
      g.add(cup);
      break;
    }
    default: { // star
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.28 : 0.62, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 4 });
      geo.center();
      g.add(new THREE.Mesh(geo, mat));
    }
  }
  return g;
}

function island(color: string): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.35, 0.35, 40), new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.6 }));
  const rock = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.9, 40), new THREE.MeshStandardMaterial({ color: '#f3d9b8', roughness: 0.8 }));
  rock.rotation.x = Math.PI;
  rock.position.y = -1.12;
  g.add(top, rock);
  // two little trees
  for (const [x, z, s] of [[-0.85, 0.35, 1], [0.95, -0.5, 0.75]]) {
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.3 * s, 20, 14), new THREE.MeshPhysicalMaterial({ color: '#8fd3b6', roughness: 0.4, clearcoat: 0.5 }));
    t.position.set(x, 0.38 * s + 0.2, z);
    t.scale.y = 1.3;
    g.add(t);
  }
  return g;
}

function cloud(): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#fff6ea', emissiveIntensity: 0.35 });
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.6 + Math.random() * 0.5, 20, 14), m);
    b.position.set((i - 2) * 0.75, Math.random() * 0.3, Math.random() * 0.4);
    b.scale.y = 0.7;
    g.add(b);
  }
  return g;
}

export default function StoryScene() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      return; // no WebGL: the CSS shapes behind stay
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.fog = new THREE.Fog('#fff4dc', 14, 42);

    // sky dome with a two-colour gradient we tween through the day
    const skyU = { top: { value: new THREE.Color(SKY[0][0]) }, bottom: { value: new THREE.Color(SKY[0][1]) } };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(80, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float t = smoothstep(-0.25, 0.7, vP.y); gl_FragColor = vec4(mix(bottom, top, t), 1.); }',
      }),
    );
    scene.add(sky);

    const sun = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshBasicMaterial({ color: '#fff1c4', fog: false, transparent: true, opacity: 0.9 }));
    scene.add(sun);

    scene.add(new THREE.HemisphereLight('#fff6e8', '#f3c9b0', 1.6));
    const key = new THREE.DirectionalLight('#ffffff', 2.2);
    key.position.set(5, 10, 6);
    scene.add(key);

    // the story path: a loop of islands
    const N = 7, R = 13;
    const stops: THREE.Vector3[] = [];
    const toys: THREE.Object3D[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(a) * R, Math.sin(a * 2) * 1.2, Math.sin(a) * R);
      stops.push(p);
      const isl = island(['#b7e4c7', '#ffd6a5', '#cdeefa', '#ffc8dd', '#d8f3dc', '#fde2a7', '#e2d6ff'][i]);
      isl.position.copy(p).add(new THREE.Vector3(0, -1.4, 0));
      isl.rotation.y = Math.random() * Math.PI;
      scene.add(isl);
      const t = toy(i, PALETTE[i % PALETTE.length]);
      t.position.copy(p).add(new THREE.Vector3(0, 0.2, 0));
      t.userData.base = t.position.y;
      t.userData.phase = i * 1.3;
      scene.add(t);
      toys.push(t);
    }
    const path = new THREE.CatmullRomCurve3(stops.map((p, i) => {
      const a = ((i + 0.5) / N) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * (R + 4.5), p.y + 1.6, Math.sin(a) * (R + 4.5));
    }), true);

    const clouds: THREE.Group[] = [];
    for (let i = 0; i < 12; i++) {
      const c = cloud();
      const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 22;
      c.position.set(Math.cos(a) * r, -3 + Math.random() * 9, Math.sin(a) * r);
      c.scale.setScalar(0.7 + Math.random() * 0.9);
      c.userData.speed = 0.05 + Math.random() * 0.08;
      scene.add(c);
      clouds.push(c);
    }

    // golden sparkles
    const SP = 260;
    const sp = new Float32Array(SP * 3);
    for (let i = 0; i < SP; i++) {
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 24;
      sp.set([Math.cos(a) * r, -4 + Math.random() * 12, Math.sin(a) * r], i * 3);
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const sparkMat = new THREE.PointsMaterial({ color: '#ffcf6b', size: 0.12, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    scene.add(sparks);

    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w < h ? 62 : 50;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => { pointer.tx = e.clientX / innerWidth - 0.5; pointer.ty = e.clientY / innerHeight - 0.5; };
    addEventListener('pointermove', onMove, { passive: true });

    const ca = new THREE.Color(), cb = new THREE.Color();
    const pos = new THREE.Vector3(), ahead = new THREE.Vector3(), look = new THREE.Vector3();
    const start = performance.now();
    let raf = 0, visible = true;

    const frame = () => {
      const t = (performance.now() - start) / 1000;
      const scroll = Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
      // the journey: one loop every ~2 minutes, scrolling moves you along
      const u = ((still ? 0.08 : t / 120) + scroll * 0.25) % 1;
      path.getPointAt(u, pos);
      path.getPointAt((u + 0.035) % 1, ahead);
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      camera.position.copy(pos).add(new THREE.Vector3(0, -pointer.y * 1.2, 0));
      look.copy(ahead).lerp(new THREE.Vector3(0, 0, 0), 0.35);
      look.x += pointer.x * 3;
      camera.lookAt(look);

      // the day passes
      const day = ((still ? 0.3 : t / 40) % SKY.length), i = Math.floor(day), f = day - i;
      const e = f * f * (3 - 2 * f);
      const [a1, b1] = SKY[i], [a2, b2] = SKY[(i + 1) % SKY.length];
      skyU.top.value.copy(ca.set(a1)).lerp(cb.set(a2), e);
      skyU.bottom.value.copy(ca.set(b1)).lerp(cb.set(b2), e);
      (scene.fog as THREE.Fog).color.copy(skyU.bottom.value);
      sun.position.copy(camera.position).add(new THREE.Vector3(-30, 14 + Math.sin(t / 25) * 4, -30).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(look.x - pos.x, look.z - pos.z) + Math.PI + 0.5));
      sun.lookAt(camera.position);

      for (const toyObj of toys) {
        const ph = toyObj.userData.phase as number;
        toyObj.position.y = (toyObj.userData.base as number) + Math.sin(t * 1.1 + ph) * 0.22;
        toyObj.rotation.y = t * 0.5 + ph;
        toyObj.rotation.z = Math.sin(t * 0.7 + ph) * 0.15;
        toyObj.traverse((o) => {
          if (o.userData.wave) {
            const g = (o as THREE.Mesh).geometry as THREE.PlaneGeometry, p = g.attributes.position;
            for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 6 + t * 4) * 0.06 * (p.getX(k) + 0.4));
            p.needsUpdate = true;
          }
        });
      }
      for (const c of clouds) c.position.x += Math.sin(t * 0.05) * 0.002 + (c.userData.speed as number) * 0.01;
      sparks.rotation.y = t * 0.02;
      sparkMat.opacity = 0.55 + Math.sin(t * 2) * 0.3;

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
    const onScroll = () => { if (still) frame(); };
    addEventListener('scroll', onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('pointermove', onMove);
      removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVis);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0">
      <div ref={host} className="absolute inset-0 [&>canvas]:h-full [&>canvas]:w-full" />
      {/* a soft veil keeps the text readable over the scene */}
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_40%,rgb(255_248_230/0.05),rgb(255_248_230/0.35))]" />
    </div>
  );
}
