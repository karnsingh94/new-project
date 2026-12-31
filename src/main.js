import * as T from "./vendor/three.module.min.js";
const $ = (id) => document.getElementById(id),
  { sin, cos, PI, sqrt, abs, pow, min, max } = Math,
  TAU = PI * 2,
  V = (...a) => new T.Vector3(...a),
  clamp = (x) => max(0, min(1, x)),
  smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x)),
  mix = (a, b, t) => a + (b - a) * t;
const photos = JSON.parse($("memories").textContent),
  reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let renderer,
  scene,
  cam,
  world,
  seed = 5,
  updates = [],
  age = 0,
  chapter = 0,
  auto = false,
  going = false,
  phase = 0,
  begun = 0,
  phone = false,
  shots = [],
  hits = [],
  textures = [],
  previous = 0,
  albumIndex = 0;
const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
  pick = (a) => a[Math.floor(rand() * a.length)];
const mats = new Map(),
  geos = new Map();
function mat(col) {
  if (col?.isMaterial) return col;
  if (!mats.has(col))
    mats.set(
      col,
      col[0] === "!"
        ? new T.MeshBasicMaterial({ color: col.slice(1) })
        : new T.MeshStandardMaterial({ color: col, roughness: 0.79 }),
    );
  return mats.get(col);
}
function geo(k, fn) {
  if (!geos.has(k)) geos.set(k, fn());
  return geos.get(k);
}
const sphere = geo("s", () => new T.SphereGeometry(1, 20, 14)),
  orb = geo("o", () => new T.SphereGeometry(1, 9, 7)),
  cube = geo("c", () => new T.BoxGeometry()),
  plane = geo("p", () => new T.PlaneGeometry());
function put(p, m, x = 0, y = 0, z = 0) {
  p.add(m);
  m.position.set(x, y, z);
  return m;
}
function group(p, x, y, z) {
  return put(p, new T.Group(), x, y, z);
}
function mesh(p, g, c, x, y, z, a = 1, b = 1, d = 1) {
  let o = put(p, new T.Mesh(g, mat(c)), x, y, z);
  o.scale.set(a, b, d);
  return o;
}
function ball(p, c, x, y, z, a, b = a, d = a) {
  return mesh(p, a < 0.14 ? orb : sphere, c, x, y, z, a, b, d);
}
function box(p, c, x, y, z, a, b, d) {
  return mesh(p, cube, c, x, y, z, a, b, d);
}
function cyl(p, c, x, y, z, r, h, t = r, n = 16) {
  let ratio = t / r;
  return mesh(
    p,
    geo("c" + ratio + "-" + n, () => new T.CylinderGeometry(ratio, 1, 1, n)),
    c,
    x,
    y,
    z,
    r,
    h,
    r,
  );
}
function rod(p, c, a, b, r, t = r, n = 9) {
  let s = V(...a),
    e = V(...b),
    u = e.clone().sub(s),
    mid = e.clone().add(s).multiplyScalar(0.5);
  let o = cyl(p, c, ...mid.toArray(), r, u.length(), t, n);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), u.normalize());
  return o;
}
function ring(p, c, x, y, z, r, w) {
  return mesh(
    p,
    geo("r" + r + "," + w, () => new T.TorusGeometry(r, w, 7, 72)),
    c,
    x,
    y,
    z,
  );
}
function canvas(w, h, draw) {
  let el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d"), w, h);
  return el;
}
function texture(el) {
  let t = new T.CanvasTexture(el);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  textures.push(t);
  return t;
}
function decal(p, el, x, y, z, w, h, transparent = true) {
  return mesh(
    p,
    plane,
    new T.MeshBasicMaterial({
      map: texture(el),
      transparent,
      depthWrite: !transparent,
      side: T.DoubleSide,
    }),
    x,
    y,
    z,
    w,
    h,
  );
}
function radial() {
  return canvas(128, 128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let [t, a] of [
      [0, 1],
      [0.09, 0.72],
      [0.23, 0.32],
      [0.52, 0.1],
      [1, 0],
    ])
      g.addColorStop(t, "rgba(255,255,255," + a + ")");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}
const haze = new T.CanvasTexture(radial()),
  sprMat = new Map();
function glow(p, x, y, z, size, col = "#ff9348", strength = 0.65) {
  let k = col + strength;
  if (!sprMat.has(k))
    sprMat.set(
      k,
      new T.SpriteMaterial({
        map: haze,
        color: col,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: strength,
      }),
    );
  let a = put(p, new T.Sprite(sprMat.get(k)), x, y, z);
  a.scale.setScalar(size);
  return a;
}
const shadowMat = new T.MeshBasicMaterial({
  color: "#210d38",
  map: haze,
  transparent: true,
  depthWrite: false,
  opacity: 0.88,
});
function shadow(p, x, y, z, w, h) {
  let o = mesh(p, plane, shadowMat, x, y, z, w, h);
  o.rotation.x = -PI / 2;
  return o;
}
function light(p, x, y, z, col, i, d) {
  return put(p, new T.PointLight(col, i, d, 1.65), x, y, z);
}
function label(p, str, x, y, z, w, h, color = "#fff2ca") {
  return decal(
    p,
    canvas(Math.round((360 * w) / h), 360, (c, W, H) => {
      // Match the surface aspect ratio and size text without squeezing letters.
      c.font = "200px Nunito";
      const size = Math.min(202, (200 * (W * 0.91)) / c.measureText(str).width);
      c.font = size + "px Nunito";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.shadowBlur = 14;
      c.shadowColor = color;
      c.fillStyle = color;
      c.fillText(str, W / 2, H * 0.5);
    }),
    x,
    y,
    z,
    w,
    h,
  );
}
function heart(p, x, y, z, s, c = "#ff507f") {
  const shape = geo("heart", () => {
    let a = new T.Shape();
    a.moveTo(0, -0.93);
    a.bezierCurveTo(-0.25, -0.62, -1, -0.18, -1, 0.35);
    a.bezierCurveTo(-1, 0.97, -0.3, 1.12, 0, 0.55);
    a.bezierCurveTo(0.3, 1.12, 1, 0.97, 1, 0.35);
    a.bezierCurveTo(1, -0.18, 0.25, -0.62, 0, -0.93);
    return new T.ExtrudeGeometry(a, {
      depth: 0.18,
      bevelSize: 0.075,
      bevelThickness: 0.1,
      bevelSegments: 3,
      curveSegments: 10,
    });
  });
  return mesh(p, shape, c, x, y, z, s, s, s);
}
const gold = "#eaa65a",
  dark = "#472136",
  wood = "#984733",
  pink = "!#ff93bd",
  cream = "!#fff4c9",
  sea = "#126080";
function bulb(p, x, y, z, r = 0.065, col = cream, halo = true) {
  ball(p, col, x, y, z, r);
  if (halo)
    glow(p, x, y, z + r, r * 10, col === pink ? "#ff5792" : "#ffb355", 0.78);
}
function wire(p, A, B, sag, count) {
  let prev = A;
  for (let i = 1; i <= count; i++) {
    let f = i / count,
      v = A.map((a, j) => mix(a, B[j], f) - (j === 1 ? sin(PI * f) * sag : 0));
    rod(p, dark, prev, v, 0.016);
    rod(p, dark, v, [v[0], v[1] - 0.095, v[2]], 0.019);
    bulb(p, v[0], v[1] - 0.12, v[2], 0.064, i % 4 === 1 ? pink : cream);
    prev = v;
  }
}
function lantern(p, x, y, z, s = 1) {
  let g = group(p, x, y, z);
  g.scale.setScalar(s);
  cyl(g, dark, 0, 0.06, 0, 0.23, 0.12, 0.2, 8);
  cyl(g, "!#ffe3a1", 0, 0.285, 0, 0.155, 0.38, 0.16, 8);
  cyl(g, dark, 0, 0.545, 0, 0.25, 0.16, 0.07, 8);
  ball(g, gold, 0, 0.63, 0, 0.048);
  for (let i = 0; i < 4; i++)
    cyl(
      g,
      dark,
      0.16 * cos((i * PI) / 2 + 0.6),
      0.28,
      0.16 * sin((i * PI) / 2 + 0.6),
      0.016,
      0.43,
    );
  glow(g, 0, 0.29, 0.15, 1.8, "#ff9637");
  glow(g, 0, 0.06, 0, 1.35, "#ffac3a", 0.4);
  shadow(g, 0, 0.018, 0, 1.6, 1.2);
  return g;
}
function bake(root) {
  // Batch the repeated timbers, leaves and bulbs while keeping moving groups independent.
  root.updateWorldMatrix(true, true);
  let inv = root.matrixWorld.clone().invert(),
    bins = new Map();
  root.traverse((n) => {
    if (
      !n.isMesh ||
      n.isInstancedMesh ||
      n.material.transparent ||
      n.userData.moving
    )
      return;
    let key = n.geometry.uuid + n.material.uuid;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(n);
  });
  for (let list of bins.values()) {
    if (list.length < 3) continue;
    let a = new T.InstancedMesh(
      list[0].geometry,
      list[0].material,
      list.length,
    );
    list.forEach((n, i) => {
      a.setMatrixAt(i, new T.Matrix4().multiplyMatrices(inv, n.matrixWorld));
      n.removeFromParent();
    });
    root.add(a);
  }
}
function clear() {
  let fixed = new Set([...mats.values(), ...sprMat.values(), shadowMat]),
    keep = new Set(geos.values());
  scene?.traverse((obj) => {
    if (obj.geometry && !obj.isSprite && !keep.has(obj.geometry))
      obj.geometry.dispose();
    if (obj.material && !fixed.has(obj.material)) obj.material.dispose();
    if (obj.isInstancedMesh) obj.dispose();
  });
  textures.forEach((t) => t.dispose());
  textures = [];
  updates = [];
  hits = [];
}
function space() {
  scene = new T.Scene();
  world = group(scene);
  scene.fog = new T.FogExp2("#624c9a", 0.014);
  scene.add(new T.HemisphereLight(0xffe7fc, 0xbc708d, 1.55));
  put(scene, new T.DirectionalLight(0xffdfbc, 1.7), 4, 9, 5);
  put(scene, new T.DirectionalLight(0x8d9dff, 2.35), -4, 5, -7);
  const sky = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { t: { value: 0 } },
    vertexShader:
      "varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `
 varying vec3 v;uniform float t;
 void main(){
 vec3 d=normalize(v);float h=max(d.y,0.);
 vec3 c=mix(vec3(.99,.38,.48),vec3(.36,.18,.58),smoothstep(-.05,.11,h));
 c=mix(c,vec3(.056,.05,.25),smoothstep(.055,.34,h));
 c=mix(c,vec3(.019,.016,.095),smoothstep(.23,.65,h));
 float clouds=sin(d.x*8.+sin(d.y*40.)+t*.04)+sin(d.y*75.+d.z*10.)*.32;
 c+=vec3(.17,.04,.13)*max(clouds,0.)*smoothstep(.06,.25,h);
 gl_FragColor=vec4(c,1.);}`,
  });
  mesh(scene, new T.SphereGeometry(170, 50, 32), sky);
  const stars = [],
    colors = [];
  for (let i = 0; i < 2300; i++) {
    let x = rand() * 226 - 113,
      y = rand() * 93 - 2;
    stars.push(x, y, -84);
    colors.push(1, 0.76 + rand() * 0.24, 1);
  }
  let sg = new T.BufferGeometry();
  sg.setAttribute("position", new T.Float32BufferAttribute(stars, 3));
  sg.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const dust = new T.Points(
    sg,
    new T.PointsMaterial({
      size: 0.31,
      transparent: true,
      vertexColors: true,
      fog: false,
    }),
  );
  scene.add(dust);
  const mx =
      chapter === 10
        ? -Math.min(43, cam.aspect * (phone ? 30 : 21))
        : phone
          ? 10
          : 29,
    my = chapter === 10 ? 1.25 : phone ? (chapter === 0 ? 30 : 22) : 20;
  const moon = ball(
    scene,
    new T.MeshBasicMaterial({ color: "#fff8da", fog: false }),
    mx,
    my,
    -66,
    3.15,
  );
  glow(scene, mx, my, -64, 31, "#ffe6bb", 0.54);
  glow(scene, mx, my, -64, 14, "#ffebec", 0.55);
  for (let i = -12; i <= 12; i++)
    ball(
      world,
      pick(["#251d55", "#352069", "#30245a"]),
      i * 5,
      -2,
      -44 - rand() * 9,
      9,
      3 + rand() * 5,
      5,
    );
  const water = new T.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader:
      "varying vec3 v;void main(){v=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}",
    fragmentShader: `
 varying vec3 v;uniform float t;
 float noise(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 void main(){vec2 p=v.xz;
 float f=sin(p.y*13.+p.x*1.3+t*1.7+sin(p.x*3.-t))*.5+.5;
 float b=sin(p.y*19.-p.x*2.-t*1.3+sin(p.y*3.+p.x))*.5+.5;
 float n=f*b;
 float dist=length(p-vec2(0.,-8.));float shore=1.-smoothstep(9.,16.,dist);
 vec3 c=mix(vec3(.045,.12,.34),vec3(.03,.59,.76),shore);
 c+=vec3(.03,.13,.19)*n;
 c+=vec3(.22,.64,.66)*smoothstep(.78,.99,n)*(.25+shore);
 c+=vec3(.62,.41,.47)*pow(n,2.)*exp(-abs(p.x-6.+p.y*.2)*.23);
 c+=vec3(.91,.48,.19)*pow(n,1.6)*exp(-abs(abs(p.x)-2.0)*1.65)*smoothstep(-3.,4.,p.y);
 c=mix(c,vec3(.34,.20,.48),smoothstep(25.,65.,dist));
 gl_FragColor=vec4(c,1.);}`,
  });
  mesh(
    scene,
    plane,
    water,
    0,
    chapter >= 9 ? -2.52 : -0.42,
    0,
    250,
    250,
  ).rotation.x = -PI / 2;
  updates.push((t) => {
    sky.uniforms.t.value = water.uniforms.t.value = t;
    dust.material.opacity = 0.76 + 0.15 * sin(t * 2);
  });
  // tiny floating lights
  let pts = [];
  for (let i = 0; i < 125; i++)
    pts.push(rand() * 33 - 16, rand() * 10, -rand() * 17 + 5);
  let motes = new T.BufferGeometry();
  motes.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  let flies = new T.Points(
    motes,
    new T.PointsMaterial({
      size: 0.057,
      color: "#ffd09f",
      transparent: true,
      opacity: 0.87,
    }),
  );
  scene.add(flies);
  updates.push((t) => {
    flies.position.y = 0.28 * sin(t * 0.7);
    flies.position.x = 0.42 * cos(t * 0.4);
  });
}
function palm(p, x, y, z, h, lean = 0.16) {
  const g = group(p, x, y, z);
  g.scale.setScalar(h / 5);
  for (let i = 0; i < 10; i++)
    rod(
      g,
      i % 2 ? "#793e3b" : "#633040",
      [lean * i * i * 0.05, i * 0.5, 0],
      [lean * (i + 1) ** 2 * 0.05, (i + 1) * 0.5 + 0.04, 0],
      0.22 - i * 0.011,
      0.19 - i * 0.011,
    );
  let head = group(g, lean * 5, 5, 0);
  for (let i = 0; i < 11; i++) {
    let a = group(head);
    a.rotation.y = i * 2.4;
    let u = i % 3 === 0 ? 1.5 : i % 2 ? 0.55 : 1;
    let path = [0, 0, 0];
    const green = pick(["#167465", "#23936f", "#14615b", "#1ca27e", "#126663"]);
    for (let j = 0; j < 6; j++) {
      let f = (j + 1) / 6,
        pt = [f * 2.6, u * sin(f * 2.5) - 1.25 * f * f, 0];
      let leaf = box(
        a,
        green,
        (pt[0] + path[0]) / 2,
        (pt[1] + path[1]) / 2,
        0,
        Math.hypot(pt[0] - path[0], pt[1] - path[1]) + 0.05,
        0.065,
        0.12 + 0.58 * sin(f * PI),
      );
      leaf.rotation.z = Math.atan2(pt[1] - path[1], pt[0] - path[0]);
      path = pt;
    }
  }
  for (let j = 0; j < 3; j++)
    ball(head, "#7e492d", cos(j * 2) * 0.25, -0.16, sin(j * 2) * 0.25, 0.22);
}
function plants(p, x, z, s = 1) {
  let g = group(p, x, 0, z);
  g.scale.setScalar(s);
  for (let j = 0; j < 7; j++) {
    let a = j * 3.66,
      r = rand() * 0.55 + 0.35;
    ball(
      g,
      pick(["#145154", "#187262", "#146863", "#22395c", "#216456"]),
      cos(a) * 0.75,
      0.2,
      sin(a) * 0.5,
      r,
      r * 0.85,
      r,
    );
  }
  for (let j = 0; j < 12; j++) {
    let a = rand() * TAU;
    let m = ball(
      g,
      pick(["#1f9772", "#37a785", "#2a8274"]),
      cos(a) * 1.1,
      0.48,
      sin(a) * 0.9,
      0.113,
      0.45,
      0.1,
    );
    m.rotation.z = -cos(a) * 0.85;
    m.rotation.x = sin(a) * 0.85;
  }
  for (let j = 0; j < 7; j++) {
    let a = j * 2.66;
    ball(
      g,
      pick(["#ff6195", "#ffb195", "#ee5c98", "#ff7897"]),
      cos(a),
      0.76 + rand() * 0.25,
      sin(a) * 0.83,
      0.145,
    );
  }
}
function beach(p, r = 11) {
  let g = group(p, 0, -0.41, -7);
  let ground = cyl(g, "#df9b96", 0, 0, 0, r, 0.82, r * 0.98, 64);
  ground.scale.z *= 0.92;
  for (let i = 0; i < 18; i++) {
    let a = (TAU * i) / 18;
    let x = r * 0.78 * cos(a),
      z = r * 0.75 * sin(a) - 7;
    if (z > 0 && abs(x) < 4) continue;
    if (rand() < 0.6) plants(p, x, z, 0.7 + rand() * 0.6);
    else ball(p, "#4d3d69", x, 0.08, z, 0.6 + rand(), 0.4 + rand(), 1.2);
  }
}
function palms(p) {
  for (let s of [-1, 1]) {
    palm(p, s * 5.5, 0, -3, 5.4, -s * 0.18);
    palm(p, s * 8.1, 0, -6, 4.4, s * 0.12);
    plants(p, s * 4, -0.25);
    plants(p, s * 5.4, -2, 1.3);
    for (let j = 0; j < 5; j++)
      lantern(p, s * (2.8 + j * 0.42), 0, 2 - j * 1.7, 0.8);
  }
}
function perspective(eye, look, fov = 43) {
  cam.fov = fov;
  cam.updateProjectionMatrix();
  cam.position.set(...eye);
  cam.lookAt(...look);
}
function view(d, y = 2.6, target = 1.6, z = 0, wide = 1.3, fov = 43) {
  let k = max(1, wide / cam.aspect);
  perspective([0, y + (k - 1) * 0.53, z + d * k], [0, target, z], fov);
}
// Two original miniature characters. Local +Z is the face direction.
function person(p, girl) {
  let g = group(p),
    body = group(g),
    head = group(body, 0, 1.78, 0),
    hair = girl ? "#281326" : "#241728",
    skin = girl ? "#efac86" : "#d58b60",
    shirt = girl ? "#e34470" : "#efe4d6",
    legs = [],
    arms = [];
  const base = shadow(g, 0, 0.01, 0, 1.92, 1.02);
  for (let s of [-1, 1]) {
    let leg = group(body, s * 0.17, 0.66, 0);
    legs.push(leg);
    cyl(leg, girl ? skin : "#30345b", 0, -0.24, 0, 0.115, 0.46, 0.125);
    cyl(leg, girl ? "#fff1dd" : "#252441", 0, -0.415, 0, 0.122, 0.16);
    ball(
      leg,
      girl ? "#ff97a0" : "#ede5ec",
      0,
      -0.54,
      0.055,
      0.157,
      0.114,
      0.24,
    );
    ball(leg, "#ffefe6", 0, -0.6, 0.052, 0.158, 0.052, 0.237);
    let arm = group(body, s * 0.355, 1.08, 0);
    arms.push(arm);
    ball(arm, shirt, 0, -0.145, 0, 0.142, 0.238, 0.153);
    ball(arm, girl ? skin : shirt, 0, -0.35, 0, 0.098, 0.21, 0.109);
    ball(arm, skin, 0, -0.54, 0.015, 0.12, 0.124, 0.13);
    ball(head, skin, s * 0.56, -0.075, 0.01, 0.116, 0.144, 0.1);
    if (girl) ball(head, gold, s * 0.61, -0.19, 0.08, 0.046);
  }
  ball(body, shirt, 0, 0.883, 0, 0.41, 0.435, 0.295);
  if (girl) {
    cyl(body, "#ed4a76", 0, 0.71, 0, 0.488, 0.41, 0.297, 32);
    cyl(body, "#ffadc2", 0, 0.533, 0, 0.49, 0.065, 0.484, 32);
    cyl(body, "#ffe2cc", 0, 0.888, 0, 0.36, 0.06, 0.35);
    ball(head, hair, 0, -0.18, -0.3, 0.67, 0.934, 0.37);
    for (let i = -2; i <= 2; i++)
      ball(
        head,
        hair,
        i * 0.202,
        -0.29,
        -0.46,
        0.215,
        0.79 - abs(i) * 0.07,
        0.237,
      );
  } else {
    ball(body, "#e5cfc7", 0, 1.11, -0.195, 0.415, 0.234, 0.24);
    ball(body, "#f6ece6", 0, 0.995, -0.297, 0.33, 0.248, 0.137);
    cyl(body, "#d0c9d4", 0, 0.624, 0, 0.35, 0.08);
    heart(body, -0.152, 0.988, 0.28, 0.075, "#db3266");
  }
  ball(head, skin, 0, 0, 0, 0.608, 0.614, 0.56);
  ball(head, hair, 0, 0.18, -0.102, 0.662, 0.58, 0.582);
  for (let s of [-1, 1]) {
    ball(head, "#30192a", s * 0.213, -0.024, 0.523, 0.052, 0.084, 0.037);
    ball(head, "!#fffbdd", s * 0.213 + 0.015, 0.002, 0.554, 0.014);
    ball(
      head,
      "#e97b75",
      s * 0.344,
      -0.134,
      0.444,
      0.093,
      0.047,
      0.035,
    ).rotation.y = s * 0.52;
    let brow = ball(head, hair, s * 0.214, 0.123, 0.527, 0.082, 0.018, 0.019);
    brow.rotation.z = -s * 0.13;
    if (girl) {
      ball(head, hair, s * 0.525, -0.13, 0.1, 0.147, 0.585, 0.275);
      let a = ball(head, hair, s * 0.3, 0.418, 0.331, 0.374, 0.185, 0.16);
      a.rotation.z = -s * 0.55;
    }
  }
  for (let i = 0; i < 8; i++) {
    let a = (i - 4) * 0.032,
      b = a + 0.032;
    rod(
      head,
      "#762f42",
      [a, -0.218 + a * a * 2, 0.529 - abs(a) * 0.09],
      [b, -0.218 + b * b * 2, 0.529 - abs(b) * 0.09],
      0.013,
    );
  }
  if (!girl) {
    for (let i = -3; i <= 3; i++) {
      let a = ball(
        head,
        hair,
        i * 0.151,
        0.49 - abs(i) * 0.039,
        0.24,
        0.23,
        0.271,
        0.257,
      );
      a.rotation.z = -0.5;
    }
    for (let s of [-1, 1])
      ball(head, hair, s * 0.504, 0.24, 0.154, 0.13, 0.282, 0.223);
  } else {
    let bow = group(head, 0.415, 0.42, -0.553);
    bow.rotation.z = -0.23;
    for (let s of [-1, 1]) {
      let r = ball(bow, "#ff729d", s * 0.132, 0, 0, 0.144, 0.124, 0.074);
      r.rotation.z = s * 0.38;
      rod(bow, "#ff779f", [0, 0, 0], [s * 0.104, -0.24, 0], 0.042, 0.06);
    }
    ball(bow, "#ffd0cf", 0, 0, -0.04, 0.075);
    for (let i = 0; i < 5; i++)
      ball(
        head,
        "#fff1c9",
        0.43 + 0.088 * cos((i * TAU) / 5),
        0.335 + 0.088 * sin((i * TAU) / 5),
        0.426,
        0.056,
      );
    ball(head, gold, 0.43, 0.335, 0.472, 0.044);
  }
  return { g, body, head, arms, legs, base };
}
function couple(p, x, y, z, mode = "back", scale = 1) {
  const pair = group(p, x, y, z);
  pair.scale.setScalar(scale);
  let figures = [person(pair, false), person(pair, true)];
  for (let i = 0; i < 2; i++) {
    let { g, body, head, legs, arms, base } = figures[i],
      s = i ? 1 : -1,
      behind = ["back", "walk", "movie"].includes(mode),
      seat = ["movie", "swing", "ride"].includes(mode);
    if (i) g.scale.setScalar(0.955);
    g.position.x =
      s * (mode === "hug" ? 0.535 : mode === "dance" ? 0.83 : 0.605);
    g.rotation.y = behind
      ? PI + s * 0.095
      : mode === "hug"
        ? -s * 1.33
        : mode === "dance"
          ? -s * 0.89
          : -s * 0.123;
    head.rotation.z = s * 0.07;
    if (seat) {
      body.position.y = -0.57;
      base.visible = false;
      legs.forEach((l) => (l.rotation.x = -1.3));
    }
    if (mode === "hug") {
      arms.forEach((a, j) => {
        a.rotation.x = -1.58;
        a.rotation.z = (j ? 1 : -1) * 0.36;
      });
      head.rotation.z = s * 0.18;
    } else if (mode === "dance") {
      arms.forEach((a, j) => {
        a.rotation.x = -1.26;
        a.rotation.z = (j ? 1 : -1) * 0.24;
      });
    } else {
      let a = arms[behind ? i : 1 - i];
      a.rotation.z = (behind ? s : -s) * 0.46;
      a.rotation.x = -0.14;
      arms[behind ? 1 - i : i].rotation.z = (behind ? -s : s) * 0.17;
    }
    updates.push((t, dt) => {
      let w = mode === "walk" && phase === 1 ? 1 : 0;
      body.position.y =
        (seat ? -0.57 : 0) +
        0.019 * sin(t * 2.4 + i) +
        w * 0.055 * abs(sin(t * 7));
      head.rotation.y = 0.11 * sin(t * 1.32 + i);
      if (!seat) {
        legs[0].rotation.x = w * 0.56 * sin(t * 7);
        legs[1].rotation.x = -legs[0].rotation.x;
      }
      if (mode === "swing") {
        const beat = reduce ? 0 : sin(t * 1.56);
        legs.forEach(
          (leg, j) =>
            (leg.rotation.x = -1.22 + 0.29 * beat + 0.06 * sin(2 * t + j + i)),
        );
        body.rotation.x = -0.085 * beat;
        head.rotation.y = -s * 0.21 + 0.13 * cos(t * 1.65);
        arms[i].rotation.z = s * 1.52;
      }
      if (mode === "dance") {
        body.position.y += 0.105 * abs(sin(t * 3));
        body.rotation.z = 0.1 * sin(t * 3);
        legs[0].rotation.x = 0.35 * sin(t * 3);
        legs[1].rotation.x = -legs[0].rotation.x;
        head.rotation.z = 0.145 * sin(t * 3 + i);
      }
      if (mode === "hug") pair.rotation.y = 0.45 * sin(t * 0.78);
    });
  }
  return pair;
}
function ferris(p, x, y, z, r = 4, ride = false) {
  let base = group(p, x, y, z),
    spider = group(scene, x, y + r + 0.45, z);
  for (let s of [-1, 1]) {
    rod(base, "#745084", [s * r * 0.52, 0, 0.6], [0, r + 0.45, 0], 0.14);
    rod(base, "#674978", [s * r * 0.52, 0, -0.6], [0, r + 0.45, 0], 0.14);
  }
  for (let s of [-1, 1]) {
    ring(spider, "!#ffa9df", 0, 0, s * 0.38, r, 0.056);
    ring(spider, "!#ac89ff", 0, 0, s * 0.38, r * 0.91, 0.039);
  }
  let cars = [];
  for (let i = 0; i < 12; i++) {
    let a = (TAU * i) / 12;
    rod(
      spider,
      i % 2 ? pink : "!#abccff",
      [0, 0, 0],
      [r * cos(a), r * sin(a), 0],
      0.026,
    );
    bulb(spider, r * cos(a), r * sin(a), 0.44, 0.104, i % 2 ? cream : pink);
    let car = group(spider, r * cos(a), r * sin(a), 0);
    cars.push(car);
    let size = ride ? 0.84 : 0.43;
    car.scale.setScalar(size);
    box(car, i % 2 ? "#943b72" : "#56477e", 0, -0.93, 0, 1.76, 0.65, 1.1);
    box(car, pink, 0, -0.62, 0, 1.8, 0.055, 1.12);
    for (let s of [-1, 1])
      rod(car, gold, [s * 0.79, -0.94, 0], [s * 0.79, 0.48, 0], 0.05);
    cyl(car, i % 2 ? cream : pink, 0, 0.55, 0, 1.14, 0.18, 0.8);
  }
  ball(spider, cream, 0, 0, 0.47, 0.33);
  heart(spider, 0, 0, 0.86, 0.25, pink);
  cars.forEach(bake);
  updates.push((t) => {
    spider.rotation.z = t * (ride ? 0.19 : 0.098);
    cars.forEach((c) => (c.rotation.z = -spider.rotation.z));
  });
  return spider;
}
function cabin(p, x, y, z, k = 1) {
  let g = group(p, x, y, z);
  g.scale.setScalar(k);
  box(g, "#602334", 0, 1.7, 0, 5.65, 3.4, 3);
  for (let j = -1; j <= 1; j++) {
    box(g, "#381833", j * 1.85, 1.45, 1.54, 1.53, 2.9, 0.15);
    if (j) {
      box(g, "!#ffd294", j * 1.85, 1.86, 1.64, 1.33, 1.75, 0.07);
      box(g, wood, j * 1.85, 1.86, 1.71, 1.36, 0.065, 0.09);
      box(g, wood, j * 1.85, 1.86, 1.71, 0.055, 1.75, 0.09);
      glow(g, j * 1.85, 1.85, 1.8, 3.2, "#ff8639", 0.36);
    } else {
      box(g, "#862b42", 0, 1.4, 1.64, 1.31, 2.8, 0.12);
      heart(g, 0, 1.82, 1.73, 0.3, pink);
      ball(g, gold, 0.47, 1.3, 1.76, 0.065);
    }
  }
  for (let s of [-1, 1]) {
    for (let j = 0; j < 11; j++)
      box(
        g,
        "#72283f",
        s * 0.135 * j,
        3.5 + j * 0.15,
        0,
        5.6 - j * 0.52,
        0.17,
        3,
      );
    let roof = box(g, "#40203e", s * 1.56, 4.13, 0, 3.79, 0.29, 4.3);
    roof.rotation.z = -s * 0.49;
    for (let i = 0; i < 12; i++)
      bulb(g, s * i * 0.28, 5 - i * 0.15, 2.17, 0.08, i % 3 ? cream : pink);
    plants(g, s * 2.4, 2.1, 0.85);
    lantern(g, s * 1.16, 0.1, 2.25, 1.12);
  }
  box(g, wood, 0, 0.01, 1.95, 5.95, 0.24, 1.7);
  label(g, "Love", 0, 3.63, 2.19, 2.55, 1.13, "#fff2b2");
  heart(g, 0, 4.27, 2.14, 0.15, pink);
}
function arch(p, x, y, z, rad) {
  for (let i = 0; i < 40; i++) {
    const a = (i * PI) / 40,
      b = ((i + 1) * PI) / 40;
    rod(
      p,
      gold,
      [x + cos(a) * rad, y + sin(a) * rad, z],
      [x + cos(b) * rad, y + sin(b) * rad, z],
      0.06,
    );
    bulb(
      p,
      x + cos(a) * rad,
      y + sin(a) * rad,
      z + 0.08,
      0.07,
      i % 5 ? cream : pink,
    );
  }
}
function sign(p, y, z, w = 7.35) {
  let g = group(p, 0, y, z);
  let el = canvas(1600, 510, (c, w, h) => {
    c.beginPath();
    c.roundRect(22, 25, w - 44, h - 50, 170);
    let grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#853f3e");
    grad.addColorStop(0.4, "#582535");
    grad.addColorStop(1, "#35152b");
    c.fillStyle = grad;
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 55; i++) {
      c.strokeStyle = "rgba(255,183,91,.07)";
      c.lineWidth = rand() * 5;
      c.beginPath();
      c.moveTo(0, i * 10);
      c.bezierCurveTo(
        520,
        i * 10 + rand() * 55,
        865,
        i * 10 - 49,
        1599,
        i * 10 + 4,
      );
      c.stroke();
    }
    c.restore();
    for (let j of [27, 48]) {
      c.beginPath();
      c.roundRect(j, j, w - j * 2, h - j * 2, 187 - j);
      c.lineWidth = j == 27 ? 16 : 4;
      c.strokeStyle = j == 27 ? "#bb713b" : "#ffc479";
      c.stroke();
    }
    c.fillStyle = "#ffd49e";
    c.textAlign = "center";
    c.font = "53px Nunito";
    c.fillText("W E L C O M E   T O", 800, 149);
    c.fillStyle = "#fff1b9";
    c.shadowColor = "#ff9253";
    c.shadowBlur = 9;
    c.font = "181px Nunito";
    c.fillText("Laddu & Habu", 800, 350, 1400);
    c.font = "47px Nunito";
    c.fillStyle = "#ffb9c5";
    c.fillText("—  ♥  —", 800, 436);
  });
  decal(g, el, 0, 0, 0.255, w, w * 0.319);
  for (let s of [-1, 1]) {
    cyl(p, wood, s * w * 0.421, y * 0.5, z, 0.16, y + 0.36, 0.17);
    for (let j = 0; j < 5; j++) {
      cyl(p, gold, s * w * 0.421, y * 0.5 + 0.095 * j, z, 0.17, 0.046);
      ball(
        p,
        "#18765c",
        s * w * 0.421 + 0.19 * sin(j * 2),
        1 + j * 0.49,
        z + 0.16,
        0.2,
        0.14,
        0.12,
      );
    }
    plants(p, s * w * 0.43, z + 0.08, 0.87);
  }
  for (let j = -11; j <= 11; j++) {
    let u = j / 11;
    bulb(
      g,
      u * w * 0.436,
      w * (0.142 - 0.043 * u ** 6),
      0.33,
      0.071,
      j % 4 ? cream : pink,
    );
  }
  heart(g, 0, w * 0.161, 0.35, 0.335, "!#ff6688");
  glow(g, 0, w * 0.169, 0.2, 1.6, "#ff497f");
}
function dock() {
  beach(world, 11);
  let mobile = phone;
  let high = mobile ? (cam.aspect > 0.69 ? 5.31 : 6.1) : 4.72;
  let bridge = group(world);
  for (let i = 0; i < 52; i++) {
    let z = i * 0.48 - 2;
    box(
      bridge,
      pick(["#a95741", "#c5774c", "#ac6348", "#ae5b40"]),
      0,
      0.026,
      z,
      3.72,
      0.15,
      0.456,
    );
    for (let s of [-1, 1]) {
      ball(bridge, dark, s * 1.52, 0.107, z, 0.035, 0.012, 0.035);
      if (i % 4 === 1) {
        cyl(bridge, wood, s * 1.81, 0.03, z, 0.164, 1.57);
        cyl(bridge, gold, s * 1.81, 0.68, z, 0.179, 0.075);
        lantern(bridge, s * 1.81, 0.81, z, 0.89);
      }
    }
  }
  for (let s of [-1, 1]) {
    palm(world, s * 5.3, 0, -3.62, 6.18, -s * 0.2);
    palm(world, s * 8.3, 0, -3.9, 5, s * 0.1);
    for (let k = 0; k < 6; k++) {
      lantern(world, s * (2.2 + 0.49 * k), 0.03, -1.2 - k * 0.77, 0.89);
      plants(world, s * (3.4 + 0.85 * k), -0.08 - k * 0.6, 0.76 + rand() * 0.5);
    }
    wire(
      world,
      [s * 3.14, high + 0.39, 0.12],
      [s * 8, high + 1.22, 4.3],
      1.05,
      13,
    );
    wire(world, [s * 2.87, high - 0.65, 0.11], [s * 8.2, 3.7, -5], 0.8, 11);
  }
  sign(world, high, 0.12, mobile ? 7.65 : 7.08);
  cabin(world, -7.4, 0.02, -6, 1.02);
  ferris(world, 7.5, 0, -7, 3.95);
  arch(world, 0, 0, -7, 3.35);
  for (let j = 0; j < 32; j++) {
    let f = (TAU * j) / 32;
    bulb(world, 2.12 * cos(f), 0.08, -4 + 1.45 * sin(f), 0.074, pink);
  }
  let pair = couple(scene, 0, 0.122, 4, "walk", 1.05);
  light(scene, 0, 2.2, 6, "#ff9847", 7, 8);
  light(scene, 0, 2, 1, "#ff8b92", 8, 8);
  updates.push((t, dt) => {
    let f = phase ? smooth((t - begun) / 2.65) : 0,
      asp = cam.aspect;
    let narrow = clamp((1.13 - asp) / 0.59),
      d = max(13.85, 9.65 / asp),
      height = mix(2.55, 2.45, narrow);
    let dist = mix(9.65, 9.3, narrow) * max(1, 0.43 / asp);
    pair.position.z = mix(d - dist, -2.8, f);
    perspective(
      [sin(t * 0.36) * 0.14, mix(height, 2.26, f), mix(d, 4.55, f)],
      [0, mix(mobile ? 2.65 : 1.95, 1.55, f), mix(0, -5, f)],
      mix(39, 47, narrow),
    );
  });
}
// Five picture frames use the embedded photos or hand-drawn storybook postcards.
const lines = [
  "The night we found our island",
  "A sky full of wishes",
  "A sea of stars",
  "One more dance",
  "Midnight, together",
];
function postcard(n) {
  return canvas(840, 990, (c, W, H) => {
    let colors = [
      ["#161640", "#ef7897"],
      ["#411b62", "#ff935c"],
      ["#102251", "#5bc6d3"],
      ["#331452", "#fb769b"],
      ["#250d48", "#6d68df"],
    ][n];
    let sky = c.createLinearGradient(0, 0, 0, 800);
    sky.addColorStop(0, colors[0]);
    sky.addColorStop(1, colors[1]);
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);
    function oval(x, y, a, b, col) {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(x, y, a, b, 0, 0, TAU);
      c.fill();
    }
    function line(x, y, a, b, w, col) {
      c.beginPath();
      c.lineWidth = w;
      c.strokeStyle = col;
      c.moveTo(x, y);
      c.lineTo(a, b);
      c.stroke();
    }
    for (let i = 0; i < 155; i++)
      oval(rand() * W, rand() * 710, rand() * 3, 2, "#fff5d9");
    c.shadowColor = "#ffc5a3";
    c.shadowBlur = 48;
    oval([565, 260, 401, 530, 392][n], 244, 112, 112, "#fff2be");
    c.shadowBlur = 0;
    if (n === 1 || n === 4)
      for (let x of [125, 721])
        for (let i = 0; i < 28; i++) {
          let a = (TAU * i) / 28,
            r = rand() * 105 + 60;
          line(
            x + cos(a) * r * 0.34,
            279 + sin(a) * r * 0.34,
            x + cos(a) * r,
            279 + sin(a) * r,
            4,
            "#ffb592",
          );
        }
    if (n === 3)
      for (let i = 0; i < 26; i++) {
        let a = (TAU * i) / 26;
        line(175, 306, 175 + cos(a) * 185, 306 + sin(a) * 185, 3, "#ffa1cb");
        oval(175 + cos(a) * 185, 306 + sin(a) * 185, 9, 9, "#ffebae");
      }
    for (let i = 0; i < 12; i++)
      oval(i * 87, 690, 138, rand() * 142 + 52, "#483253");
    c.fillStyle = colors[0];
    c.fillRect(0, 680, 840, 310);
    for (let i = 0; i < 130; i++)
      oval(rand() * W, 680 + rand() * 310, rand() * 39, 2, "#f2ccee66");
    oval(420, 994, 560, 172, "#160f30");
    if (n === 0 || n === 2) {
      for (let s of [1, -1]) {
        let x = s === 1 ? 770 : 70;
        line(x, 410, x + s * 72, 960, 32, "#161030");
        for (let i = 0; i < 13; i++) {
          let a = (i * TAU) / 13;
          c.save();
          c.translate(x, 410);
          c.rotate(a);
          oval(106, 0, 108, 18, "#171332");
          c.restore();
        }
      }
    }
    c.lineCap = "round";
    for (let i = 0; i < 2; i++) {
      let x = i ? 515 : 330,
        y = i ? 530 : 505,
        hair = "#23152e";
      for (let s of [-1, 1]) {
        line(x + 31 * s, 728, x + 32 * s, 861, 41, i ? "#dc8c76" : "#252346");
        oval(x + 32 * s, 866, 30, 15, "#ffeddb");
      }
      oval(x, 702, 95, 117, i ? "#e44a72" : "#ffead1");
      if (i) oval(x, 584, 113, 168, hair);
      oval(x, y, 119, 121, hair);
      if (!i)
        for (let j = -2; j <= 2; j++)
          oval(x + j * 39, y - 73 + abs(j) * 12, 44, 58, hair);
      if (i) {
        oval(x + 40, y - 33, 31, 24, "#ff91ab");
        oval(x + 96, y - 40, 29, 23, "#ff91ab");
      }
      line(x + (i ? -1 : 1) * 56, 675, 423, 752, 34, i ? "#eb5476" : "#ffe6cd");
    }
    c.fillStyle = "#fff3d8";
    c.font = "50px Nunito";
    c.textAlign = "center";
    c.fillText(lines[n], 420, 951, 760);
  });
}
let thumbs = [];
async function loadPhotos() {
  for (let i = 0; i < 5; i++) {
    let im;
    if (photos[i]) {
      const img = new Image();
      img.src = photos[i];
      try {
        await img.decode();
        im = img;
      } catch {
        photos[i] = null;
      }
    }
    if (!im) im = postcard(i);
    shots[i] = photos[i] || im.toDataURL("image/jpeg", 0.92);
    thumbs[i] = im;
  }
}
function fitted(i, w, h, contain = false) {
  return canvas(w, h, (c) => {
    let im = thumbs[i],
      f = (contain ? min : max)(w / im.width, h / im.height);
    c.fillStyle = "#170f31";
    c.fillRect(0, 0, w, h);
    c.drawImage(
      im,
      (w - im.width * f) / 2,
      (h - im.height * f) / 2,
      im.width * f,
      im.height * f,
    );
  });
}
function heartBeach() {
  beach(world);
  palms(world);
  for (let i = 0; i < 66; i++) {
    let a = (TAU * i) / 66;
    let x = 3.25 * pow(sin(a), 3),
      z = -0.16 * (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a));
    bulb(world, x, 0.08, z, 0.098, "!#fff1de");
    glow(world, x, 0.08, z, 0.76, "#ff4882");
  }
  wire(world, [-5.5, 5, -3], [5.5, 5, -3], 0.94, 22);
  wire(world, [-5.5, 4.5, -3], [0, 3.6, -6], 0.76, 13);
  wire(world, [0, 3.6, -6], [5.5, 4.5, -3], 0.76, 13);
  light(scene, 0, 1.2, 0.4, "#ff527b", 14, 8);
  let pair = couple(scene, 0, 0.04, 0, "hug", 1.06);
  for (let i = 0; i < 14; i++) {
    let h = heart(scene, 0, 0, 0, 0.098, i % 2 ? pink : "!#ff4778");
    updates.push((t) => {
      let k = (i / 14 + t * 0.2) % 1;
      h.position.set(
        sin(i * 9 + t * 0.75) * (1 + k * 1.45),
        k * 3.9 + 0.75,
        -0.5 + cos(i) * 0.65,
      );
      h.scale.setScalar(0.11 * sin(PI * k));
      h.rotation.y = t * 0.6;
    });
  }
  updates.push((t) => {
    let n = max(1, 1.12 / cam.aspect);
    perspective([sin(t * 0.35) * 1.7, 3.85 * n, 7.2 * n], [0, 1.55, 0], 44);
  });
}
function cinema() {
  beach(world, 13.8);
  palms(world);
  let g = group(world, 0, 0, -2.1);
  box(g, wood, 0, 2.64, 0, 8.1, 4.83, 0.39);
  box(g, dark, 0, 2.78, 0.22, 7.36, 4.25, 0.11);
  for (let s of [-1, 1]) {
    box(g, "#190f24", s * 3.38, 1.76, 0.46, 0.69, 2.66, 0.49);
    for (let j = 0; j < 2; j++) {
      ball(g, "#32233c", s * 3.38, 1.25 + j, 0.713, 0.267, 0.26, 0.1);
      ring(g, pink, s * 3.38, 1.25 + j, 0.793, 0.207, 0.019);
    }
    for (let i = 0; i < 13; i++) {
      ball(
        g,
        pick(["#1c705d", "#3e955b", "#146052"]),
        s * 4,
        0.8 + i * 0.35,
        0.14,
        0.33,
        0.34,
        0.23,
      );
      bulb(g, s * 4, 0.8 + i * 0.35, 0.38, 0.083, i % 3 ? cream : pink);
    }
    lantern(world, s * 1.7, 0, 2, 0.95);
  }
  box(g, wood, 0, 0.23, 0.69, 8.7, 0.4, 1.72);
  heart(g, 0, 5.37, 0.12, 0.48, pink);
  glow(g, 0, 5.37, 0.3, 2.46, "#ff67a9");
  wire(g, [-4, 5.43, 0.46], [4, 5.43, 0.46], 0.51, 20);
  const film = Array.from({ length: 5 }, (_, i) =>
    decal(
      scene,
      fitted(i, 1080, 615, true),
      0,
      2.84,
      -1.79 + i * 0.002,
      5.9,
      3.36,
    ),
  );
  let fire = group(scene, 1.86, 0, 1.34);
  for (let j = 0; j < 7; j++) {
    let f = group(fire);
    f.rotation.y = (j * TAU) / 7;
    rod(f, wood, [0, 0.02, 0.69], [0, 0.31, -0.32], 0.101);
    ball(f, "#534060", 0, 0.099, 0.75, 0.19, 0.12, 0.21);
    let flame = cyl(
      f,
      j % 2 ? "!#ffd267" : "!#ff683d",
      0.08,
      0.58,
      0.13,
      0.235,
      1,
      0.008,
      6,
    );
    updates.push(
      (t) => (flame.scale.y = 0.62 + sin(j + t * 6) * 0.31 + rand() * 0.19),
    );
  }
  glow(fire, 0, 0.49, 0, 3, "#ff8531");
  light(scene, 1.86, 0.88, 1.3, "#ff7937", 7, 5);
  box(world, wood, 0, 0.34, 4.36, 3.7, 0.62, 0.86);
  couple(scene, 0, 0.67, 4.23, "movie", 0.91);
  updates.push((t) => {
    let k = (age * 0.56) % 5;
    film.forEach((m, i) => {
      m.visible = i === Math.floor(k) || i === (Math.floor(k) + 1) % 5;
      m.material.opacity =
        i === Math.floor(k)
          ? 1 - smooth(((k % 1) - 0.8) * 5)
          : smooth(((k % 1) - 0.8) * 5);
    });
    view(12.6, 4.95, 1.88, 0, 0.85, 42);
  });
}
let higher = false;
function swing() {
  beach(world);
  palms(world);
  ferris(world, -7, 0, -9, 3.72);
  const top = 4.85,
    length = 3.8,
    seat = group(scene);
  const rails = [];
  const shade = shadow(scene, 0, 0.028, 0, 4.6, 2);
  box(world, wood, 0, top, 0, 5.76, 0.35, 0.42);
  box(world, gold, 0, top + 0.16, 0, 5.84, 0.06, 0.46);
  wire(world, [-2.79, top + 0.1, 0.28], [2.79, top + 0.1, 0.28], 0.46, 17);
  heart(world, 0, top + 0.19, 0.23, 0.33, pink);
  glow(world, 0, top + 0.2, 0.34, 1.68, "#ff3875");
  for (const side of [-1, 1]) {
    const x = side * 2.43;
    for (const z of [-1, 1]) {
      rod(world, wood, [x, 0.04, z * 0.89], [x, top, 0], 0.138, 0.123);
      cyl(world, gold, x, 0.1, z * 0.89, 0.182, 0.22);
    }
    plants(world, x + 0.29 * side, -0.1, 0.82);
    lantern(world, x, 0.05, 1.3, 1.1);
    for (let i = 0; i < 12; i++) {
      const h = 1.02 + i * 0.305;
      const front = 0.92 * (1 - h / top);
      ball(
        world,
        "#2a805a",
        x + 0.12 * cos(i * 1.5),
        h,
        front + 0.12,
        0.15,
        0.19,
        0.11,
      );
      if (i % 2) {
        for (let j = 0; j < 5; j++) {
          const angle = (TAU * j) / 5;
          ball(
            world,
            i % 4 === 1 ? "#ff80a8" : "#ffefe5",
            x + 0.118 * cos(angle),
            h + 0.118 * sin(angle),
            front + 0.24,
            0.094,
            0.094,
            0.063,
          );
        }
        bulb(world, x, h, front + 0.29, 0.075, cream);
      }
    }
    const rope = group(scene, side * 1.43, top - 0.09, 0);
    rails.push(rope);
    ring(world, gold, side * 1.43, top - 0.1, 0.01, 0.14, 0.044);
    rod(rope, "#e2b074", [0, 0, 0], [0, -length + 0.62, 0], 0.046);
    for (let j = 0; j < 9; j++) {
      let y = -0.25 - j * 0.31;
      cyl(rope, gold, 0, y, 0, 0.069, 0.052);
      if (!(j % 2)) bulb(rope, 0, y - 0.08, 0.04, 0.057, j % 4 ? cream : pink);
    }
    for (const z of [-1, 1])
      rod(seat, gold, [side * 1.43, 0.62, 0], [side * 1.43, 0, z * 0.5], 0.038);
    box(seat, wood, side * 1.47, 0.36, 0, 0.14, 0.12, 1.04);
    for (const z of [-1, 1])
      cyl(seat, wood, side * 1.47, 0.19, z * 0.41, 0.054, 0.42);
  }
  box(seat, wood, 0, 0, 0, 3.23, 0.18, 1.24);
  box(seat, gold, 0, 0.014, 0.626, 3.19, 0.043, 0.033);
  box(seat, "#db526d", 0, 0.15, 0, 2.91, 0.16, 1.13);
  for (let i = 0; i < 3; i++)
    box(seat, wood, 0, 0.29 + i * 0.24, -0.56, 3, 0.18, 0.11);
  couple(seat, 0, 0.238, 0.04, "swing", 1.05);
  light(scene, 0, 3.8, 2, "#ffc789", 5, 6);
  // Pendulum motion. Split ropes hold the seat level under the two pivots.
  let amplitude = 0.46,
    anglePhase = 0;
  updates.push((t, dt) => {
    const moving = !reduce || higher;
    amplitude +=
      ((higher ? 0.68 : 0.46) - amplitude) * (1 - Math.exp(-dt * 2.6));
    if (moving)
      anglePhase += dt * sqrt(9.81 / length) * (1 - amplitude ** 2 / 16);
    const a = amplitude * sin(anglePhase);
    rails.forEach((r) => (r.rotation.x = a));
    seat.position.set(0, top - 0.09 - length * cos(a), -length * sin(a));
    shade.position.z = seat.position.z;
    shade.scale.x = 4.7 - 0.65 * abs(a);
    const yaw = (phone ? 0.36 : 0.52) * cos(t * 0.48);
    const radius = max(9.45, 7.38 / cam.aspect);
    perspective(
      [radius * sin(yaw), 3.38 + 0.39 * sin(t * 0.61), radius * cos(yaw)],
      [0, 2.29, 0],
      43,
    );
  });
}
function house() {
  beach(world);
  palms(world);
  cabin(world, 0, 0, -3, 1.22);
  for (let i = 0; i < 8; i++) {
    box(world, "#b96849", 0, 0.025, i * 0.6 - 1, 3.2, 0.07, 0.55);
    if (i % 2 === 0)
      for (let s of [-1, 1]) lantern(world, s * 1.67, 0, i * 0.6 - 1);
  }
  let pair = couple(scene, 0, 0.08, 2.15, "walk");
  updates.push((t) => {
    let f = phase ? smooth((t - begun) / 1.6) : 0;
    pair.position.z = mix(2.15, -0.27, f);
    perspective(
      [0, 2.55, mix(10.5 * max(1, 0.91 / cam.aspect), 5.95, f)],
      [0, 2.55, -1],
      43,
    );
  });
}
function gallery() {
  box(world, "#5e2b34", 0, 3.5, -3.4, 24, 10, 0.4);
  for (let i = 0; i < 26; i++)
    box(
      world,
      i % 2 ? "#7a3531" : "#753032",
      0,
      0.05 + i * 0.294,
      -3.16,
      24,
      0.284,
      0.12,
    );
  for (let j = 0; j < 36; j++)
    box(
      world,
      j % 2 ? "#7e413d" : "#884442",
      0,
      -0.05,
      -3 + j * 0.405,
      25,
      0.1,
      0.39,
    );
  for (let s of [-1, 1]) {
    box(world, wood, s * 8, 3, 0, 0.22, 7, 12);
    plants(world, 6.95 * s, -1, 1.42);
    lantern(world, s * 4, 0, 0.6, 1.15);
  }
  wire(world, [-8, 6.94, -2.77], [0, 6.82, -2.75], 0.77, 18);
  wire(world, [0, 6.82, -2.75], [8, 6.94, -2.77], 0.77, 18);
  const heading = label(
    scene,
    "Our little gallery",
    0,
    5.49,
    -2.91,
    phone ? 4.86 : 6.13,
    phone ? 1.1 : 1.38,
    "#ffd498",
  );
  const rug = cyl(world, "#b54462", 0, 0.02, 1, 3.25, 0.044, 3.25, 64);
  rug.scale.z *= 0.59;
  let trim = ring(world, gold, 0, 0.059, 1, 3.09, 0.026);
  trim.rotation.x = -PI / 2;
  trim.scale.y = 0.59;
  for (let i = 0; i < 5; i++) {
    let x = (i - 2) * 2.64,
      g = group(scene, x, 3.05, -2.84);
    box(g, gold, 0, 0, 0, 2.418, 2.986, 0.18);
    box(g, dark, 0, 0, 0.094, 2.32, 2.89, 0.068);
    box(g, cream, 0, 0, 0.136, 2.23, 2.806, 0.051);
    let panel = decal(g, fitted(i, 620, 765, true), 0, 0, 0.179, 2.09, 2.58, false);
    panel.userData.photo = i;
    hits.push(panel);
    light(scene, x, 4.63, -1.95, "#ffab67", 2.7, 3);
  }
  couple(scene, 0, 0.054, 0.8, "back", 1.03);
  light(scene, 0, 3, 3, "#ff987a", 8, 11);
  updates.push((t) => {
    // One full sweep during the six-second tour, including the first and last frames.
    let x = phone
      ? reduce
        ? 0
        : -5.1 * cos((PI * t) / 6)
      : 1.25 * sin(t * 0.36);
    if (phone) heading.position.x = x * 0.98;
    perspective(
      [
        x,
        2.53,
        phone
          ? max(9.7, 5.72 / cam.aspect - 2.7)
          : max(8.1, 15.3 / cam.aspect - 2.7),
      ],
      [x * 0.98, phone ? 2.46 : 2.73, -2.83],
      47,
    );
  });
}
function dance() {
  beach(world);
  ferris(world, 7, 0, -8, 4.5);
  palm(world, -6, 0, -3, 6);
  plants(world, -4.8, -2);
  plants(world, 4.8, -2);
  box(world, "#2b1d4b", 0, 0.018, 0, 7.95, 0.08, 5.94);
  for (let x = 0; x < 8; x++)
    for (let z = 0; z < 6; z++) {
      let col = [
          "#c65dde",
          "#ff8389",
          "#7470ff",
          "#49c6c7",
          "#ffbc55",
          "#ff66a8",
        ][(x + z) % 6],
        tile = box(
          scene,
          new T.MeshBasicMaterial({ color: col }),
          x - 3.5,
          0.09,
          z - 2.5,
          0.951,
          0.07,
          0.954,
        );
      updates.push((t) => {
        tile.material.color
          .set(col)
          .multiplyScalar(0.58 + 0.37 * sin(t * 3.3 + x * 0.7 + z * 0.41));
      });
    }
  arch(world, 0, 0, -4, 5.36);
  label(world, "Dance with me", 0, 4.31, -3.96, 6.55, 1.72, "#abfff4");
  for (let i = 0; i < 13; i++)
    box(
      world,
      i % 2 ? pink : "!#6aeeff",
      i * 0.56 - 3.36,
      1.44,
      -4.3,
      0.084,
      1.2 + rand() * 1.99,
      0.16,
    );
  let pair = couple(scene, 0, 0.146, -0.1, "dance", 1.1);
  light(scene, 0, 2, 1, "#f26aae", 5, 6);
  updates.push((t) => {
    pair.rotation.y = t * 0.9;
    view(9, 3.18, 1.94, 0, 0.81, 45);
  });
}
function fireworks(n = 4, lift = 0) {
  for (let j = 0; j < n; j++) {
    const N = 109,
      g = new T.BufferGeometry(),
      a = new Float32Array(N * 3),
      v = [];
    for (let k = 0; k < N; k++) {
      let b = rand() * TAU,
        u = rand() * 2 - 1,
        s = 0.43 + rand() * 0.62;
      v.push([
        s * sqrt(1 - u * u) * cos(b),
        s * sqrt(1 - u * u) * sin(b),
        u * 0.58,
      ]);
    }
    let attr = new T.BufferAttribute(a, 3);
    g.setAttribute("position", attr);
    let m = new T.PointsMaterial({
      color: ["#ff719c", "#ffe694", "#8effff", "#ffb469", "#c191ff"][j % 5],
      size: 0.14,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const puff = put(scene, new T.Points(g, m), 0, 0, -14);
    puff.frustumCulled = false;
    const tails = new T.BufferGeometry(),
      path = new T.BufferAttribute(new Float32Array(N * 6), 3);
    tails.setAttribute("position", path);
    const streak = new T.LineSegments(
      tails,
      new T.LineBasicMaterial({
        color: m.color,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    puff.add(streak);
    streak.frustumCulled = false;
    let glowBall = glow(scene, 0, 0, -13, 3, "#ff9775");
    let last = -1,
      radius = 0;
    updates.push((t) => {
      let loop = t / 2.82 + j / n,
        u = loop % 1;
      if (last !== Math.floor(loop)) {
        last = Math.floor(loop);
        let x =
          (j % 2 === 0 ? 1 : -1) *
          (phone ? 1.25 + rand() * 4 : 4 + rand() * 11);
        puff.position.set(x, lift + 4 + rand() * 5.4, -9 - rand() * 9);
        glowBall.position.copy(puff.position);
        radius = 2.4 + rand() * 2.2;
      }
      let f = 1 - Math.exp(-u * 4.2);
      for (let i = 0; i < N; i++) {
        a[i * 3] = v[i][0] * f * radius;
        a[i * 3 + 1] = v[i][1] * f * radius - 2.2 * u * u;
        a[i * 3 + 2] = v[i][2] * f * radius;
      }
      const behind = max(0, u - 0.11),
        oldRadius = radius * (1 - Math.exp(-behind * 4.2));
      for (let i = 0; i < N; i++) {
        path.setXYZ(i * 2, a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
        path.setXYZ(
          i * 2 + 1,
          v[i][0] * oldRadius,
          v[i][1] * oldRadius - 2.2 * behind * behind,
          v[i][2] * oldRadius,
        );
      }
      path.needsUpdate = true;
      streak.material.opacity = 0.71 * pow(1 - u, 2.1);
      attr.needsUpdate = true;
      m.opacity = pow(1 - u, 1.23);
      glowBall.scale.setScalar(3 * (1 - u) ** 6);
    });
  }
}
function ride() {
  fireworks(6, 14);
  let dur = group(scene, 0, 0, 0);
  box(dur, "#612957", 0, 0.33, 0, 3.45, 0.66, 1.92);
  box(dur, "#dc6191", 0, 0.72, 0, 3.38, 0.22, 1.8);
  for (let s of [-1, 1])
    for (let k of [-1, 1]) cyl(dur, gold, s * 1.59, 2.2, k * 0.79, 0.053, 3.31);
  for (let s of [-1, 1]) box(dur, pink, 0, 1.13, s * 0.92, 3.37, 0.083, 0.085);
  cyl(dur, "#ad406f", 0, 3.96, 0, 2.19, 0.68, 0.68, 12);
  cyl(dur, pink, 0, 3.61, 0, 2.25, 0.085, 2.21, 16);
  for (let j = 0; j < 18; j++)
    bulb(
      dur,
      2.1 * cos((TAU * j) / 18),
      3.58,
      2.1 * sin((TAU * j) / 18),
      0.078,
    );
  couple(dur, 0, 0.86, 0, "ride", 1.24);
  const R = 9,
    center = 11.65;
  const wheel = group(scene, 0, center, -1.54);
  for (const s of [-1, 1]) {
    rod(world, "#8b69ba", [s * 5.92, 0.02, -1.7], [0, center, -1.68], 0.26);
    rod(world, gold, [s * 5.92, 0.02, -1.39], [0, center, -1.39], 0.055);
    for (let k = 0; k < 6; k++)
      lantern(world, s * (0.6 + 1.12 * k), 0.03, 0.81, 1.25);
  }
  box(world, wood, 0, -0.31, -1.7, 16, 0.62, 6.9);
  for (const r of [R, R - 0.58])
    ring(wheel, r === R ? pink : "!#a795ff", 0, 0, 0, r, 0.115);
  ball(wheel, cream, 0, 0, 0.01, 1.17, 1.17, 0.38);
  heart(wheel, 0, 0, 0.47, 0.84, "!#fe4177");
  const otherCars = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10,
      x = R * cos(a),
      y = R * sin(a);
    rod(wheel, i % 2 ? pink : "!#aadbff", [0, 0, 0], [x, y, 0], 0.063);
    rod(wheel, gold, [x, y, 0], [x, y, 1.55], 0.097);
    for (let j = 0; j < 5; j++) {
      let angle = a + (TAU * j) / 50;
      bulb(
        wheel,
        R * cos(angle),
        R * sin(angle),
        0.16,
        0.123,
        j % 2 ? cream : pink,
      );
    }
    if (!i) continue;
    const car = group(wheel, x, y, 1.54);
    otherCars.push(car);
    box(car, i % 2 ? "#ad4779" : "#624483", 0, -1.41, 0, 3.06, 0.84, 1.67);
    for (const s of [-1, 1])
      rod(car, gold, [s * 1.37, -1.01, 0], [s * 1.37, 1.21, 0], 0.08);
    cyl(car, i % 2 ? pink : "!#9fcfff", 0, 1.36, 0, 1.93, 0.62, 0.6, 12);
    box(car, cream, 0, -1.09, 0.85, 3.09, 0.086, 0.06);
  }
  updates.push((t) => {
    const angle = -0.39 + t * 0.242;
    wheel.rotation.z = angle;
    otherCars.forEach((c) => (c.rotation.z = -angle));
    const x = R * cos(angle),
      y = center + R * sin(angle);
    dur.position.set(x, y - 1.95, 0);
    dur.rotation.z = sin(t * 1.42) * 0.024;
    const f = reduce ? 1 : smooth((t - 1.65) / 4);
    const wide = max(36, 30.4 / cam.aspect),
      near = 9.25 * max(1, 0.77 / cam.aspect);
    perspective(
      [
        mix(-4, x + 1.8 * sin(t * 0.69), f),
        mix(13.7, y + 0.62, f),
        mix(wide, near, f),
      ],
      [x * f, mix(10.78, y + 0.23, f), 0],
      44,
    );
  });
}
function year() {
  beach(world);
  palms(world);
  arch(world, 0, 0, -3.35, 5.04);
  let placard = canvas(1440, 520, (c) => {
    c.font = "bold 430px Nunito";
    c.textAlign = "center";
    c.shadowColor = "#ffaa51";
    c.shadowBlur = 35;
    c.fillStyle = "#fff2bb";
    c.strokeStyle = "#f59556";
    c.lineWidth = 11;
    c.strokeText("2027", 720, 410);
    c.fillText("2027", 720, 410);
  });
  decal(world, placard, 0, 2.53, -2.64, 9.86, 3.85);
  heart(world, 0, 2.57, -2.35, 0.54, "!#ff4177");
  glow(world, 0, 2.53, -2.27, 2, "#ff3377");
  for (let s of [-1, 1])
    for (let i = 0; i < 5; i++)
      lantern(world, s * (1.75 + i * 0.6), 0.06, 2 - i * 1.33);
  couple(scene, 0, 0, 1.55, "back");
  fireworks(4);
  updates.push((t) => view(10.6, 3.1, 1.82, 0, 1.04, 43));
}
function roof() {
  let island = group(world, 0, -2.1, -16);
  island.scale.setScalar(0.97);
  beach(island);
  cabin(island, -5.4, 0, -5, 0.86);
  palm(island, 2.86, 0, -2, 4.6, -0.17);
  palm(island, -2.7, 0, -1, 4.7);
  arch(island, 0, 0, -5, 2.82);
  for (let i = -6; i <= 6; i++)
    lantern(island, i * 1.02, 0.06, -0.051 - i * i * 0.027, 0.88);
  ferris(world, 6.5, -2.1, -22, 3.7);
  box(world, "#bb7c77", 0, -0.22, 1, 25, 0.44, 8.2);
  for (let i = 0; i < 21; i++) {
    let x = (i - 10) * 0.56;
    cyl(world, gold, x, 0.55, -2.69, 0.035, 1.12);
    bulb(world, x, 1.09, -2.69, 0.059);
  }
  box(world, dark, 0, 1.09, -2.69, 11.6, 0.09, 0.13);
  for (let s of [-1, 1]) {
    lantern(world, s * 2.58, 0, -1.78, 1.2);
    plants(world, s * 4.44, -1.55);
  }
  couple(scene, phone ? 0 : -1.25, 0.01, 0, "back", 1.02);
  if (chapter === 10) fireworks(10);
  updates.push((t) => {
    let f = chapter === 10 ? smooth(t / 4) : 0;
    perspective(
      [0, mix(4.72, 4.22, f), mix(8.65, 10.65, f)],
      [0, mix(1.76, 2.41, f), 0],
      phone ? 59 : 44,
    );
  });
}
const chapters = [
  ["The lantern pier", "Walk with me", "", dock, 2.7],
  [
    "A little closer",
    "Stay a little longer",
    "My favourite place is right here, with you.",
    heartBeach,
    3.5,
  ],
  [
    "Cinema by the sea",
    "Go to Jhula",
    "Five little moments. A whole world to me.",
    cinema,
    9.6,
  ],
  [
    "Jhula by the sea",
    "Visit the cottage",
    "If I could slow down time, I’d start here.",
    swing,
    12,
  ],
  [
    "The love cottage",
    "Step inside",
    "I saved something for you in here.",
    house,
    2.5,
  ],
  ["Our gallery", "Let’s dance", "", gallery, 6],
  [
    "Just one dance",
    "Ride the wheel",
    "One more dance before midnight?",
    dance,
    4,
  ],
  ["Ferris wheel ride", "Make a wish", "Habu, look at the sky.", ride, 11],
  ["A wish for 2027", "Go to the rooftop", "", year, 3],
  ["The rooftop", "Light up the sky", "Ready for midnight, Habu?", roof, 2.8],
  ["Happy New Year", "Open my note", "With love, Laddu", roof, 5.5],
];
const note = `<h2>Dear Habu,</h2><div id="letterBody"></div><div class="signature">Yours, Laddu ♡</div><div class="note-actions"><button class="primary" id="closeNote">Watch fireworks ♡</button><button id="replayTour">Replay tour</button></div>`;
function build() {
  clear();
  seed = 43 + chapter * 726;
  space();
  chapters[chapter][3]();
  bake(world);
  $("message").innerHTML =
    chapter === 10
      ? '<div class="wish"><h1>Happy New Year</h1><strong>Habu ♡</strong></div>'
      : "";
  $("caption").textContent = chapters[chapter][2];
  $("act").textContent = chapters[chapter][1];
  $("act").classList.toggle("envelope", chapter === 10);
  const extras = {
    0: "Jhula",
    2: "Open album",
    3: higher ? "Slow down" : "Swing higher",
    5: "View photos",
    10: "Take me back",
  };
  $("extra").hidden = !(chapter in extras);
  $("extra").textContent = extras[chapter] || "";
  Array.from($("steps").children).forEach((b, i) => {
    b.classList.toggle("active", i === chapter);
    b.setAttribute("aria-current", i === chapter ? "step" : "false");
  });
}
let viewportW = 0,
  viewportH = 0,
  resizePending = 0;
function resize() {
  resizePending = 0;
  const stage = $("stage"),
    w = stage.clientWidth,
    h = stage.clientHeight;
  if (!w || !h || (w === viewportW && h === viewportH)) return;
  const prev = phone,
    oldRatio = cam.aspect;
  viewportW = w;
  viewportH = h;
  phone = w / h < 0.93;
  cam.aspect = w / h;
  // Keep the center of the scene clear of phone controls and browser bars.
  const compact = h <= 520 && w > h;
  cam.zoom = compact
    ? min(0.96, 0.77 + h * 0.00042)
    : phone && h < 735
      ? min(0.99, 0.69 + h * 0.0004)
      : 1;
  cam.updateProjectionMatrix();
  const small = min(w, h) <= 640 || matchMedia("(pointer:coarse)").matches;
  const pixelBudget = small ? 1550000 : 2800000;
  const scale = min(
    devicePixelRatio,
    small ? 1.55 : 1.75,
    Math.sqrt(pixelBudget / (w * h)),
  );
  renderer.setDrawingBufferSize(w, h, scale);
  const crossedSignBreakpoint = oldRatio > 0.69 !== cam.aspect > 0.69;
  const dockChange = chapter === 0 && phone && crossedSignBreakpoint;
  if (scene && (prev !== phone || dockChange)) build();
  if (scene && $("panel").open) {
    for (const f of updates) f(reduce ? 0 : age, 0);
    renderer.render(scene, cam);
  }
}
function scheduleResize() {
  if (!resizePending) resizePending = requestAnimationFrame(resize);
}
function show(index) {
  if (going) return;
  going = true;
  phase = 0;
  $("curtain").classList.add("closed");
  $("actions").classList.add("busy");
  setTimeout(
    () => {
      chapter = index;
      higher = false;
      age = 0;
      build();
      $("curtain").classList.remove("closed");
      $("actions").classList.remove("busy");
      going = false;
    },
    reduce ? 10 : 330,
  );
}
function play(val) {
  auto = val;
  $("auto").setAttribute("aria-pressed", String(val));
  $("auto").title = auto
    ? "Stop automatic tour"
    : "Play the tour automatically";
  $("auto").setAttribute("aria-label", $("auto").title);
  $("auto").querySelector("span").textContent = val ? "Stop tour" : "Play tour";
  $("play").innerHTML = val
    ? '<path d="M5 4H10V20H5ZM14 4H19V20H14Z"/>'
    : '<path d="M7 4L20 12L7 20Z"/>';
  if (val && !phase) age = 0;
}
// Give the last lines time on screen even in a short landscape viewport.
// Reading or scrolling by hand takes priority over automatic progress.
function followLetter() {
  const panel = $("panel");
  const duration = max(16, $("letterBody").textContent.length * 0.051);
  let elapsed = 0,
    last = performance.now(),
    frame;
  function stop() {
    cancelAnimationFrame(frame);
    panel.removeEventListener("pointerdown", manual);
    panel.removeEventListener("wheel", manual);
    panel.removeEventListener("keydown", manual);
    panel.removeEventListener("close", stop);
  }
  function manual(e) {
    if (
      e.target.closest("button") &&
      e.type !== "wheel" &&
      e.type !== "keydown"
    )
      return;
    if (
      e.type === "keydown" &&
      !["PageUp", "PageDown", "ArrowDown", "ArrowUp", "Home", "End"].includes(
        e.key,
      )
    )
      return;
    if (panel.scrollHeight > panel.clientHeight) {
      stop();
      play(false);
    }
  }
  function step(now) {
    if (!panel.open || !auto) return stop();
    if (!document.hidden) elapsed += min(0.15, (now - last) / 1000);
    last = now;
    const overflow = panel.scrollHeight - panel.clientHeight;
    if (overflow > 1) {
      if (reduce) {
        stop();
        play(false);
        return;
      }
      panel.scrollTop = overflow * clamp((elapsed - 3) / (duration - 6));
    }
    if (elapsed >= duration) {
      stop();
      play(false);
    } else frame = requestAnimationFrame(step);
  }
  panel.addEventListener("pointerdown", manual);
  panel.addEventListener("wheel", manual, { passive: true });
  panel.addEventListener("keydown", manual);
  panel.addEventListener("close", stop);
  frame = requestAnimationFrame(step);
}
function renderLetter(target, text) {
  target.replaceChildren();
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const strong = document.createElement("strong");
      strong.textContent = part.slice(2, -2);
      target.append(strong);
    } else {
      target.append(document.createTextNode(part));
    }
  }
}
function openNote() {
  openPanel("note", note);
  renderLetter($("letterBody"), JSON.parse($("letter").textContent));
  $("closeNote").onclick = () => {
    play(false);
    $("panel").close();
  };
  $("replayTour").onclick = () => {
    $("panel").close();
    show(0);
    play(true);
  };
  if (auto) {
    const overflow = $("panel").scrollHeight - $("panel").clientHeight;
    if (overflow > 1) followLetter();
    else play(false);
  }
}
function advance() {
  if (going || phase || $("panel").open) return;
  if (chapter === 10) {
    openNote();
    return;
  }
  if (!reduce && (chapter === 0 || chapter === 4)) {
    phase = 1;
    begun = age;
    $("actions").classList.add("busy");
    return;
  }
  show(chapter + 1);
}
function openPanel(kind, html) {
  $("content").innerHTML = html;
  $("panel").className = kind;
  if (!$("panel").open) $("panel").showModal();
  $("panel").scrollTop = 0;
}
function album(i) {
  if (going || phase) return;
  play(false);
  albumIndex = (i + 5) % 5;
  openPanel(
    "album",
    '<img id="pic" alt="Memory ' +
      (albumIndex + 1) +
      ' of Laddu and Habu"><footer><button id="left">Previous</button><span>' +
      (albumIndex + 1) +
      ' / 5</span><button id="right">Next</button></footer>',
  );
  const image = $("pic");
  image.src = shots[albumIndex];
  image.draggable = false;
  let finger;
  image.onpointerdown = (e) => {
    if (!e.isPrimary) {
      finger = null;
      return;
    }
    finger = { x: e.clientX, y: e.clientY };
    image.setPointerCapture(e.pointerId);
  };
  image.onpointercancel = () => {
    finger = null;
  };
  image.onpointerup = (e) => {
    if (!finger || !e.isPrimary) return;
    const dx = e.clientX - finger.x,
      dy = e.clientY - finger.y;
    finger = null;
    if (abs(dx) > 36 && abs(dx) > abs(dy) * 1.6)
      album(albumIndex + (dx < 0 ? 1 : -1));
  };
  $("left").onclick = () => album(albumIndex - 1);
  $("right").onclick = () => album(albumIndex + 1);
}
let startMusic = () => {};
// One player for the whole visit. Rebuilding a 3D chapter never resets the song.
function setupMusic() {
  const data = JSON.parse($("track").textContent);
  if (!data) return;
  const player = new Audio();
  const button = $("sound");
  player.preload = "metadata";
  player.src = data;
  button.hidden = false;
  function reflect() {
    const on = !player.paused && !player.ended;
    button.title = on
      ? "Pause music"
      : player.ended
        ? "Replay music"
        : "Play music";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(on));
    $("waves").setAttribute(
      "d",
      on ? "M16 9q3 3 0 6M19 6q6 6 0 12" : "m16 9 6 6m0-6-6 6",
    );
  }
  const clock = (seconds) =>
    Math.floor(seconds / 60) +
    ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0");
  player.addEventListener("timeupdate", () => {
    if (Number.isFinite(player.duration) && !player.ended) {
      button.title =
        button.getAttribute("aria-label") +
        " · " +
        clock(player.currentTime) +
        " / " +
        clock(player.duration);
    }
  });
  function start() {
    player.play().catch(() => {
      reflect();
      button.title = "Tap to play music";
    });
  }
  startMusic = start;
  for (const evt of ["playing", "pause", "ended", "error"])
    player.addEventListener(evt, reflect);
  reflect();
  function beginOnAction(e) {
    const target = e.target.closest("button");
    if (!target || target.id === "menu" || target.closest("#intro")) return;
    document.removeEventListener("click", beginOnAction, true);
    document.removeEventListener("keydown", beginOnKey, true);
    if (target !== button) start();
  }
  function beginOnKey(e) {
    if (e.key !== "ArrowRight" || $("panel").open || !$("intro").hidden) return;
    document.removeEventListener("click", beginOnAction, true);
    document.removeEventListener("keydown", beginOnKey, true);
    start();
  }
  document.addEventListener("click", beginOnAction, true);
  document.addEventListener("keydown", beginOnKey, true);
  button.onclick = () => {
    if (player.paused) start();
    else player.pause();
  };
}
function setupIntro() {
  const intro = $("intro");
  if (!intro) return;
  const stageChrome = [
    document.querySelector("header"),
    $("actions"),
    $("message"),
  ].filter(Boolean);
  stageChrome.forEach((el) => (el.inert = true));
  const btnYes = $("btnYes"),
    btnNo = $("btnNo"),
    noHint = $("noHint"),
    step1 = $("introStep1"),
    step2 = $("introStep2"),
    btnKarn = $("btnKarn"),
    btnLaddu = $("btnLaddu"),
    nameHint = $("nameHint");
  const hints = [
    "Hey! That button is shy 🙈 Click Yes!",
    "Nope, wrong button Habu! Try Yes 💕",
    "You can’t catch No! 😉",
    "Only Yes is allowed for Karn ❤️",
    "Nice try! Just tap Yes already 😘",
  ];
  let tries = 0;
  function moveNoButton() {
    if (!btnNo.classList.contains("escaping")) {
      const r = btnNo.getBoundingClientRect();
      intro.append(btnNo);
      btnNo.classList.add("escaping");
      btnNo.style.left = r.left + "px";
      btnNo.style.top = r.top + "px";
      void btnNo.offsetWidth;
    }
    const pad = 16;
    const bw = btnNo.offsetWidth || 100;
    const bh = btnNo.offsetHeight || 50;
    const maxX = max(pad, window.innerWidth - bw - pad);
    const maxY = max(pad, window.innerHeight - bh - pad);
    const yesRect = btnYes.getBoundingClientRect();
    const curLeft = parseFloat(btnNo.style.left) || 0;
    const curTop = parseFloat(btnNo.style.top) || 0;
    let bestX = pad,
      bestY = pad;
    for (let i = 0; i < 24; i++) {
      const x = pad + Math.random() * max(0, maxX - pad);
      const y = pad + Math.random() * max(0, maxY - pad);
      const overlapsYes =
        x < yesRect.right + 14 &&
        x + bw > yesRect.left - 14 &&
        y < yesRect.bottom + 14 &&
        y + bh > yesRect.top - 14;
      const farEnough = Math.hypot(x - curLeft, y - curTop) > 70;
      bestX = x;
      bestY = y;
      if (!overlapsYes && farEnough) break;
    }
    btnNo.style.left = Math.round(bestX) + "px";
    btnNo.style.top = Math.round(bestY) + "px";
    noHint.textContent = hints[tries % hints.length];
    tries++;
    btnYes.style.transform = `scale(${min(1.22, 1 + tries * 0.04)})`;
  }
  btnNo.addEventListener("click", (e) => {
    e.preventDefault();
    moveNoButton();
  });
  addEventListener("resize", () => {
    if (!intro.hidden && btnNo.classList.contains("escaping")) {
      const pad = 16;
      const bw = btnNo.offsetWidth || 100;
      const bh = btnNo.offsetHeight || 50;
      const x = min(
        max(pad, parseFloat(btnNo.style.left) || pad),
        max(pad, window.innerWidth - bw - pad),
      );
      const y = min(
        max(pad, parseFloat(btnNo.style.top) || pad),
        max(pad, window.innerHeight - bh - pad),
      );
      btnNo.style.left = Math.round(x) + "px";
      btnNo.style.top = Math.round(y) + "px";
    }
  });
  btnYes.addEventListener("click", () => {
    btnNo.hidden = true;
    btnYes.style.transform = "";
    step1.hidden = true;
    step2.hidden = false;
  });
  btnKarn.addEventListener("click", () => {
    nameHint.textContent =
      "Karn is my name, silly! Pick the special love name you call me 😉💛";
    btnKarn.classList.remove("shake");
    void btnKarn.offsetWidth;
    btnKarn.classList.add("shake");
  });
  btnLaddu.addEventListener("click", () => {
    intro.classList.add("done");
    stageChrome.forEach((el) => (el.inert = false));
    setTimeout(() => {
      intro.hidden = true;
    }, reduce ? 10 : 560);
    startMusic();
    if (chapter !== 0) show(0);
    play(true);
  });
}
function events() {
  setupMusic();
  setupIntro();
  chapters.forEach(([title], i) => {
    let b = document.createElement("button");
    b.title = title;
    b.setAttribute("aria-label", title);
    b.onclick = () => {
      play(false);
      show(i);
    };
    $("steps").append(b);
  });
  $("menu").onclick = () => {
    if (going || phase) return;
    play(false);
    openPanel(
      "menu",
      '<h2>Explore the island</h2><div id="chapters">' +
        chapters
          .map(
            ([name], i) =>
              '<button class="' +
              (i === chapter ? "here" : "") +
              '"><b>♡</b>' +
              name +
              "</button>",
          )
          .join("") +
        "</div>",
    );
    Array.from($("chapters").children).forEach(
      (b, i) =>
        (b.onclick = () => {
          $("panel").close();
          show(i);
        }),
    );
  };
  $("auto").onclick = () => {
    if (chapter === 10 && !auto) show(0);
    play(!auto);
  };
  $("act").onclick = () => {
    play(false);
    advance();
  };
  $("extra").onclick = () => {
    if (going || phase) return;
    play(false);
    if (chapter === 0) return show(3);
    if (chapter === 3) {
      higher = !higher;
      $("extra").textContent = higher ? "Slow down" : "Swing higher";
      return;
    }
    if (chapter === 10) return show(0);
    album(0);
  };
  const panel = $("panel");
  panel.querySelector(".close").onclick = () => {
    play(false);
    panel.close();
  };
  panel.oncancel = () => play(false);
  panel.onclick = (e) => {
    if (e.target === panel) {
      let r = panel.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      ) {
        play(false);
        panel.close();
      }
    }
  };
  addEventListener("keydown", (e) => {
    if (!$("intro").hidden) return;
    if (panel.open) {
      if (
        panel.className === "album" &&
        ["ArrowRight", "ArrowLeft"].includes(e.key)
      )
        album(albumIndex + (e.key === "ArrowRight" ? 1 : -1));
      return;
    }
    if (going || phase) return;
    if (e.key === "ArrowRight") {
      play(false);
      advance();
    }
    if (e.key === "ArrowLeft") {
      play(false);
      show(max(0, chapter - 1));
    }
  });
  const ray = new T.Raycaster();
  function hit(e) {
    const bounds = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - bounds.left) / bounds.width) * 2 - 1,
        1 - ((e.clientY - bounds.top) / bounds.height) * 2,
      ),
      cam,
    );
    return ray.intersectObjects(hits, false)[0]?.object;
  }
  renderer.domElement.onclick = (e) => {
    let target = hit(e);
    if (target) album(target.userData.photo);
  };
  renderer.domElement.onpointermove = (e) => {
    renderer.domElement.style.cursor =
      hits.length && hit(e) ? "pointer" : "default";
  };
  addEventListener("resize", scheduleResize);
  window.visualViewport?.addEventListener("resize", scheduleResize);
  if ("ResizeObserver" in window)
    new ResizeObserver(scheduleResize).observe($("stage"));
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    viewportW = viewportH = 0;
    scheduleResize();
  });
}
function loop(now) {
  const dt = min(0.085, (now - previous) / 1000);
  previous = now;
  if (!$("panel").open && !document.hidden) {
    if (!going) age += dt;
    if (phase && age - begun > (chapter === 0 ? 2.65 : 1.6)) show(chapter + 1);
    if (auto && age >= chapters[chapter][4] && !going && !phase) {
      advance();
    }
    for (const f of updates) f(reduce ? 0 : age, dt);
    renderer.render(scene, cam);
  }
  requestAnimationFrame(loop);
}
async function main() {
  try {
    await document.fonts.load("18px Nunito");
  } catch {}
  await loadPhotos();
  renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = T.SRGBColorSpace;
  cam = new T.PerspectiveCamera(42, 1, 0.045, 270);
  $("world").append(renderer.domElement);
  resize();
  events();
  build();
  loop(performance.now());
  $("loading").classList.add("gone");
  $("loading").setAttribute("aria-hidden", "true");
}
main().catch((e) => {
  console.error(e);
  $("loading").className = "error";
  $("loading").textContent =
    "The island needs WebGL 2. Open this file in a recent browser with graphics acceleration enabled.";
});
