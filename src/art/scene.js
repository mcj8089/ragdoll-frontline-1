/**
 * 战场构建器（全新绘制位图版）
 * ------------------------------------------------------------------
 * 布局算法、碰撞体位置、随机种子、天气速度与参考工程完全一致，
 * 因此移动阻挡 / 射线遮挡 / 掩体手感 1:1 不变；只是把几何体换成：
 *   - 主题背景板（带云层、体积光、纵深，非纯色）
 *   - 绘制好的建筑 / 沙袋 / 拒马 / 集装箱 / 废车 / 油桶 / 树木精灵
 *   - 不可见碰撞代理（只参与 raycast，不渲染任何像素）
 */

import * as THREE from "three";
import { fullTexture, groundSprite } from "./assets.js";
import { createCar, createMotorcycle, createTruck } from "./vehicles.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 不渲染任何像素、只参与射线检测的碰撞代理 */
function proxy(w, h, d) {
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
  );
}

class Weather {
  constructor(type, radius) {
    this.type = type;
    this.radius = radius + 14;
    this.group = new THREE.Group();
    if (!type || type === "none") return;
    const count = type === "rain" ? 900 : type === "sandstorm" ? 700 : 800;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const rnd = Math.random;
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * this.radius;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = rnd() * 24;
      pos[i * 3 + 2] = Math.sin(a) * r;
      if (type === "rain") { vel[i * 3] = 2; vel[i * 3 + 1] = -34; vel[i * 3 + 2] = 1; }
      else if (type === "snow") {
        vel[i * 3] = (rnd() - 0.5) * 1.2; vel[i * 3 + 1] = -1.6 - rnd(); vel[i * 3 + 2] = (rnd() - 0.5) * 1.2;
      } else { vel[i * 3] = 14 + rnd() * 8; vel[i * 3 + 1] = -0.4; vel[i * 3 + 2] = (rnd() - 0.5) * 3; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.vel = vel;
    const file = type === "rain" ? "wx_rain.png" : type === "snow" ? "wx_snow.png" : "wx_sand.png";
    const color = type === "rain" ? 0x9db4c8 : type === "snow" ? 0xffffff : 0xcbb584;
    const size = type === "rain" ? 0.16 : type === "snow" ? 0.26 : 0.42;
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      map: fullTexture(file), color, size,
      transparent: true, opacity: type === "rain" ? 0.55 : type === "snow" ? 0.8 : 0.4,
      depthWrite: false, sizeAttenuation: true, alphaTest: 0.01
    }));
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }
  update(dt) {
    if (!this.points) return;
    const attr = this.points.geometry.attributes.position;
    const arr = attr.array;
    const R = this.radius;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += this.vel[i] * dt;
      arr[i + 1] += this.vel[i + 1] * dt;
      arr[i + 2] += this.vel[i + 2] * dt;
      if (arr[i + 1] < 0 || Math.abs(arr[i]) > R || Math.abs(arr[i + 2]) > R) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * R;
        arr[i] = Math.cos(a) * r; arr[i + 1] = 18 + Math.random() * 8; arr[i + 2] = Math.sin(a) * r;
      }
    }
    attr.needsUpdate = true;
  }
}

export function buildBattlefield(scene, theme, seed = 1, worldCfg = {}) {
  const key = theme.key || "desert";
  const R = worldCfg.arenaRadius || 42;
  const rnd = mulberry32(seed * 7919 + 13);
  const colliders = [];
  const solids = [];
  const group = new THREE.Group();
  scene.add(group);

  /* 光照（与参考一致） */
  const hemi = new THREE.HemisphereLight(new THREE.Color(theme.sky[0]), new THREE.Color(theme.ground), 0.85);
  group.add(hemi);
  group.add(new THREE.AmbientLight(0xffffff, 0.22));
  const sun = new THREE.DirectionalLight(new THREE.Color(theme.sunColor), theme.sun);
  sun.position.set(26, 38, 18);
  group.add(sun);

  scene.fog = new THREE.Fog(new THREE.Color(theme.fog), worldCfg.fogNear || 26, worldCfg.fogFar || 130);
  scene.background = fullTexture(`bg_${key}.jpg`);

  /* 地面：绘制好的主题地表，烘焙了裂纹 / 车辙 / 光影 */
  const groundTex = fullTexture(`ground_${key}.jpg`, { repeat: [6, 6] });
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(R + 24, 40),
    new THREE.MeshBasicMaterial({ map: groundTex, color: 0xffffff, fog: false })
  );
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);
  solids.push(ground);

  /* 十字公路：半透明路面贴片，保留参考工程的路口朝向 */
  const roadMat = new THREE.MeshBasicMaterial({
    map: fullTexture(`ground_${key}.jpg`, { repeat: [1, 6] }),
    transparent: true, opacity: 0.55, depthWrite: false, fog: false
  });
  for (const rot of [0, Math.PI / 2]) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(9, (R + 20) * 2), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = rot;
    road.position.y = 0.02;
    group.add(road);
  }

  /* 建筑：绘制好的立面精灵 + 不可见碰撞代理（内容底边精确落地，不悬空） */
  function addBuilding(x, z, w, d, h) {
    const b = new THREE.Group();
    const pick = rnd() > 0.5 ? "prop_building.png" : "prop_building_damaged.png";
    const { sprite: s } = groundSprite(pick, h);
    s.renderOrder = 2;
    b.add(s);
    const p = proxy(w, h, d);
    p.position.y = h / 2;
    b.add(p);
    b.position.set(x, 0, z);
    group.add(b);
    solids.push(p);
    colliders.push({ x, z, r: Math.max(w, d) * 0.62 });
    return b;
  }

  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2;
    const deg = ((ang * 180) / Math.PI + 360) % 360;
    if (Math.abs(deg - 45) < 14 || Math.abs(deg - 135) < 14 || Math.abs(deg - 225) < 14 || Math.abs(deg - 315) < 14) continue;
    const dist = R - 4 + rnd() * 8;
    addBuilding(Math.cos(ang) * dist, Math.sin(ang) * dist, 5 + rnd() * 7, 5 + rnd() * 7, 5 + rnd() * 8);
  }
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    if (rnd() > 0.25) {
      addBuilding(sx * (11 + rnd() * 5), sz * (11 + rnd() * 5), 4 + rnd() * 4, 4 + rnd() * 4, 3.4 + rnd() * 4);
    }
  }

  /* 掩体精灵工厂：全部是重绘位图 */
  const props = {
    sandbags: ["prop_sandbags.png", 2.4, 1.3, 1.15],
    hedgehog: ["prop_hedgehog.png", 2.0, 2.0, 0.7],
    container: ["prop_container.png", 4.4, 2.4, 2.4],
    barrels: ["prop_barrels.png", 2.2, 1.6, 1.0],
    tree: ["prop_tree.png", 3.2, 5.0, 1.0]
  };
  function addProp(kind, x, z, rot, damaged) {
    const [file, w, h, r] = props[kind];
    const name = damaged ? file.replace(".png", "_damaged.png") : file;
    const { sprite: s } = groundSprite(name, h);   // 内容底边落地，防悬空
    s.renderOrder = 2;
    const g = new THREE.Group();
    g.add(s);
    const p = proxy(w * 0.7, h, w * 0.7);
    p.position.y = h / 2;
    g.add(p);
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    group.add(g);
    solids.push(p);
    colliders.push({ x, z, r });
    return g;
  }

  const wrecks = [];
  function addWreck(kind, x, z, rot) {
    const burnt = rnd() > 0.35;
    let m;
    if (kind === "car") m = createCar({ burnt });
    else if (kind === "moto") m = createMotorcycle({ burnt });
    else m = createTruck({ burnt });
    m.position.set(x, 0, z);
    m.rotation.y = rot;
    if (burnt && rnd() > 0.55) m.rotation.z = rnd() * 0.14 - 0.07;
    group.add(m);
    wrecks.push(m);
    const r = kind === "car" ? 2.1 : kind === "moto" ? 0.8 : 2.6;
    const p = proxy(r * 1.6, 1.6, r * 1.6);
    p.position.set(x, 0.8, z);
    group.add(p);
    solids.push(p);
    colliders.push({ x, z, r });
  }

  const spots = [];
  for (let i = 0; i < 22; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = 6 + rnd() * (R - 14);
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    if (Math.hypot(x, z) < 6) continue;
    spots.push([x, z]);
  }
  spots.forEach(([x, z]) => {
    const roll = rnd(), rot = rnd() * Math.PI * 2, dmg = rnd() > 0.55;
    if (roll < 0.4) addWreck("car", x, z, rot);
    else if (roll < 0.62) addWreck("moto", x, z, rot);
    else if (roll < 0.74) addWreck("truck", x, z, rot);
    else if (roll < 0.88) addProp("sandbags", x, z, rot, dmg);
    else addProp("container", x, z, rot, dmg);
  });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.3;
    const d = 14 + rnd() * 18;
    addProp("hedgehog", Math.cos(ang) * d, Math.sin(ang) * d, rnd() * 6.28, false);
  }
  if (key === "woodline" || key === "tundra") {
    for (let i = 0; i < 10; i++) {
      const ang = rnd() * Math.PI * 2, d = R - 2 + rnd() * 8;
      addProp("tree", Math.cos(ang) * d, Math.sin(ang) * d, rnd() * 6.28, false);
    }
  }

  const weather = new Weather(theme.weather, R);
  group.add(weather.group);

  return {
    group, colliders, solids, weather, sun, wrecks,
    update(dt) { weather.update(dt); }
  };
}

export default buildBattlefield;
