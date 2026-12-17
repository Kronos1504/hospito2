"use client";

import { useEffect, useRef } from "react";
import * as T from "three";

/**
 * Scroll-driven 3D story: scrolling moves a camera through a city, follows an
 * ambulance from an incident to a hospital, reveals the connected network and
 * then zooms into the command centre. Ported from the Hospito 3D landing
 * reference; geometry, camera keys, timing and colours are kept as-is.
 */

type GlowMaterial = T.MeshBasicMaterial & { base: number };
type DashMesh = T.Mesh & { u: number };
type CarGroup = T.Group & {
  body: T.Group;
  wheels: Array<T.Group & { front?: boolean }>;
  l: T.Mesh;
  r: T.Mesh;
};
type WheelGroup = T.Group & { front?: boolean };

function initStory(host: HTMLDivElement, story: HTMLElement, secs: HTMLElement[]): () => void {
  const small = window.innerWidth < 700;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const R = new T.WebGLRenderer({ antialias: true });
  R.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.25 : 1.75));
  R.shadowMap.enabled = !small;
  R.shadowMap.type = T.PCFShadowMap;
  R.outputColorSpace = T.SRGBColorSpace;
  R.toneMapping = T.ACESFilmicToneMapping;
  host.appendChild(R.domElement);

  const S = new T.Scene();
  S.background = new T.Color(0xb9cbe0);
  const fog = new T.Fog(0xb9cbe0, 120, 380);
  S.fog = fog;

  const C = new T.PerspectiveCamera(45, 1, 0.5, 600);
  const size = () => {
    R.setSize(window.innerWidth, window.innerHeight);
    C.aspect = window.innerWidth / window.innerHeight;
    C.updateProjectionMatrix();
  };
  size();
  window.addEventListener("resize", size);

  const tex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  const sky = tex(1024, 256, (g) => {
    const d = g.createLinearGradient(0, 0, 0, 256);
    (
      [
        [0, "#5d86bd"],
        [0.45, "#c7d6e6"],
        [0.5, "#e8d8c4"],
        [0.56, "#77736d"],
        [1, "#3d3b39"],
      ] as Array<[number, string]>
    ).forEach((a) => d.addColorStop(a[0], a[1]));
    g.fillStyle = d;
    g.fillRect(0, 0, 1024, 256);
  });
  sky.mapping = T.EquirectangularReflectionMapping;
  S.background = sky;
  S.environment = new T.PMREMGenerator(R).fromEquirectangular(sky).texture;

  // Intensities are multiplied by PI to match the legacy (pre-physical lights) look.
  S.add(new T.HemisphereLight(0xdfeaff, 0x6b625a, 0.3 * Math.PI));
  const sun = new T.DirectionalLight(0xffe2bd, 1.35 * Math.PI);
  sun.position.set(-70, 100, 50);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  const shadowCam = sun.shadow.camera as T.OrthographicCamera;
  Object.assign(shadowCam, { left: -120, right: 120, top: 120, bottom: -120, far: 300 });
  S.add(sun);

  const M = (c: number, o: T.MeshStandardMaterialParameters = {}) =>
    new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8 }, o));
  const box = (
    w: number,
    h: number,
    d: number,
    m: T.Material | T.Material[],
    x: number,
    y: number,
    z: number,
    p: T.Object3D = S,
  ) => {
    const b = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true;
    p.add(b);
    return b;
  };
  const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const clamp = (x: number) => Math.max(0, Math.min(1, x));

  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const tar = tex(128, 128, (g) => {
    g.fillStyle = "#45484d";
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = i % 2 ? "#3b3e43" : "#53565b";
      g.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 1.5);
    }
  });
  tar.wrapS = tar.wrapT = T.RepeatWrapping;
  tar.repeat.set(80, 80);
  box(500, 1, 500, M(0xffffff, { map: tar, bumpMap: tar, bumpScale: 0.05, roughness: 0.82 }), 0, -0.5, 0);

  const walk = M(0xa9a59d);
  const roof = M(0x55585d);
  const paint = M(0xe8e4d8);
  const leaf = M(0x4f6b45);
  const pole = M(0x33363b);
  const lamp = M(0xfff0c8, { emissive: 0xffd98a, emissiveIntensity: 0.6 });
  void leaf;

  const facade = (wall: string, glass: string, floors: number, shine = 0.25) => {
    const t = tex(256, 256, (g) => {
      g.fillStyle = wall;
      g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 4; y++) {
        g.fillStyle = "#0003";
        g.fillRect(0, y * 64 + 58, 256, 6);
        for (let x = 0; x < 4; x++) {
          const X = x * 64 + 9;
          const Y = y * 64 + 10;
          g.fillStyle = "#d9d6cf";
          g.fillRect(X - 3, Y - 3, 52, 48);
          const d = g.createLinearGradient(X, Y, X + 46, Y + 42);
          d.addColorStop(0, rnd() < 0.1 ? "#f1d29a" : "#9db4c8");
          d.addColorStop(0.4, glass);
          d.addColorStop(1, "#1d2a38");
          g.fillStyle = d;
          g.fillRect(X, Y, 46, 42);
          g.fillStyle = "#c4c2bc";
          g.fillRect(X + 22, Y, 2, 42);
        }
      }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(1, floors / 4);
    return M(0xffffff, { map: t, roughness: 0.6 - shine * 0.6, metalness: shine });
  };

  const looks: Array<[string, string]> = [
    ["#b9ab98", "#34465a"],
    ["#8d969f", "#2b3d52"],
    ["#a86f59", "#3a3f4a"],
    ["#d5d0c6", "#46586b"],
    ["#536477", "#8fa9c2"],
  ];
  const mats = looks.map((l, i) =>
    [3, 6, 11].map((f) => facade(l[0], l[1], f, i === 4 ? 0.65 : 0.25)),
  );
  const city = new T.Group();
  const shop = facade("#2f3236", "#6f8799", 4, 0.5);
  const steel = M(0x9ba0a5, { metalness: 0.6, roughness: 0.4 });
  const hosp: Array<[number, number]> = [
    [30, -30],
    [-50, -50],
    [70, 50],
  ];

  for (let x = -110; x <= 110; x += 20)
    for (let z = -110; z <= 110; z += 20) {
      box(14, 0.4, 14, walk, x, 0.2, z, city);
      if (hosp.some((h) => h[0] == x && h[1] == z)) continue;
      const near = x > -80 && x < 50 && z > -40 && z < 60;
      for (const dx of small ? [0] : [-3.2, 3.2])
        for (const dz of [-3.2, 3.2]) {
          const k = near ? (rnd() < 0.6 ? 0 : 1) : Math.floor(rnd() * 3);
          const h = [4, 9, 18][k] * (0.8 + rnd() * 0.4);
          const m = mats[Math.floor(rnd() * 5)][k];
          const w = small ? 10 : 5;
          const X = x + dx;
          const Z = z + dz;
          const b = (
            W: number,
            H: number,
            D: number,
            mt: T.Material | T.Material[],
            px: number,
            y: number,
            pz: number,
          ) => box(W, H, D, mt, px, y, pz, city);
          b(w + 0.3, 1.3, 5.3, shop, X, 1.05, Z);
          b(w + 0.7, 0.18, 5.7, roof, X, 1.8, Z);
          b(w, h, 5, m, X, h / 2 + 0.4, Z);
          b(w + 0.35, 0.35, 5.35, walk, X, h + 0.5, Z);
          b(w - 0.3, 0.1, 4.7, roof, X, h + 0.7, Z);
          if (k == 2) {
            b(w * 0.7, 4, 3.6, m, X, h + 2.5, Z);
            b(w * 0.7 + 0.2, 0.3, 3.8, walk, X, h + 4.6, Z);
            b(0.12, 3, 0.12, steel, X, h + 6, Z);
          } else {
            b(1.2, 0.7, 1, steel, X - 1, h + 1, Z - 1);
            b(0.8, 0.5, 1.4, steel, X + 1.2, h + 0.95, Z + 0.8);
          }
        }
    }

  for (let k = -100; k <= 100; k += 20)
    for (let i = -118; i < 118; i += 6) {
      box(2.4, 0.05, 0.18, paint, i, 0.03, k, city);
      box(0.18, 0.05, 2.4, paint, k, 0.03, i, city);
    }

  const amber = M(0xffb13b, { emissive: 0xcc7a00 });
  for (let x = -60; x <= 60; x += 20)
    for (let z = -60; z <= 60; z += 20) {
      for (let j = -2.4; j <= 2.4; j += 0.8)
        for (const s of [-4.2, 4.2]) {
          box(0.4, 0.04, 1.8, paint, x + j, 0.05, z + s, city);
          box(1.8, 0.04, 0.4, paint, x + s, 0.05, z + j, city);
        }
      box(0.16, 5, 0.16, pole, x - 3.3, 2.5, z - 3.3, city);
      box(2.6, 0.12, 0.12, pole, x - 2, 4.9, z - 3.3, city);
      box(0.35, 0.9, 0.35, pole, x - 0.8, 4.5, z - 3.3, city);
      box(0.2, 0.2, 0.04, amber, x - 0.8, 4.5, z - 3.1, city);
    }

  const groups = new Map<T.Material, T.BufferGeometry[]>();
  city.children.forEach((o) => {
    const mesh = o as T.Mesh;
    mesh.updateMatrix();
    const g = mesh.geometry.toNonIndexed().applyMatrix4(mesh.matrix);
    const mat = mesh.material as T.Material;
    if (!groups.has(mat)) groups.set(mat, []);
    groups.get(mat)!.push(g);
  });
  for (const [m, list] of groups) {
    const G = new T.BufferGeometry();
    for (const n of ["position", "normal", "uv"] as const) {
      const a = new Float32Array(list.reduce((s, g) => s + g.attributes[n].array.length, 0));
      let i = 0;
      for (const g of list) {
        a.set(g.attributes[n].array as Float32Array, i);
        i += g.attributes[n].array.length;
      }
      G.setAttribute(n, new T.BufferAttribute(a, n == "uv" ? 2 : 3));
    }
    const o = new T.Mesh(G, m);
    o.castShadow = o.receiveShadow = true;
    S.add(o);
  }

  const fol = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.42, 0),
    M(0xffffff, { flatShading: true, roughness: 1 }),
    49 * 40,
  );
  const o3 = new T.Object3D();
  const tint = new T.Color();
  let n = 0;
  for (let x = -60; x <= 60; x += 20)
    for (let z = -60; z <= 60; z += 20) {
      box(0.2, 4, 0.2, pole, x + 3.4, 2, z + 3.4);
      box(0.7, 0.3, 0.7, lamp, x + 3.4, 4.1, z + 3.4);
      box(0.25, 2, 0.25, M(0x5a4636), x - 3.8, 1.4, z + 6.5);
      for (let j = 0; j < 40; j++) {
        const a = rnd() * 6.28;
        const b = rnd() * 2 - 1;
        const r = 1.3 * Math.cbrt(rnd());
        const q = Math.sqrt(1 - b * b) * r;
        o3.position.set(x - 3.8 + Math.cos(a) * q, 2.9 + b * r, z + 6.5 + Math.sin(a) * q);
        o3.rotation.set(a, b * 3, r);
        o3.scale.setScalar(0.6 + rnd() * 0.7);
        o3.updateMatrix();
        fol.setMatrixAt(n, o3.matrix);
        fol.setColorAt(n++, tint.setHSL(0.24 + rnd() * 0.05, 0.3, 0.2 + rnd() * 0.14));
      }
    }
  fol.instanceMatrix.needsUpdate = true;
  if (fol.instanceColor) fol.instanceColor.needsUpdate = true;
  fol.castShadow = true;
  S.add(fol);

  const white = M(0xf1f0ec, { roughness: 0.5 });
  const red = M(0xc0392f);
  const glass = M(0x2e4358, { roughness: 0.15, metalness: 0.6 });
  const wm = facade("#e9e6df", "#4a6178", 6);
  const lit: Array<[T.MeshStandardMaterial, T.Mesh]> = [];

  for (const [x, z] of hosp) {
    const hm = wm.clone();
    hm.emissiveMap = hm.map;
    hm.emissive = new T.Color(0xffd9a0);
    hm.emissiveIntensity = 0;
    const ring = new T.Mesh(
      new T.RingGeometry(9, 10.2, 48),
      new T.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0, toneMapped: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.6, z);
    S.add(ring);
    lit.push([hm, ring]);
    box(13, 11, 7, [hm, hm, white, white, hm, hm], x, 5.5, z - 2);
    box(5, 4, 4, white, x - 4, 2, z + 3);
    box(7, 0.4, 4, red, x + 2, 3.2, z + 3);
    box(0.3, 3, 0.3, pole, x + 5, 1.5, z + 4.8);
    box(0.3, 3, 0.3, pole, x - 1, 1.5, z + 4.8);
    box(4, 2.4, 0.2, glass, x + 2, 1.4, z + 1.6);
    const blu = M(0x1f5fbf, { emissive: 0x0b2a66 });
    const warm = M(0xffe2b0, { emissive: 0xffc978, emissiveIntensity: 0.7, roughness: 0.2 });
    box(3, 0.9, 0.2, blu, x - 3.5, 8.8, z + 1.6);
    box(0.9, 3, 0.2, blu, x - 3.5, 8.8, z + 1.62);
    const sg = new T.Mesh(
      new T.PlaneGeometry(7, 1.1),
      M(0xffffff, {
        map: tex(512, 80, (c) => {
          c.fillStyle = "#fff";
          c.fillRect(0, 0, 512, 80);
          c.fillStyle = "#17212B";
          c.font = "bold 52px Arial";
          c.textAlign = "center";
          c.fillText("EMERGENCY", 256, 58);
        }),
      }),
    );
    sg.position.set(x + 2, 4.1, z + 4.9);
    S.add(sg);
    for (const j of [-0.95, 0, 0.95]) {
      box(0.85, 2.3, 0.1, warm, x + 2 + j, 1.55, z + 1.75);
      box(0.06, 2.4, 0.14, pole, x + 2 + j + 0.47, 1.55, z + 1.76);
    }
    box(5, 0.08, 0.5, warm, x + 2, 2.95, z + 3.5);
    box(6, 0.2, 6, roof, x, 11.1, z - 2);
    box(3, 0.1, 0.6, white, x, 11.3, z - 2);
  }

  const side = (pts: Array<[number, number]>, w: number, m: T.Material, g: T.Group) => {
    const sh = new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1])));
    const e = new T.ExtrudeGeometry(sh, {
      depth: w - 0.16,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    e.rotateY(-Math.PI / 2);
    e.translate((w - 0.16) / 2, 0, 0);
    const o = new T.Mesh(e, m);
    o.castShadow = true;
    g.add(o);
    return o;
  };

  const word = M(0xffffff, {
    transparent: true,
    map: tex(512, 96, (c) => {
      c.fillStyle = "#b3261e";
      c.font = "bold 70px Arial";
      c.textAlign = "center";
      c.fillText("AMBULANCE", 256, 72);
    }),
  });
  const head_ = M(0xffffff, { emissive: 0xfff1cc, emissiveIntensity: 0.7 });
  const tail = M(0xaa1111, { emissive: 0x660000 });
  const chev = M(0xffffff, {
    map: tex(128, 64, (c) => {
      c.fillStyle = "#e8c53a";
      c.fillRect(0, 0, 128, 64);
      c.strokeStyle = "#b3261e";
      c.lineWidth = 12;
      for (let i = -64; i < 192; i += 32) {
        c.beginPath();
        c.moveTo(i, 64);
        c.lineTo(64, 64 - Math.abs(64 - i));
        c.stroke();
      }
    }),
    roughness: 0.3,
  });
  const shade = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map: tex(64, 64, (c) => {
      const d = c.createRadialGradient(32, 32, 6, 32, 32, 32);
      d.addColorStop(0, "rgba(0,0,0,.65)");
      d.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = d;
      c.fillRect(0, 0, 64, 64);
    }),
  });

  const car = (body: number, amb: boolean) => {
    const g = new T.Group() as CarGroup;
    const m = new T.MeshPhysicalMaterial({
      color: body,
      roughness: 0.35,
      metalness: amb ? 0.1 : 0.6,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });
    if (amb) {
      side(
        [
          [0.75, 0.55],
          [2.65, 0.55],
          [2.7, 1.15],
          [2.2, 1.45],
          [1.75, 2.25],
          [0.75, 2.25],
        ],
        1.9,
        m,
        g,
      );
      side(
        [
          [-2.2, 0.65],
          [0.68, 0.65],
          [0.68, 2.7],
          [-2.2, 2.7],
        ],
        2.1,
        m,
        g,
      );
      box(1.7, 0.85, 0.04, glass, 0, 1.88, 2.07, g).rotation.x = -0.49;
      for (const s of [-1, 1]) {
        box(0.03, 0.6, 0.75, glass, s * 0.96, 1.8, 1.3, g);
        box(0.03, 0.28, 2.9, red, s * 1.06, 1.15, -0.76, g);
        box(0.03, 0.2, 1.8, red, s * 0.96, 1.15, 1.6, g);
        box(0.03, 0.55, 0.7, glass, s * 1.06, 2.05, -1.5, g);
        const p = new T.Mesh(new T.PlaneGeometry(1.9, 0.36), word);
        p.position.set(s * 1.07, 1.55, -0.45);
        p.rotation.y = (s * Math.PI) / 2;
        g.add(p);
        box(0.22, 0.34, 0.1, pole, s * 1.12, 1.65, 2, g);
        box(0.38, 0.16, 0.06, head_, s * 0.62, 0.98, 2.76, g);
        box(0.14, 0.5, 0.05, tail, s * 0.9, 1.2, -2.3, g);
      }
      box(1.95, 0.22, 0.2, pole, 0, 0.6, 2.75, g);
      box(2.05, 0.22, 0.25, pole, 0, 0.6, -2.3, g);
      box(1, 0.3, 0.05, pole, 0, 0.92, 2.76, g);
      box(0.03, 1.7, 0.03, pole, 0, 1.6, -2.29, g);
      box(1.4, 0.4, 0.04, glass, 0, 2.15, -2.29, g);
      const blue = M(0x3366ff, { emissive: 0x2255ff });
      const rd = M(0xff3333, { emissive: 0xff1111 });
      box(1.5, 0.08, 0.35, pole, 0, 2.36, 1, g);
      g.l = box(0.6, 0.18, 0.3, blue, -0.42, 2.49, 1, g);
      g.r = box(0.6, 0.18, 0.3, rd, 0.42, 2.49, 1, g);
      g.scale.setScalar(1.2);
    } else {
      side(
        [
          [-1.6, 0.45],
          [1.6, 0.45],
          [1.65, 0.85],
          [0.85, 1.02],
          [-1.45, 1.05],
        ],
        1.65,
        m,
        g,
      );
      side(
        [
          [-1.1, 1.05],
          [0.75, 1.03],
          [0.25, 1.55],
          [-0.8, 1.55],
        ],
        1.5,
        glass,
        g,
      );
      box(1.3, 0.06, 1, m, 0, 1.65, -0.28, g);
      for (const s of [-0.55, 0.55]) {
        box(0.3, 0.14, 0.05, head_, s, 0.75, 1.72, g);
        box(0.3, 0.14, 0.05, tail, s, 0.85, -1.68, g);
      }
    }
    if (amb) {
      const bl = M(0x1f5fbf, { roughness: 0.3 });
      for (const y of [0.85, 0.95, 1.05]) box(0.9, 0.03, 0.03, steel, 0, y, 2.8, g);
      for (const s of [-1, 1]) {
        box(0.04, 0.05, 0.22, steel, s * 1, 1.35, 1.05, g);
        box(0.03, 0.6, 0.18, bl, s * 1.07, 1.55, -1.75, g);
        box(0.03, 0.18, 0.6, bl, s * 1.07, 1.55, -1.75, g);
      }
      const c = new T.Mesh(new T.PlaneGeometry(1.6, 0.8), chev);
      c.position.set(0, 1.15, -2.32);
      c.rotation.y = Math.PI;
      g.add(c);
    }
    g.body = new T.Group();
    [...g.children].forEach((c) => g.body.add(c));
    g.add(g.body);
    g.wheels = [];
    for (const x of [-1, 1])
      for (const z of [-1.2, 1.65]) {
        const Z = !amb && z > 0 ? 1.1 : z;
        const wg = new T.Group() as WheelGroup;
        wg.position.set(x * 0.88, 0.43, Z);
        wg.rotation.order = "YXZ";
        wg.front = z > 0;
        for (const [r, d, mt] of [
          [0.43, 0.32, pole],
          [0.25, 0.33, steel],
        ] as Array<[number, number, T.Material]>) {
          const w = new T.Mesh(new T.CylinderGeometry(r, r, d, 24), mt);
          w.rotation.z = Math.PI / 2;
          w.castShadow = true;
          wg.add(w);
        }
        for (const a of [0, 1.05, 2.1]) box(0.02, 0.44, 0.06, pole, x * 0.17, 0, 0, wg).rotation.x = a;
        g.add(wg);
        g.wheels.push(wg);
      }
    const sh = new T.Mesh(new T.PlaneGeometry(3.2, amb ? 6.4 : 4.6), shade);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.04;
    g.add(sh);
    S.add(g);
    return g;
  };

  const traffic = [...Array(small ? 14 : 40)].map((_, i) => ({
    g: car([0x7b8794, 0x2f3b52, 0xd8d8d8, 0x6e2f34, 0xc79a3b][i % 5], false),
    lane: [-100, -80, -60, -40, 20, 60, 80, 100][i % 8],
    o: rnd() * 220,
    v: 4 + rnd() * 5,
    d: i % 2 ? 1 : -1,
    z: i % 4 < 2,
  }));
  const amb = car(0xf4f4f0, true);
  const others = [
    [-80, 0],
    [20, 60],
    [-20, 0],
  ].map((p) => {
    const a = car(0xf4f4f0, true);
    a.position.set(p[0], 0, p[1]);
    return a;
  });

  const route = new T.CurvePath<T.Vector3>();
  const pts = [V(-60, 0, 40), V(0, 0, 40), V(0, 0, -20), V(32, 0, -20), V(32, 0, -24)];
  let last = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const r = Math.min(6, p.distanceTo(pts[i - 1]) / 2, p.distanceTo(pts[i + 1]) / 2);
    const a = p.clone().add(pts[i - 1].clone().sub(p).setLength(r));
    const b = p.clone().add(pts[i + 1].clone().sub(p).setLength(r));
    route.add(new T.LineCurve3(last, a));
    route.add(new T.QuadraticBezierCurve3(a, p, b));
    last = b;
  }
  route.add(new T.LineCurve3(last, pts[pts.length - 1]));
  const L = route.getLength();
  const mauve = new T.MeshBasicMaterial({ color: 0x8c5266 });
  const dash: DashMesh[] = [...Array(90)].map((_, i) => {
    const u = i / 89;
    const p = route.getPointAt(u);
    const b = box(0.7, 0.1, 0.7, mauve, p.x, 0.15, p.z) as unknown as DashMesh;
    b.u = u;
    return b;
  });

  const pin = (x: number, y: number, z: number, c: number) => {
    const g = new T.Group();
    const m = new T.MeshBasicMaterial({ color: c });
    const a = new T.Mesh(new T.ConeGeometry(1, 3, 20), m);
    const b = new T.Mesh(new T.SphereGeometry(1.1, 20, 14), m);
    a.rotation.x = Math.PI;
    b.position.y = 1.8;
    g.add(a, b);
    g.position.set(x, y, z);
    S.add(g);
    return g;
  };
  const inc = pin(0, 6, 40, 0xc65b5b);
  const plus = tex(256, 256, (c) => {
    const d = c.createRadialGradient(128, 128, 50, 128, 128, 128);
    d.addColorStop(0, "rgba(90,170,255,.95)");
    d.addColorStop(1, "rgba(90,170,255,0)");
    c.fillStyle = d;
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = "#1f6fe0";
    c.beginPath();
    c.arc(128, 128, 66, 0, 7);
    c.fill();
    c.strokeStyle = "#fff";
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = "#fff";
    c.fillRect(114, 88, 28, 80);
    c.fillRect(88, 114, 80, 28);
  });
  const hp = hosp.map((h) => {
    const o = new T.Sprite(
      new T.SpriteMaterial({
        map: plus,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    );
    o.position.set(h[0], 19, h[1]);
    o.renderOrder = 12;
    S.add(o);
    const roofMark = new T.Mesh(
      new T.PlaneGeometry(6, 6),
      new T.MeshBasicMaterial({ map: plus, transparent: true, toneMapped: false }),
    );
    roofMark.rotation.x = -Math.PI / 2;
    roofMark.position.set(h[0], 11.45, h[1] - 2);
    S.add(roofMark);
    return o;
  });

  const glows: GlowMaterial[] = [];
  const tube = (c: T.Curve<T.Vector3>, r: number, col: number) => {
    const mk = (rad: number, color: number | T.Color, op: number, order: number) => {
      const m = new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: op,
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        blending: op < 1 ? T.AdditiveBlending : T.NormalBlending,
      }) as GlowMaterial;
      const o = new T.Mesh(new T.TubeGeometry(c, 120, rad, 6), m);
      o.geometry.setDrawRange(0, 0);
      o.renderOrder = order;
      m.base = op;
      glows.push(m);
      S.add(o);
      return o;
    };
    const halo = mk(r * 3, col, 0.35, 10);
    const core = mk(r * 1.4, new T.Color(col).lerp(new T.Color(0xffffff), 0.3), 1, 11) as unknown as T.Mesh & {
      halo: T.Mesh;
    };
    core.halo = halo;
    return core;
  };
  const draw = (o: T.Mesh, p: number) => {
    const halo = (o as unknown as { halo: T.Mesh }).halo as T.Mesh;
    [o, halo].forEach((q) => q.geometry.setDrawRange(0, Math.floor(clamp(p) * 120) * 36));
  };

  const roads = [
    [
      [-80, 0],
      [-60, 0],
      [-60, -40],
      [-50, -40],
    ],
    [
      [20, 60],
      [70, 60],
    ],
    [
      [-20, 0],
      [-20, -20],
      [30, -20],
    ],
  ].map((r) => {
    const c = new T.CurvePath<T.Vector3>();
    for (let i = 1; i < r.length; i++)
      c.add(new T.LineCurve3(V(r[i - 1][0], 0.8, r[i - 1][1]), V(r[i][0], 0.8, r[i][1])));
    return tube(c, 0.6, 0xff6f7d);
  });
  roads.push(tube(route, 0.6, 0xffb347));
  const hub = V(10, 24, 10);
  const node = pin(10, 24, 10, 0xffffff);
  const links = hosp.map(([x, z]) =>
    tube(new T.QuadraticBezierCurve3(hub, V((x + 10) / 2, 55, (z + 10) / 2), V(x, 13, z)), 0.35, 0x9cc4ff),
  );

  const keys: Array<[T.Vector3, T.Vector3] | null> = [
    [V(95, 105, 140), V(0, 0, 0)],
    [V(22, 30, 72), V(-6, 0, 38)],
    null,
    [V(52, 17, 8), V(29, 4, -26)],
    [V(42, 5, -10), V(31, 2, -24)],
    [V(60, 150, 150), V(0, 0, -10)],
    [V(-55, 135, 145), V(8, 0, -10)],
    [V(30, 40, -31.95), V(30, 11.5, -32)],
  ];
  const travel = [0, 0.08, 0.4, 0.75, 1, 1, 1, 1];
  const ease = (t: number) => t * t * (3 - 2 * t);

  const flash = new T.PointLight(0x3366ff, 0.9 * Math.PI, 16, 2);
  flash.position.set(0, 3, 1);
  amb.add(flash);
  S.add(sun.target);

  let lastD = 0;
  let speed = 0;
  let prevS = 0;
  let s = 0;
  let cur = 0;
  const head = V(1, 0, 0);
  const look = V(0, 0, 0);

  const onScroll = () => {
    const y = window.scrollY + window.innerHeight * 0.35;
    let i = 0;
    while (i < secs.length - 1 && y >= secs[i + 1].offsetTop) i++;
    s = i + Math.max(0, Math.min(1, (y - secs[i].offsetTop) / secs[i].offsetHeight));
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  let lastNow = performance.now();
  let time = 0;
  let first = true;
  let raf = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    if (!calm) time += dt;
    const k = first || calm ? 1 : 1 - Math.exp(-dt * 3);
    cur += ((calm ? Math.round(s) : s) - cur) * k;
    const i = Math.min(6, Math.floor(cur));
    const t = clamp(cur - 6);
    const f = i == 6 ? ease(clamp(t / 0.5)) : ease(cur - i);
    const x = cur - i;
    const u = T.MathUtils.lerp(
      travel[i],
      travel[i + 1],
      i == 0 ? x * x : i == 3 ? 1 - (1 - x) * (1 - x) : x,
    );
    const p = route.getPointAt(u);
    const dir = route.getTangentAt(Math.min(u, 0.999));
    amb.position.copy(p);
    amb.rotation.y = Math.atan2(dir.x, dir.z);
    head.lerp(dir, k).normalize();
    const dist = u * L;
    speed += (dist - lastD - speed) * 0.15;
    lastD = dist;
    const d2 = route.getTangentAt(Math.min(0.999, u + 4 / L));
    const turn = Math.atan2(dir.z * d2.x - dir.x * d2.z, dir.x * d2.x + dir.z * d2.z);
    amb.wheels.forEach((w) => {
      w.rotation.x = dist / 0.52;
      w.rotation.y = w.front ? turn * 0.5 : 0;
    });
    amb.body.rotation.z +=
      (turn * 0.06 * Math.min(1, Math.abs(speed) * 3) - amb.body.rotation.z) * 0.1;
    amb.body.rotation.x +=
      (T.MathUtils.clamp((prevS - speed) * 0.3, -0.03, 0.03) - amb.body.rotation.x) * 0.1;
    prevS = speed;
    for (const c of traffic) c.g.wheels.forEach((w) => (w.rotation.x = (time * c.v) / 0.43));

    const chase = [p.clone().addScaledVector(head, -15).setY(10), p.clone().addScaledVector(head, 6).setY(1)];
    const a = keys[i] || chase;
    const b = keys[i + 1] || chase;
    C.position.lerpVectors(a[0], b[0], f);
    look.lerpVectors(a[1], b[1], f);
    if (i == 6) {
      const h = ease(clamp(t / 0.34));
      C.position.x = T.MathUtils.lerp(a[0].x, b[0].x, h);
      C.position.z = T.MathUtils.lerp(a[0].z, b[0].z, h);
      look.lerpVectors(a[1], b[1], h);
    }
    if (small) C.position.sub(look).multiplyScalar(1.3).add(look);
    C.lookAt(look);
    C.updateMatrixWorld();
    const e = Math.max(32, Math.min(125, C.position.distanceTo(look) * 0.75));
    sun.target.position.copy(look).round();
    sun.position.copy(sun.target.position).add(V(-70, 100, 50));
    Object.assign(shadowCam, { left: -e, right: e, top: e, bottom: -e });
    shadowCam.updateProjectionMatrix();
    const dusk = ease(clamp((cur - 4.4) / 0.6));
    R.toneMappingExposure = 1 - 0.55 * dusk;
    fog.near = 120 + 180 * dusk;
    fog.far = 380 + 320 * dusk;
    lit.forEach(([m, r], n) => {
      const on = ease(clamp((cur - 5.05 - n * 0.15) / 0.14));
      m.emissiveIntensity = 2.2 * on;
      (r.material as T.MeshBasicMaterial).opacity = on;
    });
    roads.forEach((o, n) => draw(o, (cur - 5.45 - n * 0.05) / 0.2));
    links.forEach((o, n) => draw(o, (cur - 5.72 - n * 0.05) / 0.18));
    node.visible = cur > 5.65 && t < 0.3;
    const fade = 1 - clamp((t - 0.12) / 0.22);
    glows.forEach((m) => (m.opacity = m.base * fade));
    story.style.setProperty("--shade", "1");
    dash.forEach((dd) => (dd.visible = cur > 0.7 && dd.u >= u && dd.u <= Math.min(1, (cur - 0.7) * 1.5)));
    inc.visible = cur > 0.6 && cur < 3;
    inc.scale.setScalar(1 + 0.12 * Math.sin(time * 4));
    hp.forEach((h, n) => {
      const boost = ease(clamp((cur - 5.05 - n * 0.15) / 0.14));
      (h.material as T.SpriteMaterial).opacity = fade;
      h.visible = fade > 0;
      const z =
        C.position.distanceTo(h.position) *
        (0.085 + 0.025 * boost + (calm ? 0 : 0.006 * Math.sin(time * 3 + n)));
      h.scale.set(z, z, 1);
    });
    others.forEach((o2) => (o2.visible = cur > 4.3));
    for (const a2 of [amb, ...others]) {
      const on = calm || Math.sin(time * 9) > 0;
      a2.l.visible = on;
      a2.r.visible = calm || !on;
    }
    flash.color.setHex(!calm && Math.sin(time * 9) > 0 ? 0x3366ff : 0xff3333);
    for (const c of traffic) {
      const q = (((c.o + time * c.v) % 220) - 110) * c.d;
      if (c.z) {
        c.g.position.set(c.lane + 1.4 * -c.d, 0, q);
        c.g.rotation.y = c.d > 0 ? 0 : Math.PI;
      } else {
        c.g.position.set(q, 0, c.lane + 1.4 * c.d);
        c.g.rotation.y = (c.d * Math.PI) / 2;
      }
    }
    R.render(S, C);
    first = false;
  }
  frame();

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", size);
    window.removeEventListener("scroll", onScroll);
    R.dispose();
    R.domElement.remove();
  };
}

const SECTIONS = [
  {
    id: "story-hero",
    heading: "h1" as const,
    title: "A city never waits for an emergency.",
    body: "Healthcare coordination should never be the reason care gets delayed.",
    status: "Scroll to follow one response.",
  },
  {
    id: "story-decision",
    heading: "h2" as const,
    title: "Every second starts with a decision.",
    body: "A call comes in, the location is marked and a dispatcher activates an ambulance.",
    status: "<b>Illustrative incident.</b> Dispatch assigned.",
  },
  {
    id: "story-route",
    heading: "h2" as const,
    title: "The right response. The right route.",
    body: "The route, destination and nearby hospitals stay in view as the ambulance moves.",
    status: "<b>Illustrative status.</b> En route.",
  },
  {
    id: "story-prealert",
    heading: "h2" as const,
    title: "Care begins before arrival.",
    body: "A pre-alert gives the hospital team time to prepare at the emergency entrance.",
    status: "<b>Illustrative pre-alert.</b> Team preparing.",
  },
  {
    id: "story-handoff",
    heading: "h2" as const,
    title: "Connected from dispatch to handoff.",
    body: "Ambulance coordination passes to hospital care on one timeline.",
    status: "<b>Illustrative timeline.</b> Call, dispatch, arrival, handoff.",
  },
  {
    id: "story-network",
    heading: "h2" as const,
    title: "One connected network. Better coordination.",
    body: "Hospitals, ambulances and dispatch, seen together across the city.",
    status: null,
  },
];

export function StoryScene() {
  const hostRef = useRef<HTMLDivElement>(null);
  const storyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const story = storyRef.current;
    if (!host || !story) return;
    const secs = Array.from(story.querySelectorAll<HTMLElement>(".s"));
    if (secs.length < 6) return;
    return initStory(host, story, secs);
  }, []);

  return (
    <div id="story" ref={storyRef}>
      <div ref={hostRef} className="pointer-events-none fixed inset-0 z-0" aria-hidden />

      {SECTIONS.map((sec) => {
        const Heading = sec.heading;
        return (
          <section key={sec.id} id={sec.id} className="s">
            <div>
              <Heading>{sec.title}</Heading>
              <p>{sec.body}</p>
              {sec.status &&
                (sec.status.startsWith("<b>") ? (
                  <p
                    className="st"
                    dangerouslySetInnerHTML={{ __html: sec.status }}
                  />
                ) : (
                  <p className="st">{sec.status}</p>
                ))}
            </div>
          </section>
        );
      })}

    </div>
  );
}
