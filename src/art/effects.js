/**
 * 战场特效（对象池，全新绘制位图版）
 * ------------------------------------------------------------------
 * 接口与参考工程完全一致：muzzleFlash / tracer / explosion / blood /
 * impact / update。视觉改用重绘的透明 PNG（枪口焰、爆炸、烟、弹着火花），
 * 并复用本地特效库里 3 张抽象光核 / 电火花 / 沙尘带。
 */

import * as THREE from "three";
import { fullTexture, frameTexture, sheetFrames, FIRE, radialAlphaMap } from "./assets.js";

class Pool {
  constructor(n, maker) {
    this.items = [];
    for (let i = 0; i < n; i++) {
      const obj = maker();
      obj.visible = false;
      this.items.push({ obj, life: 0, ttl: 1 });
    }
    this.cursor = 0;
  }
  get() {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[(this.cursor + i) % this.items.length];
      if (it.life <= 0) { this.cursor = (this.cursor + i + 1) % this.items.length; return it; }
    }
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    return it;
  }
  update(dt) {
    for (const it of this.items) {
      if (it.life > 0) {
        it.life -= dt;
        if (it.onUpdate) it.onUpdate(it, dt);
        if (it.life <= 0) it.obj.visible = false;
      }
    }
  }
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    const spritePool = (n, file, additive, w, h) => new Pool(n, () => {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({
        map: fullTexture(file), alphaMap: radialAlphaMap(),
        transparent: true, depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        fog: false, sizeAttenuation: true
      }));
      m.scale.set(w, h, 1);
      this.root.add(m);
      return m;
    });

    this.flashes = spritePool(28, "fx_muzzle.png", true, 0.7, 0.7);
    this.booms = spritePool(18, "fx_explosion.png", true, 1.2, 1.2);
    this.rings = spritePool(18, "fx_reuse_lightcore.png", true, 2, 1);
    this.smokes = spritePool(36, "fx_smoke.png", false, 1.2, 1.2);
    this.hits = spritePool(60, "fx_impact.png", true, 0.5, 0.5);
    this.bloods = spritePool(48, "fx_impact.png", false, 0.28, 0.28);
    this.sparks = spritePool(24, "fx_reuse_spark.png", true, 0.8, 0.8);

    /* 曳光弹：细长线段（瞬时弹道，不是角色/场景构件） */
    this.tracers = new Pool(64, () => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const m = new THREE.Line(g, new THREE.LineBasicMaterial({
        color: 0xffe9a8, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      this.root.add(m);
      return m;
    });

    /* 地面血迹：贴花平面 */
    this.decals = new Pool(30, () => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 1.6),
        new THREE.MeshBasicMaterial({
          map: fullTexture("fx_impact.png"), alphaMap: radialAlphaMap(), color: 0x8e1414,
          transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide
        })
      );
      m.rotation.x = -Math.PI / 2;
      this.root.add(m);
      return m;
    });
  }

  muzzleFlash(pos, dir, scale = 1) {
    FIRE.at = performance.now();
    const it = this.flashes.get();
    const m = it.obj;
    m.visible = true;
    m.position.copy(pos);
    m.scale.set(0.5 * scale, 0.5 * scale, 1);
    m.material.map = frameTexture("fx_muzzle_seq.png", Math.floor(Math.random() * 6));
    m.material.opacity = 0.95;
    it.life = it.ttl = 0.07;
    it.onUpdate = (x) => { x.obj.material.opacity = Math.max(0, x.life / x.ttl); };
  }

  tracer(from, to, color = "#ffe9a8") {
    const it = this.tracers.get();
    const m = it.obj;
    const p = m.geometry.attributes.position;
    p.setXYZ(0, from.x, from.y, from.z);
    p.setXYZ(1, to.x, to.y, to.z);
    p.needsUpdate = true;
    m.material.color.set(color);
    m.material.opacity = 0.9;
    m.visible = true;
    it.life = it.ttl = 0.07;
    it.onUpdate = (x) => { x.obj.material.opacity = Math.max(0, x.life / x.ttl) * 0.9; };
  }

  explosion(pos, size = 1) {
    const it = this.booms.get();
    const m = it.obj;
    m.visible = true;
    m.position.copy(pos);
    m.material.map = frameTexture("fx_explosion_seq.png", 0);
    m.material.opacity = 1;
    m.scale.set(0.5 * size, 0.5 * size, 1);
    it.life = it.ttl = 0.55;
    let last = -1;
    it.onUpdate = (x) => {
      const k = 1 - x.life / x.ttl;
      const f = Math.min(11, Math.floor(k * 12));
      if (f !== last) { last = f; x.obj.material.map = frameTexture("fx_explosion_seq.png", f); }
      // 放大过大会把圆形光斑拉成模糊大方块，控制在 2.7 倍以内
      x.obj.scale.setScalar((0.5 + k * 2.2) * size);
      x.obj.material.opacity = Math.max(0, 1 - k * 0.9);
    };

    const r = this.rings.get();
    r.obj.visible = true;
    r.obj.position.copy(pos);
    r.obj.position.y += 0.2;
    r.obj.scale.set(0.4, 0.2, 1);
    r.obj.material.opacity = 0.85;
    r.life = r.ttl = 0.4;
    r.onUpdate = (x) => {
      const k = 1 - x.life / x.ttl;
      x.obj.scale.set((0.4 + k * 3.4) * size, (0.2 + k * 1.7) * size, 1);
      x.obj.material.opacity = Math.max(0, 0.85 - k * 1.8);
    };

    for (let i = 0; i < 5; i++) {
      const s = this.smokes.get();
      const m2 = s.obj;
      m2.visible = true;
      m2.position.copy(pos).add(new THREE.Vector3(
        (Math.random() - 0.5) * 2.4 * size, Math.random() * 1.6 * size, (Math.random() - 0.5) * 2.4 * size
      ));
      m2.scale.setScalar(0.6 * size);
      m2.material.color.set(0xffffff); // dust() 会染成沙色，复用前必须还原
      m2.material.opacity = 0.5;
      s.life = s.ttl = 1.4 + Math.random();
      s.onUpdate = (x, dt2) => {
        x.obj.position.y += dt2 * 1.1;
        x.obj.scale.addScalar(dt2 * 1.4 * size);
        x.obj.material.opacity = Math.max(0, (x.life / x.ttl) * 0.5);
      };
    }
  }

  /** 脚步扬尘：跑步循环每落一步调一次，贴地短命，复用烟尘池 */
  dust(pos, strength = 1) {
    const it = this.smokes.get();
    const m = it.obj;
    m.visible = true;
    m.position.set(pos.x + (Math.random() - 0.5) * 0.18, 0.06, pos.z + (Math.random() - 0.5) * 0.18);
    m.scale.setScalar(0.18 + Math.random() * 0.12);
    m.material.color.set(0xc8b28a);
    m.material.opacity = 0.26 * strength;
    it.life = it.ttl = 0.28 + Math.random() * 0.14;
    it.onUpdate = (x, dt2) => {
      x.obj.scale.addScalar(dt2 * 0.8);
      x.obj.position.y += dt2 * 0.1;
      x.obj.material.opacity = Math.max(0, (x.life / x.ttl) * 0.26 * strength);
    };
  }

  blood(pos, dir, amount = 1) {
    const n = Math.min(9, 3 + Math.floor(amount * 4));
    for (let i = 0; i < n; i++) {
      const it = this.bloods.get();
      const m = it.obj;
      m.visible = true;
      m.position.copy(pos);
      m.material.color.set(0xb31d1d);
      m.material.opacity = 0.85;
      m.scale.setScalar(0.18 + Math.random() * 0.16);
      it.life = it.ttl = 0.3 + Math.random() * 0.2;
      it.vel = new THREE.Vector3(
        dir.x * 3 + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 2.5, dir.z * 3 + (Math.random() - 0.5) * 3
      );
      it.onUpdate = (x, dt2) => {
        x.vel.y -= 14 * dt2;
        x.obj.position.addScaledVector(x.vel, dt2);
        x.obj.material.opacity = Math.max(0, (x.life / x.ttl) * 0.85);
      };
    }
    if (Math.random() < 0.6) {
      const d = this.decals.get();
      const m = d.obj;
      m.visible = true;
      m.position.set(pos.x + (Math.random() - 0.5) * 0.8, 0.03, pos.z + (Math.random() - 0.5) * 0.8);
      m.rotation.z = Math.random() * 6.28;
      m.scale.setScalar(0.7 + Math.random() * 0.8);
      m.material.opacity = 0.6;
      d.life = d.ttl = 8; // 地面贴花不要堆积一地矩形残影
    }
  }

  impact(pos, color) {
    const it = this.hits.get();
    const m = it.obj;
    m.visible = true;
    m.position.copy(pos);
    m.material.color.set(color || 0xffd27a);
    m.material.map = frameTexture("fx_impact_seq.png", 0);
    m.material.opacity = 0.8;
    m.scale.setScalar(0.42);
    it.life = it.ttl = 0.3;
    let last = -1;
    it.onUpdate = (x) => {
      const k = 1 - x.life / x.ttl;
      const f = Math.min(5, Math.floor(k * 6));
      if (f !== last) { last = f; x.obj.material.map = frameTexture("fx_impact_seq.png", f); }
      x.obj.scale.setScalar(0.42 + k * 0.8);
      x.obj.material.opacity = Math.max(0, (x.life / x.ttl) * 0.8);
    };
    if (Math.random() < 0.35) {
      const s = this.sparks.get();
      s.obj.visible = true;
      s.obj.position.copy(pos);
      s.obj.material.opacity = 0.7;
      s.life = s.ttl = 0.18;
      s.onUpdate = (x) => { x.obj.material.opacity = Math.max(0, (x.life / x.ttl) * 0.7); };
    }
  }

  update(dt) {
    this.flashes.update(dt);
    this.tracers.update(dt);
    this.booms.update(dt);
    this.rings.update(dt);
    this.smokes.update(dt);
    this.hits.update(dt);
    this.bloods.update(dt);
    this.sparks.update(dt);
    this.decals.update(dt);
  }
}

export default Effects;
