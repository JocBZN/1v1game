import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Home backdrop: a little hall of games. Fifteen pedestals stand in an arc under a soft
 * storybook sky, each one holding the object of its game. The camera sways slowly on its
 * own (scrolling never moves it) and the pointer tilts it a touch.
 */

const SKY: [string, string][] = [
  ['#ffd6c9', '#fff4dc'],
  ['#c4eaf0', '#fff6e2'],
  ['#ffc8ad', '#ffe9c6'],
  ['#dccaf2', '#ffe4d8'],
];

const RED = '#ff6973', TEAL = '#15788c', CYAN = '#00b9be', GOLD = '#f6b73c', SLATE = '#46425e', CREAM = '#fff8e6', PEACH = '#ffb0a3';

const gloss = (color: string, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.2, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1, ...extra });

function lathe(pts: number[][], mat: THREE.Material) {
  return new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 40), mat);
}
function at<T extends THREE.Object3D>(o: T, x: number, y: number, z = 0): T {
  o.position.set(x, y, z);
  return o;
}

/** One object per game, about 1 unit tall, standing on y = 0. */
const OBJECTS: Record<string, () => THREE.Object3D> = {
  trivia: () => { // a question mark
    const g = new THREE.Group(), m = gloss(RED);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.1, 16, 40, Math.PI * 1.5), m);
    hook.rotation.z = -Math.PI / 2;
    g.add(at(hook, 0, 0.82), at(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.25, 20), m), 0, 0.42), at(new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), m), 0, 0.12));
    return g;
  },
  chess: () => lathe([[0, 0], [0.42, 0], [0.42, 0.1], [0.28, 0.18], [0.16, 0.6], [0.28, 0.66], [0.14, 0.74], [0.26, 0.9], [0.22, 1.1], [0, 1.16]], gloss(SLATE)),
  flags: () => {
    const g = new THREE.Group();
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 12), gloss(CREAM)), 0, 0.65));
    const stripes = [RED, CREAM, TEAL];
    stripes.forEach((c, i) => {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.5, 6, 2), gloss(c, { side: THREE.DoubleSide, roughness: 0.4 }));
      s.userData.wave = i;
      g.add(at(s, 0.16 + i * 0.24, 1.0));
    });
    return g;
  },
  split: () => { // a sphere cut in half
    const g = new THREE.Group();
    const a = new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 24, 0, Math.PI), gloss(RED, { side: THREE.DoubleSide }));
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 24, Math.PI, Math.PI), gloss(PEACH, { side: THREE.DoubleSide }));
    g.add(at(a, 0.08, 0.45), at(b, -0.08, 0.45));
    return g;
  },
  color: () => {
    const g = new THREE.Group();
    [[RED, -0.24, 0.22], [CYAN, 0.24, 0.22], [GOLD, 0, 0.6]].forEach(([c, x, y]) => g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.23, 32, 20), gloss(c as string)), x as number, y as number)));
    return g;
  },
  golf: () => {
    const g = new THREE.Group();
    g.add(at(lathe([[0, 0], [0.04, 0], [0.04, 0.3], [0.14, 0.36], [0, 0.36]], gloss(GOLD)), 0, 0));
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 24), gloss('#ffffff', { roughness: 0.35 })), 0, 0.57));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 8), gloss(CREAM)), 0.4, 0.55));
    g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 3), gloss(RED)), 0.5, 1.0).rotateZ(-Math.PI / 2));
    return g;
  },
  timeline: () => { // an hourglass
    const g = new THREE.Group(), wood = gloss(SLATE), glass = gloss('#ffffff', { transmission: 0.6, transparent: true, opacity: 0.55, roughness: 0.05 });
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 32), wood), 0, 0.04), at(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 32), wood), 0, 1.1));
    g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 32, 1, true), glass), 0, 0.33).rotateX(Math.PI), at(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 32, 1, true), glass), 0, 0.82));
    g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.2, 32), gloss(GOLD)), 0, 0.18));
    return g;
  },
  opinion: () => { // a light bulb
    const g = new THREE.Group();
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 24), gloss('#fff2b0', { emissive: '#ffd36b', emissiveIntensity: 0.6 })), 0, 0.7));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.32, 24), gloss('#c9c4d6', { metalness: 0.6 })), 0, 0.22));
    return g;
  },
  year: () => { // a desk calendar
    const g = new THREE.Group();
    g.add(at(new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.8, 0.14, 4, 0.06), gloss(CREAM)), 0, 0.45));
    g.add(at(new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.22, 0.16, 4, 0.06), gloss(TEAL)), 0, 0.78));
    for (const x of [-0.2, 0.2]) g.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 20), gloss(SLATE, { metalness: 0.5 })), x, 0.9));
    return g;
  },
  price: () => { // a price tag
    const s = new THREE.Shape();
    s.moveTo(-0.3, -0.45); s.lineTo(0.3, -0.45); s.lineTo(0.3, 0.25); s.lineTo(0, 0.5); s.lineTo(-0.3, 0.25); s.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0.25, 0.07, 0, Math.PI * 2, true); s.holes.push(hole);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }), gloss(GOLD));
    m.rotation.z = 0.25;
    return at(m, 0, 0.55);
  },
  followers: () => { // a heart
    const s = new THREE.Shape();
    s.moveTo(0, -0.35);
    s.bezierCurveTo(-0.55, 0.05, -0.35, 0.5, 0, 0.25);
    s.bezierCurveTo(0.35, 0.5, 0.55, 0.05, 0, -0.35);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 5 });
    geo.center();
    return at(new THREE.Mesh(geo, gloss(RED)), 0, 0.5);
  },
  globe: () => { // a map pin
    const g = new THREE.Group(), m = gloss(RED);
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 24), m), 0, 0.78));
    g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 32), m), 0, 0.4).rotateX(Math.PI));
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), gloss(CREAM)), 0, 0.8, 0.25));
    return g;
  },
  photo: () => { // a camera
    const g = new THREE.Group();
    g.add(at(new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.55, 0.38, 4, 0.08), gloss(SLATE)), 0, 0.4));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.18, 32), gloss('#20202a', { metalness: 0.4 })), 0, 0.4, 0.24).rotateX(Math.PI / 2));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 32), gloss(CYAN, { roughness: 0.02 })), 0, 0.4, 0.34).rotateX(Math.PI / 2));
    g.add(at(new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.1, 0.12, 2, 0.03), gloss(RED)), 0.25, 0.72));
    return g;
  },
  vehicles: () => { // a little car
    const g = new THREE.Group();
    g.add(at(new THREE.Mesh(new RoundedBoxGeometry(1, 0.3, 0.5, 4, 0.1), gloss(CYAN)), 0, 0.3));
    g.add(at(new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.28, 0.46, 4, 0.1), gloss(CREAM, { transmission: 0.3 })), -0.05, 0.55));
    for (const [x, z] of [[-0.3, 0.26], [0.3, 0.26], [-0.3, -0.26], [0.3, -0.26]]) {
      g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 24), gloss(SLATE)), x, 0.15, z).rotateX(Math.PI / 2));
    }
    return g;
  },
  where: () => { // a globe on its stand
    const g = new THREE.Group();
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.38, 40, 28), gloss(TEAL)), 0, 0.68));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 10, 50, Math.PI), gloss(GOLD, { metalness: 0.6 }));
    ring.rotation.z = Math.PI / 2 + 0.4;
    g.add(at(ring, 0, 0.68));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10), gloss(GOLD, { metalness: 0.6 })), 0, 0.15), at(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.06, 32), gloss(SLATE)), 0, 0.03));
    return g;
  },
};
const ORDER = ['trivia', 'chess', 'flags', 'split', 'color', 'golf', 'timeline', 'opinion', 'year', 'price', 'followers', 'globe', 'photo', 'vehicles', 'where'];
const BANDS = [RED, CYAN, SLATE, RED, CYAN, SLATE, RED, GOLD, CYAN, SLATE, RED, CYAN, GOLD, SLATE, RED];

function pedestal(band: string): THREE.Group {
  const g = new THREE.Group();
  const marble = new THREE.MeshPhysicalMaterial({ color: '#fbf1df', roughness: 0.35, clearcoat: 0.6 });
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.16, 48), marble), 0, 0.08));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.9, 48), marble), 0, 0.61));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.565, 0.565, 0.1, 48), gloss(band)), 0, 0.9));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.62, 0.12, 48), marble), 0, 1.12));
  return g;
}

function softShadow(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(70,66,94,0.35)');
  g.addColorStop(1, 'rgba(70,66,94,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export default function StoryScene() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    } catch {
      return;
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.fog = new THREE.Fog('#fff4dc', 16, 40);

    const skyU = { top: { value: new THREE.Color(SKY[0][0]) }, bottom: { value: new THREE.Color(SKY[0][1]) } };
    scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(80, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float t = smoothstep(-0.1, 0.6, vP.y); gl_FragColor = vec4(mix(bottom, top, t), 1.); }',
      }),
    ));

    // the floor: a big soft disc
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: '#f2d3ad', roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    scene.add(new THREE.HemisphereLight('#fff6e8', '#f0c8ad', 1.5));
    const key = new THREE.DirectionalLight('#ffffff', 2.3);
    key.position.set(4, 9, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#ffd9c2', 1.1);
    rim.position.set(-6, 4, -8);
    scene.add(rim);

    // pedestals in an arc, two tiers so all fifteen are seen
    const shadowTex = softShadow();
    const shows: THREE.Object3D[] = [];
    const waves: THREE.Mesh[] = [];
    ORDER.forEach((id, i) => {
      const front = i % 2 === 0;
      const k = i / (ORDER.length - 1);
      const a = THREE.MathUtils.degToRad(-150 + 120 * k);
      const r = front ? 7.2 : 9.6;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const ped = pedestal(BANDS[i]);
      ped.position.set(x, 0, z);
      scene.add(ped);
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x, 0.01, z);
      scene.add(sh);
      const obj = OBJECTS[id]();
      obj.position.set(x, 1.2, z);
      obj.scale.setScalar(1.3);
      obj.userData.base = 1.2;
      obj.userData.phase = i * 0.9;
      obj.traverse((o) => { if (o.userData.wave !== undefined) waves.push(o as THREE.Mesh); });
      scene.add(obj);
      shows.push(obj);
    });

    // clouds far behind
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#fff6ea', emissiveIntensity: 0.4 });
    const clouds: THREE.Group[] = [];
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 5; j++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.9 + Math.random() * 0.7, 18, 12), cloudMat);
        b.position.set((j - 2) * 1.1, Math.random() * 0.4, Math.random() * 0.5);
        b.scale.y = 0.65;
        c.add(b);
      }
      const a = THREE.MathUtils.degToRad(-170 + Math.random() * 160);
      c.position.set(Math.cos(a) * (18 + Math.random() * 6), 3 + Math.random() * 6, Math.sin(a) * (18 + Math.random() * 6));
      c.userData.speed = 0.15 + Math.random() * 0.2;
      scene.add(c);
      clouds.push(c);
    }

    // drifting golden motes
    const SP = 220, sp = new Float32Array(SP * 3);
    for (let i = 0; i < SP; i++) sp.set([(Math.random() - 0.5) * 26, Math.random() * 8, -Math.random() * 14 + 2], i * 3);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const sparkMat = new THREE.PointsMaterial({ color: '#ffcf6b', size: 0.08, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    scene.add(sparks);

    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
    let portrait = false;
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      portrait = w < h;
      camera.fov = portrait ? 70 : 46;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => { pointer.tx = e.clientX / innerWidth - 0.5; pointer.ty = e.clientY / innerHeight - 0.5; };
    addEventListener('pointermove', onMove, { passive: true });

    const ca = new THREE.Color(), cb = new THREE.Color(), look = new THREE.Vector3();
    const start = performance.now();
    let raf = 0, visible = true;

    const frame = () => {
      const t = still ? 20 : (performance.now() - start) / 1000;
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      // a slow sway along the hall
      const sway = Math.sin(t / 16);
      camera.position.set(sway * 2.6 + pointer.x * 0.8, 3.1 - pointer.y * 0.5 + Math.sin(t / 9) * 0.15, 5.4);
      look.set(sway * 3.2 + pointer.x * 1.5, 1.4, -7);
      camera.lookAt(look);

      const day = (t / 45) % SKY.length, i = Math.floor(day), f = day - i, e = f * f * (3 - 2 * f);
      skyU.top.value.copy(ca.set(SKY[i][0])).lerp(cb.set(SKY[(i + 1) % SKY.length][0]), e);
      skyU.bottom.value.copy(ca.set(SKY[i][1])).lerp(cb.set(SKY[(i + 1) % SKY.length][1]), e);
      (scene.fog as THREE.Fog).color.copy(skyU.bottom.value);

      for (const o of shows) {
        const ph = o.userData.phase as number;
        o.position.y = (o.userData.base as number) + 0.08 + Math.sin(t * 1.2 + ph) * 0.08;
        o.rotation.y = Math.sin(t * 0.4 + ph) * 0.6;
      }
      for (const w of waves) {
        const p = (w.geometry as THREE.PlaneGeometry).attributes.position as THREE.BufferAttribute, off = (w.userData.wave as number) * 0.24;
        for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getX(k) + off) * 7 + t * 4) * 0.05 * (p.getX(k) + off + 0.12));
        p.needsUpdate = true;
      }
      for (const c of clouds) c.position.x += Math.sin(t * 0.03 + c.position.z) * 0.003 * (c.userData.speed as number);
      sparks.position.y = Math.sin(t * 0.3) * 0.3;
      sparks.rotation.y = Math.sin(t * 0.05) * 0.1;
      sparkMat.opacity = 0.55 + Math.sin(t * 2) * 0.25;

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
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      shadowTex.dispose();
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0">
      <div ref={host} className="absolute inset-0 [&>canvas]:h-full [&>canvas]:w-full" />
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_40%,rgb(255_248_230/0.0),rgb(255_248_230/0.3))]" />
    </div>
  );
}
