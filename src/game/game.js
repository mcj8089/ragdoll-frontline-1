/**
 * RAGDOLL FRONTLINE · 游戏主循环
 * ------------------------------------------------------------------
 * 第三人称越肩视角波次防御射击：
 *   玩家士兵 ↔ 敌方士兵波次 ↔ 载具 BOSS ↔ 布娃娃物理 ↔ 军需升级
 *
 * 状态机：menu → intro → playing ⇄ paused / shop → dead(→revive) → win
 */

import * as THREE from "three";
import { GAME_CONFIG } from "../../config/game.config.js";
import { getLevel, MAX_LEVEL } from "../../config/levels.js";
import { buildBattlefield } from "../art/scene.js";
import { Effects } from "../art/effects.js";
import { createSoldier } from "../art/soldier.js";
import { createFPWeapon } from "../art/fpweapon.js";
import { fullTexture, makeSprite } from "../art/assets.js";
import { Enemy, BossVehicle, Grenade, moveWithColliders } from "./enemy.js";

const V0 = new THREE.Vector3();
const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Game {
  constructor({ canvas, ui, audio, i18n, ads, save, lowFx }) {
    this.canvas = canvas;
    this.ui = ui;
    this.audio = audio;
    this.i18n = i18n;
    this.ads = ads || null;
    this.save = save;
    this.lowFx = !!lowFx;

    this.state = "boot"; // boot/menu/intro/playing/paused/shop/dead/win
    this.frozen = false;
    this.autoPlay = false;
    this._apTimer = 0;

    // 关卡 / 波次
    this.levelId = 1;
    this.level = null;
    this.waveIndex = 0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.waveActive = false;
    this.levelKills = 0;
    this.score = 0;
    this._doubled = false;
    this._revived = false;

    // 实体
    this.enemies = [];
    this.grenades = [];
    this.turrets = [];
    this.mines = [];
    this.boss = null;

    // 玩家
    this.player = {
      pos: new THREE.Vector3(0, 0, 0),
      vel: new THREE.Vector3(),
      yaw: 0,
      pitch: 0,
      onGround: true
    };
    this.health = 100;
    this.maxHealth = 100;
    this.weaponIndex = 0;
    this.ammo = {};
    this.reloadTimer = 0;
    this.fireTimer = 0;
    this.minigunSpin = 0;
    this.aiming = false;
    this.gearCd = { stim: 0, turret: 0, mine: 0, rage: 0 };
    this.rageTimer = 0;
    this.stimTimer = 0;
    this.regenTimer = 0;
    this.invuln = 0;
    this.camShake = 0;
    this.recoil = 0;
    this.recoilVel = 0;

    // 输入
    this.keys = Object.create(null);
    this.input = { forward: 0, right: 0, fire: false, sprint: false };

    this.clock = new THREE.Clock();
    this._bindInput();
  }

  /* ================================================================ 初始化 */
  init() {
    const w = () => window.innerWidth;
    const h = () => window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.lowFx,
      powerPreference: "high-performance"
    });
    this.renderer.setSize(w(), h());
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.lowFx ? 1 : 2));
    this.renderer.shadowMap.enabled = !this.lowFx;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      GAME_CONFIG.camera.fov, w() / h(), GAME_CONFIG.camera.near, GAME_CONFIG.camera.far
    );
    this.camera.position.set(0, 2, 6);
    // 第一人称视图模型挂在相机下：相机必须进入场景图，其子节点才会被渲染
    this.scene.add(this.camera);

    this.raycaster = new THREE.Raycaster();
    this.effects = new Effects(this.scene);
    // 逐帧方案：死亡走完整逐帧序列，不再使用布娃娃物理

    // 主菜单背景战场（浅景深气氛）
    this._buildMenuBackdrop();

    // 玩家第三人称模型（进场时重建）；第一人称下仅用于逻辑，渲染时隐藏
    this.firstPerson = !!GAME_CONFIG.camera.firstPerson;
    this.fpWeapon = createFPWeapon();
    this.camera.add(this.fpWeapon.group);
    try { this.fpWeapon.setWeapon(this._currentWeaponDef().id); } catch (e) {}
    this._makePlayerRig();

    window.addEventListener("resize", () => {
      this.camera.aspect = w() / h();
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w(), h());
    });

    this._loop();
  }

  _makePlayerRig() {
    if (this.playerRig) this.scene.remove(this.playerRig.group);
    const p = GAME_CONFIG.player;
    this.playerRig = createSoldier({
      who: "player_" + this._currentWeaponDef().id, // 逐帧素材：player_rifle / player_shotgun / ...
      scale: 1,
      // 跑步循环每落一步扬一次尘，让位移与步伐对得上（不再像整张图被拖着平移）
      onFootstep: (pos, strength) => {
        if (this.effects && this.state === "playing") this.effects.dust(pos, 0.6 + strength * 0.6);
      }
    });
    this.scene.add(this.playerRig.group);
    // 第一人称：不显示我方人物，只显示枪口视图模型
    if (this.firstPerson) this.playerRig.group.visible = false;
  }

  _buildMenuBackdrop() {
    // 移除旧背景（防重复叠加）
    if (this.menuGroup) {
      this.scene.remove(this.menuGroup);
      this.menuGroup = null;
    }
    const g = new THREE.Group();
    this.menuGroup = g;
    // 菜单背景：绘制的沙漠战场全景（带云层/体积光，非纯色）
    this.scene.background = fullTexture("bg_desert.jpg");
    this.scene.fog = new THREE.Fog("#cbb894", 20, 90);
    const hemi = new THREE.HemisphereLight("#cfd8e8", "#8a7a5a", 0.9);
    g.add(hemi);
    const sun = new THREE.DirectionalLight("#ffe9c4", 1.1);
    sun.position.set(18, 30, 12);
    g.add(sun);
    // 地面：带裂纹/车辙的绘制地表（烘焙光影，非纯色）
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(80, 32),
      new THREE.MeshBasicMaterial({ map: fullTexture("ground_desert.jpg", { repeat: [4, 4] }), color: 0xffffff, fog: false })
    );
    ground.rotation.x = -Math.PI / 2;
    g.add(ground);
    // 摆几辆残骸
    import("../art/vehicles.js").then(({ createCar, createMotorcycle }) => {
      const car = createCar({ burnt: true });
      car.position.set(4, 0, -8);
      car.rotation.y = 0.7;
      g.add(car);
      const moto = createMotorcycle({ burnt: true });
      moto.position.set(-5, 0, -6);
      moto.rotation.y = -0.9;
      g.add(moto);
    });
    // 慢速环绕镜头
    this.menuCamT = 0;
    this.scene.add(g);
  }

  /* ================================================================ 输入 */
  _bindInput() {
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (this.state !== "playing" || this.frozen) return;
      if (e.code === "KeyR") this._startReload();
      if (e.code === "KeyQ") this._deployTurret();
      if (e.code === "KeyE") this._plantMine();
      if (e.code === "KeyF") this._useStim();
      if (e.code === "KeyG") this._useRage();
      // 数字键切枪
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= GAME_CONFIG.weapons.length) this._switchWeapon(n - 1);
      if (e.code === "Escape") this.pause();
    });
    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });
    this.canvas.addEventListener("mousedown", (e) => {
      if (this.state === "playing" && !this.frozen && !this._pointerLocked()) {
        this.canvas.requestPointerLock && this.canvas.requestPointerLock();
        return;
      }
      if (this.state !== "playing" || this.frozen) return;
      if (e.button === 0) this.input.fire = true;
      if (e.button === 2) this.aiming = true;
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.input.fire = false;
      if (e.button === 2) this.aiming = false;
    });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    document.addEventListener("mousemove", (e) => {
      if (!this._pointerLocked() || this.state !== "playing" || this.frozen) return;
      const c = GAME_CONFIG.camera;
      const sens = c.sensitivity * (this.aiming ? 0.55 : 1);
      this.player.yaw -= e.movementX * sens;
      this.player.pitch -= e.movementY * sens;
      this.player.pitch = Math.max(c.minPitch, Math.min(c.maxPitch, this.player.pitch));
    });
    document.addEventListener("pointerlockchange", () => {
      if (!this._pointerLocked() && this.state === "playing" && !this.frozen) {
        // 丢失指针锁 → 自动暂停
        this.pause();
      }
    });
  }

  _pointerLocked() {
    return document.pointerLockElement === this.canvas;
  }

  /* ================================================================ 关卡流程 */
  startLevel(id, opts = {}) {
    const lv = getLevel(id);
    this.levelId = id;
    this.level = lv;
    this.save.state.lastLevel = id;
    this.save.save();

    // 清场
    this._disposeField();

    // 战场
    const seed = id * 101 + 7;
    this.battlefield = buildBattlefield(this.scene, GAME_CONFIG.themes[lv.theme], seed, {
      arenaRadius: GAME_CONFIG.world.arenaRadius,
      fogNear: GAME_CONFIG.world.fogNear,
      fogFar: GAME_CONFIG.world.fogFar
    });
    this.colliders = this.battlefield.colliders;
    this.solids = this.battlefield.solids;
    this.arenaR = GAME_CONFIG.world.arenaRadius;

    // 玩家重置
    this.maxHealth = GAME_CONFIG.player.maxHealth + (this.save.state.upgrades.health || 0) * 25;
    this.health = this.maxHealth;
    this.player.pos.set(0, 0, 6);
    this.player.vel.set(0, 0, 0);
    this.player.yaw = Math.PI; // 面向 -Z 的战场深处
    this.player.pitch = 0;
    this.invuln = 2;
    this.weaponIndex = 0;
    this.reloadTimer = 0;
    this.rageTimer = 0;
    this.stimTimer = 0;
    this.gearCd = { stim: 0, turret: 0, mine: 0, rage: 0 };
    this.levelKills = 0;
    this.score = 0;
    this._doubled = false;
    this._revived = false;
    this._refillAmmo();
    this._makePlayerRig();

    // 波次
    this.waveIndex = -1;
    this.waveActive = false;
    this.spawnQueue = [];
    this.enemies = [];
    this.boss = null;

    this.state = "intro";
    this.ui.showIntro({
      level: id,
      maxLevel: MAX_LEVEL,
      nameKey: lv.nameKey,
      bossKey: lv.boss != null ? GAME_CONFIG.bosses[lv.boss].nameKey : null,
      waves: lv.waves.length
    });
    if (opts.autoStart || this.autoPlay) this.beginPlay();
  }

  beginPlay() {
    if (this.state !== "intro") return;
    this.ui.clear();
    this.state = "playing";
    this.clock.getDelta();
    this._requestLock();
    this.audio.playMusic("bgm_battle");
    this.save.save();
    const sdk = window.GameSDK;
    sdk && sdk.trackStart && sdk.trackStart({ level: this.levelId });
    this._nextWave();
  }

  pause() {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.input.fire = false;
    document.exitPointerLock && document.exitPointerLock();
    this.ui.showPause(this.save.state);
  }

  resume() {
    if (this.state !== "paused") return;
    this.ui.clear();
    this.state = "playing";
    this.clock.getDelta();
    this._requestLock();
  }

  restartLevel() {
    this.ui.clear();
    this.startLevel(this.levelId, { autoStart: this.autoPlay });
  }

  quitToMenu() {
    this._disposeField();
    this._buildMenuBackdrop();
    this.state = "menu";
    this.ui.showMenu(this.save.state);
    this.audio.playMusic("bgm_menu");
  }

  nextLevel() {
    const next = this.levelId + 1;
    if (next > MAX_LEVEL) {
      // 战役通关：回菜单
      this.quitToMenu();
      return;
    }
    this.ui.clear();
    this.startLevel(next, { autoStart: this.autoPlay });
  }

  _disposeField() {
    if (this.battlefield) {
      this.scene.remove(this.battlefield.group);
      this.battlefield = null;
    }
    for (const e of this.enemies) e.dispose();
    this.enemies = [];
    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.grenades = [];
    for (const t of this.turrets) this.scene.remove(t.group);
    this.turrets = [];
    for (const m of this.mines) this.scene.remove(m.mesh);
    this.mines = [];
    if (this.boss) {
      this.boss.dispose();
      this.boss = null;
    }
    this.ui.setBoss(null);
    // 移除菜单背景（若在）
    if (this.menuGroup) {
      this.scene.remove(this.menuGroup);
      this.menuGroup = null;
    }
  }

  _requestLock() {
    if (!this.autoPlay && this.canvas.requestPointerLock) {
      try {
        this.canvas.requestPointerLock();
      } catch (e) {
        /* ignore */
      }
    }
  }

  /* ================================================================ 波次 */
  _nextWave() {
    this.waveIndex++;
    const lv = this.level;
    if (this.waveIndex >= lv.waves.length) {
      this._levelClear();
      return;
    }
    const wave = lv.waves[this.waveIndex];
    // 展开刷怪队列
    this.spawnQueue = [];
    for (const [type, n] of Object.entries(wave)) {
      if (type === "boss") continue;
      for (let i = 0; i < n; i++) this.spawnQueue.push(type);
    }
    // 洗牌
    for (let i = this.spawnQueue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.spawnQueue[i], this.spawnQueue[j]] = [this.spawnQueue[j], this.spawnQueue[i]];
    }
    this.spawnTimer = 0.4;
    this.waveActive = true;
    this._refillAmmo();

    const isBossWave = wave.boss != null;
    if (isBossWave) {
      const bdef = GAME_CONFIG.bosses[lv.boss];
      const ang = Math.random() * Math.PI * 2;
      const pos = new THREE.Vector3(Math.cos(ang) * 30, 0, Math.sin(ang) * 30);
      this.boss = new BossVehicle(this, bdef, pos);
      this.ui.showBanner(this.i18n.t("hud_boss_incoming"), "boss");
      this.ui.setBoss(bdef.nameKey, 1, 1);
      this.audio.play("boss_alarm", { vol: 0.8 });
      this.audio.playMusic("bgm_boss");
    } else {
      this.ui.showBanner(this.i18n.t("hud_wave_incoming", { n: this.waveIndex + 1 }), "wave");
      this.audio.play("wave_start", { vol: 0.6 });
    }
    this.ui.setLevelWave(this.levelId, this.waveIndex + 1, lv.waves.length);
  }

  _spawnEnemy(type) {
    const def = GAME_CONFIG.enemies[type];
    // 出生点：外圈随机，避开建筑
    let pos = null;
    for (let tries = 0; tries < 12; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const d = this.arenaR - 6 - Math.random() * 8;
      const p = new THREE.Vector3(Math.cos(ang) * d, 0, Math.sin(ang) * d);
      let ok = true;
      for (const c of this.colliders) {
        if (Math.hypot(p.x - c.x, p.z - c.z) < c.r + 1.5) {
          ok = false;
          break;
        }
      }
      if (ok) {
        pos = p;
        break;
      }
    }
    if (!pos) pos = new THREE.Vector3(0, 0, this.arenaR - 8);
    const e = new Enemy(this, type, def, pos);
    this.enemies.push(e);
  }

  spawnReinforcements(n) {
    for (let i = 0; i < n; i++) this._spawnEnemy("rifleman");
  }

  onEnemyKilled(enemy) {
    this.levelKills++;
    const coins = GAME_CONFIG.economy.coinPerKill[enemy.type] || 3;
    this.save.addCoins(coins);
    this.score += 10 + (enemy._headshot ? 15 : 0);
    this.ui.updateCoins(this.save.state.coins);
    this.ui.updateScore(this.score);
  }

  onBossKilled(boss) {
    this.save.addCoins(GAME_CONFIG.economy.coinPerKill.boss);
    this.score += 300;
    this.ui.updateCoins(this.save.state.coins);
    this.ui.updateScore(this.score);
    this.ui.setBoss(null);
    this.audio.playMusic("bgm_battle");
  }

  _checkWaveEnd() {
    if (!this.waveActive) return;
    if (this.spawnQueue.length > 0) return;
    if (this.enemies.some((e) => e.alive)) return;
    if (this.boss && (this.boss.alive || !this.boss.removed)) return;
    // 波次结束
    this.waveActive = false;
    const bonus = GAME_CONFIG.economy.waveBonus;
    this.save.addCoins(bonus);
    this.audio.play("coin", { vol: 0.6 });
    if (this.waveIndex + 1 >= this.level.waves.length) {
      this._levelClear();
    } else {
      // 波间商店
      this.state = "shop";
      document.exitPointerLock && document.exitPointerLock();
      this.audio.play("level_clear", { vol: 0.5 });
      this.ui.showShop(this._shopState());
    }
  }

  resumeWave() {
    if (this.state !== "shop") return;
    this.ui.clear();
    this.state = "playing";
    this.clock.getDelta();
    this._requestLock();
    this._nextWave();
  }

  _levelClear() {
    if (this.state === "win") return;
    this.state = "win";
    document.exitPointerLock && document.exitPointerLock();
    const bonus = GAME_CONFIG.economy.levelBonus(this.levelId);
    this.save.addCoins(bonus);
    this.save.unlockLevel(this.levelId + 1);
    this.save.state.totalKills += this.levelKills;
    this.save.state.totalScore += this.score;
    this.save.save();
    this.audio.playMusic("bgm_victory");
    this.audio.play("level_clear", { vol: 0.8 });
    const sdk = window.GameSDK;
    sdk && sdk.trackWin && sdk.trackWin({ level: this.levelId, score: this.score, kills: this.levelKills });
    // 插屏广告位（每 3 关）
    if (this.ads && this.ads.canShow("stageClear")) {
      this.ads.showInterstitial("stageClear", { level: this.levelId });
    }
    this.ui.showWin({
      level: this.levelId,
      waves: this.level.waves.length,
      kills: this.levelKills,
      score: this.score,
      coins: bonus,
      isLast: this.levelId >= MAX_LEVEL,
      best: this.save.state.bestLevel
    });
  }

  _gameOver() {
    if (this.state === "dead") return;
    this.state = "dead";
    this.input.fire = false;
    document.exitPointerLock && document.exitPointerLock();
    this.audio.stopMusic();
    this.audio.play("player_hurt", { vol: 0.8, rate: 0.7 });
    const sdk = window.GameSDK;
    sdk && sdk.trackFail && sdk.trackFail({ level: this.levelId, kills: this.levelKills });
    this.ui.showLose({
      level: this.levelId,
      kills: this.levelKills,
      score: this.score,
      canRevive: !this._revived && this.ads && this.ads.canShow("revive")
    });
  }

  revive() {
    if (this.state !== "dead" || this._revived) return Promise.resolve(false);
    const doRevive = () => {
      this._revived = true;
      this.health = this.maxHealth;
      this.invuln = GAME_CONFIG.player.reviveInvuln;
      this._refillAmmo();
      // 把附近的敌人推远
      for (const e of this.enemies) {
        if (!e.alive) continue;
        V1.subVectors(e.pos, this.player.pos).setY(0);
        const d = V1.length();
        if (d < 10) {
          e.pos.addScaledVector(V1.normalize(), 10 - d);
        }
      }
      this.ui.clear();
      this.state = "playing";
      this.clock.getDelta();
      this._requestLock();
      this.audio.playMusic("bgm_battle");
      const sdk = window.GameSDK;
      sdk && sdk.trackRevive && sdk.trackRevive({ level: this.levelId, ok: true });
      return true;
    };
    if (this.ads && this.ads.canShow("revive")) {
      return this.ads.showRewarded("revive").then((ok) => (ok ? doRevive() : false));
    }
    return Promise.resolve(doRevive());
  }

  doubleCoins() {
    if (this._doubled) return Promise.resolve(false);
    const apply = () => {
      this._doubled = true;
      this.save.addCoins(GAME_CONFIG.economy.levelBonus(this.levelId));
      this.save.save();
      return true;
    };
    if (this.ads && this.ads.canShow("doubleCoins")) {
      return this.ads.showRewarded("doubleCoins").then((ok) => (ok ? apply() : false));
    }
    return Promise.resolve(apply());
  }

  /* ================================================================ 商店 */
  _shopState() {
    const up = this.save.state.upgrades;
    const ec = GAME_CONFIG.economy;
    return {
      coins: this.save.state.coins,
      wave: this.waveIndex + 1,
      totalWaves: this.level.waves.length,
      upgrades: ["damage", "fireRate", "armor", "health"].map((k) => ({
        id: k,
        level: up[k] || 0,
        max: ec.upgrades[k].max,
        cost: ec.upgrades[k].cost(up[k] || 0),
        canBuy: (up[k] || 0) < ec.upgrades[k].max && this.save.state.coins >= ec.upgrades[k].cost(up[k] || 0)
      })),
      weapons: GAME_CONFIG.weapons.map((w) => ({
        id: w.id,
        nameKey: w.nameKey,
        cost: w.cost,
        owned: this.save.state.weapons.includes(w.id),
        canBuy: !this.save.state.weapons.includes(w.id) &&
          this.save.state.bestLevel >= w.unlockLevel &&
          this.save.state.coins >= w.cost,
        levelLocked: this.save.state.bestLevel < w.unlockLevel
      })),
      gear: Object.entries(GAME_CONFIG.gear).map(([id, g]) => ({
        id,
        nameKey: g.nameKey,
        descKey: id + "_desc",
        cost: g.cost,
        owned: this.save.state.gear.includes(id),
        canBuy: !this.save.state.gear.includes(id) && this.save.state.coins >= g.cost
      }))
    };
  }

  buyUpgrade(id) {
    const ec = GAME_CONFIG.economy;
    const cfg = ec.upgrades[id];
    if (!cfg) return { ok: false };
    const cur = this.save.state.upgrades[id] || 0;
    if (cur >= cfg.max) return { ok: false, reason: "max" };
    const cost = cfg.cost(cur);
    if (!this.save.spend(cost)) return { ok: false, reason: "coins", need: cost };
    this.save.state.upgrades[id] = cur + 1;
    if (id === "health") {
      this.maxHealth += cfg.step;
      this.health += cfg.step;
    }
    this.save.save();
    this.audio.play("powerup", { vol: 0.5 });
    return { ok: true };
  }

  buyWeapon(id) {
    const w = GAME_CONFIG.weapons.find((x) => x.id === id);
    if (!w) return { ok: false };
    if (this.save.state.weapons.includes(id)) return { ok: false, reason: "owned" };
    if (this.save.state.bestLevel < w.unlockLevel) return { ok: false, reason: "level" };
    if (!this.save.spend(w.cost)) return { ok: false, reason: "coins", need: w.cost };
    this.save.unlockWeapon(id);
    this.audio.play("powerup", { vol: 0.5 });
    return { ok: true };
  }

  buyGear(id) {
    const g = GAME_CONFIG.gear[id];
    if (!g) return { ok: false };
    if (this.save.state.gear.includes(id)) return { ok: false, reason: "owned" };
    if (!this.save.spend(g.cost)) return { ok: false, reason: "coins", need: g.cost };
    this.save.unlockGear(id);
    this.audio.play("powerup", { vol: 0.5 });
    return { ok: true };
  }

  upgradeInfo(id) {
    const cfg = GAME_CONFIG.economy.upgrades[id];
    const cur = this.save.state.upgrades[id] || 0;
    return { level: cur, max: cfg.max, cost: cfg.cost(cur) };
  }

  /* ================================================================ 武器 */
  _currentWeaponDef() {
    const owned = this.save.state.weapons;
    const id = owned[this.weaponIndex] || "rifle";
    return GAME_CONFIG.weapons.find((w) => w.id === id) || GAME_CONFIG.weapons[0];
  }

  _weaponSlotIndexById(id) {
    return this.save.state.weapons.indexOf(id);
  }

  _switchWeapon(idx) {
    const owned = this.save.state.weapons;
    if (idx < 0 || idx >= owned.length || idx === this.weaponIndex) return;
    this.weaponIndex = idx;
    this.reloadTimer = 0;
    this.minigunSpin = 0;
    this._refillAmmo();
    this._makePlayerRig();
    if (this.fpWeapon) this.fpWeapon.setWeapon(this._currentWeaponDef().id);
    this.audio.play("reload", { vol: 0.4 });
  }

  _refillAmmo() {
    this.ammo = {};
    for (const id of this.save.state.weapons) {
      const w = GAME_CONFIG.weapons.find((x) => x.id === id);
      this.ammo[id] = w.mag;
    }
  }

  _startReload() {
    const w = this._currentWeaponDef();
    if (this.reloadTimer > 0 || this.ammo[w.id] >= w.mag) return;
    this.reloadTimer = w.reload;
    if (this.playerRig) this.playerRig.reload(); // 触发完整换弹逐帧序列
    if (this.fpWeapon) this.fpWeapon.reload();    // 第一人称枪械翻出换弹动作
    this.audio.play("reload", { vol: 0.6 });
  }

  _fireLoop(dt) {
    const w = this._currentWeaponDef();
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.ammo[w.id] = w.mag;
      }
      return;
    }
    this.fireTimer -= dt;

    // 加特林预热
    if (w.spinup) {
      this.minigunSpin = this.input.fire
        ? Math.min(1, this.minigunSpin + dt / w.spinup)
        : Math.max(0, this.minigunSpin - dt * 2);
    }
    const wantFire = this.input.fire && (w.auto || !this._firedThisPress);
    if (!this.input.fire) this._firedThisPress = false;
    if (!wantFire || this.fireTimer > 0) return;
    if (this.ammo[w.id] <= 0) {
      this._startReload();
      return;
    }
    this._firedThisPress = true;

    const up = this.save.state.upgrades;
    const rageMul = this.rageTimer > 0 ? GAME_CONFIG.gear.rage.fireMul : 1;
    const dmgMul = (1 + (up.damage || 0) * GAME_CONFIG.economy.upgrades.damage.step) *
      (this.rageTimer > 0 ? GAME_CONFIG.gear.rage.damageMul : 1);
    const rateMul = (1 + (up.fireRate || 0) * GAME_CONFIG.economy.upgrades.fireRate.step) * rageMul *
      (w.spinup ? 0.35 + 0.65 * this.minigunSpin : 1);

    this.fireTimer = 60 / (w.rpm * rateMul);
    this.ammo[w.id]--;

    // 射线方向：相机中心 + 扩散
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    const baseDir = this.raycaster.ray.direction.clone();
    const origin = this.raycaster.ray.origin.clone();

    if (w.projectile) {
      // 榴弹
      const g = new Grenade(this, origin.addScaledVector(baseDir, 1.2), baseDir.clone().multiplyScalar(24).addScaledVector(UP, 2.2), {
        damage: w.damage * dmgMul,
        radius: w.blastRadius,
        fuse: 99,
        explodeOnLand: true,
        fromPlayer: true
      });
      this.grenades.push(g);
    } else if (w.flame) {
      // 火焰：短程锥形伤害 + 火粒子
      this._flameAttack(w, dmgMul);
    } else {
      // 弹丸（霰弹多颗）
      for (let p = 0; p < w.pellets; p++) {
        const dir = baseDir.clone();
        dir.x += (Math.random() - 0.5) * w.spread * 2;
        dir.y += (Math.random() - 0.5) * w.spread * 2;
        dir.z += (Math.random() - 0.5) * w.spread * 2;
        dir.normalize();
        this._hitscan(origin, dir, w, dmgMul);
      }
    }

    // 后坐 + 特效 + 音效
    this.recoilVel += w.recoil * 30;
    if (this.playerRig) this.playerRig.fire();   // 触发完整射击逐帧序列（预备→冲击→回弹）
    if (this.fpWeapon) this.fpWeapon.kick(w.recoil); // 第一人称枪械后坐
    this.camShake = Math.min(1, this.camShake + w.recoil * (w.pellets > 1 ? 14 : 6));
    const muzzle = this._muzzleWorld();
    this.effects.muzzleFlash(muzzle, baseDir, w.id === "launcher" ? 1.4 : 0.85);
    this.audio.play(w.sfx, { vol: 0.8, rate: 0.95 + Math.random() * 0.1 });
  }

  _hitscan(origin, dir, w, dmgMul) {
    const range = w.range;
    let bestDist = range;
    let hitEnemy = null;
    let headshot = false;
    let hitBoss = false;
    let hitPoint = origin.clone().addScaledVector(dir, range);

    // 1) 敌兵（球体近似：身体 + 头）—— 用独立向量，避免共享 V1/V2 被污染
    const bC = new THREE.Vector3();
    const hC = new THREE.Vector3();
    for (const e of this.enemies) {
      if (!e.alive) continue;
      bC.set(e.pos.x, e.pos.y + 1.0, e.pos.z);
      hC.set(e.pos.x, e.pos.y + 1.55, e.pos.z);
      const dHead = this._raySphere(origin, dir, hC, 0.24);
      const dBody = this._raySphere(origin, dir, bC, e.def.armored ? 0.62 : 0.5);
      let d = -1;
      let hs = false;
      if (dHead > 0 && dHead < bestDist) {
        d = dHead;
        hs = true;
      }
      if (dBody > 0 && (d < 0 || dBody < d)) {
        d = dBody;
        hs = false;
      }
      if (d > 0 && d < bestDist) {
        bestDist = d;
        hitEnemy = e;
        headshot = hs;
        hitBoss = false;
      }
    }
    // 2) BOSS（包围球）
    if (this.boss && this.boss.alive) {
      const bc = V1.copy(this.boss.pos);
      if (this.boss.type !== "helicopter") bc.y += 1.2;
      const d = this._raySphere(origin, dir, bc, this.boss.hitRadius());
      if (d > 0 && d < bestDist) {
        bestDist = d;
        hitEnemy = null;
        hitBoss = true;
      }
    }
    // 3) 地形 / 建筑（取最近遮挡）
    this.raycaster.set(origin, dir);
    this.raycaster.far = bestDist;
    const solidHits = this.raycaster.intersectObjects(this.solids, false);
    if (solidHits.length && solidHits[0].distance < bestDist) {
      bestDist = solidHits[0].distance;
      hitEnemy = null;
      hitBoss = false;
      hitPoint = solidHits[0].point.clone();
    } else {
      hitPoint = origin.clone().addScaledVector(dir, bestDist);
    }

    // 命中处理
    if (window.__DBG_HITS__ != null) {
      window.__DBG_HITS__.shots++;
      if (hitEnemy) window.__DBG_HITS__.hitE++;
      if (hitBoss) window.__DBG_HITS__.hitB++;
      if (!hitEnemy && !hitBoss) window.__DBG_HITS__.miss++;
    }
    const pierce = w.pierce || 0;
    if (hitEnemy) {
      const dmg = w.damage * dmgMul * (headshot ? 2 : 1);
      enemyDamage(this, hitEnemy, dmg, dir, hitPoint, headshot);
      if (w.knockback) this._knockRagdoll(hitEnemy, dir, w.knockback);
      this.ui.hitmarker(headshot);
      this.audio.play("hitmarker", { vol: 0.4 });
    } else if (hitBoss) {
      const r = this.boss.damage(w.damage * dmgMul, dir, hitPoint);
      this.ui.hitmarker(false);
      if (r.killed) {
        this.ui.hitmarker(true);
      }
    } else {
      this.effects.impact(hitPoint);
    }
    // 曳光
    const muzzle = this._muzzleWorld();
    this.effects.tracer(muzzle, hitPoint);
  }

  _flameAttack(w, dmgMul) {
    // 锥形范围伤害
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    const origin = this.raycaster.ray.origin.clone();
    const dir = this.raycaster.ray.direction.clone();
    let anyHit = false;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      V1.set(e.pos.x, e.pos.y + 1, e.pos.z).sub(origin);
      const dist = V1.length();
      if (dist > w.range) continue;
      V1.normalize();
      if (V1.dot(dir) > 0.86) {
        enemyDamage(this, e, w.damage * dmgMul, dir, V2.set(e.pos.x, e.pos.y + 1.2, e.pos.z), false);
        anyHit = true;
      }
    }
    if (this.boss && this.boss.alive) {
      V1.copy(this.boss.pos).sub(origin);
      if (this.boss.type !== "helicopter") V1.y -= 1;
      const dist = V1.length();
      if (dist < w.range + this.boss.hitRadius() && V1.normalize().dot(dir) > 0.8) {
        this.boss.damage(w.damage * dmgMul * 0.6, dir, null);
        anyHit = true;
      }
    }
    // 火舌粒子（用尘土池染橙）
    for (let i = 0; i < 2; i++) {
      const p = origin.clone().addScaledVector(dir, 2 + Math.random() * (w.range - 2));
      p.x += (Math.random() - 0.5) * 1.2;
      p.y += (Math.random() - 0.5) * 0.8;
      p.z += (Math.random() - 0.5) * 1.2;
      this.effects.impact(p, "#ff8a3c");
    }
    if (anyHit) this.ui.hitmarker(false);
  }

  _raySphere(origin, dir, center, radius) {
    V1.subVectors(center, origin);
    const tca = V1.dot(dir);
    if (tca < 0) return -1;
    const d2 = V1.lengthSq() - tca * tca;
    const r2 = radius * radius;
    if (d2 > r2) return -1;
    const thc = Math.sqrt(r2 - d2);
    const t0 = tca - thc;
    return t0 > 0 ? t0 : tca + thc;
  }

  _knockRagdoll(enemy, dir, force) {
    // 强击退：立即击杀并给大冲量
    if (enemy.alive) {
      enemy._headshot = false;
      enemy.die(dir, force);
    }
  }

  _muzzleWorld() {
    // 第一人称：从枪口视图模型的枪口锚点取世界坐标，曳光/枪口焰从枪管前端发出
    if (this.firstPerson && this.fpWeapon && this.fpWeapon.muzzle) {
      return this.fpWeapon.muzzle.getWorldPosition(new THREE.Vector3());
    }
    const m = this.playerRig && this.playerRig.weapon && this.playerRig.weapon.userData.muzzle;
    if (m) return m.getWorldPosition(new THREE.Vector3());
    return this.player.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
  }

  /* ================================================================ 战术装备 */
  _useStim() {
    if (!this.save.state.gear.includes("stim") || this.gearCd.stim > 0) return;
    const g = GAME_CONFIG.gear.stim;
    this.gearCd.stim = g.cooldown;
    this.health = Math.min(this.maxHealth, this.health + g.heal);
    this.stimTimer = g.duration;
    this.audio.play(g.sfx, { vol: 0.7 });
    this.ui.toast("+45");
  }

  _deployTurret() {
    if (!this.save.state.gear.includes("turret") || this.gearCd.turret > 0) return;
    if (this.turrets.length >= 2) {
      const old = this.turrets.shift();
      this.scene.remove(old.group);
    }
    const g = GAME_CONFIG.gear.turret;
    this.gearCd.turret = g.cooldown;
    // 放在玩家前下方
    const pos = this.player.pos.clone();
    pos.x += Math.sin(this.player.yaw + Math.PI) * -1.6;
    pos.z += Math.cos(this.player.yaw + Math.PI) * -1.6;
    const group = new THREE.Group();
    // 简单三脚架炮塔
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.38, 0.24, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    );
    base.position.y = 0.05;
    group.add(base);
    const head = new THREE.Group();
    head.position.y = 0.62;
    // 绘制的炮塔精灵（无几何拼接）
    const body = makeSprite("prop_turret.png", 1.5, 1.5);
    body.position.y = 0;
    head.add(body);
    const barrel = new THREE.Object3D();
    barrel.position.set(0, 0.02, 0.5);
    head.add(barrel);
    group.add(head);
    group.position.copy(pos);
    this.scene.add(group);
    this.turrets.push({
      group, head, hp: g.hp, life: g.lifetime, cd: 0,
      muzzle: () => {
        const p = new THREE.Vector3();
        barrel.getWorldPosition(p);
        return p;
      }
    });
    this.audio.play(g.sfx, { vol: 0.7 });
  }

  _plantMine() {
    if (!this.save.state.gear.includes("mine") || this.gearCd.mine > 0) return;
    if (this.mines.length >= GAME_CONFIG.gear.mine.maxActive) {
      const old = this.mines.shift();
      this.scene.remove(old.mesh);
    }
    const g = GAME_CONFIG.gear.mine;
    this.gearCd.mine = g.cooldown;
    // 绘制的地雷精灵（无几何拼接）
    const mesh = makeSprite("prop_mine.png", 0.8, 0.8);
    mesh.position.copy(this.player.pos).setY(0.12);
    this.scene.add(mesh);
    this.mines.push({ mesh, armed: 0.8 });
    this.audio.play(g.sfx, { vol: 0.6 });
  }

  _useRage() {
    if (!this.save.state.gear.includes("rage") || this.gearCd.rage > 0) return;
    const g = GAME_CONFIG.gear.rage;
    this.gearCd.rage = g.cooldown;
    this.rageTimer = g.duration;
    this.audio.play(g.sfx, { vol: 0.8 });
    this.ui.showBanner(this.i18n.t("gear_rage"), "boss");
  }

  /* ================================================================ 玩家伤害 */
  damagePlayer(amount, fromPos) {
    if (this.state !== "playing" || this.invuln > 0) return;
    const armor = this.save.state.upgrades.armor || 0;
    const dmg = amount * (1 - armor * GAME_CONFIG.economy.upgrades.armor.step);
    this.health -= dmg;
    this.regenTimer = GAME_CONFIG.player.regenDelay;
    this.camShake = Math.min(1.2, this.camShake + 0.35);
    this.ui.damageFlash();
    this.audio.play("player_hurt", { vol: 0.5, rate: 1.1 });
    if (this.health <= 0) {
      this.health = 0;
    // 玩家倒地：完整播放死亡逐帧序列并定格
    if (this.playerRig) {
      this.playerRig.die();
    }
      this._gameOver();
    }
  }

  explode(pos, radius, damage, opts = {}) {
    this.effects.explosion(pos, Math.min(1.6, radius / 4));
    this.audio.play("explosion", { vol: 0.8, rate: 0.9 + Math.random() * 0.2 });
    // 敌人
    for (const e of this.enemies) {
      if (!e.alive) continue;
      V1.set(e.pos.x, e.pos.y + 0.9, e.pos.z).sub(pos);
      const d = V1.length();
      if (d < radius) {
        const falloff = 1 - (d / radius) * 0.6;
        const dir = V1.normalize().clone();
        const killed = enemyDamage(this, e, damage * falloff, dir, null, false);
        // 布娃娃飞天
        if (!e.alive) {
          // 已在 enemyDamage 里 die()，额外冲量由 die 的 force 表达
        }
      }
    }
    // BOSS
    if (this.boss && this.boss.alive && opts.fromPlayer) {
      V1.copy(this.boss.pos).sub(pos);
      if (this.boss.type !== "helicopter") V1.y -= 1;
      const d = V1.length();
      if (d < radius + this.boss.hitRadius()) {
        this.boss.damage(damage * 0.8, V1.normalize().clone(), null);
      }
    }
    // 玩家（敌方的爆炸才伤害玩家）
    if (!opts.fromPlayer) {
      const d = this.player.pos.distanceTo(pos);
      if (d < radius) {
        this.damagePlayer(damage * (1 - (d / radius) * 0.5), pos);
      }
    }
    // 链爆地雷
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (m.mesh.position.distanceTo(pos) < radius + 1) {
        this.scene.remove(m.mesh);
        this.mines.splice(i, 1);
        setTimeout(() => this.explode(m.mesh.position.clone(), GAME_CONFIG.gear.mine.radius, GAME_CONFIG.gear.mine.damage, { fromPlayer: true }), 120);
      }
    }
    // 相机震动
    const pd = this.player.pos.distanceTo(pos);
    if (pd < radius * 3) {
      this.camShake = Math.min(1.4, this.camShake + (1 - pd / (radius * 3)) * 0.9);
    }
  }

  /* ================================================================ 主循环 */
  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.frozen) return;

    try {
      this._tick(dt);
    } catch (err) {
      // 任何帧内异常都不中断渲染（护栏）
      if (!this._tickErr) {
        this._tickErr = true;
        console.error("[game] tick error:", err && err.stack ? err.stack : String(err));
      } else if (this._tickErrCount < 3) {
        this._tickErrCount = (this._tickErrCount || 0) + 1;
        console.error("[game] tick error:", err && err.stack ? err.stack.split("\n").slice(0, 4).join(" | ") : String(err));
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  _tick(dt) {
    const t = performance.now() / 1000;

    // 第一人称枪械仅在战斗中显示（菜单/暂停/死亡用第三人称或隐藏）
    if (this.fpWeapon) this.fpWeapon.group.visible = this.state === "playing";

    if (this.state === "menu") {
      this.menuCamT += dt * 0.08;
      this.camera.position.set(Math.cos(this.menuCamT) * 14, 4.5, Math.sin(this.menuCamT) * 14);
      this.camera.lookAt(0, 1.2, 0);
      return;
    }

    if (this.state === "playing") {
      if (this.autoPlay) this._autoTick(dt);
      this._updatePlayer(dt);
      this._fireLoop(dt);
      this._updateWaveSpawning(dt);
      this._updateEnemies(dt);
      this._updateBoss(dt);
      this._updateGrenades(dt);
      this._updateTurrets(dt);
      this._updateMines(dt);
      this._checkWaveEnd();
      this._updateHud();
    } else if (this.state === "dead") {
      // 死亡镜头：环绕玩家遗体
      this._deathCam(dt);
    }

    // 通用更新
    this.effects.update(dt);
    if (this.battlefield) this.battlefield.update(dt);
    this._updateCamera(dt, t);
  }

  _updatePlayer(dt) {
    const p = this.player;
    const phys = GAME_CONFIG.physics;
    const playing = this.state === "playing";

    // 移动输入
    let f = 0, r = 0;
    if (playing) {
      if (this.keys["KeyW"]) f += 1;
      if (this.keys["KeyS"]) f -= 1;
      if (this.keys["KeyA"]) r -= 1;
      if (this.keys["KeyD"]) r += 1;
    }
    this.input.forward = f;
    this.input.right = r;
    const sprint = this.keys["ShiftLeft"] || this.keys["ShiftRight"];
    const stim = this.stimTimer > 0 ? GAME_CONFIG.gear.stim.speedMul : 1;
    const speed = phys.walkSpeed * (sprint ? phys.sprintMultiplier : 1) * stim;

    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    // 前方向量（yaw=0 → -Z）
    const move = V0.set(
      (-sin * f + cos * r),
      0,
      (-cos * f - sin * r)
    );
    if (move.lengthSq() > 1) move.normalize();
    move.multiplyScalar(speed * dt);
    moveWithColliders(p.pos, move, phys.playerRadius, this.colliders || [], this.arenaR || 42);

    // 计时器
    for (const k of Object.keys(this.gearCd)) {
      if (this.gearCd[k] > 0) this.gearCd[k] -= dt;
    }
    if (this.rageTimer > 0) this.rageTimer -= dt;
    if (this.stimTimer > 0) this.stimTimer -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    // 生命回复
    if (this.health < this.maxHealth) {
      this.regenTimer -= dt;
      if (this.regenTimer <= 0) {
        this.health = Math.min(this.maxHealth, this.health + GAME_CONFIG.player.regenRate * dt);
      }
    }
    // 后坐力回弹
    this.recoil += this.recoilVel * dt;
    this.recoilVel -= this.recoil * 90 * dt;
    this.recoilVel *= 0.86;

    // 玩家模型（逐帧动画播放器驱动）
    if (this.playerRig) {
      const rig = this.playerRig;
      rig.group.position.copy(p.pos);
      rig.group.rotation.y = p.yaw + Math.PI;
      const moving = move.lengthSq() > 0.0004;
      // 朝向：有移动时朝实际移动方向（横移会左右镜像），否则朝瞄准方向；
      // 转视角用 sin(yaw) 作为 3/4 透视提示，避免侧身素材永远一个姿势。
      const fx = moving ? move.x : -sin;
      const fz = moving ? move.z : -cos;
      if (rig.face) rig.face(fx, fz, this.camera, Math.sin(p.yaw));
      const speedNorm = moving ? Math.min(1, speed / 8) : 0;
      rig.update(dt, speedNorm);
      this._fpMove = speedNorm;
      // 第一人称视角模型：枪身随移动起伏、随开火后坐、随开镜收拢到准星
      if (this.fpWeapon && this.firstPerson) {
        this.fpWeapon.update(dt, { moving, speedNorm, aiming: this.aiming && playing });
      }
    }
  }

  _updateWaveSpawning(dt) {
    if (!this.waveActive || this.spawnQueue.length === 0) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 0.55 + Math.random() * 0.4;
      this._spawnEnemy(this.spawnQueue.shift());
    }
  }

  _updateEnemies(dt) {
    const pp = this.player.pos;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        // 死亡动画播放期：保留尸体继续推进逐帧序列，播完定格停留后回收
        if (e.corpseUpdate && e.corpseUpdate(dt)) continue;
        e.dispose();
        this.enemies.splice(i, 1);
        continue;
      }
      e.update(dt, pp);
    }
  }

  _updateBoss(dt) {
    if (!this.boss) return;
    this.boss.update(dt, this.player.pos);
    if (this.boss && this.boss.alive) {
      this.ui.setBoss(this.boss.def.nameKey, this.boss.hp / this.boss.maxHp, this.boss.phase);
    } else if (this.boss && !this.boss.alive && !this.boss.removed) {
      this.ui.setBoss(this.boss.def.nameKey, 0, 2);
    }
  }

  _updateGrenades(dt) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.update(dt);
      if (!g.alive) this.grenades.splice(i, 1);
    }
  }

  _updateTurrets(dt) {
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.group);
        this.turrets.splice(i, 1);
        continue;
      }
      t.cd -= dt;
      // 索敌：最近敌人在射程内
      let target = null;
      let bestD = GAME_CONFIG.gear.turret.range;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const d = e.pos.distanceTo(t.group.position);
        if (d < bestD) {
          bestD = d;
          target = e;
        }
      }
      if (target) {
        // 转向
        V1.subVectors(target.pos, t.group.position);
        const yaw = Math.atan2(V1.x, V1.z);
        t.head.rotation.y += (yaw - t.head.rotation.y) * Math.min(1, dt * 6);
        if (t.cd <= 0) {
          t.cd = 60 / GAME_CONFIG.gear.turret.rpm;
          const from = t.muzzle();
          const to = new THREE.Vector3(target.pos.x, target.pos.y + 1.1, target.pos.z);
          to.x += (Math.random() - 0.5) * 0.7;
          to.z += (Math.random() - 0.5) * 0.7;
          this.effects.muzzleFlash(from, to.clone().sub(from).normalize(), 0.6);
          this.effects.tracer(from, to);
          this.audio.play("shoot_minigun", { vol: 0.25, rate: 1.2 });
          const hit = Math.random() < 0.55;
          if (hit) {
            enemyDamage(this, target, GAME_CONFIG.gear.turret.damage, to.sub(from).normalize(), null, false);
            this.ui.hitmarker(false);
          } else {
            this.effects.impact(to);
          }
        }
      }
    }
  }

  _updateMines(dt) {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (m.armed > 0) {
        m.armed -= dt;
        continue;
      }
      // 触发检测
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (e.pos.distanceTo(m.mesh.position) < GAME_CONFIG.gear.mine.triggerRadius) {
          this.scene.remove(m.mesh);
          this.mines.splice(i, 1);
          this.audio.play("mine_plant", { vol: 0.5 });
          this.explode(m.mesh.position.clone().setY(0.3), GAME_CONFIG.gear.mine.radius, GAME_CONFIG.gear.mine.damage, { fromPlayer: true });
          break;
        }
      }
    }
  }

  _updateCamera(dt, t) {
    const c = GAME_CONFIG.camera;
    const p = this.player;
    const aim = this.aiming && this.state === "playing";
    const fov = aim ? c.aimFov : c.fov;

    if (this.camera.fov !== fov) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 10);
      this.camera.updateProjectionMatrix();
    }

    if (this.firstPerson) {
      this._updateCameraFP(dt, t, p, aim);
      return;
    }

    // ===== 第三人称越肩（回溯用） =====
    const dist = aim ? c.aimDistance : c.distance;
    const head = V1.set(p.pos.x, p.pos.y + c.height - 0.35, p.pos.z);
    // 相机理想位置：玩家后方 + 越肩偏移
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    // forward = (-sin, 0, -cos)；back = (sin, 0, cos)
    const back = V2.set(sin, 0, cos);
    const right = { x: cos, z: -sin };
    // 俯仰用「轨道相机」约定：往下看（pitch<0）相机升高俯视，往上看（pitch>0）相机压低仰视。
    // 之前垂直项符号写反，往下看会把相机沉到脚底并穿进地面。
    const camPos = new THREE.Vector3(
      head.x + back.x * dist * Math.cos(p.pitch) + right.x * c.shoulder,
      head.y - dist * Math.sin(p.pitch) * 0.7 + 0.25,
      head.z + back.z * dist * Math.cos(p.pitch) + right.z * c.shoulder
    );
    if (camPos.y < 0.45) camPos.y = 0.45;

    // 相机避墙：从头部向 camPos 射线
    if (this.solids && this.solids.length) {
      this.raycaster.set(head, camPos.clone().sub(head).normalize());
      this.raycaster.far = camPos.distanceTo(head) + c.collisionPad;
      const hits = this.raycaster.intersectObjects(this.solids, false);
      if (hits.length) {
        const d = Math.max(0.6, hits[0].distance - c.collisionPad);
        camPos.copy(head).addScaledVector(this.raycaster.ray.direction, d);
      }
    }

    // 震屏
    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * GAME_CONFIG.camera.shakeDecay);
      const s = this.camShake * 0.16;
      camPos.x += (Math.random() - 0.5) * s;
      camPos.y += (Math.random() - 0.5) * s;
      camPos.z += (Math.random() - 0.5) * s;
    }

    // 自动演示模式：相机即时跟随（否则平滑滞后会让准星偏离瞄准点）
    this.camera.position.lerp(camPos, this.autoPlay ? 1 : Math.min(1, dt * 14));
    // 注视点：准星方向前延伸
    const look = new THREE.Vector3(
      head.x - sin * 12,
      head.y + Math.sin(p.pitch + this.recoil * 0.02) * 12,
      head.z - cos * 12
    );
    this.camera.lookAt(look);
  }

  // 第一人称相机：眼睛位置 + 由 yaw/pitch 决定的视线方向，叠加移动起伏与后坐/震屏。
  _updateCameraFP(dt, t, p, aim) {
    const c = GAME_CONFIG.camera;
    const eyeH = 1.55; // 视线高度（角色眼部）
    const pitch = p.pitch + this.recoil * 0.025; // 后坐让视线短暂上扬
    const cp = Math.cos(pitch);
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    // 视线方向（yaw=0 → -Z）
    const dir = V1.set(-sin * cp, Math.sin(pitch), -cos * cp);

    // 移动起伏（仅行走时明显）
    this._fpBob = (this._fpBob || 0) + dt;
    const mv = this._fpMove || 0;
    const eye = V2.set(p.pos.x, p.pos.y + eyeH, p.pos.z);
    eye.y += Math.sin(this._fpBob * 2.2) * 0.012 * mv;
    eye.x += Math.cos(this._fpBob * 1.7) * 0.008 * mv;

    // 震屏
    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * c.shakeDecay);
      const s = this.camShake * 0.12;
      eye.x += (Math.random() - 0.5) * s;
      eye.y += (Math.random() - 0.5) * s;
    }

    this.camera.position.copy(eye);
    this.camera.lookAt(eye.x + dir.x * 10, eye.y + dir.y * 10, eye.z + dir.z * 10);
  }

  _deathCam(dt) {
    // 缓慢抬升俯瞰
    const p = this.player.pos;
    this._dcT = (this._dcT || 0) + dt;
    const a = this._dcT * 0.3;
    this.camera.position.lerp(
      V1.set(p.x + Math.cos(a) * 6, 4.5, p.z + Math.sin(a) * 6),
      Math.min(1, dt * 2)
    );
    this.camera.lookAt(p.x, 0.6, p.z);
  }

  _updateHud() {
    const w = this._currentWeaponDef();
    this.ui.updateHud({
      hp: Math.ceil(this.health),
      maxHp: this.maxHealth,
      ammo: this.ammo[w.id] || 0,
      mag: w.mag,
      reloading: this.reloadTimer > 0,
      weaponNameKey: w.nameKey,
      weaponSlots: this.save.state.weapons.length,
      weaponIndex: this.weaponIndex,
      enemies: this.enemies.filter((e) => e.alive).length + this.spawnQueue.length,
      coins: this.save.state.coins,
      score: this.score,
      kills: this.levelKills,
      gear: {
        stim: this.save.state.gear.includes("stim") ? this.gearCd.stim : -1,
        turret: this.save.state.gear.includes("turret") ? this.gearCd.turret : -1,
        mine: this.save.state.gear.includes("mine") ? this.gearCd.mine : -1,
        rage: this.save.state.gear.includes("rage") ? this.gearCd.rage : -1
      },
      stimActive: this.stimTimer > 0,
      rageActive: this.rageTimer > 0
    });
  }

  /* ================================================================ 自动演示（截图/GIF/验证用） */
  _autoTick(dt) {
    if (this.state !== "playing") return;
    this._apTimer -= dt;
    if (this._apTimer > 0) return;
    this._apTimer = 0.1;
    // 找最近敌人
    let target = null;
    let bestD = 1e9;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(this.player.pos);
      if (d < bestD) {
        bestD = d;
        target = e;
      }
    }
    if (target) {
      // 闭环瞄准：以「相机实际射线」为反馈基准（自动抵消越肩偏移与相机滞后）
      // 俯仰必须从「射线原点（相机）」算起，而不是玩家脚底！
      this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
      const rd = this.raycaster.ray.direction;
      const ro = this.raycaster.ray.origin;
      V2.set(target.pos.x, target.pos.y + 1.05, target.pos.z).sub(ro);
      const dist = Math.max(2, Math.hypot(V2.x, V2.z));
      const wantYaw = Math.atan2(-V2.x, -V2.z);
      const rayYaw = Math.atan2(-rd.x, -rd.z);
      let dy = wantYaw - rayYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.player.yaw += dy * 0.9;
      const wantPitch = Math.atan2(V2.y, dist);
      const rayPitch = Math.asin(Math.max(-1, Math.min(1, rd.y)));
      this.player.pitch += (wantPitch - rayPitch) * 0.9;
      this._aimErr = Math.max(Math.abs(dy), Math.abs(wantPitch - rayPitch));
      // 距离控制
      const bestD = target.pos.distanceTo(this.player.pos);
      if (bestD > 14) {
        this.keys["KeyW"] = true;
        this.keys["KeyS"] = false;
        this.keys["KeyA"] = this.keys["KeyD"] = false;
      } else if (bestD < 7) {
        this.keys["KeyW"] = false;
        this.keys["KeyS"] = true;
      } else {
        this.keys["KeyW"] = false;
        this.keys["KeyS"] = false;
        const strafe = Math.sin(performance.now() / 900) > 0;
        this.keys["KeyA"] = strafe;
        this.keys["KeyD"] = !strafe;
      }
      // 只有瞄准了才开火
      this.input.fire = bestD < 32 && this._aimErr < 0.05;
      // 血量低用兴奋剂
      if (this.health < this.maxHealth * 0.45 && this.save.state.gear.includes("stim") && this.gearCd.stim <= 0) {
        this._useStim();
      }
    } else {
      this.input.fire = false;
      this.keys["KeyW"] = false;
      this._aimErr = 9;
    }
  }

  setFrozen(f) {
    this.frozen = !!f;
    if (!f) this.clock.getDelta();
  }
}

/* 敌人伤害统一入口（供主类与炮塔使用） */
function enemyDamage(game, enemy, dmg, dir, hitPos, headshot) {
  enemy._headshot = !!headshot;
  const r = enemy.damage(dmg, dir, hitPos, headshot);
  return r;
}
