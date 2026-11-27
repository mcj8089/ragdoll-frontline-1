/**
 * DOM 界面层：加载页 / 主菜单 / 选关 / 手册 / 关卡开场 / HUD / 暂停 /
 * 波间商店 / 结算 / 分享 / 域名锁 / 广告遮罩
 * ------------------------------------------------------------------
 * 单 overlay + 常驻 HUD，切屏整体重绘，事件委托处理点击。
 * HUD 数值做 diff 缓存，避免每帧无谓改 DOM。
 */

import { SHARE_BASE_URL } from "../../config/domains.config.js";
import { GAME_CONFIG } from "../../config/game.config.js";
import { MAX_LEVEL } from "../../config/levels.js";
import { artUrl } from "../art/assets.js";

// 10 个社媒平台；card=true 的平台用 Canvas 生成带 logo/网址的分享 PNG 卡片
const SOCIALS = [
  { id: "facebook", icon: "f", card: false },
  { id: "x", icon: "𝕏", card: false },
  { id: "reddit", icon: "◉", card: false },
  { id: "whatsapp", icon: "✆", card: false },
  { id: "telegram", icon: "➤", card: false },
  { id: "linkedin", icon: "in", card: false },
  { id: "discord", icon: "◇", card: true },
  { id: "youtube", icon: "▶", card: true },
  { id: "tiktok", icon: "♪", card: true },
  { id: "instagram", icon: "◎", card: true }
];

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

export class UI {
  constructor(opts) {
    this.i18n = opts.i18n;
    this.cb = {}; // 由 main.js 注入
    this.root = document.getElementById("ui");
    this.root.innerHTML = "";

    this.hud = document.createElement("div");
    this.hud.className = "hud";
    this.hud.id = "hud";
    this.root.appendChild(this.hud);

    this.layer = document.createElement("div");
    this.layer.className = "layer";
    this.root.appendChild(this.layer);

    this.lockLayer = document.createElement("div");
    this.lockLayer.className = "lock-layer";
    this.root.appendChild(this.lockLayer);

    this.adLayer = document.createElement("div");
    this.adLayer.className = "ad-layer";
    this.root.appendChild(this.adLayer);

    this.toastBox = document.createElement("div");
    this.toastBox.className = "toast-box";
    this.root.appendChild(this.toastBox);

    this._screen = "";
    this._hudCache = {};
    this._bannerTimer = null;
    this._buildHUD();
    this._bindEvents();
  }

  t(key, vars) {
    return this.i18n.t(key, vars);
  }

  /* ============================== HUD ============================== */
  _buildHUD() {
    this.hud.innerHTML = `
      <div class="crosshair" id="crosshair">
        <span class="ch-t"></span><span class="ch-b"></span><span class="ch-l"></span><span class="ch-r"></span>
        <span class="ch-dot"></span>
        <span class="hitmarker"></span>
      </div>
      <div class="vignette" id="vignette"></div>
      <div class="hud-top">
        <div class="hud-stage">
          <span class="hud-kicker" data-h="level"></span>
          <span class="hud-wave" data-h="wave"></span>
        </div>
        <div class="hud-boss-wrap hidden" id="bossWrap">
          <div class="boss-name" data-h="bossName"></div>
          <div class="boss-bar"><i data-h="bossFill"></i></div>
          <div class="boss-phase" data-h="bossPhase"></div>
        </div>
        <div class="hud-score">
          <div class="hud-coins"><span class="coin-dot"></span><span data-h="coins">0</span></div>
          <div class="hud-enemies"><span data-h="score">0</span> PTS</div>
          <div class="hud-enemies" data-h="enemies"></div>
        </div>
      </div>
      <div class="hud-bottom">
        <div class="hud-hp">
          <div class="hp-label">${esc(this.t("hud_level"))}</div>
          <div class="hp-bar"><i data-h="hpFill"></i></div>
          <div class="hp-num" data-h="hpNum">100</div>
        </div>
        <div class="hud-gear" id="hudGear"></div>
        <div class="hud-weapon">
          <div class="w-name" data-h="weaponName"></div>
          <div class="w-ammo"><b data-h="ammo">30</b><span>/</span><em data-h="mag">30</em></div>
          <div class="w-reload hidden" data-h="reloading">${esc(this.t("hud_reload"))}</div>
          <div class="w-slots" data-h="slots"></div>
        </div>
      </div>
      <div class="banner" id="banner"></div>
    `;
    this.hudEls = {};
    this.hud.querySelectorAll("[data-h]").forEach((el) => {
      this.hudEls[el.getAttribute("data-h")] = el;
    });
    this.hud.classList.add("hidden");
    this._crosshair = document.getElementById("crosshair");
    this._vignette = document.getElementById("vignette");
    this._banner = document.getElementById("banner");
    this._bossWrap = document.getElementById("bossWrap");
    this._hitmarkerEl = this.hud.querySelector(".hitmarker");
    this._gearBox = document.getElementById("hudGear");
  }

  _bindEvents() {
    this.layer.addEventListener("click", (e) => this._onClick(e));
    this.layer.addEventListener("input", (e) => {
      const el = e.target;
      if (el && el.id === "shareName") {
        this._shareName = el.value.slice(0, 18);
        if (this.cb.saveName) this.cb.saveName(this._shareName);
        const prev = this.layer.querySelector("#sharePreview");
        if (prev) prev.textContent = this._shareText();
      }
    });
    this.layer.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target && e.target.id === "shareName") {
        e.preventDefault();
        this._doShare("x");
      }
    });
  }

  _onClick(e) {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.getAttribute("data-action");
    const level = el.getAttribute("data-level");
    const upgrade = el.getAttribute("data-upgrade");
    const weapon = el.getAttribute("data-weapon");
    const gear = el.getAttribute("data-gear");
    const platform = el.getAttribute("data-share");

    if (this.cb.click) this.cb.click();
    switch (action) {
      case "start": this.cb.start && this.cb.start(); break;
      case "levels": this.cb.levels && this.cb.levels(); break;
      case "howto": this.cb.howto && this.cb.howto(); break;
      case "menu": this.cb.menu && this.cb.menu(); break;
      case "pick": this.cb.pickLevel && this.cb.pickLevel(parseInt(level, 10)); break;
      case "intro": this.cb.introStart && this.cb.introStart(); break;
      case "resume": this.cb.resume && this.cb.resume(); break;
      case "restart": this.cb.restart && this.cb.restart(); break;
      case "quit": this.cb.quit && this.cb.quit(); break;
      case "sound": this.cb.toggleSound && this.cb.toggleSound(); break;
      case "winNext": this.cb.winNext && this.cb.winNext(); break;
      case "winReplay": this.cb.winReplay && this.cb.winReplay(); break;
      case "share": this.cb.openShare && this.cb.openShare(); break;
      case "loseRetry": this.cb.loseRetry && this.cb.loseRetry(); break;
      case "loseRevive": this.cb.loseRevive && this.cb.loseRevive(); break;
      case "buy": this.cb.buyUpgrade && this.cb.buyUpgrade(upgrade); break;
      case "buyWeapon": this.cb.buyWeapon && this.cb.buyWeapon(weapon); break;
      case "buyGear": this.cb.buyGear && this.cb.buyGear(gear); break;
      case "shopContinue": this.cb.shopContinue && this.cb.shopContinue(); break;
      case "double": this.cb.doubleCoins && this.cb.doubleCoins(); break;
      case "reset": this.cb.reset && this.cb.reset(); break;
      case "closeShare": this.hideShare(); break;
      case "copy": this._copyLink(); break;
      case "native": this._nativeShare(); break;
      case "goNow": this.cb.goNow && this.cb.goNow(); break;
      default: break;
    }
    if (platform) this._doShare(platform);
  }

  /* ============================== 通用 ============================== */
  _show(name, html, cls) {
    this._screen = name;
    this.layer.className = "layer active " + (cls || "");
    this.layer.innerHTML = html;
    this.layer.scrollTop = 0;
  }

  clear() {
    this._screen = "";
    this.layer.className = "layer";
    this.layer.innerHTML = "";
    this.showHUD(true);
  }

  hideAll() {
    this.clear();
  }

  get screen() {
    return this._screen;
  }

  showHUD(show) {
    const on = show !== false;
    this.hud.classList.toggle("hidden", !on);
    if (this._crosshair) this._crosshair.classList.toggle("off", !on);
  }

  showLoading(pct) {
    const p = Math.round(Math.max(0, Math.min(1, pct || 0)) * 100);
    this._show(
      "loading",
      `<div class="loading-box">
        <div class="logo small"><span class="logo-j">RAGDOLL</span><span class="logo-s">FRONTLINE</span></div>
        <div class="loading-gear" aria-hidden="true"></div>
        <div class="loading-txt">${esc(this.t("loading"))} · pipygames.com</div>
        <div class="loading-hint">${esc(this.t("tip_desktop"))}</div>
      </div>`,
      "center"
    );
    const gear = this.layer.querySelector(".loading-gear");
    if (gear) gear.style.backgroundImage = "url(\"" + artUrl("ui_loading.png") + "\")";
    this.showHUD(false);
  }

  /* ============================== 主菜单 ============================== */
  showMenu(state) {
    const s = state || {};
    const sound = s.sound !== false;
    const hasProgress = (s.bestLevel || 1) > 1 || (s.totalKills || 0) > 0;
    this._show(
      "menu",
      `<div class="menu-wrap">
        <div class="menu-hero">
          <div class="logo"><span class="logo-j">RAGDOLL</span><span class="logo-s">FRONTLINE</span></div>
          <p class="tagline">${esc(this.t("game_sub"))}</p>
          <div class="menu-badges">
            <span class="badge">${esc(this.t("menu_best"))} <b>${s.bestLevel || 1}</b></span>
            <span class="badge">${esc(this.t("menu_coins"))} <b>${s.coins || 0}</b></span>
          </div>
        </div>
        <div class="menu-actions">
          <button class="btn primary big" data-action="start">${esc(this.t("btn_start"))}</button>
          <button class="btn ghost" data-action="levels">${esc(this.t("menu_levels"))}</button>
          <button class="btn ghost" data-action="howto">${esc(this.t("menu_howto"))}</button>
        </div>
        <div class="menu-foot">
          <button class="mini" data-action="sound">${esc(this.t("menu_sound"))}: ${esc(this.t(sound ? "sound_on" : "sound_off"))}</button>
          <button class="mini" data-action="reset">${esc(this.t("menu_reset"))}</button>
          <span class="ver">v1.0.0</span>
        </div>
      </div>`,
      "menu"
    );
    this.showHUD(false);
  }

  showLevelSelect(state) {
    const s = state || {};
    const best = s.bestLevel || 1;
    let grid = "";
    for (let i = 1; i <= MAX_LEVEL; i++) {
      const locked = i > best;
      const isBoss = i % 4 === 0;
      grid += `<button class="lv ${locked ? "locked" : ""} ${isBoss ? "boss" : ""}"
        data-action="${locked ? "" : "pick"}" data-level="${i}" ${locked ? "disabled" : ""}>
        <span class="lv-num">${i}</span>
        <span class="lv-name">${locked ? esc(this.t("level_locked")) : esc(this.t("level_" + i))}</span>
        ${isBoss ? '<span class="lv-boss">BOSS</span>' : ""}
      </button>`;
    }
    this._show(
      "levels",
      `<div class="panel wide">
        <h2 class="panel-title">${esc(this.t("menu_levels"))}</h2>
        <div class="lv-grid">${grid}</div>
        <button class="btn ghost back" data-action="menu">${esc(this.t("btn_menu"))}</button>
      </div>`,
      "center"
    );
  }

  showHowto() {
    const lines = ["howto_move", "howto_aim", "howto_weapons", "howto_gear", "howto_goal", "howto_boss"]
      .map((k) => `<li>${esc(this.t(k))}</li>`)
      .join("");
    this._show(
      "howto",
      `<button class="skip-btn" data-action="menu" title="${esc(this.t("btn_skip"))}">${esc(this.t("btn_skip"))} ✕</button>
      <div class="panel">
        <h2 class="panel-title">${esc(this.t("howto_title"))}</h2>
        <ul class="howto-list">${lines}</ul>
        <button class="btn primary" data-action="menu">${esc(this.t("btn_menu"))}</button>
      </div>`,
      "center"
    );
  }

  /* ============================== 关卡开场 ============================== */
  showIntro(d) {
    this._show(
      "intro",
      `<button class="skip-btn" data-action="intro" title="${esc(this.t("btn_skip"))}">${esc(this.t("btn_skip"))} ✕</button>
      <div class="intro-wrap">
        ${d.bossKey ? `<div class="intro-boss">${esc(this.t(d.bossKey))}</div>` : ""}
        <div class="intro-stage">${esc(this.t("hud_level"))} ${d.level} / ${d.maxLevel}</div>
        <h1 class="intro-name">${esc(this.t(d.nameKey))}</h1>
        <div class="intro-stats">
          <span>${esc(this.t("hud_wave"))} × ${d.waves}</span>
        </div>
        <button class="btn primary big" data-action="intro">${esc(this.t("press_any_key"))}</button>
      </div>`,
      "center intro"
    );
    this.showHUD(false);
  }

  /* ============================== 暂停 ============================== */
  showPause(state) {
    const s = state || {};
    const sound = s.sound !== false;
    this._show(
      "pause",
      `<div class="panel narrow">
        <h2 class="panel-title">${esc(this.t("pause_title"))}</h2>
        <div class="col">
          <button class="btn primary" data-action="resume">${esc(this.t("btn_resume"))}</button>
          <button class="btn ghost" data-action="restart">${esc(this.t("btn_restart"))}</button>
          <button class="btn ghost" data-action="sound">${esc(this.t("menu_sound"))}: ${esc(this.t(sound ? "sound_on" : "sound_off"))}</button>
          <button class="btn ghost" data-action="quit">${esc(this.t("btn_quit"))}</button>
        </div>
      </div>`,
      "center dim"
    );
    this.showHUD(false);
  }

  /* ============================== 结算 ============================== */
  showWin(d) {
    this._result = d;
    this._resultKind = "win";
    const finalTitle = d.isLast ? this.t("win_title") : this.t("win_title");
    this._show(
      "win",
      `<div class="panel result">
        <div class="result-kicker">${esc(this.t("hud_level"))} ${d.level} · ${esc(this.t("level_" + d.level))}</div>
        <h2 class="panel-title good">${esc(finalTitle)}</h2>
        ${d.isLast ? `<p class="panel-sub">${esc(this.t("result_best"))}</p>` : ""}
        <div class="stat-grid">
          <div class="stat"><span>${esc(this.t("result_kills"))}</span><b>${d.kills}</b></div>
          <div class="stat"><span>${esc(this.t("result_score"))}</span><b>${d.score}</b></div>
          <div class="stat"><span>${esc(this.t("result_wave"))}</span><b>${d.waves}</b></div>
          <div class="stat hl"><span>${esc(this.t("result_coins"))}</span><b>+${d.coins}</b></div>
        </div>
        <div class="result-actions">
          ${d.isLast
            ? `<button class="btn primary big" data-action="menu">${esc(this.t("btn_menu"))}</button>`
            : `<button class="btn primary big" data-action="winNext">${esc(this.t("btn_continue"))}</button>`}
          <div class="row">
            <button class="btn ghost" data-action="winReplay">${esc(this.t("btn_replay"))}</button>
            <button class="btn ghost" data-action="share">${esc(this.t("btn_share"))}</button>
          </div>
          <button class="btn ad hidden" id="doubleBtn" data-action="double">▶ ${esc(this.t("double_coins"))}</button>
        </div>
      </div>`,
      "center dim"
    );
    this.showHUD(false);
    if (this.cb.canDoubleCoins && this.cb.canDoubleCoins()) {
      const b = this.layer.querySelector("#doubleBtn");
      if (b) b.classList.remove("hidden");
    }
  }

  showLose(d) {
    this._result = d;
    this._resultKind = "lose";
    this._show(
      "lose",
      `<div class="panel result">
        <h2 class="panel-title bad">${esc(this.t("lose_title"))}</h2>
        <p class="panel-sub">${esc(this.t("revive_desc"))}</p>
        <div class="stat-grid">
          <div class="stat"><span>${esc(this.t("result_kills"))}</span><b>${d.kills}</b></div>
          <div class="stat"><span>${esc(this.t("result_score"))}</span><b>${d.score}</b></div>
          <div class="stat hl"><span>${esc(this.t("hud_level"))}</span><b>${d.level}</b></div>
        </div>
        <div class="result-actions">
          ${d.canRevive
            ? `<button class="btn ad" data-action="loseRevive">▶ ${esc(this.t("btn_watch_ad"))} · ${esc(this.t("revive_title"))}</button>`
            : ""}
          <div class="row">
            <button class="btn primary" data-action="loseRetry">${esc(this.t("btn_restart"))}</button>
            <button class="btn ghost" data-action="share">${esc(this.t("btn_share"))}</button>
            <button class="btn ghost" data-action="quit">${esc(this.t("btn_quit"))}</button>
          </div>
        </div>
      </div>`,
      "center dim"
    );
    this.showHUD(false);
  }

  /* ============================== 波间商店 ============================== */
  showShop(s) {
    s = s || {};
    const coins = s.coins || 0;

    const upCard = (u) => {
      const maxed = u.level >= u.max;
      return `<div class="shop-card">
        <div class="shop-ico">▲</div>
        <div class="shop-info">
          <h3>${esc(this.t("up_" + u.id))}</h3>
          <p>${esc(this.t("up_" + u.id + "_desc"))}</p>
          <div class="pips">${Array.from({ length: u.max })
            .map((_, i) => `<i class="${i < u.level ? "on" : ""}"></i>`)
            .join("")}</div>
        </div>
        <button class="btn ${maxed ? "ghost" : u.canBuy ? "primary" : "ghost"} small"
          data-action="buy" data-upgrade="${u.id}" ${maxed || !u.canBuy ? "disabled" : ""}>
          ${esc(maxed ? this.t("shop_max") : this.t("btn_buy") + " " + u.cost)}
        </button>
      </div>`;
    };

    let weaponRows = "";
    (s.weapons || []).forEach((w) => {
      const label = w.owned
        ? "✓ " + this.t("btn_owned")
        : w.levelLocked
        ? this.t("btn_locked") + " · OP " + w.unlockLevel
        : this.t("btn_buy") + " " + w.cost;
      weaponRows += `<div class="weapon-row ${w.owned ? "owned" : ""}">
        <span class="wname">${esc(this.t(w.nameKey))}</span>
        <button class="btn ${w.owned ? "ghost" : w.canBuy ? "primary" : "ghost"} tiny"
          data-action="buyWeapon" data-weapon="${w.id}" ${w.owned || !w.canBuy ? "disabled" : ""}>
          ${esc(label)}
        </button>
      </div>`;
    });

    let gearRows = "";
    (s.gear || []).forEach((g) => {
      const label = g.owned ? "✓ " + this.t("btn_owned") : this.t("btn_buy") + " " + g.cost;
      gearRows += `<div class="weapon-row ${g.owned ? "owned" : ""}">
        <span class="wname">${esc(this.t(g.nameKey))}<small style="opacity:.6"> — ${esc(this.t(g.descKey))}</small></span>
        <button class="btn ${g.owned ? "ghost" : g.canBuy ? "primary" : "ghost"} tiny"
          data-action="buyGear" data-gear="${g.id}" ${g.owned || !g.canBuy ? "disabled" : ""}>
          ${esc(label)}
        </button>
      </div>`;
    });

    this._show(
      "shop",
      `<div class="panel wide">
        <div class="shop-head">
          <h2 class="panel-title">${esc(this.t("shop_title"))}</h2>
          <div class="shop-coins"><span class="coin-dot"></span>${coins}</div>
        </div>
        <p class="panel-sub">${esc(this.t("hud_wave"))} ${s.wave || 1} / ${s.totalWaves || 1} · ${esc(this.t("shop_coins"))}</p>
        <div class="shop-cards">
          ${(s.upgrades || []).map(upCard).join("")}
        </div>
        <div class="weapon-block">
          <h3 style="margin:0 0 4px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-dim)">${esc(this.t("shop_weapons"))}</h3>
          ${weaponRows}
          <h3 style="margin:10px 0 4px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-dim)">${esc(this.t("shop_gear"))}</h3>
          ${gearRows}
        </div>
        <button class="btn primary big" data-action="shopContinue">${esc(this.t("shop_keep_fighting"))}</button>
      </div>`,
      "center"
    );
    this.showHUD(false);
  }

  refreshShop(s) {
    if (this._screen === "shop") this.showShop(s);
  }

  /* ============================== HUD 更新 ============================== */
  updateWave(cur, total) {
    if (this.hudEls.wave) this._hudCache.wave = null;
  }

  updateCoins(n) {
    // 下一帧 updateHud 会带过去；这里立即更新
    if (this.hudEls.coins && this._hudCache.coins !== String(n)) {
      this._hudCache.coins = String(n);
      this.hudEls.coins.textContent = String(n);
    }
  }

  updateScore(n) {
    if (this.hudEls.score && this._hudCache.score !== String(n)) {
      this._hudCache.score = String(n);
      this.hudEls.score.textContent = String(n);
    }
  }

  updateHud(d) {
    const c = this._hudCache;
    const set = (el, key, val) => {
      if (!el) return;
      if (c[key] === val) return;
      c[key] = val;
      el.textContent = val;
    };

    set(this.hudEls.level, "level", this.t("hud_level") + " " + this._levelId);
    set(this.hudEls.wave, "wave", this.t("hud_wave") + " " + this._waveA + " / " + this._waveB);
    set(this.hudEls.enemies, "enemies", this.t("hud_enemies") + " " + d.enemies);
    set(this.hudEls.coins, "coins", String(d.coins));
    set(this.hudEls.score, "score", String(d.score));
    set(this.hudEls.hpNum, "hpNum", String(d.hp));
    set(this.hudEls.ammo, "ammo", String(d.ammo));
    set(this.hudEls.mag, "mag", String(d.mag));
    set(this.hudEls.weaponName, "weaponName", this.t(d.weaponNameKey));
    set(this.hudEls.reloading, "reloading", this.t("hud_reload"));

    const hpRatio = Math.max(0, Math.min(1, d.hp / Math.max(1, d.maxHp)));
    if (c.hpRatio !== hpRatio) {
      c.hpRatio = hpRatio;
      if (this.hudEls.hpFill) {
        this.hudEls.hpFill.style.width = (hpRatio * 100).toFixed(1) + "%";
        this.hudEls.hpFill.classList.toggle("low", hpRatio < 0.3);
      }
    }
    if (this.hudEls.reloading) this.hudEls.reloading.classList.toggle("hidden", !d.reloading);
    if (this.hudEls.ammo) this.hudEls.ammo.classList.toggle("empty", d.ammo === 0);

    // 武器槽
    const slotsKey = d.weaponIndex + "|" + d.weaponSlots;
    if (c.slots !== slotsKey) {
      c.slots = slotsKey;
      if (this.hudEls.slots) {
        this.hudEls.slots.innerHTML = this.cb.weaponSlots
          ? this.cb.weaponSlots()
          : "";
      }
    }

    // 战术装备冷却
    if (this._gearBox) {
      const gearDefs = [["Q", "turret"], ["E", "mine"], ["F", "stim"], ["G", "rage"]];
      let html = "";
      let changed = false;
      const sig = gearDefs.map(([k, id]) => {
        const cd = d.gear[id];
        const owned = cd >= 0;
        return k + (owned ? (cd > 0 ? Math.ceil(cd) : 0) : "x");
      }).join(",");
      if (c.gearSig !== sig) {
        c.gearSig = sig;
        for (const [key, id] of gearDefs) {
          const cd = d.gear[id];
          if (cd < 0) continue; // 未购买不显示
          const ready = cd <= 0;
          html += `<span class="slot gear ${ready ? "on" : ""}" title="${key}">${key}</span>`;
        }
        this._gearBox.innerHTML = html;
      }
    }
  }

  setLevelWave(levelId, waveA, waveB) {
    this._levelId = levelId;
    this._waveA = waveA;
    this._waveB = waveB;
  }

  /* ============================== BOSS 血条 ============================== */
  setBoss(nameKey, frac, phase) {
    if (nameKey == null) {
      this._bossWrap.classList.add("hidden");
      this._bossKey = null;
      return;
    }
    if (this._bossKey !== nameKey) {
      this._bossKey = nameKey;
      if (this.hudEls.bossName) this.hudEls.bossName.textContent = this.t(nameKey);
    }
    this._bossWrap.classList.remove("hidden");
    if (this.hudEls.bossFill) {
      const ratio = Math.max(0, Math.min(1, frac == null ? 1 : frac));
      this.hudEls.bossFill.style.width = (ratio * 100).toFixed(1) + "%";
      this.hudEls.bossFill.classList.toggle("rage", phase === 2);
    }
    if (this.hudEls.bossPhase) {
      this.hudEls.bossPhase.textContent = phase === 2 ? "PHASE 2" : "PHASE 1";
      this.hudEls.bossPhase.classList.toggle("rage", phase === 2);
    }
  }

  /* ============================== 反馈 ============================== */
  hitmarker(headshot) {
    if (!this._hitmarkerEl) return;
    this._hitmarkerEl.classList.remove("on", "head");
    void this._hitmarkerEl.offsetWidth;
    this._hitmarkerEl.classList.add("on");
    if (headshot) this._hitmarkerEl.classList.add("head");
  }

  damageFlash() {
    if (!this._vignette) return;
    this._vignette.style.opacity = "0.8";
    clearTimeout(this._vTimer);
    this._vTimer = setTimeout(() => {
      if (this._vignette) this._vignette.style.opacity = "0";
    }, 140);
  }

  showBanner(text, kind) {
    if (!this._banner) return;
    this._banner.textContent = text;
    this._banner.className = "banner on " + (kind || "");
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => {
      this._banner.className = "banner";
    }, 1700);
  }

  toast(text) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = text;
    this.toastBox.appendChild(el);
    setTimeout(() => el.classList.add("out"), 1400);
    setTimeout(() => el.remove(), 1900);
  }

  /* ============================== 分享 ============================== */
  showShare(d) {
    this._shareData = d || {};
    this._shareName = (d && d.name) || "";
    const socials = SOCIALS.map(
      (s) => `<button class="soc soc-${s.id}" data-share="${s.id}" title="${esc(this.t("btn_share"))}">
        <span class="soc-ico">${s.icon}</span><span class="soc-txt">${esc(s.id.toUpperCase())}</span>
      </button>`
    ).join("");

    this._show(
      "share",
      `<div class="panel share">
        <h2 class="panel-title">${esc(this.t("share_title"))}</h2>
        <label class="share-label" for="shareName">${esc(this.t("share_name_ph"))}</label>
        <input id="shareName" class="share-input" maxlength="18"
          placeholder="${esc(this.t("share_name_ph"))}" value="${esc(this._shareName)}" />
        <div class="share-preview" id="sharePreview">${esc(this._shareText())}</div>
        <div class="soc-grid">${socials}</div>
        <div class="row share-row">
          <button class="btn ghost" data-action="copy">${esc(this.t("share_copy"))}</button>
          <button class="btn ghost" data-action="native">${esc(this.t("share_native"))}</button>
          <button class="btn primary" data-action="closeShare">${esc(this.t("btn_confirm"))}</button>
        </div>
      </div>`,
      "center dim"
    );
  }

  hideShare() {
    if (this._screen !== "share") return;
    if (!this._result) {
      this.clear();
      if (this.cb.menu) this.cb.menu();
      return;
    }
    if (this._resultKind === "lose") this.showLose(this._result);
    else this.showWin(this._result);
  }

  _shareText() {
    const d = this._shareData || {};
    const name = (this._shareName || "").trim();
    let text = this.t("share_text", {
      score: d.score || 0,
      kills: d.kills || 0,
      level: d.level || 1
    });
    if (name) text = name + " · " + text;
    return text;
  }

  _shareUrl() {
    const d = this._shareData || {};
    const name = (this._shareName || "").trim();
    const base = SHARE_BASE_URL || location.href;
    const params = new URLSearchParams();
    params.set("ref", "share");
    if (name) params.set("from", name);
    params.set("lv", String(d.level || 1));
    return base + (base.indexOf("?") >= 0 ? "&" : "?") + params.toString();
  }

  _doShare(platform) {
    const soc = SOCIALS.find((s) => s.id === platform);
    if (soc && soc.card) {
      this._shareCard(platform);
      return;
    }
    const text = this._shareText();
    const url = this._shareUrl();
    const t = encodeURIComponent(text);
    const u = encodeURIComponent(url);
    const links = {
      x: `https://twitter.com/intent/tweet?text=${t}&url=${u}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}&quote=${t}`,
      whatsapp: `https://api.whatsapp.com/send?text=${t}%20${u}`,
      telegram: `https://t.me/share/url?url=${u}&text=${t}`,
      reddit: `https://www.reddit.com/submit?url=${u}&title=${t}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`
    };
    if (this.cb.saveName) this.cb.saveName((this._shareName || "").trim());
    if (this.cb.track) this.cb.track("share", { platform, level: (this._shareData || {}).level });

    const link = links[platform];
    if (!link) return;
    const w = 640;
    const h = 560;
    const left = Math.max(0, (screen.width - w) / 2);
    const top = Math.max(0, (screen.height - h) / 2);
    window.open(link, "_blank", "noopener,noreferrer,width=" + w + ",height=" + h + ",left=" + left + ",top=" + top);
  }

  /* 为需要卡片的平台（Discord / YouTube / TikTok / Instagram）用 Canvas 生成
     带 logo + 网址 + 昵称邀请的分享 PNG 卡片。手机端走 Web Share API 带文件分享，
     桌面端下载卡片并把落地链接复制到剪贴板。 */
  _platformAccent(platform) {
    const map = {
      discord: "#5865F2", youtube: "#FF0033", tiktok: "#25F4EE", instagram: "#E1306C"
    };
    return map[platform] || "#d6b66a";
  }

  _buildShareCard(platform) {
    const W = 1200, H = 630;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d");
    const accent = this._platformAccent(platform);

    // 背景：深色军事风渐变 + 暗角，不用纯色
    const bg = x.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0c131d");
    bg.addColorStop(0.55, "#15212f");
    bg.addColorStop(1, "#243a52");
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);

    // 顶部平台色条
    x.fillStyle = accent;
    x.fillRect(0, 0, W, 12);

    // 底部暗角光晕
    const vg = x.createRadialGradient(W / 2, H * 0.42, 80, W / 2, H * 0.5, W * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.55)");
    x.fillStyle = vg;
    x.fillRect(0, 0, W, H);

    // 游戏名（双层，金属质感）
    x.textAlign = "center";
    x.fillStyle = "#f3ead2";
    x.font = "900 92px Arial, 'Microsoft YaHei', sans-serif";
    x.fillText("RAGDOLL", W / 2, 210);
    x.fillStyle = accent;
    x.fillText("FRONTLINE", W / 2, 312);

    // 昵称邀请模板：@{昵称} 邀请你来玩 XXX
    const name = (this._shareName || "").trim();
    const invite = name
      ? this.t("share_invite", { name })
      : this.t("game_title");
    x.fillStyle = "#ffe9b8";
    x.font = "bold 40px Arial, 'Microsoft YaHei', sans-serif";
    x.fillText(invite, W / 2, 408);

    // 战绩
    const d = this._shareData || {};
    x.fillStyle = "#cfe3ff";
    x.font = "34px Arial, 'Microsoft YaHei', sans-serif";
    x.fillText(
      `${this.t("result_score")} ${d.score || 0}   ·   ${this.t("result_kills")} ${d.kills || 0}   ·   OP ${d.level || 1}`,
      W / 2, 478
    );

    // 底部网址（去掉协议头）
    const host = String(SHARE_BASE_URL || "pipygames.com").replace(/^https?:\/\//, "");
    x.fillStyle = "#9fb3c8";
    x.font = "28px Arial, monospace";
    x.fillText(host, W / 2, 560);

    // 平台角标
    x.fillStyle = accent;
    x.beginPath();
    x.arc(W - 70, 70, 26, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#fff";
    x.font = "bold 26px Arial";
    x.textAlign = "center";
    x.fillText(platform.slice(0, 1).toUpperCase(), W - 70, 79);

    return c;
  }

  async _shareCard(platform) {
    const canvas = this._buildShareCard(platform);
    const fname = "ragdoll-frontline-" + platform + ".png";
    let blob = null;
    try {
      blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
    } catch (e) { /* ignore */ }
    const name = (this._shareName || "").trim();
    const text = name ? this.t("share_invite", { name }) : this.t("game_title");
    const url = this._shareUrl();
    const file = blob ? new File([blob], fname, { type: "image/png" }) : null;

    if (file && navigator.canShare && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text, title: this.t("game_title"), url });
        if (this.cb.track) this.cb.track("share", { platform, card: true, mobile: true });
        return;
      } catch (e) { /* 用户取消，落到桌面逻辑 */ }
    }

    // 桌面：下载卡片 + 复制落地链接
    if (blob) {
      const a = document.createElement("a");
      const obj = URL.createObjectURL(blob);
      a.href = obj;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(obj), 4000);
    }
    this._copyLink();
    this.toast(this.t("share_card_saved"));
    if (this.cb.track) this.cb.track("share", { platform, card: true, mobile: false });
  }

  async _copyLink() {
    const url = this._shareUrl();
    try {
      await navigator.clipboard.writeText(url);
      this.toast(this.t("share_copied"));
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); this.toast(this.t("share_copied")); } catch (err) { /* ignore */ }
      ta.remove();
    }
    if (this.cb.track) this.cb.track("share", { platform: "copy", level: (this._shareData || {}).level });
  }

  async _nativeShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: this.t("game_title"),
          text: this._shareText(),
          url: this._shareUrl()
        });
        if (this.cb.track) this.cb.track("share", { platform: "native" });
      } catch (e) {
        /* 用户取消 */
      }
    } else {
      this._copyLink();
    }
  }

  /* ============================== 域名锁 ============================== */
  showLock(info) {
    const target = (info && (info.redirectUrl || info.url)) || "";
    let host = String(target).replace(/^[a-z]+:\/\//i, "").replace(/\/.*$/, "");
    if (!host) host = (info && info.host) || "";
    this.lockLayer.className = "lock-layer active";
    this.lockLayer.innerHTML = `<div class="lock-box">
      <div class="lock-ico">⚠</div>
      <h2>${esc(this.t("lock_title"))}</h2>
      <p>${esc(this.t("lock_desc"))} <b>${esc(host)}</b></p>
      <div class="lock-count">${esc(this.t("lock_countdown", { s: Math.ceil((info.delay || 3000) / 1000) }))}</div>
      <button class="btn primary" data-action="goNow">${esc(this.t("lock_go"))}</button>
    </div>`;
    const btn = this.lockLayer.querySelector("[data-action='goNow']");
    if (btn) btn.addEventListener("click", () => this.cb.goNow && this.cb.goNow());
  }

  updateLock(seconds) {
    const el = this.lockLayer.querySelector(".lock-count");
    if (el) el.textContent = this.t("lock_countdown", { s: seconds });
  }

  /* ============================== 广告遮罩 ============================== */
  showAdOverlay(text) {
    this.adLayer.className = "ad-layer active";
    this.adLayer.innerHTML = `<div class="ad-box">
      <div class="ad-spinner"></div>
      <div class="ad-title">${esc(text || this.t("ad_playing"))}</div>
      <div class="ad-note">AD</div>
    </div>`;
  }

  hideAdOverlay() {
    this.adLayer.className = "ad-layer";
    this.adLayer.innerHTML = "";
  }

  setMuted(m) {
    const s = document.querySelector("#ui .layer [data-action='sound']");
    if (s) s.textContent = this.t("menu_sound") + ": " + this.t(m ? "sound_off" : "sound_on");
  }
}

export default UI;
