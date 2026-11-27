/**
 * RAGDOLL FRONTLINE · 广告位配置（预留，随时可开）
 * ------------------------------------------------------------------
 * 现在没有广告账号 → enabled:false，所有广告调用自动降级成「不发广告、不阻塞」，
 * 游戏逻辑不变（复活直接成功、插屏直接跳过）。
 *
 * 拿到账号后只需要改三处（都在下面）：
 *   1) enabled: true
 *   2) provider: "mock" | "custom"（自有渠道一律走 custom 适配器）
 *   3) 各广告位的 id（平台后台给的 ad unit id）
 *
 * 注意：第三方竞品平台的 SDK 一律不接（平台红线），配置里不保留任何
 * 相关分支与地址；y8bridge / 自有广告后台通过 providerConfig.custom 接入。
 * 其余代码一行都不用动。
 *
 * 广告位约定（与公共 SDK 完全一致，方便以后统一管理）：
 *   revive        激励视频：看广告原地复活（每局最多 1 次）
 *   doubleCoins   激励视频：过关金币翻倍
 *   stageClear    插屏：每 3 关插一次
 *   gameOver      插屏：失败结算时插（默认关，画面已经很满了）
 */

export const ADS_CONFIG = {
  // 总开关（现在是 false：接到账号后改 true）
  enabled: false,

  // none | mock | custom
  // mock = 本地假广告（会自动走一次遮罩，方便联调暂停/静音逻辑）
  // custom = 自有渠道 / y8bridge，填 providerConfig.custom 的 scriptUrl + adapterGlobal
  provider: "mock",

  // 测试模式：provider 用 mock 时生效
  testMode: true,

  // 全局行为
  global: {
    pauseGameDuringAd: true, // 广告期间暂停游戏
    muteAudioDuringAd: true, // 广告期间静音
    fillTimeoutMs: 9000, // 拉不到广告的超时（超时按"未完成"处理，不卡死）
    simulateMs: 1300 // mock 广告时长
  },

  // 广告位：enabled / id 是最常改的两个字段
  placements: {
    revive: {
      format: "rewarded", id: "", enabled: true,
      maxPerRun: 1, cooldownMs: 0
    },
    doubleCoins: {
      format: "rewarded", id: "", enabled: true,
      maxPerRun: 1, cooldownMs: 0
    },
    stageClear: {
      format: "interstitial", id: "", enabled: true,
      everyNLevels: 3, cooldownMs: 45000
    },
    gameOver: {
      format: "interstitial", id: "", enabled: false,
      everyNPlays: 2, cooldownMs: 60000
    }
  },

  // 各平台接入参数（只保留自有渠道）
  providerConfig: {
    // 自定义渠道 / y8bridge：提供一个全局适配器对象，
    // 含 showRewarded(id) / showInterstitial(id)
    custom: {
      scriptUrl: "",
      adapterGlobal: "GameAdAdapter"
    }
  },

  // mock / 兜底遮罩上的文案（会随语言切换，见 locales.js 的 ad_playing）
  mockTextKey: "ad_playing"
};

export default ADS_CONFIG;
