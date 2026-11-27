/**
 * RAGDOLL FRONTLINE · 16 关卡布局
 * ------------------------------------------------------------------
 * 每关 = 战场主题 theme + 波次 waves + 可选 BOSS（第 4/8/12/16 关）
 * waves[i] 是一个「敌种 → 数量」表；波次按顺序刷出，清空当前波才进下一波。
 * bossLevel 的最后一段是 BOSS 阶段（boss + 少量护卫）。
 */

export const LEVELS = [
  /* ---------- 第一章：沙漠之路（教学 → 入门） ---------- */
  {
    id: 1, theme: "desert", nameKey: "level_1",
    waves: [
      { rifleman: 4 },
      { rifleman: 5, rusher: 2 },
      { rifleman: 6, rusher: 3 }
    ]
  },
  {
    id: 2, theme: "desert", nameKey: "level_2",
    waves: [
      { rifleman: 5, rusher: 3 },
      { rifleman: 6, rusher: 4 },
      { rifleman: 7, heavy: 1 }
    ]
  },
  {
    id: 3, theme: "ruins", nameKey: "level_3",
    waves: [
      { rifleman: 6, rusher: 3, heavy: 1 },
      { rifleman: 7, grenadier: 2 },
      { rusher: 6, grenadier: 2, heavy: 1 }
    ]
  },
  {
    id: 4, theme: "desert", nameKey: "level_4", boss: 0,
    waves: [
      { rifleman: 6, rusher: 4 },
      { heavy: 2, grenadier: 2 },
      { boss: 1, rifleman: 3 }      // BOSS：猎狼者装甲车
    ]
  },

  /* ---------- 第二章：废墟城区（压力上升） ---------- */
  {
    id: 5, theme: "ruins", nameKey: "level_5",
    waves: [
      { rifleman: 8, rusher: 4 },
      { grenadier: 3, heavy: 2 },
      { rifleman: 9, rusher: 5, heavy: 1 }
    ]
  },
  {
    id: 6, theme: "tundra", nameKey: "level_6",
    waves: [
      { rifleman: 8, grenadier: 2, rusher: 4 },
      { heavy: 3, rusher: 6 },
      { rifleman: 10, grenadier: 3, heavy: 1 }
    ]
  },
  {
    id: 7, theme: "tundra", nameKey: "level_7",
    waves: [
      { rusher: 8, grenadier: 3 },
      { rifleman: 10, heavy: 3 },
      { rusher: 8, grenadier: 3, heavy: 2 }
    ]
  },
  {
    id: 8, theme: "ruins", nameKey: "level_8", boss: 1,
    waves: [
      { rifleman: 8, grenadier: 3 },
      { heavy: 3, rusher: 6 },
      { boss: 1, rifleman: 4 }      // BOSS：秃鹫武装直升机
    ]
  },

  /* ---------- 第三章：工业区（重装压制） ---------- */
  {
    id: 9, theme: "industrial", nameKey: "level_9",
    waves: [
      { rifleman: 10, heavy: 2 },
      { grenadier: 4, rusher: 7 },
      { rifleman: 11, heavy: 3, grenadier: 2 }
    ]
  },
  {
    id: 10, theme: "night", nameKey: "level_10",
    waves: [
      { rusher: 10, grenadier: 3 },
      { rifleman: 12, heavy: 3 },
      { rusher: 9, grenadier: 4, heavy: 2 }
    ]
  },
  {
    id: 11, theme: "woodline", nameKey: "level_11",
    waves: [
      { rifleman: 12, grenadier: 4, rusher: 5 },
      { heavy: 4, rusher: 8 },
      { rifleman: 13, grenadier: 4, heavy: 2 }
    ]
  },
  {
    id: 12, theme: "industrial", nameKey: "level_12", boss: 2,
    waves: [
      { rifleman: 10, heavy: 3 },
      { grenadier: 5, rusher: 8 },
      { boss: 1, heavy: 2 }         // BOSS：铁锤重型坦克
    ]
  },

  /* ---------- 第四章：终局战线 ---------- */
  {
    id: 13, theme: "night", nameKey: "level_13",
    waves: [
      { rifleman: 13, grenadier: 4, rusher: 6 },
      { heavy: 5, grenadier: 3 },
      { rusher: 12, heavy: 3, grenadier: 3 }
    ]
  },
  {
    id: 14, theme: "woodline", nameKey: "level_14",
    waves: [
      { rifleman: 14, heavy: 4 },
      { rusher: 12, grenadier: 5 },
      { rifleman: 14, heavy: 4, grenadier: 3 }
    ]
  },
  {
    id: 15, theme: "tundra", nameKey: "level_15",
    waves: [
      { heavy: 5, grenadier: 4, rusher: 8 },
      { rifleman: 15, heavy: 4 },
      { rusher: 14, grenadier: 5, heavy: 3 }
    ]
  },
  {
    id: 16, theme: "night", nameKey: "level_16", boss: 3,
    waves: [
      { rifleman: 12, heavy: 4 },
      { grenadier: 6, rusher: 10 },
      { heavy: 5, grenadier: 4 },
      { boss: 1, rifleman: 4, heavy: 2 }  // 终局 BOSS：暴君指挥官战车
    ]
  },

  /* ---------- 第五章：全面反攻（24 关收束） ---------- */
  {
    id: 17, theme: "desert", nameKey: "level_17",
    waves: [
      { rifleman: 16, grenadier: 4, rusher: 6 },
      { heavy: 6, rusher: 12 },
      { rifleman: 16, grenadier: 5, heavy: 3 }
    ]
  },
  {
    id: 18, theme: "ruins", nameKey: "level_18",
    waves: [
      { rusher: 14, grenadier: 5 },
      { rifleman: 16, heavy: 4 },
      { rusher: 14, grenadier: 6, heavy: 3 }
    ]
  },
  {
    id: 19, theme: "industrial", nameKey: "level_19",
    waves: [
      { rifleman: 18, heavy: 4 },
      { grenadier: 7, rusher: 12 },
      { heavy: 6, rifleman: 16, grenadier: 4 }
    ]
  },
  {
    id: 20, theme: "woodline", nameKey: "level_20", boss: 2,
    waves: [
      { rifleman: 14, heavy: 4 },
      { grenadier: 7, rusher: 12 },
      { boss: 1, heavy: 3 }         // BOSS：铁锤重型坦克（再临）
    ]
  },
  {
    id: 21, theme: "tundra", nameKey: "level_21",
    waves: [
      { rifleman: 18, grenadier: 6, rusher: 8 },
      { heavy: 7, rusher: 14 },
      { rifleman: 18, grenadier: 6, heavy: 4 }
    ]
  },
  {
    id: 22, theme: "night", nameKey: "level_22",
    waves: [
      { rusher: 16, grenadier: 6 },
      { rifleman: 20, heavy: 5 },
      { rusher: 16, grenadier: 7, heavy: 4 }
    ]
  },
  {
    id: 23, theme: "desert", nameKey: "level_23",
    waves: [
      { heavy: 7, grenadier: 6, rusher: 10 },
      { rifleman: 20, heavy: 5 },
      { rusher: 18, grenadier: 7, heavy: 4 }
    ]
  },
  {
    id: 24, theme: "ruins", nameKey: "level_24", boss: 3,
    waves: [
      { rifleman: 18, heavy: 5 },
      { grenadier: 8, rusher: 14 },
      { heavy: 6, grenadier: 6 },
      { boss: 1, rifleman: 6, heavy: 3 }  // 终局决战 BOSS：暴君指挥官战车
    ]
  }
];

export const MAX_LEVEL = LEVELS.length;

export function getLevel(id) {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}

/** 某关敌人总数（用于波次结算与难度显示） */
export function levelEnemyCount(level) {
  let n = 0;
  for (const w of level.waves) {
    for (const k of Object.keys(w)) n += w[k];
  }
  return n;
}

export default LEVELS;
