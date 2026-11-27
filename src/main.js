/**
 * 启动流程
 * ------------------------------------------------------------------
 * 1. 读 URL 参数（lang / level / autoplay）→ 初始化 i18n
 * 2. 初始化公共 SDK（域名锁 / 防调试 / 埋点 / 广告）+ 存档 / 音频 / UI
 * 3. 预加载音频（失败自动走合成兜底）
 * 4. 创建游戏 → 显示主菜单
 * 5. 加载完成后再执行域名锁（未授权域名：等 3 秒跳转）
 */

import { GAME_CONFIG } from "../config/game.config.js";
import { LOCALES } from "../config/locales.js";
import { DOMAIN_CONFIG, SHARE_BASE_URL } from "../config/domains.config.js";
import { ADS_CONFIG } from "../config/ads.config.js";
import { I18n } from "./core/i18n.js";
import { SaveStore } from "./core/save.js";
import { AudioEngine } from "./core/audio.js";
import { AdsBridge } from "./core/ads.js";
import { DomainGuard } from "./core/domain.js";
import { UI } from "./ui/ui.js";
import { Game } from "./game/game.js";

const params = new URLSearchParams(location.search);

/* ------------------------------ 1. i18n ------------------------------ */
const i18n = new I18n(LOCALES);
i18n.init();

/* ----------------------- 1.1 注入 OG / Twitter Card meta ----------------------- */
(function injectSocialMeta() {
  const upsert = (key, val, byProperty) => {
    const attr = byProperty ? "property" : "name";
    let el = document.head.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute("content", val);
  };
  const title = i18n.t("game_title") + " — " + i18n.t("game_sub");
  const desc = i18n.t("og_desc");
  const base = SHARE_BASE_URL || location.origin + "/";
  const img = (base.endsWith("/") ? base : base + "/") + "og-cover.jpg";
  upsert("og:title", title, true);
  upsert("og:description", desc, true);
  upsert("og:image", img, true);
  upsert("og:url", base, true);
  upsert("twitter:title", title, false);
  upsert("twitter:description", desc, false);
  upsert("twitter:image", img, false);
})();

/* ------------------------------ 2. 基础模块 ------------------------------ */
const save = new SaveStore(GAME_CONFIG);
save.load();

const audio = new AudioEngine({ basePath: "assets/audio/" });
audio.setMuted(save.state.sound === false);

const ui = new UI({ i18n });

const sdk = typeof window !== "undefined" ? window.GameSDK : null;
if (sdk) {
  try {
    sdk.init({
      appId: GAME_CONFIG.meta.id,
      appName: GAME_CONFIG.meta.title,
      version: GAME_CONFIG.meta.version,
      domain: DOMAIN_CONFIG,
      ads: Object.assign({}, ADS_CONFIG, { mockText: i18n.t("ad_playing") })
    });
    save.bindSDK(sdk);
  } catch (e) {
    console.warn("[main] SDK 初始化失败，继续以无 SDK 模式运行", e);
  }
}

const ads = new AdsBridge(ADS_CONFIG, i18n);
const guard = new DomainGuard(DOMAIN_CONFIG, i18n);

ads.init({
  onOverlayShow: (text) => {
    ui.showAdOverlay(text);
    audio.setMuted(true);
    if (window.__JS_GAME__) window.__JS_GAME__.setFrozen(true);
  },
  onOverlayHide: () => {
    ui.hideAdOverlay();
    audio.setMuted(save.state.sound === false);
    if (window.__JS_GAME__) window.__JS_GAME__.setFrozen(false);
  },
  onStart: () => {
    audio.setMuted(true);
  },
  onEnd: () => {
    audio.setMuted(save.state.sound === false);
  }
});

/* ------------------------------ 3. 启动 ------------------------------ */
const canvas = document.getElementById("game-canvas");

async function boot() {
  ui.showLoading(0.04);
  audio.ensure();

  // 音频预加载（失败也不阻塞）
  try {
    await audio.preload((done, total) => {
      ui.showLoading(0.08 + (done / total) * 0.72);
    });
  } catch (e) {
    /* 忽略 */
  }

  ui.showLoading(0.86);

  const game = new Game({
    canvas, ui, audio, i18n, ads, save,
    lowFx: params.get("lowfx") === "1"
  });
  window.__JS_GAME__ = game;
  window.RAGDOLL_FRONTLINE = { game, ui, audio, i18n, save, ads, guard, sdk, config: GAME_CONFIG };
  game.autoPlay = params.get("autoplay") === "1";
  game.init();

  /* ---------- UI 回调 ---------- */
  const refresh = () => {
    if (ui.screen === "menu") ui.showMenu(save.state);
    else if (ui.screen === "pause") ui.showPause(save.state);
    else if (ui.screen === "levels") ui.showLevelSelect(save.state);
  };

  ui.cb = {
    click: () => {
      audio.unlock();
      audio.play("ui_click", { vol: 0.6 });
    },
    start: () => {
      const lv = Math.max(1, Math.min(24, save.state.bestLevel || 1));
      game.startLevel(lv, { autoStart: game.autoPlay });
    },
    levels: () => ui.showLevelSelect(save.state),
    pickLevel: (id) => game.startLevel(id, { autoStart: game.autoPlay }),
    howto: () => ui.showHowto(),
    menu: () => game.quitToMenu(),
    introStart: () => game.beginPlay(),
    resume: () => game.resume(),
    restart: () => game.restartLevel(),
    quit: () => game.quitToMenu(),
    toggleSound: () => {
      save.state.sound = !save.state.sound;
      save.save();
      audio.setMuted(!save.state.sound);
      refresh();
    },
    winNext: () => game.nextLevel(),
    winReplay: () => game.restartLevel(),
    openShop: () => ui.showShop(game._shopState()),
    shopContinue: () => game.resumeWave(),
    loseRetry: () => game.restartLevel(),
    loseRevive: () => game.revive(),
    buyUpgrade: (type) => {
      const r = game.buyUpgrade(type);
      if (!r.ok && r.reason === "coins") {
        ui.toast(i18n.t("shop_locked", { n: r.need }));
      }
      ui.showShop(game._shopState());
    },
    buyWeapon: (id) => {
      const r = game.buyWeapon(id);
      if (!r.ok && r.reason === "coins") ui.toast(i18n.t("shop_locked", { n: r.need }));
      ui.showShop(game._shopState());
    },
    buyGear: (id) => {
      const r = game.buyGear(id);
      if (!r.ok && r.reason === "coins") ui.toast(i18n.t("shop_locked", { n: r.need }));
      ui.showShop(game._shopState());
    },
    canDoubleCoins: () => ads.canShow("doubleCoins") && !game._doubled,
    doubleCoins: async () => {
      const ok = await game.doubleCoins();
      if (ok) ui.showWin(Object.assign({}, ui._result, { coins: (ui._result.coins || 0) + GAME_CONFIG.economy.levelBonus(game.levelId) }));
      const btn = ui.layer.querySelector("#doubleBtn");
      if (btn) btn.remove();
    },
    openShare: () => {
      const r = ui._result || {};
      ui.showShare({
        level: r.level || game.levelId,
        score: r.score || game.score,
        kills: r.kills || game.levelKills,
        name: save.state.name
      });
    },
    saveName: (name) => {
      // 昵称会进分享链接 / 卡片 / 存档，先滤掉控制字符和尖括号（纵深防御）
      save.state.name = String(name || "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 18);
      save.save();
    },
    track: (event, payload) => {
      if (sdk && sdk.track) sdk.track(event, payload);
    },
    reset: () => {
      if (!window.confirm(i18n.t("menu_reset_confirm"))) return;
      save.reset();
      ui.showMenu(save.state);
    },
    goNow: () => guard.goNow()
  };

  ui.cb.weaponSlots = () => {
    return GAME_CONFIG.weapons
      .map((w, i) => {
        const owned = save.state.weapons.includes(w.id);
        const active = i === game.weaponIndex;
        return `<span class="slot ${active ? "on" : ""} ${owned ? "" : "lock"}">${i + 1}</span>`;
      })
      .join("");
  };

  /* ---------- 反调试暂停 ---------- */
  if (sdk && sdk.protect && sdk.protect.onPauseRequest) {
    sdk.protect.onPauseRequest(() => {
      if (game.state === "playing") game.pause();
    });
  }

  ui.showLoading(1);
  setTimeout(() => {
    ui.hideAll();
    game.quitToMenu();
    // 调试：直接进入指定关卡
    const lv = parseInt(params.get("level") || "0", 10);
    if (lv >= 1) {
      game.startLevel(lv, { autoStart: game.autoPlay });
    }
    sdk && sdk.trackLoad && sdk.trackLoad({ level: game.levelId, lang: i18n.lang });

    // 域名锁放在「加载完毕」之后：未授权域名等 3 秒跳转
    guard.guard({
      onLock: (info) => ui.showLock(info),
      onTick: (sec) => ui.updateLock(sec)
    });
  }, 260);
}

boot();
