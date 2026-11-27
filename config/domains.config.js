/**
 * RAGDOLL FRONTLINE · 域名锁配置
 * ------------------------------------------------------------------
 * 只有 allowedHosts 里的域名（含子域）可以正常游玩；
 * 其他域名下：游戏照常加载 → 加载完成后等待 redirectDelayMs（默认 3 秒）
 *            → 自动跳转到 redirectUrl。
 *
 * 这份配置会通过 SDK.init({ domain }) 覆盖 SDK 默认值，
 * 所以这里是唯一权威来源（sdk.config.js 只作兜底默认）。
 *
 * 想加自己的域名，往 allowedHosts 里加一条即可，例如 "game.yoursite.com"。
 */

export const DOMAIN_CONFIG = {
  // 关掉 = 任何域名都能跑（不建议上线时关）
  enabled: true,

  // 白名单：精确域名，或 *.example.com 通配子域
  allowedHosts: [
    "localhost",
    "127.0.0.1",
    "::1",
    "pipygames.com",
    "www.pipygames.com"
  ],

  // 未授权域名的落地页
  redirectUrl: "https://pipygames.com",

  // 加载完成后等待多久再跳（毫秒）。需求：3 秒
  redirectDelayMs: 3000,

  // 本地双击 index.html（file://）调试时放行。上线打包前建议改 false
  allowFileProtocol: true,

  // 允许被 iframe 嵌入（很多小游戏站用 iframe 挂游戏）
  allowIframe: true,

  // 控制台打印域名判定结果
  debug: true
};

/**
 * 分享链接的落地页（社媒裂变用）。
 * 分享出去的 URL = SHARE_BASE_URL + "?ref=share&from=<名字>&lv=<关卡>"
 * 如果你的游戏最终挂在子目录，把这里改成完整地址即可。
 */
export const SHARE_BASE_URL = "https://pipygames.com/games/ragdoll-frontline/";

export default DOMAIN_CONFIG;
