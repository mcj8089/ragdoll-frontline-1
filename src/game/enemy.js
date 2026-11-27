/**
 * 敌方士兵 AI + 载具 BOSS
 * ------------------------------------------------------------------
 * Enemy     —— 步枪手 / 突击兵 / 重装兵 / 掷弹兵（波次小兵，死亡进布娃娃）
 * BossVehicle —— 装甲车 / 武装直升机 / 重型坦克 / 指挥官战车（4/8/12/16 关）
 * Grenade   —— 通用抛物线爆炸物（敌方手雷 & 玩家榴弹共用）
 */

import * as THREE from "three";
import { createSoldier } from "../art/soldier.js";

function markFireSafe(rig) {
  try {
    if (rig) rig.fire();
  } catch (e) {
    /* 动画失败不影响逻辑 */
  }
}
import { createAPC, createHelicopter, createTank, createFortress } from "../art/vehicles.js";
import { fullTexture } from "../art/assets.js";

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

/* ------------------------------ 通用：圆形碰撞移动 ------------------------------ */
export function moveWithColliders(pos, delta, radius, colliders, arenaR) {
  pos.x += delta.x;
  pos.z += delta.z;
  // 界内
  const d = Math.hypot(pos.x, pos.z);
  if (d > arenaR) {
    pos.x *= arenaR / d;
    pos.z *= arenaR / d;
  }
  // 推出障碍
  for (const c of colliders) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const dd = Math.hypot(dx, dz);
    const min = radius + c.r;
    if (dd < min && dd > 0.0001) {
      const push = (min - dd) / dd;
      pos.x += dx * push;
      pos.z += dz * push;
    }
  }
}

/* ------------------------------ 手雷 / 榴弹 ------------------------------ */
export class Grenade {
  constructor(game, pos, vel, opts = {}) {
    this.game = game;
    this.pos = pos.clone();
    this.vel = vel.clone();
    this.damage = opts.damage || 40;
    this.radius = opts.radius || 4;
    this.fromPlayer = !!opts.fromPlayer;
    this.fuse = opts.fuse || 2.2;
    this.explodeOnLand = !!opts.explodeOnLand;
    this.landed = false;
    this.alive = true;
    // 外形：发光弹体精灵（无几何拼接）
    this.mesh = new THREE.Sprite(new THREE.SpriteMaterial({
      map: fullTexture("fx_reuse_spark.png"),
      color: this.fromPlayer ? 0x9fe06a : 0xffcaa0,
      transparent: true, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true
    }));
    this.mesh.scale.set(0.4, 0.4, 1);
    this.mesh.position.copy(pos);
    game.scene.add(this.mesh);
  }

  update(dt) {
    this.fuse -= dt;
    this.vel.y += -22 * dt;
    this.pos.addScaledVector(this.vel, dt);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.x += dt * 9;
    // 落地弹跳
    if (this.pos.y < 0.12) {
      this.pos.y = 0.12;
      if (this.explodeOnLand && !this.landed) {
        this.landed = true;
        this.explode();
        return;
      }
      if (Math.abs(this.vel.y) > 2) {
        this.vel.y *= -0.42;
        this.vel.x *= 0.7;
        this.vel.z *= 0.7;
      } else {
        this.vel.set(0, 0, 0);
      }
    }
    if (this.fuse <= 0 || this.pos.y <= 0.121 && this.vel.lengthSq() < 0.5) {
      this.explode();
    }
  }

  explode() {
    if (!this.alive) return;
    this.alive = false;
    this.game.scene.remove(this.mesh);
    this.game.explode(this.pos, this.radius, this.damage, { fromPlayer: this.fromPlayer, big: true });
  }
}

/* ------------------------------ 敌方士兵 ------------------------------ */
let ENEMY_ID = 0;

export class Enemy {
  constructor(game, type, def, pos) {
    this.game = game;
    this.id = ++ENEMY_ID;
    this.type = type;
    this.def = def;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.speed = def.speed;
    this.radius = def.radius;
    this.attackDamage = def.damage; // 注意：不能叫 this.damage，会覆盖 damage() 方法
    this.alive = true;
    this.state = "advance";
    this.attackCd = 1 + Math.random();
    this.burstLeft = 0;
    this.burstTimer = 0;
    this.strafeDir = Math.random() > 0.5 ? 1 : -1;
    this.strafeTimer = 1 + Math.random() * 2;
    this.walkT = Math.random() * 10;
    this.hitFlash = 0;

    // 兵种专用逐帧立绘尚未制作时，soldier.js 会按 FRAME_ALIASES 回退到已有素材；
    // 这里用配置里的迷彩色做整体色调区分，避免敌我同款立绘分不清。
    this.rig = createSoldier({
      who: type, // 逐帧素材目录：rifleman / rusher / heavy / grenadier
      tint: def.camo,
      scale: type === "heavy" ? 1.12 : 1
    });
    this.group = this.rig.group;
    this.group.position.copy(pos);
    this.group.rotation.y = Math.random() * Math.PI * 2;
    game.scene.add(this.group);
  }

  get pos() {
    return this.group.position;
  }

  /* ---------- 受击 ---------- */
  damage(amount, dir, hitPos, headshot) {
    if (!this.alive) return { killed: false };
    this.hp -= amount;
    this.hitFlash = 0.12;
    if (this.rig) this.rig.hit(); // 受击逐帧序列（不打断射击）
    this.game.effects.blood(hitPos || _v1.set(this.pos.x, this.pos.y + 1.2, this.pos.z), dir || _v2.set(0, 0, 1), headshot ? 1.6 : 1);
    if (this.hp <= 0) {
      this.die(dir, headshot ? 7 : 5);
      return { killed: true, headshot: !!headshot };
    }
    // 受击僵直：短暂减速
    this.attackCd = Math.max(this.attackCd, 0.35);
    return { killed: false };
  }

  die(dir, force = 5) {
    if (!this.alive) return;
    this.alive = false;
    this.deadT = 0;
    void dir; void force; // 命中方向由死亡逐帧序列表现（向后倒地）
    // 死亡：完整播放倒地逐帧序列并定格（尸体由 _updateEnemies 生命周期回收）
    if (this.rig) this.rig.die();
    this.game.audio.play("enemy_die", { rate: 0.9 + Math.random() * 0.3, vol: 0.5 });
    this.game.onEnemyKilled(this);
  }

  /** 死亡动画播放期：推进帧序列，返回 true 表示尸体仍需保留在场景 */
  corpseUpdate(dt) {
    if (this.rig) this.rig.update(dt, 0);
    this.deadT += dt;
    return this.deadT < 4; // 死亡序列 + 定格停留 4 秒后移除
  }

  dispose() {
    this.game.scene.remove(this.group);
  }

  /* ---------- AI ---------- */
  update(dt, playerPos) {
    if (!this.alive) return;
    const def = this.def;
    const toP = _v1.subVectors(playerPos, this.pos);
    toP.y = 0;
    const dist = toP.length();
    toP.normalize();

    // 面向玩家（平滑转身）
    const targetYaw = Math.atan2(toP.x, toP.z);
    let dy = targetYaw - this.group.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.group.rotation.y += dy * Math.min(1, dt * 8);

    // 受击闪白（贴图材质共享，改用整体前倾表现受击）
    if (this.hitFlash > 0) this.hitFlash -= dt;

    /* ----- 移动意图 ----- */
    let moveDir = _v2.set(0, 0, 0);
    let moving = false;
    const ranged = def.ranged !== false && def.attackRange > 4;

    if (!ranged || def.lob) {
      // 掷弹兵也保持距离
      if (def.lob) {
        const prefer = def.preferRange || [12, 20];
        if (dist > prefer[1]) { moveDir.copy(toP); moving = true; }
        else if (dist < prefer[0]) { moveDir.copy(toP).negate(); moving = true; }
      } else {
        // 近战冲锋
        moveDir.copy(toP);
        moving = true;
      }
    } else {
      // 远程：保持在偏好距离带 + 侧移
      const prefer = def.preferRange || [8, 16];
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeDir *= -1;
        this.strafeTimer = 1.2 + Math.random() * 2.2;
      }
      const side = _v1.set(-toP.z, 0, toP.x).multiplyScalar(this.strafeDir * 0.7);
      if (dist > prefer[1]) {
        moveDir.copy(toP).add(side).normalize();
      } else if (dist < prefer[0]) {
        moveDir.copy(toP).negate().add(side).normalize();
      } else {
        moveDir.copy(side).normalize();
      }
      moving = moveDir.lengthSq() > 0.01;
    }

    if (moving) {
      const step = _v1.copy(moveDir).multiplyScalar(this.speed * dt);
      moveWithColliders(this.pos, step, this.radius, this.game.colliders, this.game.arenaR);
    }

    // 与其他敌人分离
    for (const e of this.game.enemies) {
      if (e === this || !e.alive) continue;
      const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z;
      const dd = Math.hypot(dx, dz);
      const min = this.radius + e.radius + 0.15;
      if (dd < min && dd > 0.001) {
        const push = (min - dd) / dd * 0.5;
        this.pos.x += dx * push;
        this.pos.z += dz * push;
      }
    }

    /* ----- 攻击 ----- */
    this.attackCd -= dt;
    if (this.burstLeft > 0) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.fireAt(playerPos, dist);
        this.burstLeft--;
        this.burstTimer = 0.13;
      }
    } else if (this.attackCd <= 0) {
      if (def.lob && dist <= def.attackRange) {
        // 手雷抛物线
        this.attackCd = def.attackCooldown;
        this.lobGrenade(playerPos, dist);
      } else if (def.ranged === false || def.attackRange <= 4) {
        // 近战
        if (dist <= def.attackRange) {
          this.attackCd = def.attackCooldown;
          this.game.damagePlayer(def.damage, this.pos);
          this.game.audio.play("enemy_shoot", { rate: 0.7, vol: 0.5 });
          // 挥刀：完整播放近战逐帧序列（举刀预备→横劈→收势）
          if (this.rig) this.rig.melee();
        }
      } else if (dist <= def.attackRange) {
        // 开火爆发
        this.attackCd = def.attackCooldown + Math.random() * 0.6;
        this.burstLeft = def.burst || 1;
        this.burstTimer = 0;
      }
    }

    /* ----- 动画（逐帧播放器驱动） ----- */
    const speedNorm = moving ? Math.min(1, this.speed / 4.4) : 0;
    if (this.rig) {
      // 朝向跟随「指向玩家」的方向；group.rotation.y 只驱动枪口，画面朝向由 face 决定
      if (this.rig.face) this.rig.face(toP.x, toP.z, this.game.camera);
      this.rig.update(dt, speedNorm);
    }
  }

  fireAt(playerPos, dist) {
    const def = this.def;
    const muzzle = _v2.set(this.pos.x, this.pos.y + 1.35, this.pos.z);
    const aim = new THREE.Vector3(playerPos.x, playerPos.y + 1.1, playerPos.z);
    // 距离越远命中率越低（下限 0.3：远点也该有威胁，否则玩家回复永远压得住）
    const hitChance = Math.max(0.3, 0.75 - dist * 0.012);
    const hit = Math.random() < hitChance;
    if (!hit) {
      aim.x += (Math.random() - 0.5) * 3.4;
      aim.y += (Math.random() - 0.5) * 1.6;
      aim.z += (Math.random() - 0.5) * 3.4;
    }
    markFireSafe(this.rig);   // 敌人开火：完整播放射击逐帧序列
    this.game.effects.muzzleFlash(muzzle, aim.clone().sub(muzzle).normalize(), 0.7);
    this.game.effects.tracer(muzzle, aim, "#ffcf7a");
    this.game.audio.play("enemy_shoot", { rate: 1 + Math.random() * 0.2, vol: 0.35 });
    if (hit) {
      this.game.damagePlayer(def.damage, this.pos);
    } else {
      // 打在附近地上
      this.game.effects.impact(aim);
    }
  }

  lobGrenade(playerPos, dist) {
    const from = new THREE.Vector3(this.pos.x, this.pos.y + 1.5, this.pos.z);
    // 抛物初速：粗略朝玩家落点
    const t = 1.1 + dist * 0.05;
    const vel = new THREE.Vector3(
      (playerPos.x - from.x) / t + (Math.random() - 0.5) * 1.6,
      0.5 * -(-22) * t * 0.5 + 4.5,
      (playerPos.z - from.z) / t + (Math.random() - 0.5) * 1.6
    );
    this.game.grenades.push(new Grenade(this.game, from, vel, {
      damage: this.def.damage,
      radius: this.def.blastRadius || 3.8,
      fuse: t + 0.15,
      fromPlayer: false
    }));
    this.game.audio.play("grenade_throw", { vol: 0.4 });
  }
}

/* ------------------------------ 载具 BOSS ------------------------------ */
const BOSS_RADIUS = { apc: 2.8, helicopter: 3.4, tank: 3.0, fortress: 3.6 };
const BOSS_CENTER_Y = { apc: 1.1, helicopter: 0, tank: 1.2, fortress: 1.6 };

export class BossVehicle {
  constructor(game, def, pos) {
    this.game = game;
    this.def = def;
    this.type = def.bossType;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.speed = def.speed;
    this.alive = true;
    this.phase = 1; // 半血进入二阶段（加快）
    this.fireCd = 2.5;
    this.burstLeft = 0;
    this.burstTimer = 0;
    this.orbitDir = Math.random() > 0.5 ? 1 : -1;
    this.spawnCd = 8;
    this.t = 0;

    const makers = { apc: createAPC, helicopter: createHelicopter, tank: createTank, fortress: createFortress };
    this.group = makers[this.type]();
    this.group.position.copy(pos);
    this.group.position.y = this.type === "helicopter" ? 9 : 0;
    this.group.rotation.y = Math.random() * Math.PI * 2;
    game.scene.add(this.group);
  }

  get pos() {
    return this.group.position;
  }

  hitRadius() {
    return BOSS_RADIUS[this.type];
  }

  damage(amount, dir, hitPos) {
    if (!this.alive) return { killed: false };
    this.hp -= amount;
    this.game.effects.impact(hitPos || _v1.copy(this.pos).add(_v2.set(0, BOSS_CENTER_Y[this.type], 0)), "#ffd27a");
    if (this.hp <= this.maxHp * 0.5 && this.phase === 1) {
      this.phase = 2;
      this.game.ui.showBanner(this.game.i18n.t("hud_boss_incoming"), "boss");
      this.game.audio.play("boss_alarm", { vol: 0.7 });
    }
    if (this.hp <= 0) {
      this.die();
      return { killed: true };
    }
    return { killed: false };
  }

  die() {
    if (!this.alive) return;
    this.alive = false;
    this.dying = 1.4; // 连环爆炸计时
    this.game.onBossKilled(this);
  }

  dispose() {
    this.game.scene.remove(this.group);
  }

  update(dt, playerPos) {
    if (!this.alive) {
      if (this.dying > 0) {
        this.dying -= dt;
        // 连环爆炸
        if (Math.random() < dt * 8) {
          _v1.copy(this.pos).add(_v2.set(
            (Math.random() - 0.5) * 3, BOSS_CENTER_Y[this.type] + Math.random(), (Math.random() - 0.5) * 3
          ));
          this.game.effects.explosion(_v1, 0.8);
          this.game.audio.play("explosion", { vol: 0.5, rate: 0.9 + Math.random() * 0.3 });
        }
        // 冒烟
        this.group.rotation.z += dt * 0.25 * (this.type === "helicopter" ? 2 : 0.4);
        if (this.type === "helicopter") this.group.position.y = Math.max(0.5, this.group.position.y - dt * 6);
        if (this.dying <= 0) {
          this.game.effects.explosion(this.pos, 2.2);
          this.game.audio.play("explosion", { vol: 0.9, rate: 0.7 });
          this.dispose();
          this.removed = true;
        }
      }
      return;
    }

    this.t += dt;
    const speedMul = this.phase === 2 ? 1.35 : 1;
    const toP = _v1.subVectors(playerPos, this.pos);
    toP.y = 0;
    const dist = toP.length();
    toP.normalize();

    /* ----- 旋翼 ----- */
    const ud = this.group.userData;
    if (ud.rotorMain) {
      ud.rotorMain.rotation.y += dt * (this.phase === 2 ? 34 : 26);
      ud.rotorTail.rotation.x += dt * 40;
    }

    /* ----- 运动 ----- */
    if (this.type === "helicopter") {
      // 绕玩家盘旋，高度 8~11 呼吸
      const orbitR = 15;
      const tang = _v2.set(-toP.z, 0, toP.x).multiplyScalar(this.orbitDir);
      const move = tang.multiplyScalar(this.speed * speedMul * dt);
      if (dist > orbitR + 3) move.addScaledVector(toP, this.speed * 0.6 * dt);
      else if (dist < orbitR - 3) move.addScaledVector(toP, -this.speed * 0.6 * dt);
      this.pos.add(move);
      this.pos.y = 8.5 + Math.sin(this.t * 0.7) * 1.2;
      // 机身姿态：前倾 + 侧倾
      this.group.rotation.y = Math.atan2(toP.x, toP.z);
      this.group.rotation.x = 0.12;
      this.group.rotation.z = this.orbitDir * 0.18;
    } else {
      // 地面载具：保持中距离 + 缓慢绕圈
      const keep = this.type === "tank" ? 17 : this.type === "fortress" ? 20 : 13;
      const tang = _v2.set(-toP.z, 0, toP.x).multiplyScalar(this.orbitDir * 0.55);
      const move = new THREE.Vector3();
      if (dist > keep + 3) move.copy(toP);
      else if (dist < keep - 3) move.copy(toP).negate();
      move.add(tang).normalize().multiplyScalar(this.speed * speedMul * dt);
      this.pos.add(move);
      const d = Math.hypot(this.pos.x, this.pos.z);
      if (d > this.game.arenaR - 4) {
        this.pos.x *= (this.game.arenaR - 4) / d;
        this.pos.z *= (this.game.arenaR - 4) / d;
      }
      this.group.rotation.y += (Math.atan2(toP.x, toP.z) - this.group.rotation.y) * Math.min(1, dt * 3);
    }

    /* ----- 炮塔瞄准 ----- */
    if (ud.turret) {
      const aimYaw = Math.atan2(toP.x, toP.z) - this.group.rotation.y;
      let ay = aimYaw;
      while (ay > Math.PI) ay -= Math.PI * 2;
      while (ay < -Math.PI) ay += Math.PI * 2;
      ud.turret.rotation.y += ay * Math.min(1, dt * 4);
    }

    /* ----- 开火 ----- */
    this.fireCd -= dt;
    if (this.burstLeft > 0) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.fireMG(playerPos);
        this.burstLeft--;
        this.burstTimer = 0.1;
      }
    } else if (this.fireCd <= 0) {
      const rocketCd = this.phase === 2 ? 0.7 : 1;
      if (this.type === "helicopter") {
        this.fireCd = 4.2 * rocketCd;
        this.fireRockets(playerPos);
      } else if (this.type === "tank") {
        this.fireCd = 3.6 * rocketCd;
        this.fireCannon(playerPos);
      } else if (this.type === "fortress") {
        this.fireCd = 4.4 * rocketCd;
        this.fireCannon(playerPos);
        // 副炮机枪
        this.burstLeft = 8;
        this.burstTimer = 0.4;
      } else {
        // APC 机枪
        this.fireCd = 2.8 * rocketCd;
        this.burstLeft = 7;
        this.burstTimer = 0;
      }
      // 指挥官战车周期性空投援军
      if (this.type === "fortress") {
        this.spawnCd -= dt;
        if (this.spawnCd <= 0) {
          this.spawnCd = 9;
          this.game.spawnReinforcements(2);
        }
      }
    }

    /* ----- 冲撞（地面载具） ----- */
    if (this.type !== "helicopter" && dist < 3.6 && this.ramCd <= 0) {
      this.ramCd = 2.2;
      this.game.damagePlayer(26, this.pos);
      this.game.audio.play("explosion", { vol: 0.4, rate: 1.3 });
    }
    if (this.ramCd > 0) this.ramCd -= dt;
  }

  fireMG(playerPos) {
    const from = _v1.copy(this.pos).add(_v2.set(0, BOSS_CENTER_Y[this.type] + 1.2, 0));
    const aim = new THREE.Vector3(playerPos.x, playerPos.y + 1.1, playerPos.z);
    const hit = Math.random() < 0.4;
    if (!hit) {
      aim.x += (Math.random() - 0.5) * 4;
      aim.y += (Math.random() - 0.5) * 2;
      aim.z += (Math.random() - 0.5) * 4;
    }
    this.game.effects.muzzleFlash(from, aim.clone().sub(from).normalize(), 0.8);
    this.game.effects.tracer(from, aim, "#ffcf7a");
    this.game.audio.play("shoot_minigun", { vol: 0.4, rate: 0.9 });
    if (hit) this.game.damagePlayer(5, this.pos);
    else this.game.effects.impact(aim);
  }

  fireRockets(playerPos) {
    for (let i = 0; i < 2; i++) {
      setTimeout(() => {
        if (!this.alive) return;
        const from = new THREE.Vector3().copy(this.pos).add(new THREE.Vector3((i ? 1 : -1) * 1.4, -0.4, 0));
        const vel = new THREE.Vector3(playerPos.x, playerPos.y + 0.8, playerPos.z).sub(from).normalize().multiplyScalar(24);
        this.game.grenades.push(new Grenade(this.game, from, vel, {
          damage: 26, radius: 4, fuse: 2.4, fromPlayer: false
        }));
        this.game.audio.play("shoot_launcher", { vol: 0.5 });
      }, i * 260);
    }
  }

  fireCannon(playerPos) {
    const ud = this.group.userData;
    const from = new THREE.Vector3();
    if (ud.muzzle) ud.muzzle.getWorldPosition(from);
    else from.copy(this.pos).setY(BOSS_CENTER_Y[this.type] + 1);
    const vel = new THREE.Vector3(playerPos.x, playerPos.y + 0.6, playerPos.z).sub(from).normalize().multiplyScalar(30);
    vel.x += (Math.random() - 0.5) * 2.4;
    vel.z += (Math.random() - 0.5) * 2.4;
    this.game.grenades.push(new Grenade(this.game, from, vel, {
      damage: this.type === "fortress" ? 42 : 38,
      radius: 5,
      fuse: 2.6,
      fromPlayer: false
    }));
    this.game.effects.muzzleFlash(from, vel.clone().normalize(), 1.8);
    this.game.audio.play("shoot_launcher", { vol: 0.8, rate: 0.7 });
  }
}
