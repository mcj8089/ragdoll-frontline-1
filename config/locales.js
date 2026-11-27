/**
 * RAGDOLL FRONTLINE · 中英文案
 * ------------------------------------------------------------------
 * 通过 URL 参数 ?lang=zh 切换中文，默认英文。游戏内无语言切换按钮。
 */

export const LOCALES = {
  en: {
    /* ---------- 元信息 ---------- */
    lang_name: "English",
    game_title: "RAGDOLL FRONTLINE",
    game_sub: "Realistic soldiers. Real battlefields. Ragdoll physics.",

    /* ---------- 通用 ---------- */
    btn_start: "DEPLOY",
    btn_resume: "RESUME",
    btn_restart: "RESTART",
    btn_quit: "ABANDON MISSION",
    btn_continue: "CONTINUE",
    btn_replay: "REPLAY",
    btn_menu: "MAIN MENU",
    btn_buy: "BUY",
    btn_owned: "OWNED",
    btn_locked: "LOCKED",
    btn_confirm: "CONFIRM",
    btn_skip: "SKIP",
    btn_next: "NEXT WAVE",
    btn_watch_ad: "WATCH AD",
    btn_share: "SHARE YOUR GLORY",

    loading: "DEPLOYING…",
    tip_desktop: "Best played with keyboard & mouse",

    /* ---------- 主菜单 ---------- */
    menu_start: "CAMPAIGN",
    menu_levels: "OPERATIONS",
    menu_howto: "FIELD MANUAL",
    menu_sound: "SOUND",
    sound_on: "ON",
    sound_off: "OFF",
    menu_reset: "RESET SAVE",
    menu_reset_confirm: "Wipe all progress?",
    menu_best: "Best Operation",
    menu_coins: "Requisition",
    level_locked: "Complete previous operation",

    /* ---------- 教程 ---------- */
    howto_title: "FIELD MANUAL",
    howto_move: "WASD — Move · Shift — Sprint",
    howto_aim: "Mouse — Aim · LMB — Fire",
    howto_weapons: "1-5 — Weapons · R — Reload",
    howto_gear: "Q — Turret · E — Mine · F — Stim · G — Rage",
    howto_goal: "Hold the line. Wipe every wave. Rip through ragdolls.",
    howto_boss: "Boss vehicles arrive on operations 4 / 8 / 12 / 16.",

    /* ---------- HUD ---------- */
    hud_wave: "WAVE",
    hud_enemies: "HOSTILES",
    hud_level: "OPERATION",
    hud_kills: "KILLS",
    hud_score: "SCORE",
    hud_gear_ready: "READY",
    hud_gear_cd: "CD",
    hud_wave_incoming: "WAVE {n} INCOMING",
    hud_boss_incoming: "PRIORITY TARGET INBOUND",
    hud_level_clear: "AREA SECURED",
    hud_reload: "RELOADING",

    /* ---------- 暂停 ---------- */
    pause_title: "MISSION PAUSED",

    /* ---------- 结算 ---------- */
    win_title: "OPERATION COMPLETE",
    lose_title: "K.I.A.",
    result_wave: "WAVES HELD",
    result_kills: "CONFIRMED KILLS",
    result_score: "SCORE",
    result_coins: "REQUISITION EARNED",
    result_best: "NEW RECORD!",
    revive_title: "MEDEVAC AVAILABLE",
    revive_desc: "Watch an ad to redeploy with full health",
    revive_decline: "NO THANKS",
    double_coins: "DOUBLE REQUISITION",

    /* ---------- 商店（波间升级） ---------- */
    shop_title: "REQUISITIONS",
    shop_coins: "CREDITS",
    up_damage: "DAMAGE",
    up_damage_desc: "+12% weapon damage per level",
    up_fireRate: "FIRE RATE",
    up_fireRate_desc: "+10% rate of fire per level",
    up_armor: "ARMOR",
    up_armor_desc: "-8% damage taken per level",
    up_health: "FITNESS",
    up_health_desc: "+25 max health per level",
    shop_gear: "TACTICAL GEAR",
    gear_stim: "Combat Stim",
    gear_stim_desc: "Heal 45 HP + speed boost (F)",
    gear_turret: "Sentry Turret",
    gear_turret_desc: "Auto-firing deployable turret (Q)",
    gear_mine: "Anti-Personnel Mine",
    gear_mine_desc: "Plant proximity mines (E)",
    gear_rage: "Rage Serum",
    gear_rage_desc: "+70% fire rate & +25% damage for 8s (G)",
    shop_locked: "Not enough credits (need {n})",
    shop_max: "MAX LEVEL",
    shop_weapons: "ARMORY",
    shop_keep_fighting: "KEEP FIGHTING",

    /* ---------- 武器 ---------- */
    weapon_rifle: "Assault Rifle",
    weapon_shotgun: "Combat Shotgun",
    weapon_minigun: "Minigun",
    weapon_launcher: "Grenade Launcher",
    weapon_flamer: "Flamethrower",

    /* ---------- 敌人 ---------- */
    enemy_rifleman: "Rifleman",
    enemy_rusher: "Assaulter",
    enemy_heavy: "Juggernaut",
    enemy_grenadier: "Grenadier",

    /* ---------- BOSS ---------- */
    boss_1: "WOLF HUNTER — APC",
    boss_2: "VULTURE — GUNSHIP",
    boss_3: "IRON HAMMER — HEAVY TANK",
    boss_4: "TYRANT — COMMAND FORTRESS",

    /* ---------- 关卡名 ---------- */
    level_1: "Dust Crossroads",
    level_2: "Convoy Ambush",
    level_3: "Old Town Ruins",
    level_4: "Wolf Hunter",
    level_5: "Broken Boulevard",
    level_6: "Frozen Outpost",
    level_7: "White Ridge",
    level_8: "Vulture Strike",
    level_9: "Steel Yard",
    level_10: "Black Rain",
    level_11: "Pinewood Line",
    level_12: "Iron Hammer",
    level_13: "Night Watch",
    level_14: "Forest Push",
    level_15: "Last Ridge",
    level_16: "Tyrant's Fall",

    /* ---------- 分享 ---------- */
    share_title: "SHARE YOUR GLORY",
    share_name_ph: "Your callsign (optional)",
    share_text: "I scored {score} and {kills} ragdoll kills on Operation {level} of Ragdoll Frontline! Can you hold the line better?",
    share_copy: "COPY LINK",
    share_copied: "COPIED!",
    share_native: "MORE…",
    share_invite: "@{name} invites you to play Ragdoll Frontline",
    share_card_saved: "Share card saved · link copied",
    share_card_hint: "Upload this card to {platform}",
    og_desc: "Ragdoll Frontline — a free 3D wave-defense shooter. Hold 24 realistic battlefields, deploy turrets and mines, crush 4 boss war vehicles. Ragdoll physics, no download.",

    /* ---------- 域名锁 ---------- */
    lock_title: "UNAUTHORIZED DOMAIN",
    lock_desc: "This game only runs on authorized domains. Redirecting to",
    lock_go: "GO NOW",
    lock_countdown: "Redirecting in {s}s",

    /* ---------- 广告 ---------- */
    ad_playing: "AD BREAK",

    /* ---------- 其它 ---------- */
    toast_buy_ok: "Purchased!",
    wave_cleared_bonus: "Wave bonus +{n}",
    press_any_key: "CLICK TO TAKE CONTROL"
  },

  zh: {
    /* ---------- 元信息 ---------- */
    lang_name: "中文",
    game_title: "布偶前线",
    game_sub: "写实士兵 · 真实战场 · 布娃娃物理",

    /* ---------- 通用 ---------- */
    btn_start: "开始部署",
    btn_resume: "继续作战",
    btn_restart: "重新开始",
    btn_quit: "放弃任务",
    btn_continue: "继续",
    btn_replay: "再打一次",
    btn_menu: "主菜单",
    btn_buy: "购买",
    btn_owned: "已拥有",
    btn_locked: "未解锁",
    btn_confirm: "确认",
    btn_skip: "跳过",
    btn_next: "下一波",
    btn_watch_ad: "观看广告",
    btn_share: "炫耀战绩",

    loading: "部署中…",
    tip_desktop: "建议使用键盘 + 鼠标游玩",

    /* ---------- 主菜单 ---------- */
    menu_start: "战役模式",
    menu_levels: "行动选择",
    menu_howto: "作战手册",
    menu_sound: "音效",
    sound_on: "开",
    sound_off: "关",
    menu_reset: "重置存档",
    menu_reset_confirm: "确定要清空全部进度吗？",
    menu_best: "最佳行动",
    menu_coins: "军需点",
    level_locked: "先完成上一个行动",

    /* ---------- 教程 ---------- */
    howto_title: "作战手册",
    howto_move: "WASD — 移动 · Shift — 冲刺",
    howto_aim: "鼠标 — 瞄准 · 左键 — 开火",
    howto_weapons: "1-5 — 切换武器 · R — 换弹",
    howto_gear: "Q — 哨戒炮塔 · E — 埋设地雷 · F — 战斗兴奋剂 · G — 狂暴血清",
    howto_goal: "守住防线，清空每一波敌军，把布娃娃打上天。",
    howto_boss: "第 4 / 8 / 12 / 16 行动将有载具 BOSS 压阵。",

    /* ---------- HUD ---------- */
    hud_wave: "波次",
    hud_enemies: "敌军",
    hud_level: "行动",
    hud_kills: "击杀",
    hud_score: "得分",
    hud_gear_ready: "就绪",
    hud_gear_cd: "冷却",
    hud_wave_incoming: "第 {n} 波来袭",
    hud_boss_incoming: "高价值目标接近",
    hud_level_clear: "区域已肃清",
    hud_reload: "换弹中",

    /* ---------- 暂停 ---------- */
    pause_title: "任务暂停",

    /* ---------- 结算 ---------- */
    win_title: "行动完成",
    lose_title: "阵亡",
    result_wave: "守住波次",
    result_kills: "确认击杀",
    result_score: "得分",
    result_coins: "获得军需点",
    result_best: "新纪录！",
    revive_title: "医疗后送可用",
    revive_desc: "观看广告即可满血重新投入战斗",
    revive_decline: "不了，谢谢",
    double_coins: "军需点翻倍",

    /* ---------- 商店 ---------- */
    shop_title: "军需处",
    shop_coins: "军需点",
    up_damage: "武器伤害",
    up_damage_desc: "每级 +12% 武器伤害",
    up_fireRate: "射速",
    up_fireRate_desc: "每级 +10% 射速",
    up_armor: "防弹装具",
    up_armor_desc: "每级 -8% 受到伤害",
    up_health: "体能强化",
    up_health_desc: "每级 +25 最大生命",
    shop_gear: "战术装备",
    gear_stim: "战斗兴奋剂",
    gear_stim_desc: "回复 45 生命并加速（F 键）",
    gear_turret: "哨戒炮塔",
    gear_turret_desc: "自动索敌开火的部署炮塔（Q 键）",
    gear_mine: "反步兵地雷",
    gear_mine_desc: "埋设感应地雷（E 键）",
    gear_rage: "狂暴血清",
    gear_rage_desc: "8 秒内 +70% 射速、+25% 伤害（G 键）",
    shop_locked: "军需点不足（需要 {n}）",
    shop_max: "已满级",
    shop_weapons: "军械库",
    shop_keep_fighting: "继续作战",

    /* ---------- 武器 ---------- */
    weapon_rifle: "突击步枪",
    weapon_shotgun: "战斗霰弹枪",
    weapon_minigun: "加特林机枪",
    weapon_launcher: "榴弹发射器",
    weapon_flamer: "火焰喷射器",

    /* ---------- 敌人 ---------- */
    enemy_rifleman: "步枪手",
    enemy_rusher: "突击兵",
    enemy_heavy: "重装兵",
    enemy_grenadier: "掷弹兵",

    /* ---------- BOSS ---------- */
    boss_1: "猎狼者 — 装甲车",
    boss_2: "秃鹫 — 武装直升机",
    boss_3: "铁锤 — 重型坦克",
    boss_4: "暴君 — 指挥官战车",

    /* ---------- 关卡名 ---------- */
    level_1: "尘十字路口",
    level_2: "车队伏击",
    level_3: "老城废墟",
    level_4: "猎狼者",
    level_5: "断裂大道",
    level_6: "冰封哨站",
    level_7: "白脊山岭",
    level_8: "秃鹫空袭",
    level_9: "钢铁场站",
    level_10: "黑雨",
    level_11: "松林防线",
    level_12: "铁锤压境",
    level_13: "夜哨",
    level_14: "密林推进",
    level_15: "最后一道山脊",
    level_16: "暴君末路",

    /* ---------- 分享 ---------- */
    share_title: "炫耀战绩",
    share_name_ph: "你的呼号（可不填）",
    share_text: "我在《布偶前线》第 {level} 行动拿下 {score} 分、{kills} 个布娃娃击杀！你能守得更久吗？",
    share_copy: "复制链接",
    share_copied: "已复制！",
    share_native: "更多…",
    share_invite: "@{name} 邀请你来玩 布偶前线",
    share_card_saved: "分享卡片已保存 · 链接已复制",
    share_card_hint: "把这张卡片上传到 {platform}",
    og_desc: "《布偶前线》——免费 3D 波次防守射击。守住 24 张写实战场，架设炮塔与地雷，击毁 4 辆 Boss 战车。布娃娃物理，免下载即玩。",

    /* ---------- 域名锁 ---------- */
    lock_title: "未授权域名",
    lock_desc: "本游戏仅在授权域名运行，即将跳转至",
    lock_go: "立即跳转",
    lock_countdown: "{s} 秒后跳转",

    /* ---------- 广告 ---------- */
    ad_playing: "广告播放中",

    /* ---------- 其它 ---------- */
    toast_buy_ok: "购买成功！",
    wave_cleared_bonus: "波次奖励 +{n}",
    press_any_key: "点击画面接管部队"
  }
};

export default LOCALES;
