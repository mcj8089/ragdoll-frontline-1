/**
 * RAGDOLL FRONTLINE · 全局数值配置
 * ------------------------------------------------------------------
 * 只放「可调参数」，不放逻辑。想改手感、难度、经济、战场主题，改这一个文件即可。
 *   camera  —— 第三人称越肩相机（距离、肩偏、灵敏度）
 *   physics —— 物理（重力、移速、碰撞体积）
 *   economy —— 经济（赏金、升级价格）
 *   world   —— 战场（雾、太阳、竞技场半径）
 *   themes  —— 关卡战场主题（天空/地面/雾/光照/天气）
 *   weapons —— 枪械数值（伤害、射速、弹匣、价格）
 *   gear    —— 战术装备（兴奋剂 / 炮塔 / 地雷 / 狂暴血清）
 *   enemies —— 敌方士兵（步枪手/冲锋兵/重装兵/掷弹兵）
 *   bosses  —— 载具 BOSS（装甲车 / 武装直升机 / 重型坦克 / 指挥官战车）
 */

export const GAME_CONFIG = {
  meta: {
    id: "ragdoll-frontline",
    title: "Ragdoll Frontline",
    version: "1.0.0"
  },

  /* ============================ 相机 ============================ */
  // firstPerson=true：第一人称视角（不显示我方人物，只显示枪口/枪身视图模型）
  // firstPerson=false：第三人称越肩视角（保留旧逻辑，便于回溯）
  camera: {
    firstPerson: true,
    fov: 66,
    near: 0.1,
    far: 320,
    distance: 4.4,        // 相机到角色距离
    shoulder: 0.85,       // 越肩偏移（右肩）
    height: 1.75,         // 相机悬挂高度
    minPitch: -0.62,
    maxPitch: 0.72,
    sensitivity: 0.0024,
    aimDistance: 2.2,     // 瞄准（右键）时拉近
    aimFov: 50,
    shakeDecay: 7.5,
    collisionPad: 0.35    // 相机避墙探测距离
  },

  /* ============================ 物理 ============================ */
  physics: {
    gravity: -24,
    walkSpeed: 5.6,
    sprintMultiplier: 1.5,
    playerRadius: 0.42,
    friction: 12,
    maxFallSpeed: -40
  },

  /* ============================ 经济 ============================ */
  economy: {
    startCoins: 0,
    coinPerKill: { rifleman: 4, rusher: 3, heavy: 9, grenadier: 6, boss: 130 },
    levelBonus: (level) => 45 + level * 14,
    waveBonus: 14,
    upgrades: {
      // 每级 +12% 伤害，最多 5 级
      damage: { max: 5, cost: (n) => 170 + n * 140, step: 0.12 },
      // 每级 +10% 射速，最多 5 级
      fireRate: { max: 5, cost: (n) => 160 + n * 130, step: 0.1 },
      // 每级 -8% 受到伤害，最多 4 级
      armor: { max: 4, cost: (n) => 190 + n * 150, step: 0.08 },
      // 每级 +25 最大生命，最多 3 级
      health: { max: 3, cost: (n) => 200 + n * 160, step: 25 }
    }
  },

  /* ============================ 世界 ============================ */
  world: {
    arenaRadius: 42,      // 战场可活动半径
    fogNear: 26,
    fogFar: 130,
    sunDir: [0.45, 1, 0.32],
    hudDepth: 10,
    ragdollMax: 26,       // 场上布娃娃上限（超过回收最早的）
    ragdollFade: 14,      // 布娃娃存活秒数
    decalsMax: 90
  },

  /* ============================ 战场主题 ============================ */
  // sky: 天空渐变 [顶, 底]; ground: 地面主色; fog: 雾色; sun: 阳光色强
  // weather: none | sandstorm | snow | rain | overcast
  themes: {
    desert: {
      sky: ["#7fa8cf", "#d9c49a"], ground: "#c2a878", road: "#9b8a68",
      fog: "#cbb894", sun: 1.05, sunColor: "#ffe9c4", weather: "sandstorm",
      building: "#b09a74", accent: "#e8d8ac"
    },
    ruins: {
      sky: ["#8d9aa6", "#c7bfb2"], ground: "#8f8a80", road: "#6f6b64",
      fog: "#a8a396", sun: 0.8, sunColor: "#e8e2d4", weather: "overcast",
      building: "#9a948a", accent: "#c9c2b4"
    },
    tundra: {
      sky: ["#a9c3d8", "#e4ecf2"], ground: "#dfe7ec", road: "#b8c4cd",
      fog: "#d6e2ea", sun: 0.85, sunColor: "#f2f8ff", weather: "snow",
      building: "#b4c0ca", accent: "#eef4f8"
    },
    industrial: {
      sky: ["#6d7a88", "#b9a68c"], ground: "#7d7568", road: "#5f584e",
      fog: "#96907f", sun: 0.9, sunColor: "#f4e3c2", weather: "rain",
      building: "#84796a", accent: "#c0b298"
    },
    woodline: {
      sky: ["#8fb5c9", "#d5cdb2"], ground: "#7d8a5a", road: "#8a7f66",
      fog: "#b3b39a", sun: 0.95, sunColor: "#fff3d6", weather: "none",
      building: "#94865e", accent: "#d6cfa8"
    },
    night: {
      sky: ["#141c2a", "#2e3a4a"], ground: "#2c3138", road: "#22262c",
      fog: "#1d242e", sun: 0.42, sunColor: "#a8c4e8", weather: "rain",
      building: "#38404a", accent: "#5a708c"
    }
  },

  /* ============================ 枪械 ============================ */
  // rpm/60 = 每秒发数；primary 为主武器栏（数字键 1-5 购买后切换）
  weapons: [
    {
      id: "rifle", nameKey: "weapon_rifle", unlockLevel: 1, cost: 0,
      damage: 22, rpm: 540, auto: true, pellets: 1, spread: 0.02,
      mag: 30, reload: 1.5, range: 90, recoil: 0.012, pierce: 0,
      color: "#d8c9a0", sfx: "shoot_rifle"
    },
    {
      id: "shotgun", nameKey: "weapon_shotgun", unlockLevel: 2, cost: 320,
      damage: 12, rpm: 88, auto: false, pellets: 9, spread: 0.075,
      mag: 6, reload: 2.1, range: 26, recoil: 0.04, pierce: 0,
      knockback: 5.2, color: "#b0a080", sfx: "shoot_shotgun"
    },
    {
      id: "minigun", nameKey: "weapon_minigun", unlockLevel: 5, cost: 820,
      damage: 10, rpm: 1500, auto: true, pellets: 1, spread: 0.045,
      mag: 120, reload: 3.2, range: 70, recoil: 0.005, pierce: 0,
      spinup: 0.55, color: "#9aa4ae", sfx: "shoot_minigun"
    },
    {
      id: "launcher", nameKey: "weapon_launcher", unlockLevel: 8, cost: 1150,
      damage: 95, rpm: 42, auto: false, pellets: 1, spread: 0.006,
      mag: 4, reload: 2.6, range: 110, recoil: 0.05, pierce: 0,
      projectile: true, blastRadius: 5.2, color: "#8a9a6a", sfx: "shoot_launcher"
    },
    {
      id: "flamer", nameKey: "weapon_flamer", unlockLevel: 11, cost: 1350,
      damage: 7, rpm: 900, auto: true, pellets: 1, spread: 0.06,
      mag: 200, reload: 2.8, range: 13, recoil: 0.001, pierce: 1,
      flame: true, burn: 4, color: "#c07a3a", sfx: "shoot_flamer"
    }
  ],

  /* ============================ 战术装备 ============================ */
  gear: {
    stim: {
      nameKey: "gear_stim", cost: 400, cooldown: 22,
      heal: 45, speedMul: 1.35, duration: 6, sfx: "stim"
    },
    turret: {
      nameKey: "gear_turret", cost: 650, cooldown: 30,
      hp: 140, damage: 9, rpm: 420, range: 24, lifetime: 22, sfx: "turret_deploy"
    },
    mine: {
      nameKey: "gear_mine", cost: 520, cooldown: 8, maxActive: 3,
      damage: 130, radius: 4.4, triggerRadius: 1.9, sfx: "mine_plant"
    },
    rage: {
      nameKey: "gear_rage", cost: 780, cooldown: 45,
      fireMul: 1.7, damageMul: 1.25, duration: 8, sfx: "rage"
    }
  },

  /* ============================ 敌方士兵 ============================ */
  enemies: {
    rifleman: {
      hp: 55, speed: 2.6, radius: 0.5, height: 1.8, damage: 7,
      attackRange: 22, attackCooldown: 2.2, burst: 3, projectileSpeed: 34,
      preferRange: [8, 16], coins: "rifleman", camo: "#5a6248"
    },
    rusher: {
      hp: 40, speed: 4.4, radius: 0.46, height: 1.78, damage: 14,
      attackRange: 1.9, attackCooldown: 1.1, ranged: false,
      coins: "rusher", camo: "#6b5340"
    },
    heavy: {
      hp: 210, speed: 1.9, radius: 0.62, height: 1.92, damage: 16,
      attackRange: 15, attackCooldown: 2.6, burst: 5, projectileSpeed: 30,
      preferRange: [5, 10], coins: "heavy", camo: "#3c4046", armored: true
    },
    grenadier: {
      hp: 80, speed: 2.2, radius: 0.52, height: 1.8, damage: 30,
      attackRange: 26, attackCooldown: 3.6, projectileSpeed: 13,
      lob: true, blastRadius: 3.8, preferRange: [12, 20], coins: "grenadier",
      camo: "#4d5844"
    }
  },

  /* ============================ 载具 BOSS ============================ */
  // bossType: apc / helicopter / tank / fortress
  bosses: [
    { nameKey: "boss_1", hp: 1600, bossType: "apc", speed: 3.2, scale: 1 },
    { nameKey: "boss_2", hp: 2400, bossType: "helicopter", speed: 4.2, scale: 1 },
    { nameKey: "boss_3", hp: 3400, bossType: "tank", speed: 2.4, scale: 1 },
    { nameKey: "boss_4", hp: 5200, bossType: "fortress", speed: 1.9, scale: 1.15 }
  ],

  /* ============================ 玩家士兵 ============================ */
  player: {
    maxHealth: 100,
    regenDelay: 7,   // 脱战 7 秒后才开始回复（原 5 太快，等于战斗中不死）
    regenRate: 3.5,  // 每秒回复量（原 8 回复强到压过敌方火力）
    reviveInvuln: 2.4,
    camo: "#4a5240",
    startWeapon: "rifle"
  }
};

export default GAME_CONFIG;
