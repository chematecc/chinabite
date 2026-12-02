// Jade Bite validation build — no real payment, no real ads, no server.
// All state is local (localStorage). Referral invites are a PLACEHOLDER here:
// sharing does NOT count as an invite. Real invite counting needs a server (D1).
(function () {
  "use strict";
  // ================================================================
  // DEV MODE / PAYWALL — 开发模式集中配置（全站只有这一处开关）
  // DEV_MODE = true（默认开启）：开发版，全部功能解锁，不自我限制。
  //   - 解码无限次（不扣 3 次/天，不看广告，不扣次数）
  //   - 12 张饮食卡全开（代码里本来就全量渲染，无锁；DEV_MODE 下保持全开）
  //   - Kit $6.99 内容全开预览（锁文案隐藏，见下面的 DEV MODE 初始化）
  //   - 奖励广告不挡路（广告区隐藏，看广告才 +3 的流程不执行）
  //   - 订阅框不挡功能（订阅逻辑本身不动）
  // 付费逻辑没有删，只是被 DEV_MODE 绕过（下面所有绕过处都标 // PAYWALL）。
  // 最终交付时把 DEV_MODE 设 false，免费/收费权限按蓝图恢复：
  //   免费 3 次/天（好友链接 6 次）、广告 +3（上限 5 次/天）、
  //   Kit 预览每区恰好 1 个样本、其余锁定。
  // 价格 $6.99 不改，订阅代码结构不改。
  // ================================================================
  var DEV_MODE = false;
  // 60-day Free Launch Promo: 1 Dec 2026 – 29 Jan 2027 (official paywall starts 30 Jan 2027 UTC).
  var FREE_LAUNCH_END_UTC = Date.UTC(2027, 0, 30, 0, 0, 0);
  var IS_LAUNCH_PROMO = Date.now() < FREE_LAUNCH_END_UTC;
  // PAYWALL：正式版免费/收费规则（DEV_MODE=false 时生效；
  // DEV_MODE=true 时仅作记录，不执行）。
  var PAYWALL = {
    freeDecodesPerDay: 3,
    referredDecodesPerDay: 6,
    adBonusPerWatch: 3,
    maxAdsPerDay: 5,
    monthlyPriceUSD: 3.99,
    annualPriceUSD: 29.99,
    kitPreviewPerSection: 1 // Kit 预览每区恰好 1 个样本
  };
  // ================================================================
  // ADSENSE / H5 REWARDED ADS — 广告配置（填上真实 ca-pub ID 即自动生效）
  // - Pro 订阅用户与 DEV_MODE 下绝不加载 adsbygoogle.js，彻底零广告隔离。
  // - 填入 adsenseClient 后，Free 用户自动加载 AdSense 展示位与 H5 激励广告；
  //   若广告尚未填充或被拦截，自动平滑回退到站内 5 秒提示层。
  // ================================================================
  var ADS_CONFIG = {
    adsenseClient: "", // e.g. "ca-pub-XXXXXXXXXXXXXXXX"
    displaySlot: "",   // e.g. "1234567890"
    rewardedEnabled: true,
    adTestMode: true   // 上线正式收量后改 false
  };
  // 来华刚需联盟赞助卡（直接复用 China Visa Check 已获批的联盟账号，用 sub-id 区分 Jade Bite 来源）：
  // - Airalo (Travelpayouts project 579590)
  // - Trip.com (Alliance ID 11092936, SID 334111702, trip_sub1=jadebite)
  // - Klook (Travelpayouts project 579590)
  // - SafetyWing (Ambassador 26608751, utm_content=jadebite)
  // Pro 会员与 DEV_MODE 下完全隐藏。
  var SPONSOR_ADS = [
    {
      partner: "Airalo · China eSIM",
      headline: "Internet the moment you land in China",
      desc: "Set up an eSIM before you fly so Alipay, maps & Jade Bite work right away.",
      cta: "Get China eSIM →",
      url: "https://airalo.tpx.gr/B8wzEyA7"
    },
    {
      partner: "Trip.com · China Trains & Hotels",
      headline: "Book China high-speed trains & hotels",
      desc: "Foreign Visa/Mastercard accepted. Instant e-tickets with your passport.",
      cta: "Check Trains & Hotels →",
      url: "https://www.trip.com/hotels/?Allianceid=11092936&SID=334111702&trip_sub1=jadebite&trip_sub3=D20417616"
    },
    {
      partner: "Klook · China Attractions",
      headline: "Skip the line at China's top sights",
      desc: "Forbidden City, Shanghai Disneyland & local street food tours.",
      cta: "Explore China Passes →",
      url: "https://klook.tpx.gr/4ScCUtcB"
    },
    {
      partner: "SafetyWing · Travel Insurance",
      headline: "Nomad & travel medical cover for China",
      desc: "Flexible coverage you can buy even after your trip has started.",
      cta: "Check Coverage →",
      url: "https://safetywing.com/nomad-insurance?referenceID=26608751&utm_source=26608751&utm_medium=Ambassador&utm_content=jadebite"
    }
  ];
  var D = window.CHINABITE_DATA;
  // v5.9: drinks live in drinks.js — same shape as the dishes, separate
  // file so the 132-dish data is never touched. DR.drinks, DR.aliases.
  var DR = window.CHINABITE_DRINKS || { drinks: [], aliases: {} };
  var TEMP_EN = { iced: "Iced", room: "Room temp", hot: "Hot", warm: "Warm" };
  var TEMP_ZH = { iced: "冰镇", room: "常温", hot: "热", warm: "温" };
  var $ = function (id) { return document.getElementById(id); };
  var KEY = "chinabite_state_v1";
  var LEGACY_KEY = "eatchina_state_v1"; // 迁移用：旧名 key 只读一次，下版可删
  var today = new Date().toISOString().slice(0, 10);

  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY) || "{}"); } catch (e) { s = {}; }
    if (s.date !== today) { s = { date: today, used: 0, bonus: 0, adsToday: 0 }; }
    s.used = s.used || 0; s.bonus = s.bonus || 0; s.adsToday = s.adsToday || 0;
    s.unknown = s.unknown || [];
    s.order = s.order || [];
    s.checks = s.checks || {};
    if (!s.myRef) s.myRef = "CB" + Math.random().toString(36).slice(2, 8).toUpperCase();
    return s;
  }
  var state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); localStorage.removeItem(LEGACY_KEY); } catch (e) {} }

  // Referral: ?ref=CODE from someone else -> base 6 instead of 3.
  var params = new URLSearchParams(location.search);
  var incomingRef = params.get("ref");
  var referred = !!(incomingRef && incomingRef !== state.myRef);
  var baseFree = referred ? PAYWALL.referredDecodesPerDay : PAYWALL.freeDecodesPerDay;
  // PAYWALL：DEV_MODE 下默认等同已购 Kit 预览（无限解码、无广告），
  // 付费预览开关本身保留，DEV_MODE=false 时恢复手动切换。
  var paidPreview = DEV_MODE;
  var SUB_KEY = "jadebite_sub_v1";
  function loadSubState() {
    try { return JSON.parse(localStorage.getItem(SUB_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  var subState = loadSubState();
  function saveSubState(next) {
    subState = next || {};
    try { localStorage.setItem(SUB_KEY, JSON.stringify(subState)); } catch (e) {}
  }
  function isPro() {
    return !!(DEV_MODE || IS_LAUNCH_PROMO || paidPreview || (subState && subState.tier === "pro"));
  }
  // v4.3: diet profile is MULTI-SELECT — an array of diet ids.
  // [] = no restriction. "none" is not stored; it is the empty array.
  var PROFILE_KEY = "chinabite_diet_profile_v1";
  var SPICE_KEY = "chinabite_spice_pref_v1";
  var FAV_KEY = "chinabite_fav_dishes_v1";
  var profile = [];
  var spicePref = "any";
  var favDishes = [];
  try {
    var savedProf = JSON.parse(localStorage.getItem(PROFILE_KEY) || "[]");
    if (Array.isArray(savedProf)) profile = savedProf;
  } catch (e) {}
  try {
    var savedSpice = localStorage.getItem(SPICE_KEY);
    if (savedSpice) spicePref = savedSpice;
  } catch (e) {}
  try {
    var savedFavs = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
    if (Array.isArray(savedFavs)) favDishes = savedFavs;
  } catch (e) {}
  var lastDish = null;
  var lastDrink = null; // last decoded drink, for re-render

  // ---- Multilingual input (Phase 1, v6.7) ----
  // i18n.js holds the strings (en + zh complete; ko/ja/de/fr fall back
  // to en until verified). If i18n.js failed to load, t() returns the
  // key itself — that can only happen if the script tag is missing, in
  // which case data.js/aliases.js would be missing too.
  var I18N = window.CHINABITE_I18N || null;
  if (!I18N && window.console) console.warn("Jade Bite: i18n.js not loaded — verdicts fall back to keys.");
  function t(lang, key, vars) {
    var s = (I18N && I18N.t) ? I18N.t(lang, key, vars) : key;
    // UI Chinese follows the Simplified/Traditional variant too.
    if (lang === "zh") s = zhOut(s);
    return s;
  }
  // Input language, detected per query. The waiter card is ALWAYS
  // Chinese; only the user-facing verdict follows this language.
  var LANG_KEY = "chinabite_input_lang_v1";
  var inputLang = "en";
  try { var _savedLang = localStorage.getItem(LANG_KEY); if (_savedLang && /^[a-z]{2}$/.test(_savedLang)) inputLang = _savedLang; } catch (e) {}
  function saveLang() { try { localStorage.setItem(LANG_KEY, inputLang); } catch (e) {} }
  function getInputLang() { return inputLang || "en"; }
  // Script first (Hangul -> ko, kana -> ja, CJK -> zh); Latin script
  // falls back to alias attribution (matched an English name -> en) and
  // then to the remembered language / default en. German/French names
  // mostly coincide with the English ones, and fall back to en until the
  // four-language alias draft is verified and merged — a wrong guess
  // here is harmless: the Chinese dish name and waiter sentence are
  // always on screen either way.
  function detectInputLang(q) {
    var s = String(q || "");
    if (/[\uAC00-\uD7A3]/.test(s)) return "ko";
    if (/[\u3041-\u309F\u30A0-\u30FF]/.test(s)) return "ja";
    if (/[\u4E00-\u9FFF]/.test(s)) return "zh";
    var n = normStr(s);
    if (n) {
      var latin = false;
      D.dishes.forEach(function (d) { if (normStr(d.en) === n) latin = true; });
      if (!latin && ALIAS_MAP[n]) latin = true;
      if (latin) return "en";
    }
    return inputLang || "en";
  }

  // ---- Chinese variant: Simplified / Traditional (Phase 1, v6.7) ----
  // Rule (Oliver 27 Nov): by the region's official Chinese usage —
  // mainland China, Singapore, Malaysia -> Simplified; Taiwan, Hong
  // Kong, Macau -> Traditional. Signals, permission-free only:
  // browser language region code first, timezone as fallback
  // (see I18N.detectZhVariant in i18n.js). No Geolocation, no network
  // request. Regions with no official Chinese (US/UK/Australia...):
  // the browser's own zh variant first, otherwise Traditional.
  // Correction (minimal, no language picker): one small toggle on the
  // waiter card and in the card overlay — Traditional / Simplified. The choice is
  // remembered in localStorage (chinabite_zh_variant_v1) and beats the
  // automatic default. It governs BOTH the UI Chinese and the waiter
  // Chinese card.
  var ZH_KEY = "chinabite_zh_variant_v1";
  var zhOverride = null;
  try { var _zv = localStorage.getItem(ZH_KEY); if (_zv === "hans" || _zv === "hant") zhOverride = _zv; } catch (e) {}
  function getZhVariant() {
    if (zhOverride) return zhOverride;
    // The location chain (GPS / IP) outranks browser language here:
    // a GPS fix in Taipei means Traditional even if the browser is zh-CN.
    if (typeof currentLocation !== "undefined" && currentLocation && currentLocation.region) return currentLocation.region;
    if (I18N && I18N.detectZhVariant) return I18N.detectZhVariant();
    return "hant";
  }
  // Convert a Chinese string to the current variant. Source strings
  // are Simplified; a hans variant is a no-op. Safe to call on any
  // string — non-Chinese characters pass through unchanged.
  function zhOut(s) {
    if (getZhVariant() === "hant" && I18N && I18N.toTraditional) return I18N.toTraditional(s);
    return s;
  }
  // The toggle button's label names the OTHER variant (tap to switch).
  function zhToggleHTML() {
    var to = getZhVariant() === "hant" ? "hans" : "hant";
    return '<button type="button" class="ghost" data-zh-toggle title="Simplified / Traditional">' + (to === "hant" ? "Traditional" : "Simplified") + "</button>";
  }
  function toggleZhVariant() {
    zhOverride = getZhVariant() === "hant" ? "hans" : "hant";
    try { localStorage.setItem(ZH_KEY, zhOverride); } catch (e) {}
    applyZhVariant();
  }
  // Re-render every Chinese surface currently on screen. The overlay
  // is rebuilt from overlayCtx if it is open.
  function applyZhVariant() {
    renderDietCards();
    if (lastDish) renderResult(lastDish);
    if ($("slipPreview")) renderSlip();
    if (overlayCtx && !$("cardOverlay").classList.contains("hidden")) renderCardOverlay();
  }
  // One delegated handler for every [data-zh-toggle] button (result
  // waiter card, card overlay). No per-button wiring to keep in sync.
  document.addEventListener("click", function (e) {
    var el = (e.target && e.target.closest) ? e.target.closest("[data-zh-toggle]") : null;
    if (el) toggleZhVariant();
  });

  // ---- Location chain: GPS -> IP -> timezone / browser language ----
  // (Phase 1, v6.7; Oliver 27 Nov 14:10–14:11.) ONE chain drives BOTH
  // the Chinese variant (§6.3) and the dish-list city priority (§12).
  //   1. GPS (navigator.geolocation) — precise, but needs one permission
  //      prompt (Oliver accepts one prompt). Denied once = never asked
  //      again (remembered in localStorage). A granted fix is cached
  //      7 days; a failed fix (timeout / unavailable) retries after 1h.
  //   2. IP (GET https://api.jadebite.otto-lux.com/api/location) —
  //      our own Worker reads request.cf (country/city). No extra cost,
  //      no third party. Precision: city-level at best, sometimes wrong
  //      (ISP exit node), so it only ranks — never a precise decision.
  //      Cached 1 day. A failed fetch just falls through silently.
  //   3. Timezone / browser language — no permission, no request.
  //      A timezone alone CANNOT pick a city: UTC+8 covers mainland
  //      China, Singapore, Malaysia and Taiwan. So this step NEVER
  //      hard-guesses a city; it ranks (see rankCities): the user's
  //      last-picked city first, then the browser-language region
  //      (zh-HK / zh-MO -> Shenzhen), then the fame order below.
  // Priority is enforced at apply-time (gps > ip > timezone), not by
  // sequencing the requests: GPS and IP fire in parallel after the
  // page paints; a later, higher-priority result still overrides.
  // The page first paints the timezone-based order, then upgrades.
  // A specific city (GPS / IP) beats the last-picked city; when no
  // step yields a specific city, the last-picked city applies. Once
  // the user picks a city by hand (cityUserPicked), later location
  // upgrades no longer move the dropdown/lists — the pick wins for
  // the session. The Chinese variant is separate: it follows where
  // the user IS (GPS/IP region), not the picked city.
  var LOC_GPS_KEY = "chinabite_loc_gps_v1";
  var LOC_IP_KEY = "chinabite_loc_ip_v1";
  var LOC_CITY_KEY = "chinabite_last_city_v1";
  var LOCATION_API = "https://api.jadebite.otto-lux.com/api/location";
  var FAME_ORDER = ["shanghai", "beijing", "chengdu", "guangzhou", "shenzhen", "hangzhou", "xian", "chongqing", "kunming", "guilin", "nanjing", "suzhou", "sanya", "urumqi", "lhasa"];
  // Fame = how internationally known the city's food is / how often
  // foreigners order it: Shanghai (xiaolongbao, shengjian), Beijing
  // (Peking duck — the single most famous dish), Chengdu (Sichuan —
  // mapo tofu, kung pao), Guangzhou (Cantonese / dim sum — the most
  // common overseas Chinese restaurant food), then Shenzhen, Hangzhou,
  // Xi'an, Chongqing, Kunming, Guilin. This is also the overseas
  // default order (no overseas dishes exist yet — when the ~40-dish
  // overseas batch lands, it ranks ahead of this list for overseas
  // locations; see spec §12).
  var CITY_COORDS = {
    shanghai: [31.23, 121.47], beijing: [39.90, 116.40], chengdu: [30.57, 104.07],
    xian: [34.34, 108.94], guangzhou: [23.13, 113.26], shenzhen: [22.54, 114.06],
    hangzhou: [30.27, 120.15], chongqing: [29.56, 106.55], kunming: [25.04, 102.71],
    guilin: [25.27, 110.29],
    suzhou: [31.30, 120.62], nanjing: [32.06, 118.80], urumqi: [43.82, 87.60],
    lhasa: [29.66, 91.10], sanya: [18.25, 109.50]
  };
  var CITY_IDS = ["shanghai", "beijing", "chengdu", "xian", "guangzhou", "shenzhen", "hangzhou", "chongqing", "kunming", "guilin", "suzhou", "nanjing", "urumqi", "lhasa", "sanya"];
  function cityById(id) { for (var i = 0; i < (D.cities || []).length; i++) if (D.cities[i].id === id) return D.cities[i]; return null; }
  function haversineKm(lat1, lng1, lat2, lng2) {
    var R = 6371, dLa = (lat2 - lat1) * Math.PI / 180, dLn = (lng2 - lng1) * Math.PI / 180;
    var a = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLn / 2) * Math.sin(dLn / 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function nearestCity(lat, lng) {
    var best = null, bestD = Infinity;
    CITY_IDS.forEach(function (id) {
      var c = CITY_COORDS[id];
      var d = haversineKm(lat, lng, c[0], c[1]);
      if (d < bestD) { bestD = d; best = id; }
    });
    return best;
  }
  // Coarse area from coordinates (bounding boxes, not precise borders).
  // Small boxes first (Taiwan / HK / Macau / Singapore / Malaysia),
  // then the mainland box; anything else is overseas.
  function areaFromCoords(lat, lng) {
    if (lat >= 21.9 && lat <= 25.35 && lng >= 119.9 && lng <= 122.05) return { area: "tw", region: "hant" };
    if (lat >= 22.15 && lat <= 22.6 && lng >= 113.8 && lng <= 114.45) return { area: "hk", region: "hant" };
    if (lat >= 22.08 && lat <= 22.25 && lng >= 113.5 && lng <= 113.65) return { area: "mo", region: "hant" };
    if (lat >= 1.2 && lat <= 1.5 && lng >= 103.6 && lng <= 104.1) return { area: "sg", region: "hans" };
    if ((lat >= 0.85 && lat <= 7.4 && lng >= 99.6 && lng <= 104.6) || (lat >= 0.9 && lat <= 7.4 && lng >= 109.6 && lng <= 119.3)) return { area: "my", region: "hans" };
    if (lat >= 18.0 && lat <= 53.6 && lng >= 73.5 && lng <= 135.1) return { area: "mainland", region: "hans" };
    return { area: "overseas", region: null };
  }
  function regionFromCountry(cc) {
    cc = String(cc || "").toUpperCase();
    if (cc === "CN" || cc === "SG" || cc === "MY") return "hans";
    if (cc === "TW" || cc === "HK" || cc === "MO") return "hant";
    return null;
  }
  function cityFromIpCity(name) {
    var n = String(name || "").trim().toLowerCase();
    if (!n) return null;
    var alias = { xian: "xian", "xi'an": "xian", peking: "beijing", canton: "guangzhou" };
    if (alias[n]) return alias[n];
    for (var i = 0; i < CITY_IDS.length; i++) if (CITY_IDS[i] === n) return CITY_IDS[i];
    return null;
  }
  function rankCities(firstCity) {
    var order = FAME_ORDER.slice();
    if (firstCity && cityById(firstCity)) {
      order.splice(order.indexOf(firstCity), 1);
      order.unshift(firstCity);
    }
    return order;
  }
  function lastCity() {
    try { var v = localStorage.getItem(LOC_CITY_KEY); if (v && cityById(v)) return v; } catch (e) {}
    return null;
  }
  function browserCity() {
    // Only Hong Kong / Macau map to a city: Shenzhen is directly
    // adjacent, so this is a nudge, not a guess. zh-TW / zh-CN name
    // no single city of the 10 — the fame order already starts
    // Shanghai, which is the right default for both.
    try {
      var langs = (typeof navigator !== "undefined" && (navigator.languages || [navigator.language])) || [];
      for (var i = 0; i < langs.length; i++) {
        var m = String(langs[i] || "").match(/^zh[-_]([A-Za-z]{2})(?:[-_]|$)/i);
        if (m) { var r = m[1].toUpperCase(); if (r === "HK" || r === "MO") return "shenzhen"; return null; }
      }
    } catch (e) {}
    return null;
  }
  // No specific city from any signal: last-picked city, then the
  // browser-language region, then the fame order. Never a hard guess
  // from an ambiguous timezone.
  function combinedOrder() { return rankCities(lastCity() || browserCity()); }
  function deriveFromGps(lat, lng) {
    var a = areaFromCoords(lat, lng);
    if (a.area === "mainland") return { source: "gps", cityOrder: rankCities(nearestCity(lat, lng)), region: a.region };
    if (a.area === "hk" || a.area === "mo") return { source: "gps", cityOrder: rankCities("shenzhen"), region: a.region };
    return { source: "gps", cityOrder: combinedOrder(), region: a.region };
  }
  function deriveFromIp(data) {
    var city = cityFromIpCity(data && data.city);
    var region = regionFromCountry(data && data.country);
    if (city) return { source: "ip", cityOrder: rankCities(city), region: region };
    var cc = String((data && data.country) || "").toUpperCase();
    if (cc === "HK" || cc === "MO") return { source: "ip", cityOrder: rankCities("shenzhen"), region: region };
    return { source: "ip", cityOrder: combinedOrder(), region: region };
  }
  function deriveFromTimezone() {
    var tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    // Only HK/Macau timezones identify a specific place (and Shenzhen
    // is directly adjacent). Asia/Shanghai covers mainland + Taiwan +
    // Singapore + Malaysia — no city guess from it.
    if (tz === "Asia/Hong_Kong" || tz === "Asia/Macau") return { source: "timezone", cityOrder: rankCities("shenzhen"), region: null };
    return { source: "timezone", cityOrder: combinedOrder(), region: null };
  }
  var LOC_PRIORITY = { "default": 0, "timezone": 1, "ip": 2, "gps": 3 };
  var currentLocation = deriveFromTimezone();
  var cityUserPicked = false; // set by a real dropdown change (see renderHomeCities)
  var lastListCat = "all", lastListQ = ""; // renderDishList remembers its last filter
  function applyLocation(loc) {
    if (!loc || !loc.source) return;
    if ((LOC_PRIORITY[loc.source] || 0) < (LOC_PRIORITY[currentLocation.source] || 0)) return; // lower priority: ignore
    var orderChanged = !!(loc.cityOrder && loc.cityOrder.join(",") !== currentLocation.cityOrder.join(","));
    var regionChanged = !!(loc.region && loc.region !== currentLocation.region);
    currentLocation.source = loc.source;
    if (loc.region) currentLocation.region = loc.region;
    if (orderChanged) currentLocation.cityOrder = loc.cityOrder.slice();
    if (!orderChanged && !regionChanged) return;
    if (orderChanged && !cityUserPicked) {
      selectedCity = currentLocation.cityOrder[0] || "shanghai";
      renderHomeCities();
      renderHomeSignature();
      renderCities();
      renderDishList(lastListCat, lastListQ);
      updateHomeFilter();
    }
    if (regionChanged) applyZhVariant();
  }
  function getLocation() {
    return { source: currentLocation.source, cityOrder: currentLocation.cityOrder.slice(), region: currentLocation.region };
  }
  // Test hook: feed an IP-location result through the normal path.
  function applyIpLocation(data) { applyLocation(deriveFromIp(data || {})); }
  function readLocJson(key) { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; } }
  function writeLocJson(key, obj) { try { localStorage.setItem(key, JSON.stringify(obj)); } catch (e) {} }
  function fetchWithTimeout(url, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error("timeout")); } }, ms);
      fetch(url).then(function (r) { return r.json(); }).then(function (j) { if (!done) { done = true; clearTimeout(timer); resolve(j); } }).catch(function (e) { if (!done) { done = true; clearTimeout(timer); reject(e); } });
    });
  }
  function tryGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    var cached = readLocJson(LOC_GPS_KEY);
    var now = Date.now();
    if (cached) {
      if (cached.status === "denied") return; // asked once, never again
      if (cached.status === "granted" && now - (cached.ts || 0) < 7 * 864e5) { applyLocation(deriveFromGps(cached.lat, cached.lng)); return; }
      if (cached.status === "failed" && now < (cached.retryAfter || 0)) return;
    }
    var done = false;
    function finish(fn) { if (!done) { done = true; fn(); } }
    try {
      navigator.geolocation.getCurrentPosition(function (pos) {
        finish(function () {
          var lat = pos.coords.latitude, lng = pos.coords.longitude;
          writeLocJson(LOC_GPS_KEY, { status: "granted", lat: lat, lng: lng, ts: Date.now() });
          applyLocation(deriveFromGps(lat, lng));
        });
      }, function (err) {
        finish(function () {
          if (err && err.code === 1) writeLocJson(LOC_GPS_KEY, { status: "denied", ts: Date.now() }); // PERMISSION_DENIED — never ask again
          else writeLocJson(LOC_GPS_KEY, { status: "failed", ts: Date.now(), retryAfter: Date.now() + 36e5 });
          // Denied/failed: fall through to IP, then timezone. No re-prompt.
        });
      }, { timeout: 8000, maximumAge: 600000, enableHighAccuracy: false });
    } catch (e) {}
  }
  function tryIp() {
    var cached = readLocJson(LOC_IP_KEY);
    if (cached && Date.now() - (cached.ts || 0) < 864e5 && cached.country) { applyLocation(deriveFromIp(cached)); return; }
    fetchWithTimeout(LOCATION_API, 4000).then(function (data) {
      if (!data || !data.ok) return;
      writeLocJson(LOC_IP_KEY, { country: data.country || null, city: data.city || null, ts: Date.now() });
      applyLocation(deriveFromIp(data));
    }).catch(function () { /* IP failed: the timezone order is already on screen */ });
  }
  function bootLocation() { tryGps(); tryIp(); }
  setTimeout(bootLocation, 800); // let the page paint first; GPS may prompt

  // PAYWALL：DEV_MODE 或 Pro 订阅用户解码无限次，不扣次数。
  function remaining() { if (isPro()) return Infinity; return Math.max(0, baseFree + state.bonus - state.used); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  // ---- Profiles (v4.3: MULTI-SELECT) ----
  // Any diet/allergy options can be true at the same time, so chips toggle:
  // tap to select, tap again to unselect. "No restriction" is exclusive —
  // tapping it clears the rest, tapping anything else clears it (it is just
  // the empty selection, never stored alongside other ids).
  var profEl = $("profiles");
  var accProfEl = $("accProfiles");
  var accSpiceEl = $("accSpice");
  var SPICE_WAITERS = {
    none: { en: "No spicy", zh: "请不要放辣，一点辣都不要。" },
    mild: { en: "Mild spicy ok", zh: "微辣可以，请不要太辣。" },
    medium: { en: "Medium spicy ok", zh: "中辣可以。" },
    any: { en: "Spicy is fine", zh: "辣度都可以。" }
  };
  function profileById(id) {
    for (var i = 0; i < D.profiles.length; i++) if (D.profiles[i].id === id) return D.profiles[i];
    return null;
  }
  function cardById(id) {
    for (var i = 0; i < D.cards.length; i++) if (D.cards[i].id === id) return D.cards[i];
    return null;
  }
  function buildAccountWaiterLines() {
    var lines = [];
    profile.forEach(function (id) {
      if (id === "nospicy") return; // spice handled cleanly below
      var c = cardById(id);
      if (c && c.lines && c.lines.length) {
        lines.push(c.lines.join(" "));
      } else {
        var p = profileById(id);
        if (p && p.zh) lines.push("我需要：" + p.zh + "。");
      }
    });
    var effectiveSpice = profile.indexOf("nospicy") >= 0 ? "none" : spicePref;
    var sp = SPICE_WAITERS[effectiveSpice] || SPICE_WAITERS.any;
    if (effectiveSpice !== "any" || lines.length) lines.push(sp.zh);
    return lines;
  }
  function saveProfileToStorage() {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch (e) {}
    try { localStorage.setItem(SPICE_KEY, spicePref); } catch (e) {}
  }
  function refreshAccountPreview() {
    var prev = $("accWaiterPreview");
    if (!prev) return;
    var lines = buildAccountWaiterLines();
    if (!lines.length) {
      prev.innerHTML = '<span class="small">No restrictions set yet. Select restrictions or a spice level above to build your Chinese waiter card.</span>';
      return;
    }
    prev.innerHTML = '<span class="small">Chinese card preview for the waiter:</span><div class="wp-zh">' + lines.map(function (l) { return esc(zhOut(l)); }).join("<br>") + "</div>";
  }
  function syncChipContainer(container) {
    if (!container) return;
    Array.prototype.forEach.call(container.children, function (c) {
      var id = c.getAttribute("data-profile");
      var on = id === "none" ? profile.length === 0 : profile.indexOf(id) >= 0;
      c.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function refreshProfileUI() {
    syncChipContainer(profEl);
    syncChipContainer(accProfEl);
    if (accSpiceEl) accSpiceEl.value = profile.indexOf("nospicy") >= 0 ? "none" : spicePref;
    var labels = profile.map(function (id) { var p = profileById(id); return p ? p.en : id; });
    $("profileDesc").textContent = labels.length ? labels.join(" · ") : "No restriction.";
    refreshAccountPreview();
  }
  function makeProfileChips(container, autoSave) {
    if (!container) return;
    D.profiles.forEach(function (p) {
      var b = document.createElement("button");
      b.className = "chip"; b.type = "button"; b.textContent = p.en;
      b.setAttribute("data-profile", p.id);
      b.onclick = function () {
        if (p.id === "none") {
          profile = [];
        } else {
          var i = profile.indexOf(p.id);
          if (i >= 0) profile.splice(i, 1); else profile.push(p.id);
          if (p.id === "nospicy" && profile.indexOf("nospicy") >= 0) spicePref = "none";
        }
        if (autoSave) saveProfileToStorage();
        refreshProfileUI();
        if (lastDish) renderResult(lastDish);
      };
      container.appendChild(b);
    });
  }
  makeProfileChips(profEl, true);
  makeProfileChips(accProfEl, false);
  if (accSpiceEl) {
    accSpiceEl.value = spicePref;
    accSpiceEl.onchange = function () {
      spicePref = accSpiceEl.value || "any";
      var nsIdx = profile.indexOf("nospicy");
      if (spicePref === "none" && nsIdx < 0) profile.push("nospicy");
      if (spicePref !== "none" && nsIdx >= 0) profile.splice(nsIdx, 1);
      refreshProfileUI();
      if (lastDish) renderResult(lastDish);
    };
  }
  var saveProfBtn = $("saveProfileBtn");
  if (saveProfBtn) {
    saveProfBtn.onclick = function () {
      saveProfileToStorage();
      var st = $("accProfileStatus");
      if (st) {
        st.textContent = "Saved on this device — your decoder and waiter card are updated.";
        st.classList.remove("hidden");
      }
      showToast("Diet profile saved");
    };
  }
  var showProfCardBtn = $("showProfileCardBtn");
  if (showProfCardBtn) {
    showProfCardBtn.onclick = function () {
      var lines = buildAccountWaiterLines();
      if (!lines.length) {
        showToast("Pick a restriction or spice level first");
        return;
      }
      overlayCtx = { kind: "profile" };
      renderCardOverlay();
      $("cardOverlay").classList.remove("hidden");
    };
  }
  refreshProfileUI();

  // ---- Verdict logic ----
  // English-first (v3.2): the "why" is derived from the dish flags in plain
  // English ("Contains pork, peanuts."). The Chinese note/hidden fields stay
  // in data.js only (metadata) and are never shown — Chinese on screen is
  // only dish names (subtitle) and the big waiter sentences.
  var FLAG_EN = { pork: "pork", lard: "lard", stock: "meat stock", peanut: "peanuts", shrimp: "shrimp", shellfish: "shellfish", gluten: "wheat (gluten)", soy: "soy", sesame: "sesame", egg: "egg", dairy: "dairy", beef: "beef", chicken: "chicken", fish: "fish", lamb: "lamb", duck: "duck", goose: "goose", frog: "frog", alcohol: "alcohol" };
  function flagName(lang, flag) { return t(lang || "en", "flag." + flag); }
  // Language-aware "what's in it". containsEn() keeps the old English
  // behaviour for existing callers (kb.js / chat.js); renderResult uses
  // containsText(inputLang) instead.
  function containsText(lang, dish) {
    lang = lang || "en";
    var f = (dish.flags || []).filter(function (x) { return FLAG_EN[x]; }).map(function (x) { return flagName(lang, x); });
    if (!f.length) return t(lang, "contains.none");
    return t(lang, "contains.has", { list: f.join(", ") });
  }
  function containsEn(dish) { return containsText("en", dish); }
  // One diet rule, judged on its own. verdictFor() below runs EVERY
  // selected rule and takes the worst result — so vegetarian + peanut
  // allergy means a dish is skipped if EITHER rule says skip.
  function singleVerdict(id, dish, lang) {
    lang = lang || "en";
    var f = dish.flags || [];
    function has() { for (var i = 0; i < arguments.length; i++) if (f.indexOf(arguments[i]) >= 0) return true; return false; }
    var meat = has("pork", "beef", "chicken", "duck", "fish", "shrimp", "frog", "goose", "lamb");
    var animal = meat || has("egg", "dairy");
    if (id === "none") return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    if (id === "vegetarian") {
      if (meat) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.vegMeat", { contains: containsText(lang, dish) }) };
      if (has("lard", "stock")) return { k: "ask", t: t(lang, "verdict.ask"), why: t(lang, "why.vegLard") };
      if (has("egg")) return { k: "ok", t: t(lang, "verdict.ok"), why: t(lang, "why.vegEgg", { contains: containsText(lang, dish) }) };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "vegan") {
      if (animal || has("lard", "stock")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.vegan", { contains: containsText(lang, dish) }) };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "halal") {
      if (has("pork", "lard", "alcohol")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.halalPork", { contains: containsText(lang, dish) }) };
      if (meat) return { k: "ask", t: t(lang, "verdict.ask"), why: t(lang, "why.halalMeat") };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "peanut") {
      if (has("peanut")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.peanut") };
      if (has("stock")) return { k: "ask", t: t(lang, "verdict.ask"), why: t(lang, "why.peanutStock") };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "shellfish") {
      if (has("shrimp", "shellfish")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.shellfish") };
      if (has("stock")) return { k: "ask", t: t(lang, "verdict.ask"), why: t(lang, "why.shellfishStock") };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "egg") {
      if (has("egg")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.egg") };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "dairy") {
      if (has("dairy")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.dairy") };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "sesame") {
      if (has("sesame")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.sesame") };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "soy") {
      if (has("soy")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.soy") };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "treenut") {
      if (has("treenut")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.treenut") };
      if (has("peanut")) return { k: "ask", t: t(lang, "verdict.ask"), why: t(lang, "why.treenutCross") };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "gluten") {
      if (has("gluten")) return { k: "no", t: t(lang, "verdict.no"), why: t(lang, "why.gluten", { contains: containsText(lang, dish) }) };
      return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    }
    if (id === "nospicy") {
      if (dish.spicy >= 2) return { k: "no", t: t(lang, "verdict.spicy"), why: t(lang, "why.spicyHigh", { n: dish.spicy }) };
      if (dish.spicy === 1) return { k: "ask", t: t(lang, "verdict.ask"), why: t(lang, "why.spicyMild") };
      return { k: "ok", t: t(lang, "verdict.ok"), why: t(lang, "why.spicyNone", { contains: containsText(lang, dish) }) };
    }
    return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
  }

  // v4.3: combine ALL selected diet rules. Worst result wins
  // (no > ask > ok); the "why" joins every rule that objected, so a
  // vegetarian with a peanut allergy hears about the meat AND the peanuts.
  // A single selected diet gives exactly the old single-diet answer.
  function verdictFor(dish, lang) {
    lang = lang || "en";
    if (!profile.length) return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    var worst = 0, whys = [], seenWhy = {};
    profile.forEach(function (id) {
      var r = singleVerdict(id, dish, lang);
      var rank = r.k === "no" ? 2 : r.k === "ask" ? 1 : 0;
      if (rank > worst) worst = rank;
      if (rank > 0 && !seenWhy[r.why]) { seenWhy[r.why] = true; whys.push(r.why); }
    });
    if (worst === 0) return { k: "ok", t: t(lang, "verdict.ok"), why: containsText(lang, dish) };
    return {
      k: worst === 2 ? "no" : "ask",
      t: worst === 2 ? t(lang, "verdict.no") : t(lang, "verdict.ask"),
      why: whys.join(" ")
    };
  }

  function spiceLabel(n, lang) { return t(lang || "en", "spice." + n) + " (" + n + "/3)"; }

  // ---- Meituan / Dianping deep links (single source of truth) ----
  // Schemes come from public URL-scheme lists (e.g. xydida.com APP-URL-Scheme):
  // Meituan Waimai = meituanwaimai:// , Dianping = dianping:// , Meituan = imeituan://
  // NEITHER Meituan nor Dianping publishes official deep-link docs, so the
  // search paths below are BEST-EFFORT: if the app ignores the path it still
  // opens; the H5 fallback always lands on a working search page.
  // H5 URLs verified 2026-11-26 by curl (mobile UA):
  //   i.meituan.com/search?keyword=X -> 200, keyword preserved in final URL
  //   h5.waimai.meituan.com/waimai/mindex/home -> 200
  //   www.dianping.com/ -> 200 (bot-check page for curl; real phones pass)
  //   apps.apple.com/cn/search?term=... -> 404, so NO App Store link is used;
  //   the H5 page itself prompts to install the app when it isn't installed.
  // TODO: verify scheme wake-up on a real phone — jsdom can only check the
  // link format, never whether the app actually opens.
  var MEITUAN_LINKS = {
    waimaiScheme: function (kw) { return "meituanwaimai://waimai/search?keyword=" + encodeURIComponent(kw); },
    waimaiSchemeHome: "meituanwaimai://",
    waimaiH5: function (kw) { return "https://i.meituan.com/search?keyword=" + encodeURIComponent(kw); },
    waimaiH5Home: "https://h5.waimai.meituan.com/waimai/mindex/home",
    dianpingScheme: function (kw) { return "dianping://search?keyword=" + encodeURIComponent(kw); },
    dianpingSchemeHome: "dianping://",
    dianpingH5: "https://www.dianping.com/"
  };
  // Try to wake the app; if the page is still visible after 1.5s the app
  // isn't installed (or ignored the scheme) -> go to the H5 fallback.
  // Fallback uses location.href (not window.open) because a delayed
  // window.open is blocked as a popup; this navigates away from Jade Bite.
  function openDeepLink(schemeUrl, fallbackUrl) {
    var done = false;
    var t = setTimeout(function () { if (!done) { done = true; window.location.href = fallbackUrl; } }, 1500);
    var onHide = function () { done = true; clearTimeout(t); };
    document.addEventListener("visibilitychange", onHide, { once: true });
    window.addEventListener("pagehide", onHide, { once: true });
    var f = document.createElement("iframe");
    f.style.display = "none";
    f.src = schemeUrl;
    document.body.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 2000);
  }


  // ---- Waiter card (Phase 1, v6.7) ----
  // ONE big-Chinese card for the waiter: the selected diet cards'
  // Chinese lines + this dish's waiter question. All data is existing,
  // already-verified Chinese — no new copy. The user-facing verdict
  // above follows the input language; this card is ALWAYS Chinese.
  // No diet selected -> just the waiter question, exactly as before.
  function cardById(id) {
    for (var i = 0; i < D.cards.length; i++) if (D.cards[i].id === id) return D.cards[i];
    return null;
  }
  function waiterCardLines(dish) {
    var lines = [];
    profile.forEach(function (id) {
      var c = cardById(id);
      if (c) lines = lines.concat(c.lines);
    });
    if (dish && dish.waiter) lines.push(dish.waiter);
    return lines;
  }
  function waiterCardHTML(dish) {
    return waiterCardLines(dish).map(function (l) { return "<p class=\"bigzh\">" + esc(zhOut(l)) + "</p>"; }).join("");
  }
  // The card overlay is shared by the waiter card and the diet cards'
  // "Enlarge". overlayCtx remembers what is open so the zh-variant
  // toggle can rebuild it in the new variant.
  var overlayCtx = null;
  var DIET_GUIDES = {
    halal: {
      firstCheck: "Look for the green 清真 (Qingzhen) sign on the storefront or menu. In regular restaurants, always confirm no pork, no lard (猪油), and no cooking wine (料酒) — even vegetable dishes may use lard.",
      where: "Lanzhou Beef Noodle shops (兰州拉面) are in almost every city and neighbourhood. Xinjiang restaurants (新疆菜) are widely halal. Top cities: Xi'an (Muslim Quarter), Urumqi (Grand Bazaar), plus halal districts in Beijing, Shanghai, Guangzhou, and Chengdu.",
      safe: "Halal beef noodles, cumin lamb skewers, naan flatbread, Xinjiang lamb pilaf, tomato & egg stir-fry, and plain steamed rice (always confirm plant oil)."
    },
    vegan: {
      firstCheck: "In China, 'vegetarian' dishes often use oyster sauce (蚝油), chicken stock (鸡汤), or lard (猪油). Always confirm plant oil only (纯植物油), no oyster sauce, and no meat stock.",
      where: "Buddhist vegetarian restaurants (素食馆 / 素菜馆) near major temples in Shanghai, Beijing, Hangzhou, Nanjing, Chengdu, Suzhou, Kunming, and Guilin are 100% vegan-safe. Soy-milk & plain steamed-bun breakfast stalls are also easy wins.",
      safe: "Buddha's Delight (罗汉斋), Cold Cucumber Salad, Chilled Black Fungus Salad (Wood Fungi), Scallion Oil Pancakes, Oil-Splashed Noodles (confirm no meat), Naan flatbread, and plain soy milk."
    }
  };
  function renderCardOverlay() {
    if (!overlayCtx) return false;
    if (overlayCtx.kind === "waiter") {
      var html = waiterCardHTML(overlayCtx.dish);
      if (!html) return false;
      $("cardOverlayText").innerHTML = "<h2>" + esc(zhOut("给服务员看")) + "</h2>" + html + "<p>" + zhToggleHTML() + "</p>";
    } else if (overlayCtx.kind === "profile") {
      var lines = buildAccountWaiterLines();
      if (!lines.length) return false;
      $("cardOverlayText").innerHTML = "<h2>" + esc(zhOut("请服务员帮忙确认")) + "</h2>" +
        lines.map(function (l) { return "<p class=\"bigzh\">" + esc(zhOut(l)) + "</p>"; }).join("") + "<p>" + zhToggleHTML() + "</p>";
    } else {
      var c = overlayCtx.card;
      var g = DIET_GUIDES[c.id];
      var guideHtml = g
        ? '<div class="subcard">' +
          '<p><b>First check:</b> ' + esc(g.firstCheck) + '</p>' +
          '<p><b>Where to eat in cities:</b> ' + esc(g.where) + '</p>' +
          '<p><b>Usually safe:</b> ' + esc(g.safe) + '</p>' +
          '</div>'
        : "";
      $("cardOverlayText").innerHTML = "<h2>" + esc(c.en) + " · " + esc(zhOut(c.zh)) + "</h2>" +
        c.lines.map(function (l) { return "<p class=\"bigzh\">" + esc(zhOut(l)) + "</p>"; }).join("") +
        "<p>" + zhToggleHTML() + "</p>" + guideHtml;
    }
    return true;
  }
  // Opens the same overlay the diet cards use ("Enlarge") — one
  // composite card, one hand-over. The overlay itself is for the waiter,
  // so its heading stays Chinese.
  function showWaiterCardOverlay(dish) {
    overlayCtx = { kind: "waiter", dish: dish };
    if (!renderCardOverlay()) { overlayCtx = null; return; }
    $("cardOverlay").classList.remove("hidden");
  }

  function findDrinkById(id) {
    var list = DR.drinks || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function pairsForDish(dish) {
    if (!dish) return [];
    var id = dish.id || "";
    var ids;
    if (id === "suyou-cha" || id === "zangba" || id === "yak-meat") ids = ["suyou-cha-drink", "jasmine-tea"];
    else if (dish.spicy >= 2 || /huoguo|hotpot|malatang|xiangguo|chuan|kao-/.test(id)) ids = ["suanmeitang", "lemon-tea-hand", "qingdao"];
    else if (/xiaolong|xiajiao|changfen|bao|jiaozi|zhou|shao-e|baiqie|guiyu/.test(id)) ids = ["jasmine-milk-tea", "jasmine-tea"];
    else if (/bingfen|qingbuliang|yangzhi|shuangpi|jiangzhuang|mala-gao/.test(id)) ids = ["coconut-latte", "americano"];
    else ids = ["jasmine-milk-tea", "qingdao"];
    return ids.map(findDrinkById).filter(Boolean).slice(0, 2);
  }
  function renderResult(dish) {
    lastDish = dish;
    var lang = getInputLang();
    var v = verdictFor(dish, lang);
    var cls = v.k === "ok" ? "ok" : v.k === "ask" ? "ask" : "no";
    updateDishMeta(dish, v);
    try { history.replaceState(null, "", "?ref=" + state.myRef + "#/dish/" + dish.id); } catch (e) {}
    $("result").className = "subcard";
    // 29 Nov 2026: the verdict card shows the dish's own photo first —
    // tapping a dish used to show only the verdict + Bun mascot.
    var dImg = DISH_IMG[dish.id];
    var photoHtml = dImg ? '<figure class="verdict-photo"><img src="' + dImg + '" alt="' + esc(dish.en) + '" width="1200" height="900" loading="lazy"></figure>' : '';
    var paired = pairsForDish(dish);
    var pairHtml = paired.length
      ? '<div class="pair-row"><span class="small"><b>Pairs well with:</b></span>' +
        paired.map(function (dr) {
          return '<button type="button" class="pair-chip" data-pair-drink="' + esc(dr.id) + '">' + esc(dr.en) + ' · ' + esc(dr.zh) + '</button>';
        }).join("") + '</div>'
      : "";
    $("result").innerHTML =
      '<img class="mascot-mini" src="assets/china-bite-mascot-dumpling-288.webp" alt="Jade Bite mascot — a cheerful dumpling holding chopsticks" width="32" height="32" loading="lazy">' +
      photoHtml +
      '<div class="verdict ' + cls + '">' + esc(v.t) + " — " + esc(dish.en) + " (" + esc(dish.zh) + ")</div>" +
      ((dish.overseas === "海外才有" || dish.overseas === "海外版") ? "<p>Overseas version — preparation may differ. Ask to confirm.</p>" : "") +
      "<p><b>" + esc(t(lang, "label.why")) + "</b> " + esc(v.why) + "</p>" +
      "<p><b>" + esc(t(lang, "label.whatsIn")) + "</b> " + esc(dish.main) + "</p>" +
      "<p><b>" + esc(t(lang, "label.headsUp")) + "</b> " + esc(containsText(lang, dish)) + "</p>" +
      "<p><b>" + esc(t(lang, "label.howHot")) + "</b> " + esc(spiceLabel(dish.spicy, lang)) + "</p>" +
      ((dish.flags && dish.flags.length) ? "<p><b>" + esc(t(lang, "label.watch")) + "</b> " + esc(dish.flags.map(function (f) { return flagName(lang, f); }).join(", ")) + "</p>" : "") +
      pairHtml +
      "<p><b>" + esc(t(lang, "label.showThem")) + "</b></p>" + waiterCardHTML(dish) +
      "<p>" + zhToggleHTML() + "</p>" +
      "<p class=\"small\">" + esc(dish.py) + "</p>" +
      '<button type="button" id="addOrderBtn">' + esc(t(lang, "btn.addOrder")) + '</button> ' +
      '<button type="button" class="ghost" id="waiterCardBtn">' + esc(t(lang, "btn.showBig")) + '</button> ' +
      '<details class="subcard"><summary>' + esc(t(lang, "next.pick")) + '</summary>' +
      '<div class="next-steps">' +
      '<button type="button" id="nextDeliveryBtn">' + esc(t(lang, "btn.delivery")) + '</button>' +
      '<button type="button" class="ghost" id="nextQrBtn">' + esc(t(lang, "btn.qr")) + '</button>' +
      '<button type="button" class="ghost" id="nextCardBtn">' + esc(t(lang, "btn.dietCard")) + '</button></div></details>' +
      (typeof window.renderAffiliateBoxHtml === "function" ? window.renderAffiliateBoxHtml(dish) : "");
    Array.prototype.forEach.call($("result").querySelectorAll("[data-pair-drink]"), function (b) {
      b.onclick = function () {
        var dr = findDrinkById(b.getAttribute("data-pair-drink"));
        if (dr) showDrink(dr);
      };
    });
    $("addOrderBtn").onclick = function () { addToOrder(dish); };
    $("waiterCardBtn").onclick = function () { showWaiterCardOverlay(dish); };
    $("nextDeliveryBtn").onclick = function () { goDelivery(); };
    $("nextQrBtn").onclick = function () { gotoSection("qrSection"); };
    $("nextCardBtn").onclick = function () { gotoSection("dietSection"); };
    updateCounts();
    updateDeliveryNote();
  }

  // ---- v5.3: decoder matching — exact -> alias -> pinyin -> contains -> fuzzy ----
  // One normalizer for everything: lowercase, tone marks stripped,
  // full-width folded to half-width, all spaces and punctuation dropped.
  // So "麻婆豆付", "Mapo Tofu", "mapo doufu" and "  麻婆豆腐，" all reduce
  // to comparable keys. Alias keys live ONLY in aliases.js
  // (window.CHINABITE_ALIASES) — never scattered through the code.
  // Pinyin keys are derived from data.js `py` at runtime, so the 132
  // dishes never need a hand-kept pinyin table.
  function normStr(s) {
    return String(s || "").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[\s\p{P}\u3000-\u303F]/gu, "");
  }
  function stripParen(s) { return String(s || "").replace(/[(（][^)）]*[)）]/g, ""); }
  function levenshtein(a, b) {
    var m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }
  // Lookup tables, built once from data.js + aliases.js.
  var ALIAS_MAP = {}, ALIAS_BY_DISH = {}, PY_MAP = {};
  (function buildMatchIndexes() {
    var raw = window.CHINABITE_ALIASES || {};
    Object.keys(raw).forEach(function (k) {
      var nk = normStr(k), id = raw[k];
      if (!nk || !id) return;
      ALIAS_MAP[nk] = id;
      (ALIAS_BY_DISH[id] = ALIAS_BY_DISH[id] || []).push(nk);
    });
    D.dishes.forEach(function (d) {
      var py = normStr(stripParen(d.py || ""));
      if (py && !PY_MAP[py]) PY_MAP[py] = d.id;
    });
  })();
  function dishByIdLocal(id) {
    for (var i = 0; i < D.dishes.length; i++) if (D.dishes[i].id === id) return D.dishes[i];
    return null;
  }
  function dishKeys(d) {
    var keys = [normStr(d.zh), normStr(d.en), normStr(stripParen(d.py || ""))];
    (ALIAS_BY_DISH[d.id] || []).forEach(function (k) { keys.push(k); });
    return keys.filter(Boolean);
  }
  // Score one dish against a normalized query (0-100). Used for the
  // "Did you mean" list — token overlap + substring + edit similarity,
  // so regional words and near-misses surface real dishes, never random ones.
  function matchScore(d, n) {
    if (!n) return 0;
    var best = 0;
    dishKeys(d).forEach(function (k) {
      var s = 0;
      if (k === n) s = Math.max(s, 100);
      else if (k.indexOf(n) >= 0 || n.indexOf(k) >= 0) s = Math.max(s, 70);
      else {
        var dist = levenshtein(n, k);
        if (dist <= 3) s = Math.max(s, Math.round((1 - dist / Math.max(n.length, k.length)) * 50));
      }
      best = Math.max(best, s);
    });
    // Token overlap: every query character found in the Chinese name, or
    // every query word found in the English name, counts. This is what
    // catches 包子 -> the bao dishes.
    var zh = d.zh || "", en = (d.en || "").toLowerCase();
    var chars = n.replace(/[a-z0-9]/g, "").split("");
    var hit = 0;
    chars.forEach(function (c) { if (zh.indexOf(c) >= 0) hit++; });
    if (chars.length >= 2) best = Math.max(best, Math.round(hit / chars.length * 60));
    var words = n.replace(/[^a-z]+/g, " ").trim().split(" ").filter(Boolean);
    if (words.length) {
      var whit = words.filter(function (w) { return en.indexOf(w) >= 0; }).length;
      best = Math.max(best, Math.round(whit / words.length * 45));
    }
    // Cross-language ingredient match: a Chinese food word in the query
    // against the dish's English ingredients. This is what catches
    // 土豆丝 / 洋芋丝 -> 地三鲜 (the only potato-shreds-ish dish) even
    // though no dish is literally called 土豆丝. Suggestions only — it
    // never auto-decodes a verdict.
    if (n.length >= 2) {
      var hay = ((d.main || "") + " " + (d.en || "")).toLowerCase();
      var ing = 0;
      Object.keys(ING_WORDS).forEach(function (k) {
        if (n.indexOf(k) >= 0 && hay.indexOf(ING_WORDS[k]) >= 0) ing += 25;
      });
      best = Math.max(best, Math.min(ing, 45));
    }
    return best;
  }
  // Chinese food word -> English ingredient word (for matchScore only).
  var ING_WORDS = {
    土豆: "potato", 洋芋: "potato", 马铃薯: "potato", 茄子: "eggplant",
    辣椒: "chili", 辣: "chili", 鸡蛋: "egg", 蛋: "egg", 猪肉: "pork",
    牛肉: "beef", 羊肉: "lamb", 鸡: "chicken", 鸭: "duck", 鱼: "fish",
    虾: "shrimp", 花生: "peanut", 豆腐: "tofu", 面: "noodle", 饭: "rice",
    汤: "soup", 饺子: "dumpling", 包子: "bun", 馒头: "bun", 青菜: "green",
    蘑菇: "mushroom", 木耳: "black wood fungi (wood ear)", 黄瓜: "cucumber",
    西红柿: "tomato", 番茄: "tomato", 米粉: "rice noodle", 米线: "rice noodle"
  };
  // Ranked candidates, best first. Only dishes scoring >= 25 count as a
  // real suggestion — below that we say so honestly instead of guessing.
  function suggestDishes(q, count) {
    var n = normStr(q);
    if (!n) return [];
    var scored = D.dishes.map(function (d) { return { dish: d, score: matchScore(d, n) }; })
      .filter(function (x) { return x.score >= 25; })
      .sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, count || 3).map(function (x) { return x.dish; });
  }
  // Full match, with HOW it matched. findDish() (strict, no fuzzy) is what
  // OCR and chat use — auto-decoding a fuzzy guess could hand a person with
  // an allergy the wrong verdict. The decoder UI uses findDishBest() and
  // shows a "Did you mean" confirmation for fuzzy hits instead.
  function findDishBest(q) {
    var n = normStr(q);
    if (!n) return { dish: null, how: "none" };
    var d, i;
    for (i = 0; i < D.dishes.length; i++) {
      d = D.dishes[i];
      if (normStr(d.zh) === n || normStr(d.en) === n) return { dish: d, how: "exact" };
    }
    if (ALIAS_MAP[n]) { d = dishByIdLocal(ALIAS_MAP[n]); if (d) return { dish: d, how: "alias" }; }
    if (PY_MAP[n]) { d = dishByIdLocal(PY_MAP[n]); if (d) return { dish: d, how: "pinyin" }; }
    if (n.length >= 2) {
      var best = null, bestLen = -1;
      D.dishes.forEach(function (x) {
        if (normStr(x.zh).indexOf(n) >= 0 || normStr(x.en).indexOf(n) >= 0 || normStr(stripParen(x.py || "")).indexOf(n) >= 0) {
          var len = normStr(x.zh).length + normStr(x.en).length;
          if (len > bestLen) { bestLen = len; best = x; }
        }
      });
      if (best) return { dish: best, how: "contains" };
      // The dish name is inside a longer query ("Can I eat mapo tofu?").
      best = null; bestLen = -1;
      D.dishes.forEach(function (x) {
        var kz = normStr(x.zh), ke = normStr(x.en);
        if ((kz.length >= 2 && n.indexOf(kz) >= 0) || (ke.length >= 3 && n.indexOf(ke) >= 0)) {
          var len2 = kz.length + ke.length;
          if (len2 > bestLen) { bestLen = len2; best = x; }
        }
      });
      if (best) return { dish: best, how: "contains" };
      // Fuzzy: 1-2 edits away, and less than half the query changed.
      // A 3-char query like 土豆丝 is distance 2 from 豆花 (delete 土,
      // swap 丝->花) but means something entirely different, so it must
      // NOT be offered as a match.
      var fbest = null, fdist = 99;
      D.dishes.forEach(function (x) {
        dishKeys(x).forEach(function (k) {
          var dist = levenshtein(n, k);
          if (dist <= 2 && dist * 2 < n.length && dist < fdist) { fdist = dist; fbest = x; }
        });
      });
      if (fbest) return { dish: fbest, how: "fuzzy", dist: fdist };
    }
    return { dish: null, how: "none" };
  }
  function findDish(q) {
    var r = findDishBest(q);
    return (r.how === "fuzzy" || r.how === "none") ? null : r.dish;
  }
  // One dish for the home search / quick-pick filter: name, pinyin or any
  // alias contains the query (so 西红柿炒鸡蛋 finds 番茄炒蛋 there too).
  function dishMatchesQuery(d, q) {
    var n = normStr(q);
    if (!n) return true;
    if (normStr(d.zh).indexOf(n) >= 0 || normStr(d.en).indexOf(n) >= 0 || normStr(stripParen(d.py || "")).indexOf(n) >= 0) return true;
    return (ALIAS_BY_DISH[d.id] || []).some(function (k) { return k.indexOf(n) >= 0 || n.indexOf(k) >= 0; });
  }

  // forcedLang: voice input passes the chosen voice language, so a
  // Latin-script transcript (e.g. German "Mapo Tofu") still renders in
  // the language the user spoke. Typed input is always detected.
  // Same scroll as checkDish: the verdict renders in #result, below the
  // diet chips / input — scroll the result itself into view; the decoder
  // is the fallback if #result is ever gone.
  function scrollToResult() {
    var res = $("result");
    if (res) res.scrollIntoView({ behavior: "smooth", block: "start" });
    else { var sec = $("decoder"); if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }
  function decode(forcedLang) {
    // Guard: decode is also a click handler — a bare `onclick = decode`
    // would pass the MouseEvent in as forcedLang and poison inputLang.
    // Only a real 2-letter language code counts as forced.
    if (typeof forcedLang !== "string" || !/^[a-z]{2}$/.test(forcedLang)) forcedLang = null;
    var q = $("dishInput").value;
    var res = $("result"), status = $("decodeStatus");
    function showStatus(t) { if (status) { status.classList.remove("hidden"); status.textContent = t; } }
    function hideStatus() { if (status) status.classList.add("hidden"); }
    hideSuggestions();
    if (!q.trim()) {
      hideStatus();
      res.className = "subcard";
      res.innerHTML = "<div class=\"verdict ask\">" + esc(t(getInputLang(), "decode.emptyTitle")) + "</div>" +
        "<p>" + esc(t(getInputLang(), "decode.emptyBody")) + "</p>";
      scrollToResult();
      return;
    }
    inputLang = forcedLang || detectInputLang(q);
    saveLang();
    // Instant feedback: the user sees work happening, never a dead tap.
    showStatus(t(inputLang, "decode.looking"));
    var best = findDishBest(q);
    // v5.9: drinks. Dishes are checked first — a drink only wins when
    // no dish matches, or the dish hit is fuzzy (an exact drink name
    // beats a fuzzy dish guess). 豆浆 still decodes to the dish.
    if (!best.dish || best.how === "fuzzy") {
      var drink = findDrink(q);
      if (drink) { hideStatus(); renderDrinkResult(drink); scrollToResult(); return; }
    }
    if (!best.dish) {
      if (q.trim()) {
        state.unknown.push({ q: q.trim(), at: new Date().toISOString() });
        save();
      }
      hideStatus();
      renderNoMatch(q);
      scrollToResult();
      return;
    }
    if (best.how === "fuzzy") {
      hideStatus();
      renderDidYouMean(q, best.dish);
      scrollToResult();
      return;
    }
    hideStatus();
    deliverDish(best.dish);
    scrollToResult();
  }
  // Paywall gate + counting, shared by decode(), Did-you-mean and
  // suggestion taps — one place, so a tap never skips the free-count rule.
  function deliverDish(dish) {
    // PAYWALL：DEV_MODE 下 remaining() 为 Infinity，此分支永不触发；
    // DEV_MODE=false 时恢复：免费次数用完 → 挡住，去看广告或解锁。
    if (remaining() <= 0 && !isPro()) {
      $("result").className = "subcard";
      $("result").innerHTML = "<div class=\"verdict ask\">That's your free checks for today</div>" +
        "<p>Watch a 5-second ad and I'll give you 3 more.</p>" +
        "<p>Or unlock it — register in Account.</p>" +
        '<button type="button" onclick="var a=document.getElementById(\'adSection\');a.classList.remove(\'hidden\');a.scrollIntoView()">Watch ad · +3</button>' +
        ' <button type="button" class="ghost" onclick="window.JadeBite.showView(\'account\')">Go to Account</button>';
      return;
    }
    // PAYWALL：DEV_MODE 或 Pro 用户不扣次数；
    // DEV_MODE=false 且免费时才扣 1 次。
    if (!isPro()) { state.used++; save(); }
    renderResult(dish);
  }
  // Fuzzy hit (1-2 edits): never auto-decode — show the guess and let the
  // user confirm with one tap. A wrong auto-verdict could hurt someone
  // with an allergy; a confirmation tap costs nothing.
  function renderDidYouMean(q, dish) {
    var res = $("result"), lang = getInputLang();
    res.className = "subcard";
    res.innerHTML = "<div class=\"verdict ask\">" + esc(t(lang, "dym.title", { dish: dish.en + " (" + dish.zh + ")" })) + "</div>" +
      "<p>" + esc(t(lang, "dym.body", { q: q.trim() })) + "</p>" +
      '<p><button type="button" class="big" id="dymYesBtn">' + esc(t(lang, "dym.yes")) + '</button></p>' +
      '<p><button type="button" class="ghost" id="dymNoBtn">' + esc(t(lang, "dym.no")) + '</button></p>';
    $("dymYesBtn").onclick = function () { deliverDish(dish); };
    $("dymNoBtn").onclick = function () { renderNoMatch(q); };
  }
  // No match at all: never a dead end. Closest dishes to tap, Bun (LLM)
  // as the fallback, the full 132 list, and one honest tip.
  function renderNoMatch(q) {
    var res = $("result"), lang = getInputLang();
    var cands = suggestDishes(q, 3);
    var html = "<div class=\"verdict ask\">" + esc(t(lang, "nomatch.title")) + "</div>" +
      "<p>" + esc(t(lang, "nomatch.body", { count: D.dishes.length, q: q.trim() })) + "</p>" +
      "<p>" + esc(t(lang, "nomatch.saved")) + "</p>";
    if (cands.length) {
      html += "<p><b>" + esc(t(lang, "nomatch.didYouMean")) + "</b></p><p>";
      cands.forEach(function (d) {
        html += '<button type="button" class="chip" data-cand="' + esc(d.id) + '">' + esc(d.en) + " (" + esc(d.zh) + ")</button> ";
      });
      html += "</p>";
    } else {
      html += "<p>" + esc(t(lang, "nomatch.tryAnother")) + "</p>";
    }
    html += '<p><button type="button" class="big" id="askBunBtn2">' + esc(t(lang, "nomatch.askBun")) + '</button></p>' +
      '<p><button type="button" class="ghost" id="browseAllBtn">' + esc(t(lang, "nomatch.browse")) + '</button></p>';
    res.className = "subcard";
    res.innerHTML = html;
    Array.prototype.forEach.call(res.querySelectorAll("[data-cand]"), function (b) {
      b.onclick = function () {
        var d = dishByIdLocal(b.getAttribute("data-cand"));
        if (d) { $("dishInput").value = d.zh; deliverDish(d); }
      };
    });
    $("askBunBtn2").onclick = function () { askBunAbout(q); };
    $("browseAllBtn").onclick = function () { openDishPicker(); };
  }
  // "Ask Bun" from the decoder: open the chat drawer, pre-fill the
  // question and send it — the chat tries the LLM first
  // (sendToAssistant in chat.js) and falls back to the local bot. No
  // second LLM client is written here.
  function askBunAbout(q) {
    openBunDrawer();
    var inp = $("chatInput"), btn = $("chatSendBtn");
    if (inp && btn) {
      inp.value = "Can I eat " + q.trim() + "?";
      btn.click();
    }
  }
  $("decodeBtn").onclick = function () { decode(); };
  // Dish picker (27 Nov 2026, Oliver; moved to the bottom of the page
  // 28 Nov 2026): the Dishes entry in the bottom nav and the "browse
  // all" button on no-match results go to the Dishes view. The menu
  // lives ONLY there — 29 Nov 2026, Oliver: every piece of content
  // appears once, so the list was removed from the Home and Decode
  // views. (The decoder's own Menu button was removed the same day —
  // Decode shows no menu at all.)
  function openDishPicker() {
    showView("dishes");
    var p = $("dishPicker");
    if (p) { p.open = true; p.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }
  $("dishInput").addEventListener("keydown", function (e) { if (e.key === "Enter") decode(); });
  // Live suggestions while typing: up to 3 dishes, tap one to check it.
  // Debounced so typing stays smooth; hidden on empty input and on decode.
  var suggestTimer = null;
  function hideSuggestions() {
    var s = $("decodeSuggest");
    if (s) { s.innerHTML = ""; s.classList.add("hidden"); }
  }
  function showSuggestions() {
    var q = $("dishInput").value;
    var box = $("decodeSuggest");
    if (!box) return;
    if (!q.trim()) { hideSuggestions(); return; }
    var list = suggestDishes(q, 3);
    if (!list.length) { hideSuggestions(); return; }
    box.classList.remove("hidden");
    box.innerHTML = "";
    list.forEach(function (d) {
      var b = document.createElement("button");
      b.className = "chip"; b.type = "button";
      b.textContent = d.en + " (" + d.zh + ")";
      b.onclick = function () { $("dishInput").value = d.zh; hideSuggestions(); decode(); };
      box.appendChild(b);
    });
  }
  $("dishInput").addEventListener("input", function () {
    clearTimeout(suggestTimer);
    suggestTimer = setTimeout(showSuggestions, 60);
  });
  $("dishInput").addEventListener("blur", function () {
    // Let the tap on a suggestion land before the list disappears.
    setTimeout(hideSuggestions, 200);
  });
  // v6.10: the three ways in are one segmented control — the tapped
  // segment gets the .on state (Apple segmented control). Type is the
  // default selected segment.
  function markWay(btn) {
    document.querySelectorAll(".decode-ways .way-btn").forEach(function (b) { b.classList.toggle("on", b === btn); });
  }
  var typeBtn = $("typeBtn");
  if (typeBtn) { typeBtn.onclick = function () { markWay(typeBtn); $("dishInput").focus(); }; markWay(typeBtn); }

  // Quick-pick dish list (132) — Uber Eats-style rows, English first.
  // Re-rendered by the top search bar and the category chips (v3.2).
  // ---- v5.1: Signature = every city's 3 must-eats (15 cities x 3 = 45
  // slots, 27 unique dishes; changfen, liangfen and douhua appear in two
  // cities each). Derived from D.cities so the list can never drift from
  // the city data. "signature" category = the 27 unique ids.
  var SIGNATURE_IDS = [];
  (D.cities || []).forEach(function (c) {
    (c.mustEat || []).forEach(function (m) {
      if (SIGNATURE_IDS.indexOf(m.id) < 0) SIGNATURE_IDS.push(m.id);
    });
  });
  // Dish photos that actually exist (132 files). chat.js keeps the same map
  // for its dish cards — keep both in sync. Filenames are pinyin-based,
  // NOT id-based: mapo-tofu -> dish-mapodoufu.webp, huiguo-pork ->
  // dish-huiguorou.webp (the old id-derived filename built 404s for both).
  // Anything not in this map gets a no-photo tile (first Chinese
  // character) — never another dish's photo.
  var DISH_IMG = {
  "baiqie-chicken": "assets/dish-baiqiechicken.webp", "bingfen": "assets/dish-bingfen.webp", "blanched-shrimp": "assets/dish-blanchedshrimp.webp",
  "bobo-chicken": "assets/dish-bobochicken.webp", "changfen": "assets/dish-changfen.webp?v=613", "chaoshan-beef-balls": "assets/dish-chaoshanbeefballs.webp",
  "chashao-bao": "assets/dish-chashaobao.webp", "chengdu-zhongshuijiao": "assets/dish-chengduzhongshuijiao.webp",
  "chongqing-noodles": "assets/dish-chongqingnoodles.webp", "congyou-banmian": "assets/dish-congyoubanmian.webp", "congyou-bing": "assets/dish-congyoubing.webp", "dahu-mian": "assets/dish-dahumian.webp",
  "dandan-mian": "assets/dish-dandanmian.webp", "daoxiao-mian": "assets/dish-daoxiaomian.webp", "dapanji": "assets/dish-dapanji.webp",
  "disanxian": "assets/dish-disanxian.webp", "doufunao": "assets/dish-doufunao.webp", "douhua": "assets/dish-douhua.webp",
  "doujiang": "assets/dish-doujiang.webp", "dry-pot-cauliflower": "assets/dish-drypotcauliflower.webp", "drypot-frog": "assets/dish-drypotfrog.webp", "fanqie-danhua-tang": "assets/dish-fanqiedanhuatang.webp", "fanqie-huoguo": "assets/dish-fanqiehuoguo.webp",
  "fuqi-feipian": "assets/dish-fuqifeipian.webp", "furu-tongcai": "assets/dish-furutongcai.webp", "ganbian-sijidou": "assets/dish-ganbiansijidou.webp",
  "guangzhou-wonton": "assets/dish-guangzhouwonton.webp", "guilin-mifen": "assets/dish-guilinmifen.webp", "guoqiao-mixian": "assets/dish-guoqiaomixian.webp",
  "guotie": "assets/dish-guotie.webp", "halal-beef-noodles": "assets/dish-halalbeefnoodles.webp", "hangzhou-dongporou": "assets/dish-hangzhoudongporou.webp", "hongshao-rou": "assets/dish-hongshaorou.webp",
  "hot-sour-soup": "assets/dish-hotsoursoup.webp", "hotpot": "assets/dish-hotpot.webp", "huiguo-pork": "assets/dish-huiguorou.webp",
  "jian-bing": "assets/dish-jian-bing.webp", "jianbing": "assets/dish-jianbing.webp", "jiangzhuang-nai": "assets/dish-jiangzhuangnai.webp",
  "jiaozi": "assets/dish-jiaozi.webp", "jidi-zhou": "assets/dish-jidizhou.webp", "juntang-huoguo": "assets/dish-juntanghuoguo.webp", "kao-baozi": "assets/dish-kaobaozi.webp",
  "kao-hongshu": "assets/dish-kaohongshu.webp", "kao-shenghao": "assets/dish-kaoshenghao.webp", "kao-yangrou-chuan": "assets/dish-kaoyangrouchuan.webp",
  "kao-yumi": "assets/dish-kaoyumi.webp", "koushui-chicken": "assets/dish-koushuichicken.webp", "kung-pao": "assets/dish-kungpao.webp",
  "lanzhou": "assets/dish-lanzhou.webp", "lazi-chicken": "assets/dish-lazichicken.webp", "liangban-cucumber": "assets/dish-liangbancucumber.webp",
  "liangban-muer": "assets/dish-liangbanmuer.webp", "liangfen": "assets/dish-liangfen.webp", "liusha-bao": "assets/dish-liushabao.webp", "liuzhou-luoshifen": "assets/dish-liuzhouluoshifen.webp",
  "luobo-gao": "assets/dish-luobogao.webp", "luohan-zhai": "assets/dish-luohanzhai.webp", "mala-gao": "assets/dish-malagao.webp",
  "mala-xiangguo": "assets/dish-malaxiangguo.webp", "malatang": "assets/dish-malatang.webp", "maoxuewang": "assets/dish-maoxuewang.webp",
  "mapo-tofu": "assets/dish-mapodoufu.webp", "mapo-tofu-veg": "assets/dish-mapotofuveg.webp", "nang": "assets/dish-nang.webp",
  "nanjing-yaxue-fensi": "assets/dish-nanjingyaxuefensi.webp", "niurou-mian": "assets/dish-niuroumian.webp", "peking-duck": "assets/dish-pekingduck.webp",
  "qingchao-shishu": "assets/dish-qingchaoshishu.webp", "qingtang-huoguo": "assets/dish-qingtanghuoguo.webp", "regan-mian": "assets/dish-reganmian.webp",
  "roujiamo": "assets/dish-roujiamo.webp", "shao-e": "assets/dish-shaoe.webp", "shaxian-bianrou": "assets/dish-shaxianbianrou.webp",
  "shengjian-bao": "assets/dish-shengjianbao.webp", "shizitou": "assets/dish-shizitou.webp", "shouzhuafan": "assets/dish-shouzhuafan.webp",
  "shuangpi-nai": "assets/dish-shuangpinai.webp", "shuizhu-beef": "assets/dish-shuizhubeef.webp", "shuizhu-fish": "assets/dish-shuizhufish.webp",
  "songshu-guiyu": "assets/dish-songshuguiyu.webp", "steamed-bass": "assets/dish-steamedbass.webp", "suancai-fish": "assets/dish-suancaifish.webp",
  "suanmeitang": "assets/dish-suanmeitang.webp", "suanrong-xilanhua": "assets/dish-suanrongxilanhua.webp", "sweet-sour-ribs": "assets/dish-sweetsourribs.webp", "tangcu-xiaopai": "assets/dish-tangcuxiaopai.webp", "tingzai-zhou": "assets/dish-tingzaizhou.webp",
  "tomato-egg": "assets/dish-tomatoegg.webp", "xiajiao": "assets/dish-xiajiao.webp", "xian-liangpi": "assets/dish-xianliangpi.webp",
  "xianggu-qingcai": "assets/dish-xiangguqingcai.webp", "xiangyou-shanhu": "assets/dish-xiangyoushanhu.webp", "xiaolongbao": "assets/dish-xiaolongbao.webp",
  "xiefen-xiaolong": "assets/dish-xiefenxiaolong.webp", "yandu-xian": "assets/dish-yanduxian.webp", "yangrou-chuan": "assets/dish-yangrouchuan.webp", "yangrou-paomo": "assets/dish-yangroupaomo.webp",
  "yangrou-tang": "assets/dish-yangroutang.webp", "yangzhi-ganlu": "assets/dish-yangzhiganlu.webp", "yangzhou-rice": "assets/dish-yangzhourice.webp",
  "youpo-mian": "assets/dish-youpomian.webp", "yuxiang": "assets/dish-yuxiang.webp", "zhajiang": "assets/dish-zhajiang.webp", "zicai-danhua-tang": "assets/dish-zicaidanhuatang.webp", "ziran-yangrou": "assets/dish-ziranyangrou.webp",
  // Overseas dishes (2026-11-27, 15) + backfilled photos (3) — filenames are pinyin-based, NOT id-based.
  "beef-broccoli": "assets/dish-beefbroccoli.webp", "chop-suey": "assets/dish-chopsuey.webp", "chow-mein": "assets/dish-chowmein.webp",
  "crab-rangoon": "assets/dish-crabrangoon.webp", "egg-drop-soup": "assets/dish-eggdropsoup.webp", "egg-foo-young": "assets/dish-eggfooyoung.webp",
  "general-tsos-chicken": "assets/dish-generaltsoschicken.webp", "hot-sour-soup-overseas": "assets/dish-hotsoursoupoverseas.webp", "guihua-tangou": "assets/dish-guihuatangou.webp",
  "kao-qiezi": "assets/dish-kaoqiezi.webp", "lemon-chicken": "assets/dish-lemonchicken.webp", "lo-mein": "assets/dish-lomein.webp",
  "mongolian-beef": "assets/dish-mongolianbeef.webp", "orange-chicken": "assets/dish-orangechicken.webp", "sesame-chicken": "assets/dish-sesamechicken.webp",
  "suchao-sansi": "assets/dish-suchaosansi.webp", "sweet-sour-pork": "assets/dish-sweetsourpork.webp", "wonton-soup": "assets/dish-wontonsoup.webp",
  // 5 new cities (2026-11-29, 8 dishes) — filenames are pinyin-based, NOT id-based.
  "nanjing-salted-duck": "assets/dish-yanshuiya.webp",
  "meiling-zhou": "assets/dish-meilingzhou.webp",
  "suyou-cha": "assets/dish-suyoucha.webp",
  "zangba": "assets/dish-zangba.webp",
  "yak-meat": "assets/dish-maoniurou.webp",
  "wenchang-ji": "assets/dish-wenchangji.webp",
  "baoluo-fen": "assets/dish-baoluofen.webp",
  "qingbuliang": "assets/dish-qingbuliang.webp"
  };
  var HALAL_IDS = ["lanzhou", "yangrou-chuan", "kao-baozi", "shouzhuafan", "halal-beef-noodles", "yangrou-tang", "ziran-yangrou", "nang", "dapanji", "yangrou-paomo", "kao-yangrou-chuan"];
  var MEAT_FLAGS = ["pork", "beef", "chicken", "duck", "fish", "shrimp", "shellfish", "frog", "goose", "lamb"];
  function dishInCat(d, cat) {
    if (cat === "all") return true;
    if (cat === "signature") return SIGNATURE_IDS.indexOf(d.id) >= 0;
    if (cat === "noodles") return /noodle/i.test(d.en) || /[面线粉]/.test(d.zh);
    if (cat === "dumplings") return /dumpling|bun/i.test(d.en) || ["jiaozi", "xiaolongbao", "xiajiao", "chashao-bao", "shengjian-bao", "liusha-bao", "zhongshuijiao", "guotie", "kao-baozi"].indexOf(d.id) >= 0;
    if (cat === "spicy") return d.spicy >= 2;
    if (cat === "veg") return !(d.flags || []).some(function (f) { return MEAT_FLAGS.indexOf(f) >= 0; });
    if (cat === "halal") return HALAL_IDS.indexOf(d.id) >= 0 || /清真/.test(d.note || "") || /清真/.test(d.hidden || "");
    if (cat === "soup") return /soup/i.test(d.en);
    if (cat === "rice") return /rice/i.test(d.en);
    if (cat === "seafood") return (d.flags || []).some(function (f) { return f === "shrimp" || f === "fish" || f === "shellfish" || f === "eel"; }) || /shrimp|crab|fish|prawn|lobster|clam|squid|oyster|eel/i.test(d.en);
    if (cat === "bbq") return /roast|grill|bbq|skewer|duck|char siu|chuan|crispy/i.test(d.en) || /[烤烧腊鸭串]/.test(d.zh);
    if (cat === "hotpot") return /hotpot|hot pot|tofu|stir|kung pao|mapo|sichuan|dry pot|braised/i.test(d.en) || /[锅煲豆腐炒]/.test(d.zh);
    if (cat === "sweet") return /sweet|cake|tart|pancake|youtiao|dessert|pudding|mango|mochi|tangyuan|pie|bing/i.test(d.en) || /[饼糕甜汤圆]/.test(d.zh);
    if (cat === "porkfree") return !(d.flags || []).some(function (f) { return f === "pork" || f === "lard"; });
    return true;
  }
  function isFavDish(id) { return favDishes.indexOf(id) >= 0; }
  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favDishes)); } catch (e) {}
  }
  function dishById(id) {
    for (var i = 0; i < D.dishes.length; i++) if (D.dishes[i].id === id) return D.dishes[i];
    return null;
  }
  function buildDishRowNode(d, onToggleFav) {
    var row = document.createElement("div");
    row.className = "dish";
    var dImg = DISH_IMG[d.id];
    var dThumb = dImg ? dImg.replace(/\.webp(\?[^#]*)?$/, "-240.webp$1") : null;
    var dThumbHtml = dThumb
      ? '<span class="dish-thumb"><img src="' + dThumb + '" alt="" width="64" height="64" loading="lazy" onerror="this.onerror=null;this.src=\'' + dImg + '\'"></span>'
      : '<span class="dish-thumb-ph" aria-hidden="true"><span class="ph-zh">' + esc((d.zh || "?").charAt(0)) + '</span></span>';
    var mainBtn = document.createElement("button");
    mainBtn.type = "button";
    mainBtn.className = "dish-main";
    mainBtn.innerHTML = dThumbHtml + '<span class="dish-text"><span class="en">' + esc(d.en) + '</span><br><span class="zh">' + esc(d.zh) + " · Spice " + d.spicy + "/3</span></span>" + '<span class="dish-go">Check ›</span>';
    mainBtn.onclick = function () { window.checkDish(d.zh); };
    var favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.className = "fav-btn";
    var fav = isFavDish(d.id);
    favBtn.setAttribute("aria-pressed", fav ? "true" : "false");
    favBtn.setAttribute("aria-label", fav ? "Remove from favourites" : "Save to favourites");
    favBtn.textContent = fav ? "♥" : "♡";
    favBtn.onclick = function (e) {
      e.stopPropagation();
      toggleFavDish(d.id);
      if (onToggleFav) onToggleFav();
    };
    row.appendChild(mainBtn);
    row.appendChild(favBtn);
    return row;
  }
  function renderAccountFavs() {
    var titleEl = $("accFavsTitle");
    var listBox = $("accFavsList");
    var cardEl = $("accountFavsCard");
    if (titleEl) titleEl.textContent = "Favourite Dishes (" + favDishes.length + ")";
    if (cardEl && favDishes.length > 5) cardEl.open = false;
    if (!listBox) return;
    listBox.innerHTML = "";
    if (!favDishes.length) {
      listBox.innerHTML = '<p class="small">No favourite dishes yet. Tap ♡ on any dish in Dishes to save it here.</p>';
      return;
    }
    favDishes.forEach(function (id) {
      var d = dishById(id);
      if (!d) return;
      listBox.appendChild(buildDishRowNode(d));
    });
  }
  function toggleFavDish(id) {
    var idx = favDishes.indexOf(id);
    if (idx >= 0) {
      favDishes.splice(idx, 1);
      showToast("Removed from favourites");
    } else {
      favDishes.push(id);
      showToast("Saved to Account favourites");
    }
    saveFavs();
    renderDishList(lastListCat, lastListQ);
    if (homeDishList && !$("homeResults").classList.contains("hidden")) {
      renderDishList(currentCat, $("topSearch") ? $("topSearch").value : "", homeDishList);
    }
    renderAccountFavs();
  }
  var currentCat = "all";
  var listEl = $("dishList");
  function renderDishList(cat, q, targetEl) {
    currentCat = cat || "all";
    q = (q || "").trim().toLowerCase();
    lastListCat = currentCat; lastListQ = q; // remember, for location re-renders
    var el = targetEl || listEl;
    el.innerHTML = "";
    var shown = 0;
    // City priority (§12): the location city's must-eats first, then
    // the rest in data.js order. A dish in two cities takes its best
    // (lowest) city rank; dishes in no city rank last. Sort, not
    // filter — every dish stays findable.
    var rankOf = {};
    (D.cities || []).forEach(function (c) {
      var r = currentLocation.cityOrder.indexOf(c.id);
      if (r < 0) r = Infinity;
      (c.mustEat || []).forEach(function (m) {
        if (rankOf[m.id] === undefined || r < rankOf[m.id]) rankOf[m.id] = r;
      });
    });
    var rows = [];
    D.dishes.forEach(function (d, i) {
      if (!dishInCat(d, currentCat)) return;
      if (q && !dishMatchesQuery(d, q)) return;
      rows.push({ d: d, i: i, r: (rankOf[d.id] === undefined ? Infinity : rankOf[d.id]) });
    });
    rows.sort(function (a, b) { return (a.r - b.r) || (a.i - b.i); });
    rows.forEach(function (row) {
      shown++;
      el.appendChild(buildDishRowNode(row.d));
    });
    if (!shown) el.innerHTML = "<p class=\"muted\">Nothing matches that — try All, or just say it out loud.</p>";
    return shown;
  }
  renderDishList("all", "");
  renderAccountFavs();

  // ---- v5.0: Home — Signature big-image cards + 10-city entry ----
  // v5.1: all 15 cities x 3 must-eats = 45 cards, grouped by city, with
  // city filter chips (All + 15 cities) on top. Photo if one exists in
  // DISH_IMG, otherwise a no-photo tile — never a wrong dish's photo.
  // ---- v6.4: Home — Signature big-image cards + Cities dropdown ----
  // Cities + categories are ONE dropdown each now (chips -> dropdown).
  // ---- v6.5: the Cities dropdown defaults to Shanghai on load, so
  // Signature shows Shanghai's photo + 3 must-eats immediately — no
  // "choose a city" prompt state on first load. The user can pull the
  // dropdown down to pick any other city; picking the placeholder
  // option returns to the hint state. The picked city's photo appears
  // with its 3 dishes (the picture is part of the reveal). City photos
  // come from the same map as the Cities view.
  var CITY_IMG = { beijing: "assets/city-beijing.webp", chengdu: "assets/city-chengdu.webp", chongqing: "assets/city-chongqing.webp", guangzhou: "assets/city-guangzhou.webp", guilin: "assets/city-guilin.webp", hangzhou: "assets/city-hangzhou.webp", kunming: "assets/city-kunming.webp", shanghai: "assets/city-shanghai.webp", shenzhen: "assets/city-shenzhen.webp", xian: "assets/city-xian.webp", suzhou: "assets/city-suzhou.webp", nanjing: "assets/city-nanjing.webp", urumqi: "assets/city-urumqi.webp", lhasa: "assets/city-lhasa.webp", sanya: "assets/city-sanya.webp" };
  var CITY_ALT = { shanghai: "Xintiandi, Shanghai" };
  function cityAlt(c) { return CITY_ALT[c.id] || (esc(c.en) + " street scene"); }
  var selectedCity = (currentLocation.cityOrder && currentLocation.cityOrder[0]) || "shanghai"; // v6.7: location default (was hardcoded Shanghai in v6.5); null = nothing picked yet (only via the placeholder option)
  var renderSigGroups = null;
  function renderHomeSignature() {
    var wrap = $("homeSignatureList");
    if (!wrap) return;
    var groups = [];
    (D.cities || []).forEach(function (c) {
      var ds = (c.mustEat || []).map(function (m) {
        return D.dishes.find(function (x) { return x.id === m.id; });
      }).filter(Boolean);
      if (ds.length) groups.push({ city: c, dishes: ds });
    });
    function sigCard(d) {
      var b = document.createElement("button");
      b.className = "sig-card"; b.type = "button";
      var img = DISH_IMG[d.id];
      // v6.8b: HD originals, not the -240 thumbs — the local full-size
      // files are 480px wide, so a 200px card gets a 2.4x source.
      // Tall photo (220px) + cover crop = a tight close-up, not a
      // distant plate shot. No photo -> character tile.
      var thumb = img
        ? '<img src="' + img + '" alt="' + esc(d.en) + '" width="200" height="150">'
        : '<span class="sig-ph" aria-hidden="true"><span class="ph-zh">' + esc((d.zh || "?").charAt(0)) + '</span></span>';
      b.innerHTML = thumb + '<span class="sig-body"><span class="en">' + esc(d.en) + '</span><span class="zh">' + esc(d.zh) + '</span><span class="spice">Spicy ' + d.spicy + '/3</span></span>';
      // Same verdict path as everywhere else: checkDish -> decode -> renderResult.
      b.onclick = function () { window.checkDish(d.zh); };
      return b;
    }
    function renderGroups(cityId) {
      wrap.innerHTML = "";
      if (!cityId) {
        wrap.innerHTML = '<p class="muted">Choose a city below to see its 3 must-eats.</p>';
        return;
      }
      groups.forEach(function (g) {
        if (g.city.id !== cityId) return;
        var img = CITY_IMG[g.city.id];
        if (img) {
          var ph = document.createElement("p");
          ph.innerHTML = '<img class="city-img" src="' + img + '" alt="' + cityAlt(g.city) + '" width="491" height="327">';
          wrap.appendChild(ph);
        }
        var h = document.createElement("p");
        h.className = "story-city sig-city";
        h.textContent = g.city.en;
        wrap.appendChild(h);
        var hint = document.createElement("p");
        hint.className = "swipe-hint";
        hint.textContent = "Swipe →";
        wrap.appendChild(hint);
        var grid = document.createElement("div");
        grid.className = "sig-row";
        g.dishes.forEach(function (d) { grid.appendChild(sigCard(d)); });
        wrap.appendChild(grid);
      });
    }
    renderSigGroups = renderGroups;
    renderGroups(selectedCity);
  }
  function selectCity(id, noScroll) {
    selectedCity = id || null;
    var sel = $("citySelect");
    if (sel && sel.value !== (selectedCity || "")) sel.value = selectedCity || "";
    // v6.8: keep the city strip's active card in sync with the select.
    var strip = $("cityStrip");
    if (strip) Array.prototype.forEach.call(strip.querySelectorAll(".city-card"), function (el) {
      var on = el.getAttribute("data-city") === (selectedCity || "");
      el.classList.toggle("on", on);
      el.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (renderSigGroups) renderSigGroups(selectedCity);
    var hs = $("homeSignature");
    if (hs && hs.tagName === "DETAILS") hs.open = true;
    if (!selectedCity || noScroll) return;
    if (hs) hs.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  renderHomeSignature();
  function renderHomeCities() {
    var sel = $("citySelect");
    if (!sel) return;
    sel.innerHTML = "";
    var ph = document.createElement("option");
    ph.value = ""; ph.textContent = "Choose a city\u2026";
    sel.appendChild(ph);
    // Options in priority order: the location city first, the rest in
    // fame order (§12). The placeholder stays on top.
    currentLocation.cityOrder.forEach(function (id) {
      var c = cityById(id);
      if (!c) return;
      var o = document.createElement("option");
      o.value = c.id;
      o.textContent = c.en + " \u00b7 " + (c.mustEat || []).length + " must-eats";
      sel.appendChild(o);
    });
    sel.value = selectedCity || ""; // v6.7: location default (was hardcoded Shanghai)
    // v6.8: the visible city picker is now a horizontal snap-scroll
    // strip of photo cards (Gen Z social feel). The <select> stays in
    // the DOM, hidden — its logic (location upgrades, localStorage,
    // selectCity) keeps working untouched. The strip is rebuilt here
    // on every location upgrade, same as the select options.
    var strip = $("cityStrip");
    if (strip) {
      strip.innerHTML = "";
      function buildCityCard(c, setIdx) {
        var isClone = setIdx !== 1;
        var card = document.createElement("button");
        card.className = "city-card" + (c.id === selectedCity ? " on" : "");
        card.type = "button";
        card.setAttribute("role", "option");
        card.setAttribute("data-city", c.id);
        card.setAttribute("data-set", String(setIdx));
        if (isClone) {
          card.setAttribute("data-clone", "1");
          card.setAttribute("aria-hidden", "true");
          card.tabIndex = -1;
        }
        card.setAttribute("aria-selected", c.id === selectedCity ? "true" : "false");
        var cImg = CITY_IMG[c.id];
        var cThumb = cImg ? cImg.replace(/\.webp$/, "-sq.webp") : null;
        // Thumbnail card: 533x533 square crop (4.5x Retina for 118x88), eager-loaded
        // so horizontal swiping on mobile never shows blank lazy-load tiles.
        card.innerHTML = (cThumb ? '<img src="' + cThumb + '" alt="" width="118" height="88" onerror="this.onerror=null;this.src=\'' + cImg + '\'">' : "") +
          "<p>" + esc(c.en) + "<small>" + (c.mustEat || []).length + " must-eats</small></p>";
        card.onclick = function () {
          cityUserPicked = true; // a real user pick beats later location upgrades
          try { localStorage.setItem(LOC_CITY_KEY, c.id); } catch (e) {}
          selectCity(c.id);
        };
        return card;
      }
      // 3x sets (clone + primary + clone) so mobile horizontal swipe loops infinitely left & right.
      [0, 1, 2].forEach(function (setIdx) {
        currentLocation.cityOrder.forEach(function (id) {
          var c = cityById(id);
          if (c) strip.appendChild(buildCityCard(c, setIdx));
        });
      });
      requestAnimationFrame(function () {
        var first0 = strip.querySelector('.city-card[data-set="0"]');
        var first1 = strip.querySelector('.city-card[data-set="1"]');
        if (!first0 || !first1) return;
        var unitW = first1.offsetLeft - first0.offsetLeft;
        if (unitW <= 0) return;
        var target = selectedCity
          ? strip.querySelector('.city-card[data-set="1"][data-city="' + selectedCity + '"]')
          : first1;
        strip.scrollLeft = target ? target.offsetLeft - 2 : unitW;
      });
    }
    // onchange (not addEventListener): renderHomeCities() runs again on
    // every location upgrade, and the assignment stays single.
    sel.onchange = function () {
      cityUserPicked = true; // a real user pick beats later location upgrades
      var v = sel.value || null;
      if (v) { try { localStorage.setItem(LOC_CITY_KEY, v); } catch (e) {} }
      selectCity(v);
    };
  }
  renderHomeCities();

  // ---- City strip swipe (29 Nov 2026, Oliver): home is city-first —
  // swiping the strip left changes the city, and the 3 signature
  // dishes below follow it. On scroll settle, the card nearest the
  // strip's centre becomes the city (no page jump, no saved pick —
  // a tap is still the deliberate pick that saves to localStorage).
  // The strip element survives location rebuilds (only its children
  // are rebuilt), so one binding here is enough — the dataset flag
  // guards against a second one.
  (function bindCityStripSwipe() {
    var strip = $("cityStrip");
    if (!strip || strip.dataset.swipeBound) return;
    strip.dataset.swipeBound = "1";
    var timer = null;
    var jumping = false;
    function getUnitWidth() {
      var first0 = strip.querySelector('.city-card[data-set="0"]');
      var first1 = strip.querySelector('.city-card[data-set="1"]');
      if (!first0 || !first1) return 0;
      return Math.max(0, first1.offsetLeft - first0.offsetLeft);
    }
    function wrapLoopIfNeeded() {
      if (jumping) return;
      var unitW = getUnitWidth();
      if (unitW <= 0) return;
      var sl = strip.scrollLeft;
      if (sl < unitW * 0.45) {
        jumping = true;
        strip.scrollLeft = sl + unitW;
        requestAnimationFrame(function () { jumping = false; });
      } else if (sl > unitW * 1.55) {
        jumping = true;
        strip.scrollLeft = sl - unitW;
        requestAnimationFrame(function () { jumping = false; });
      }
    }
    function syncFromScroll() {
      if (jumping) return;
      wrapLoopIfNeeded();
      var mid = strip.scrollLeft + strip.clientWidth / 2;
      var best = null, bestD = Infinity;
      Array.prototype.forEach.call(strip.querySelectorAll(".city-card"), function (el) {
        var c = el.offsetLeft + el.offsetWidth / 2;
        var d = Math.abs(c - mid);
        if (d < bestD) { bestD = d; best = el; }
      });
      if (best) {
        var id = best.getAttribute("data-city");
        if (id && id !== selectedCity) selectCity(id, true);
      }
    }
    strip.addEventListener("scroll", function () {
      if (jumping) return;
      wrapLoopIfNeeded();
      if (timer) clearTimeout(timer);
      timer = setTimeout(syncFromScroll, 140);
    }, { passive: true });
    strip.addEventListener("scrollend", syncFromScroll);
  })();

  // ---- Top search bar + category dropdown (v3.2, Uber Eats-style; v5.0: they
  // filter the Home results list in place — the browse blocks hide while
  // a filter is active, and come back when it is cleared. v6.4: chips are
  // one <select> now; same filter behaviour, "All" stays the default.) ----
  var CATS = [
    ["all", "All"], ["signature", "Signature"], ["noodles", "Noodles"], ["dumplings", "Dumplings"],
    ["spicy", "Spicy"], ["veg", "Veg"], ["halal", "Halal"], ["porkfree", "Pork-Free"],
    ["seafood", "Seafood"], ["bbq", "BBQ & Roast"], ["hotpot", "Hot Pot & Wok"],
    ["soup", "Soup"], ["rice", "Rice"], ["sweet", "Snacks & Sweet"]
  ];
  var catSel = $("catSelect");
  var homeResults = $("homeResults");
  var homeDishList = $("homeDishList");
  function updateHomeFilter() {
    var q = ($("topSearch") || { value: "" }).value.trim();
    var active = q !== "" || currentCat !== "all";
    var hv = $("homeView");
    if (hv) hv.classList.toggle("filtering", active);
    if (homeResults) homeResults.classList.toggle("hidden", !active);
    if (active && homeDishList) {
      var n = renderDishList(currentCat, q, homeDishList);
      var t = $("homeResultsTitle");
      if (t) t.textContent = n + (n === 1 ? " match" : " matches");
    }
    return active;
  }
  if (catSel) {
    CATS.forEach(function (c) {
      var o = document.createElement("option");
      o.value = c[0]; o.textContent = c[1];
      catSel.appendChild(o);
    });
    catSel.value = "all";
    catSel.addEventListener("change", function () {
      var v = catSel.value;
      if (v === "signature") {
        // Signature lives as big cards on Home — clear the filter and
        // scroll to them instead of filtering the quick list.
        currentCat = "all";
        catSel.value = "all";
        if ($("topSearch")) $("topSearch").value = "";
        updateHomeFilter();
        var hs = $("homeSignature");
        // v5.2: Signature is a <details> now — open it before scrolling,
        // or the user lands on a closed header.
        if (hs) { if (hs.tagName === "DETAILS") hs.open = true; hs.scrollIntoView({ behavior: "smooth", block: "start" }); }
        return;
      }
      currentCat = v;
      updateHomeFilter();
      if (homeResults) homeResults.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  var topSearch = $("topSearch");
  if (topSearch) {
    topSearch.addEventListener("input", function () { updateHomeFilter(); });
    topSearch.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      var dr = findDrink(topSearch.value);
      if (dr) { showDrink(dr); return; }
      var d = findDish(topSearch.value);
      if (d) window.checkDish(d.zh);
    });
  }

  // ---- Menu search + categories (29 Nov 2026, Oliver): the Dishes
  // view is the menu's only home, so it gets its own search box and
  // category chips — same CATS / dishInCat / dishMatchesQuery as the
  // home filter, rendered into #dishList in place. renderDishList
  // overwrites the shared currentCat, so save + restore it: the menu
  // filter must never leak into the home filter.
  var menuSearch = $("menuSearch"), menuCats = $("menuCatChips"), menuCount = $("menuCount");
  var menuCat = "all";
  function updateMenuFilter() {
    var q = menuSearch ? menuSearch.value : "";
    var savedCat = currentCat;
    var n = renderDishList(menuCat, q);
    currentCat = savedCat;
    if (menuCount) menuCount.textContent = n + (n === 1 ? " dish" : " dishes") + (menuCat !== "all" || q.trim() !== "" ? " — tap one to check it" : "");
    return n;
  }
  function renderMenuCatChips() {
    if (!menuCats) return;
    menuCats.innerHTML = "";
    CATS.forEach(function (c) {
      var cnt = D.dishes.filter(function (d) { return dishInCat(d, c[0]); }).length;
      if (!cnt && c[0] !== "all") return;
      var b = document.createElement("button");
      b.type = "button"; b.className = "chip"; b.textContent = c[1] + " (" + cnt + ")";
      b.setAttribute("aria-pressed", c[0] === menuCat ? "true" : "false");
      b.onclick = function () {
        menuCat = c[0];
        Array.prototype.forEach.call(menuCats.querySelectorAll(".chip"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        updateMenuFilter();
      };
      menuCats.appendChild(b);
    });
  }
  renderMenuCatChips();
  if (menuSearch) {
    menuSearch.addEventListener("input", updateMenuFilter);
    menuSearch.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); updateMenuFilter(); } });
  }
  updateMenuFilter();

  // ---- Load standardized open data (data/dishes.json + data/techniques.json) ----
  function mapJsonDishToRuntime(item, legacyById) {
    var old = (legacyById && legacyById[item.id]) || {};
    var flags = Array.isArray(old.flags) ? old.flags.slice() : [];
    (item.allergens || []).forEach(function (a) {
      var mapped = a === "tree_nut" ? "treenut" : a;
      if (flags.indexOf(mapped) < 0) flags.push(mapped);
    });
    return {
      id: item.id,
      zh: item.name_zh,
      py: item.pinyin,
      en: item.name_en_menu,
      enLiteral: item.name_en_literal,
      cuisine: item.category,
      method: item.cooking_method,
      main: item.decoded_summary,
      hidden: old.hidden || "",
      spicy: typeof item.spice_level === "number" ? item.spice_level : (old.spicy || 0),
      flags: flags,
      allergens: item.allergens || [],
      dietary_tags: item.dietary_tags || [],
      waiter: old.waiter || "",
      note: item.ordering_tip || old.note || ""
    };
  }
  (function loadStandardOpenData() {
    if (typeof fetch !== "function") return;
    fetch("data/dishes.json")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (jsonDishes) {
        if (!Array.isArray(jsonDishes) || !jsonDishes.length) return;
        D.dishesJson = jsonDishes;
        var legacyById = {};
        (D.dishes || []).forEach(function (d) { if (d && d.id) legacyById[d.id] = d; });
        D.dishes = jsonDishes.map(function (item) { return mapJsonDishToRuntime(item, legacyById); });
        renderHomeSignature();
        updateHomeFilter();
        renderMenuCatChips();
        updateMenuFilter();
        if (typeof renderAccountFavs === "function") renderAccountFavs();
      })
      .catch(function () {});
    fetch("data/techniques.json")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (techs) { if (Array.isArray(techs)) D.techniquesJson = techs; })
      .catch(function () {});
  })();


  // ---- Toast (v6.0 — Orders: every tap answers) ----
  // One small pill above the bottom nav. Replaces the blocking
  // alert() calls: adding, sharing, clearing and deep links all answer
  // here now, with an action button when there is a next step.
  var toastTimer = null;
  function showToast(msg, actionLabel, actionFn) {
    var t = $("toast"), m = $("toastMsg"), b = $("toastAction");
    if (!t || !m) return;
    m.textContent = msg;
    if (b) {
      if (actionLabel) {
        b.textContent = actionLabel;
        b.classList.remove("hidden");
        b.onclick = function (e) { if (e) e.stopPropagation(); hideToast(); if (actionFn) actionFn(); };
      } else { b.classList.add("hidden"); b.onclick = null; }
    }
    t.classList.remove("hidden");
    t.onclick = function () { hideToast(); };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, actionLabel ? 5000 : 3500);
  }
  function hideToast() {
    var t = $("toast");
    if (t) t.classList.add("hidden");
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  }

  // ---- Order list + slip (B route) ----
  // v5.9: order items are dishes ({id, qty}) or drinks
  // ({id: "drink:<id>", qty, temp}). One lookup for both, so the
  // total, the slip and Share all stay in one place.
  function drinkById(id) {
    for (var i = 0; i < DR.drinks.length; i++) if (DR.drinks[i].id === id) return DR.drinks[i];
    return null;
  }
  function itemById(id) {
    if (!id) return null;
    if (id.indexOf("drink:") === 0) {
      var dr = drinkById(id.slice(6));
      return dr ? { id: id, en: dr.en, zh: dr.zh, kind: "drink" } : null;
    }
    var d = D.dishes.find(function (dd) { return dd.id === id; });
    return d ? { id: d.id, en: d.en, zh: d.zh, kind: "dish" } : null;
  }
  function addToOrder(dish) {
    var item = state.order.find(function (x) { return x.id === dish.id; });
    if (item) item.qty++; else state.order.push({ id: dish.id, qty: 1 });
    // v6.0: adding IS checking — the delivery tab searches the last dish
    // added, so a dish added from chat (no decode) still has a target.
    lastDish = dish;
    save(); renderOrder(); updateDeliveryNote();
    showToast(dish.en + " is on your list.", "View order", function () { showView("orders"); });
  }
  // v5.9: drinks join the same order list — same slip, same total, no
  // second ordering system. Temp travels with the item so the slip can
  // say 冰镇, not just the drink name.
  function addDrinkToOrder(dr) {
    var temp = drinkTemp[dr.id] || dr.defaultTemp;
    var key = "drink:" + dr.id;
    var item = state.order.find(function (x) { return x.id === key && x.temp === temp; });
    if (item) item.qty++; else state.order.push({ id: key, qty: 1, temp: temp });
    save(); renderOrder();
    showToast(dr.en + " (" + TEMP_EN[temp] + ") is on your list.", "View order", function () { showView("orders"); });
  }
  function renderOrder() {
    var el = $("orderList");
    if (!state.order.length) {
      el.innerHTML = "<p class=\"muted\">Nothing here yet — check a dish first, then add it.</p><p><button type=\"button\" id=\"orderEmptyGo\">Decode a dish</button></p>";
      var go = $("orderEmptyGo");
      if (go) go.onclick = function () { showView("search"); };
    } else {
      var items = 0;
      el.innerHTML = state.order.map(function (x) {
        var d = itemById(x.id);
        if (!d) return "";
        items += x.qty;
        var temp = (d.kind === "drink" && x.temp) ? " · " + TEMP_ZH[x.temp] : "";
        return "<p class=\"ord-line\"><span class=\"ord-name\">• " + esc(d.en) + " (" + esc(d.zh) + temp + ")</span>" +
          "<span class=\"ord-qty\"><button type=\"button\" class=\"qty-btn\" data-qty=\"-1\" data-id=\"" + esc(x.id) + "\" aria-label=\"One fewer " + esc(d.en) + "\">−</button>" +
          "<span class=\"ord-n\">×" + x.qty + "</span>" +
          "<button type=\"button\" class=\"qty-btn\" data-qty=\"1\" data-id=\"" + esc(x.id) + "\" aria-label=\"One more " + esc(d.en) + "\">+</button></span>" +
          "<button type=\"button\" class=\"qty-btn ord-remove\" data-remove=\"" + esc(x.id) + "\" aria-label=\"Remove " + esc(d.en) + "\">×</button></p>";
      }).join("") + "<p><b>" + items + (items === 1 ? " item" : " items") + "</b></p>";
      el.querySelectorAll("[data-qty]").forEach(function (b) {
        b.onclick = function () {
          var item = state.order.find(function (y) { return y.id === b.getAttribute("data-id"); });
          if (!item) return;
          item.qty += parseInt(b.getAttribute("data-qty"), 10);
          if (item.qty <= 0) {
            var gone = itemById(item.id);
            state.order = state.order.filter(function (y) { return y.id !== item.id; });
            save(); renderOrder();
            if (gone) showToast(gone.en + " removed.");
            return;
          }
          save(); renderOrder();
        };
      });
      el.querySelectorAll("[data-remove]").forEach(function (b) {
        b.onclick = function () {
          var rid = b.getAttribute("data-remove");
          var d = itemById(rid);
          state.order = state.order.filter(function (y) { return y.id !== rid; });
          save(); renderOrder();
          if (d) showToast(d.en + " removed.");
        };
      });
    }
    renderSlip();
    updateOrdBadge();
    updateDeliveryLine();
  }
  // v6.0: the Orders tab carries the list count, so the tab never looks
  // empty — the user can see at a glance whether anything is on the list.
  function updateOrdBadge() {
    var b = $("ordBadge");
    if (!b) return;
    var n = state.order.reduce(function (s, x) { return s + x.qty; }, 0);
    b.textContent = n;
    b.classList.toggle("hidden", n === 0);
  }
  // v6.0: Delivery never used the list, so switching tabs made it look
  // lost. The Delivery panel now shows the list summary, and the search
  // buttons say which dish they will search BEFORE the tap.
  function updateDeliveryLine() {
    var el = $("deliveryListLine");
    if (!el) return;
    var items = 0;
    state.order.forEach(function (x) {
      var d = itemById(x.id);
      if (d) { items += x.qty; }
    });
    el.textContent = items
      ? "Your list: " + items + (items === 1 ? " item" : " items") + " — delivery searches one dish at a time, starting with the last one you checked."
      : "Your list is empty — delivery searches one dish at a time, starting with the last one you checked.";
  }
  function updateDeliveryNote() {
    var note = $("deliveryDishNote");
    if (!note) return;
    note.textContent = lastDish
      ? "Will search: “" + lastDish.zh + " · " + lastDish.en + "” — tap a button below."
      : "No dish checked yet — check a dish first, then this button searches it directly.";
  }
  function renderSlip() {
    var tableNo = ($("tableNo") && $("tableNo").value) || "____";
    var people = ($("peopleNo") && $("peopleNo").value) || "____";
    var pay = document.querySelector('input[name="payMethod"]:checked');
    var payText = pay ? pay.value : "支付宝 / 现金在柜台付款";
    var lines = state.order.map(function (x, i) {
      var d = itemById(x.id);
      if (!d) return "";
      // Drinks carry their temp on the slip — 青岛啤酒（冰镇）— so the
      // waiter can't bring it warm by default.
      var temp = (d.kind === "drink" && x.temp) ? "（" + TEMP_ZH[x.temp] + "）" : "";
      // The slip is waiter-facing: dish/drink names follow the zh
      // variant too, so the name matches the local menu.
      return zhOut((i + 1) + ". " + d.zh + temp + " ×" + x.qty);
    }).filter(Boolean);
    $("slipPreview").innerHTML =
      "<p class=\"bigzh\">" + esc(zhOut("您好，请帮我用你们的手机下单，谢谢！")) + "</p>" +
      "<p class=\"bigzh\">" + esc(zhOut("桌号：")) + esc(tableNo) + " &nbsp; " + esc(zhOut("人数：")) + esc(people) + "</p>" +
      (lines.length ? "<p class=\"bigzh\">" + lines.map(esc).join("<br>") + "</p>" : "<p class=\"muted\">(Add dishes to your list in the decoder first.)</p>") +
      "<p class=\"bigzh\">" + esc(zhOut("我用" + payText + "。")) + "</p>";
  }
  ["tableNo", "peopleNo"].forEach(function (id) { var el = $(id); if (el) el.addEventListener("input", renderSlip); });
  document.querySelectorAll('input[name="payMethod"]').forEach(function (r) { r.addEventListener("change", renderSlip); });
  $("showSlipBtn").onclick = function () {
    // v6.0: an empty slip is not a slip — answer with a next step instead
    // of opening a blank overlay. The overlay mirrors the live preview
    // here, not in a separate inline script — one place, always in sync.
    if (!state.order.length) { showToast("Your list is empty — check a dish first.", "Decode a dish", function () { showView("search"); }); return; }
    renderSlip();
    var full = $("slipFull"), prev = $("slipPreview");
    if (full && prev) full.innerHTML = prev.innerHTML;
    $("slipOverlay").classList.remove("hidden");
    setOrderStep(4);
  };
  $("closeSlipBtn").onclick = function () { $("slipOverlay").classList.add("hidden"); };
  // v6.0: Clear used to wipe the whole list on one tap, no questions
  // asked. Now it arms first — tap again within 3s to confirm.
  var clearArmTimer = null;
  $("clearOrderBtn").onclick = function () {
    var btn = $("clearOrderBtn");
    if (!state.order.length) { showToast("Your list is already empty."); return; }
    if (!clearArmTimer) {
      btn.textContent = "Tap again to clear";
      btn.classList.add("armed");
      showToast("Tap again to clear your whole list.");
      clearArmTimer = setTimeout(function () {
        clearArmTimer = null;
        btn.textContent = "Clear";
        btn.classList.remove("armed");
      }, 3000);
      return;
    }
    clearTimeout(clearArmTimer); clearArmTimer = null;
    btn.textContent = "Clear";
    btn.classList.remove("armed");
    state.order = []; save(); renderOrder();
    showToast("List cleared.");
  };
  renderOrder();

  // ---- QR route A table ----
  $("qrTable").innerHTML = "<table><tr><th>Chinese</th><th>English</th><th>What it means</th></tr>" +
    D.qrButtons.map(function (b) { return "<tr><td><b>" + esc(b.zh) + "</b></td><td>" + esc(b.en) + "</td><td>" + esc(b.note) + "</td></tr>"; }).join("") + "</table>";

  // ---- Dine-in steps carry state (v6.0) ----
  // The 3 steps were plain text — the user never knew where they were.
  // Step 2 is a real choice now: the branch they pick highlights the
  // matching route (A: mini-program table, B: order slip) and moves the
  // steps forward. Showing the slip finishes step 3.
  function setOrderStep(n) {
    var steps = document.querySelectorAll("#dineSteps li");
    steps.forEach(function (li) {
      var s = parseInt(li.getAttribute("data-step"), 10);
      li.classList.toggle("done", s < n);
      li.classList.toggle("current", s === n);
      li.classList.toggle("todo", s > n);
    });
  }
  function markRoute(which) {
    var a = $("routeA"), b = $("routeB");
    if (a) a.classList.toggle("route-on", which === "a");
    if (b) b.classList.toggle("route-on", which === "b");
    setOrderStep(3);
    var target = which === "a" ? a : b;
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if ($("qrOpenedBtn")) $("qrOpenedBtn").onclick = function () { markRoute("a"); showToast("Mini-program opened — the table below translates the buttons you'll see."); };
  if ($("qrBlockedBtn")) $("qrBlockedBtn").onclick = function () { markRoute("b"); showToast("No problem — show the slip below to staff. No +86 number needed."); };

  // ---- Orders tabs: Dine-in / Delivery (v5.2) ----
  // Delivery is a guide only — ordering happens in Meituan / Taobao
  // Flash Purchase, not here. This panel is the single home of the
  // delivery flow — the FAQ only points here (v6.0 dedup). No invented
  // restaurants, addresses, phone numbers, prices, or wait times.
  function setOrderTab(which) {
    var dine = $("tabDineIn"), del = $("tabDelivery"), dp = $("dineInPanel"), vp = $("deliveryPanel");
    if (!dine || !del || !dp || !vp) return;
    var isDel = which === "delivery";
    dine.setAttribute("aria-selected", isDel ? "false" : "true");
    del.setAttribute("aria-selected", isDel ? "true" : "false");
    dp.classList.toggle("hidden", isDel);
    vp.classList.toggle("hidden", !isDel);
    if (isDel) updateDeliveryNote();
  }
  // v6.0: one way into delivery — the decoder, the chat and the FAQ all
  // land here instead of keeping their own Meituan / Dianping buttons.
  // dishId (optional) makes the delivery tab search that dish.
  function goDelivery(dishId) {
    if (dishId) {
      var d = D.dishes.find(function (x) { return x.id === dishId; });
      if (d) lastDish = d;
    }
    showView("orders");
    setOrderTab("delivery");
    var dp = $("deliveryPanel");
    if (dp) dp.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  // v6.0: deep-link buttons answer at once — "Opening…" + disabled for
  // 2s, so a second tap can't fire the scheme twice.
  function pressBusy(btn) {
    if (!btn) return;
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Opening…";
    setTimeout(function () { btn.disabled = false; btn.textContent = label; }, 2000);
  }
  if ($("tabDineIn")) $("tabDineIn").onclick = function () { setOrderTab("dinein"); };
  if ($("tabDelivery")) $("tabDelivery").onclick = function () { setOrderTab("delivery"); };
  if ($("deliveryMeituanBtn")) $("deliveryMeituanBtn").onclick = function () {
    var note = $("deliveryDishNote");
    var btn = $("deliveryMeituanBtn");
    if (lastDish) {
      if (note) note.textContent = "Opening Meituan Waimai search for “" + lastDish.zh + "” — if the app isn't installed you'll land on the web search instead.";
      pressBusy(btn);
      openDeepLink(MEITUAN_LINKS.waimaiScheme(lastDish.zh), MEITUAN_LINKS.waimaiH5(lastDish.zh));
    } else {
      if (note) note.textContent = "Check a dish first — then this button searches it directly. Opening Meituan Waimai home for now.";
      pressBusy(btn);
      openDeepLink(MEITUAN_LINKS.waimaiSchemeHome, MEITUAN_LINKS.waimaiH5Home);
    }
  };
  if ($("deliveryDianpingBtn")) $("deliveryDianpingBtn").onclick = function () {
    var note = $("deliveryDishNote");
    var btn = $("deliveryDianpingBtn");
    if (lastDish) {
      if (note) note.textContent = "Opening Dianping search for “" + lastDish.zh + "” — reviews and group deals, in the app or on the web.";
      pressBusy(btn);
      openDeepLink(MEITUAN_LINKS.dianpingScheme(lastDish.zh), MEITUAN_LINKS.dianpingH5);
    } else {
      if (note) note.textContent = "Check a dish first — then this button searches it directly. Opening Dianping home for now.";
      pressBusy(btn);
      openDeepLink(MEITUAN_LINKS.dianpingSchemeHome, MEITUAN_LINKS.dianpingH5);
    }
  };
  if ($("deliveryElemeBtn")) $("deliveryElemeBtn").onclick = function () {
    var note = $("deliveryDishNote");
    var btn = $("deliveryElemeBtn");
    if (note) note.textContent = "Opening Ele.me — if nothing opens, search Taobao Flash Purchase inside Alipay instead.";
    pressBusy(btn);
    var w = window.open("https://www.ele.me/", "_blank");
    if (!w && note) note.textContent = "Popup blocked — open ele.me in your browser, or search Taobao Flash Purchase inside Alipay.";
  };
  if ($("deliveryHotelBtn")) $("deliveryHotelBtn").onclick = function () { gotoSection("meituanSection"); };
  if ($("deliveryPhoneBtn")) $("deliveryPhoneBtn").onclick = function () { openFaq("faq-phone"); };
  if ($("deliverySeeListBtn")) $("deliverySeeListBtn").onclick = function () { setOrderTab("dinein"); };
  updateDeliveryNote();

  // ---- Payment checklist ----
  var checks = [
    ["c1", "Alipay / WeChat Pay linked to foreign card"],
    ["c2", "Mobile data (eSIM or roaming) ready to scan QR"],
    ["c3", "Small RMB cash as backup"],
    ["c4", "Diet & allergy card ready in Jade Bite"]
  ];
  var ckEl = $("payChecks");
  // v6.0: the checklist used to be four silent boxes — now it says how
  // ready you are (x of 4), with the same progress bar as the decoder.
  function updatePayProgress() {
    var done = checks.filter(function (c) { return state.checks[c[0]]; }).length;
    var p = $("payProgress");
    if (p) p.textContent = done + " of " + checks.length + " ready" + (done === checks.length ? " — you're set." : "");
    var bar = $("payBar");
    if (bar) bar.style.width = Math.round(done / checks.length * 100) + "%";
  }
  checks.forEach(function (c) {
    var lab = document.createElement("label");
    lab.innerHTML = '<input type="checkbox" ' + (state.checks[c[0]] ? "checked" : "") + "> " + esc(c[1]);
    lab.querySelector("input").onchange = function (e) { state.checks[c[0]] = e.target.checked; save(); updatePayProgress(); };
    ckEl.appendChild(lab);
  });
  updatePayProgress();

  // ---- Diet cards (12) ----
  // renderDietCards() is a function (not a one-off loop) so the
  // zh-variant toggle can rebuild the cards in the new variant.
  var cardsEl = $("dietCards");
  // v6.8: diet tiles are photo-first — the tile photo IS the thing to
  // watch (peanut card shows kung pao, gluten shows dumplings). Tree
  // nut has no dish photo (0 dishes carry treenut data), so the tile
  // shows the nuts themselves (Unsplash, Charles Chen). The full
  // Chinese card still lives behind Enlarge, unchanged.
  // v6.8b: HD originals (480px) in the tiles, not the -240 thumbs.
  var DIET_IMG = { vegetarian: "assets/dish-qingchaoshishu-240.webp", vegan: "assets/dish-luohanzhai-240.webp", halal: "assets/dish-halalbeefnoodles-240.webp", peanut: "assets/dish-kungpao-240.webp", shellfish: "assets/dish-blanchedshrimp-240.webp", egg: "assets/dish-tomatoegg-240.webp", dairy: "assets/dish-shuangpinai-240.webp", gluten: "assets/dish-jiaozi-240.webp", treenut: "assets/human/nuts-bowl-sq.jpg", sesame: "assets/dish-sesamechicken-240.webp", soy: "assets/dish-mapodoufu-240.webp", nospicy: "assets/dish-baiqiechicken-240.webp" };
  // v6.10: diet cards are one inset grouped list (Apple grouped list
  // rows) — 52px thumb + title + "N of N dishes" + chevron. The whole
  // row opens the Enlarge overlay; Share stays a small button on the
  // row. Counts are computed live from singleVerdict (treenut is 0 of
  // 132 — no dish carries treenut data — so its row says so and shows
  // an Unknown tag instead of a count).
  function renderDietCards() {
    if (!cardsEl) return;
    cardsEl.className = "group";
    cardsEl.innerHTML = "";
    D.cards.forEach(function (c) {
      var n = 0;
      (D.dishes || []).forEach(function (d) {
        if (singleVerdict(c.id, d, "en").k === "ok") n++;
      });
      var row = document.createElement("div");
      row.className = "row";
      row.setAttribute("role", "button");
      row.setAttribute("tabindex", "0");
      var dImg = DIET_IMG[c.id];
      var photo = dImg
        ? '<img class="thumb" src="' + dImg + '" alt="' + esc(c.en) + '" width="52" height="52" loading="lazy">'
        : '<img class="thumb" src="assets/china-bite-mascot-dumpling-288.webp" alt="Bun" width="52" height="52" loading="lazy">';
      var sub = esc(n + " of " + D.dishes.length + " dishes");
      row.innerHTML = photo +
        '<div class="row-body"><div class="row-title"><b>' + esc(c.en) + '</b></div><div class="row-sub">' + sub + "</div></div>" +
        '<button type="button" class="row-share">Share</button><span class="chev">›</span>';
      row.onclick = function () {
        overlayCtx = { kind: "diet", card: c };
        renderCardOverlay();
        $("cardOverlay").classList.remove("hidden");
      };
      row.onkeydown = function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); row.onclick(); }
      };
      row.querySelector(".row-share").onclick = function (e) {
        e.stopPropagation();
        shareText(c.en + " card — Jade Bite", c.lines.map(zhOut).join("\n") + "\nMade with Jade Bite: " + location.origin + location.pathname + "?ref=" + state.myRef);
      };
      cardsEl.appendChild(row);
    });
  }
  renderDietCards();
  // Waiter card entry on the diet page (Phase 1, v6.7): one composite
  // Chinese card from the selected diet profile(s) — same overlay as
  // "Enlarge". No dish here, so it's diet lines only.
  var myCardBtn = document.createElement("button");
  myCardBtn.type = "button";
  myCardBtn.className = "big";
  myCardBtn.textContent = t(getInputLang(), "btn.waiterCard");
  myCardBtn.onclick = function () {
    if (!profile.length) { showToast(t(getInputLang(), "toast.pickDiet")); return; }
    showWaiterCardOverlay(null);
  };
  cardsEl.parentNode.insertBefore(myCardBtn, cardsEl);
  $("closeCardBtn").onclick = function () { $("cardOverlay").classList.add("hidden"); };
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if ($("cardOverlay") && !$("cardOverlay").classList.contains("hidden")) $("cardOverlay").classList.add("hidden");
      if ($("slipOverlay") && !$("slipOverlay").classList.contains("hidden")) $("slipOverlay").classList.add("hidden");
    }
  });

  // ---- Drinks & beer (v5.9) ----
  // Same folding-card shape as Diet Cards; the culture note lives in the
  // HTML (drinksSection), the list renders here. One card per drink:
  // name, one-line note, temp chips, the big-Chinese order
  // sentence for the picked temp, Add to order (same order list as
  // dishes — no second ordering system).
  var drinkCat = "all";
  var drinkTemp = {}; // drink id -> picked temp key (default = drink.defaultTemp)
  // Temp chips are user-facing UI, so they read English only — the
  // Chinese temp word lives in the big order sentence below, which is
  // what the waiter sees.
  function tempLabel(dr, t) {
    if (t === "iced") return "Iced";
    if (t === "room") return "Room temp";
    if (t === "hot") return "Hot";
    return "Warm";
  }
  function drinkOrderSentence(dr, temp) {
    var w = temp === "iced" ? (dr.icedWord || "冰") : temp === "room" ? "常温" : temp === "hot" ? "热" : "温";
    return "请给我一" + dr.unit + w + dr.zh + "，谢谢。";
  }
  // v6.8: drink rows get a 56px thumb — the real photo where one
  // exists (suanmeitang), otherwise an accent-soft tile with the
  // drink type. Never a wrong drink's photo, never a fake one.
  // v6.9: category photos (Unsplash) for beer + tea — a glass of beer
  // stands for the beer category, the tea set for the tea category;
  // never a specific brand's photo on another brand's row.
  var DRINK_IMG = { suanmeitang: "assets/dish-suanmeitang-240.webp" };
  var DRINK_CAT_IMG = { beer: "assets/human/beer-toast-sq.jpg", tea: "assets/human/tea-set-sq.jpg" };
  var DRINK_CAT_LABEL = { boba: "Boba", coffee: "Coffee", beer: "Beer", soft: "Soft", tea: "Tea", juice: "Juice", spirit: "Spirit" };
  var DRINK_PAIR_HINT = {
    boba: "Dim sum, street snacks, spicy Sichuan dishes",
    coffee: "Morning buns, desserts, afternoon break",
    beer: "BBQ skewers, Chongqing hot pot, stir-fry",
    soft: "Any meal, kids & spice relief",
    tea: "Soup dumplings, Cantonese roast, family meals",
    juice: "Hot pot, spicy noodles, breakfast",
    spirit: "Banquets & sharing plates"
  };
  function drinkCardHTML(dr, pfx) {
    var temp = drinkTemp[dr.id] || dr.defaultTemp;
    var drImg = DRINK_IMG[dr.id] || DRINK_CAT_IMG[dr.cat];
    var thumb = drImg
      ? '<span class="drink-thumb"><img src="' + drImg + '" alt="" width="56" height="56" loading="lazy"></span>'
      : '<span class="drink-thumb-tile">' + esc(DRINK_CAT_LABEL[dr.cat] || dr.cat) + "</span>";
    return '<div class="subcard drink-card" id="' + pfx + 'Card-' + dr.id + '">' +
      '<div class="drink-top">' + thumb + "<h3>" + esc(dr.en) + " · " + esc(dr.zh) + "</h3></div>" +
      '<p class="small">' + esc(dr.py) + (dr.note ? " · " + esc(dr.note) : "") + "</p>" +
      '<div class="drink-temp" role="group" aria-label="Temperature">' +
      dr.temps.map(function (t) {
        return '<button type="button" class="chip" data-drink="' + dr.id + '" data-temp="' + t + '" aria-pressed="' + (t === temp) + '">' + esc(tempLabel(dr, t)) + "</button>";
      }).join("") + "</div>" +
      '<p><b>Show them this:</b></p><p class="bigzh" id="' + pfx + 'Order-' + dr.id + '">' + esc(zhOut(drinkOrderSentence(dr, temp))) + "</p>" +
      '<p><button type="button" data-drink-add="' + dr.id + '">Add to order</button></p>' +
      "</div>";
  }
  // Wire one rendered card (temp chips + Add button). `root` is the
  // container holding the card; `pfx` is the id prefix used above.
  function bindDrinkCard(root, dr, pfx) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-drink="' + dr.id + '"][data-temp]'), function (b) {
      b.onclick = function () {
        drinkTemp[dr.id] = b.getAttribute("data-temp");
        var line = $(pfx + "Order-" + dr.id);
        if (line) line.textContent = zhOut(drinkOrderSentence(dr, drinkTemp[dr.id]));
        Array.prototype.forEach.call(root.querySelectorAll('[data-drink="' + dr.id + '"][data-temp]'), function (x) {
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
      };
    });
    var add = root.querySelector('[data-drink-add="' + dr.id + '"]');
    if (add) add.onclick = function () { addDrinkToOrder(dr); };
  }
  var DRINK_CATS = [["all", "All"], ["boba", "Milk Tea & Boba"], ["coffee", "Coffee"], ["beer", "Beer"], ["soft", "Soft drinks"], ["tea", "Tea"], ["juice", "Juice & traditional"], ["spirit", "Spirits"]];
  function renderDrinkBrands() {
    var box = $("drinkBrands");
    if (!box) return;
    var list = (DR.brands || []).filter(function (b) {
      return drinkCat === "all" || b.group === drinkCat;
    });
    if (!list.length) list = DR.brands || [];
    box.innerHTML = list.map(function (b) {
      var logoHtml = b.logo
        ? '<span class="brand-logo-box"><img class="brand-logo-img" src="' + esc(b.logo) + '" alt="' + esc(b.name) + ' logo" width="44" height="44" loading="lazy"></span>'
        : '<svg class="brand-logo" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">' +
          '<rect width="44" height="44" rx="12" fill="' + esc(b.bg) + '"/>' +
          '<text x="22" y="27" text-anchor="middle" fill="' + esc(b.fg) + '" font-family="Manrope,sans-serif" font-size="16" font-weight="700" letter-spacing="0.5">' + esc(b.mono) + '</text>' +
          '</svg>';
      return '<div class="brand-card">' +
        logoHtml +
        '<div class="brand-body">' +
        '<div class="brand-head"><b>' + esc(b.name) + '</b> <span class="muted">' + esc(b.zh) + '</span> <span class="tag soft">' + esc(b.tag) + '</span></div>' +
        '<div class="small"><b>Try:</b> ' + esc(b.order) + '</div>' +
        '<div class="small muted">' + esc(b.note) + '</div>' +
        '</div></div>';
    }).join("");
  }
  function renderDrinks() {
    var list = $("drinkList");
    if (!list) return;
    renderDrinkBrands();
    var cc = $("drinkCatChips");
    if (cc) {
      cc.innerHTML = DRINK_CATS.map(function (c) {
        return '<button type="button" class="chip" data-drink-cat="' + c[0] + '" aria-pressed="' + (c[0] === drinkCat) + '">' + esc(c[1]) + "</button>";
      }).join("");
      Array.prototype.forEach.call(cc.querySelectorAll("[data-drink-cat]"), function (b) {
        b.onclick = function () { drinkCat = b.getAttribute("data-drink-cat"); renderDrinks(); };
      });
    }
    if (drinkCat === "all") {
      var groupsHtml = "";
      var allShown = [];
      DRINK_CATS.slice(1).forEach(function (c) {
        var catId = c[0], catLabel = c[1];
        var items = DR.drinks.filter(function (dr) { return dr.cat === catId; });
        if (!items.length) return;
        allShown = allShown.concat(items);
        var openAttr = (catId === "boba" || catId === "coffee") ? " open" : "";
        groupsHtml += '<details class="subcard drink-group" data-drink-group="' + catId + '"' + openAttr + '>' +
          '<summary>' + esc(catLabel) + ' (' + items.length + ')</summary>' +
          items.map(function (dr) { return drinkCardHTML(dr, "dl"); }).join("") +
          '</details>';
      });
      list.innerHTML = groupsHtml;
      allShown.forEach(function (dr) { bindDrinkCard(list, dr, "dl"); });
    } else {
      var shown = DR.drinks.filter(function (dr) { return dr.cat === drinkCat; });
      list.innerHTML = shown.map(function (dr) { return drinkCardHTML(dr, "dl"); }).join("");
      shown.forEach(function (dr) { bindDrinkCard(list, dr, "dl"); });
    }
  }
  renderDrinks();
  // Open the drinks section on one drink (decoder hit, home search, dish pairing).
  function showDrink(dr) {
    drinkCat = dr.cat || "all";
    renderDrinks();
    gotoSection("drinksSection");
    var card = $("dlCard-" + dr.id);
    if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  // ---- Drink lookup for the decoder (v5.9) ----
  // Aliases live ONLY in drinks.js (window.CHINABITE_DRINKS.aliases),
  // matched after normStr() like the dish aliases. Dishes are checked
  // FIRST in decode() — this runs only when no dish matches, or the
  // dish hit is fuzzy — so 豆浆 still decodes to the dish, never here.
  var DRINK_ALIAS_MAP = {};
  (function buildDrinkIndex() {
    var raw = DR.aliases || {};
    Object.keys(raw).forEach(function (k) {
      var nk = normStr(k);
      if (nk) DRINK_ALIAS_MAP[nk] = raw[k];
    });
  })();
  function findDrink(q) {
    var n = normStr(q);
    if (!n) return null;
    if (DRINK_ALIAS_MAP[n]) return drinkById(DRINK_ALIAS_MAP[n]);
    var found = null;
    DR.drinks.forEach(function (dr) {
      if (normStr(dr.zh) === n || normStr(dr.en) === n || normStr(stripParen(dr.py || "")) === n) found = dr;
    });
    if (found) return found;
    // Contains, but only for queries of 2+ chars — a 1-char query like
    // 水 must not grab the first drink with 水 in its name.
    if (n.length >= 2) {
      DR.drinks.forEach(function (dr) {
        if (!found && (normStr(dr.zh).indexOf(n) >= 0 || normStr(dr.en).indexOf(n) >= 0)) found = dr;
      });
    }
    return found;
  }
  // Decoder hit for a drink: no verdict, no free-count spent — drinks
  // are guidance, not a dish check. Same card as the drinks section,
  // plus a way into the full list.
  function renderDrinkResult(dr) {
    lastDrink = dr;
    var res = $("result");
    res.className = "subcard";
    res.innerHTML =
      '<div class="verdict ok">Drink — ' + esc(dr.en) + " (" + esc(dr.zh) + ")</div>" +
      "<p>Pick iced below — the order line says so in Chinese.</p>" +
      drinkCardHTML(dr, "res");
    bindDrinkCard(res, dr, "res");
  }

  // ---- Cities (15 cities; sample only, address not verified) ----
  // renderCities() is a function (not a one-off loop) so the location
  // chain can re-order the cards: the location city first, the rest
  // in priority order (§12). Sort, not filter — all 10 stay on the page.
  var cityEl = $("cityList");
  function renderCities() {
    if (!cityEl || !D.cities) return;
    cityEl.innerHTML = "";
    var dishById = {};
    (D.dishes || []).forEach(function (d) { dishById[d.id] = d; });
    currentLocation.cityOrder.forEach(function (id) {
      var c = cityById(id);
      if (!c) return;
      var div = document.createElement("div");
      div.className = "subcard";
      var cityImg = CITY_IMG[c.id];
      var html = "<h3>" + esc(c.en) + "</h3>" +
        (cityImg ? "<img class=\"city-img\" src=\"" + cityImg + "\" alt=\"" + cityAlt(c) + "\" width=\"491\" height=\"327\" loading=\"lazy\">" : "") +
        "<p>" + esc(c.scene) + "</p>" +
        "<p><b>3 must-eat dishes</b></p>" +
        (c.mustEat || []).map(function (m) {
          var d = dishById[m.id];
          if (!d) return "";
          return "<p><button type=\"button\" onclick=\"checkDish('" + esc(d.zh) + "')\">" + esc(d.en) + " (" + esc(d.zh) + ")</button><br><span class=\"small\">" + esc(m.note) + "</span></p>";
        }).join("") +
        "<p><b>Watch out:</b> " + esc(c.tip) + "</p>" +
        "<p><b>Getting there:</b> " + esc(c.transport) + "</p>" +
        c.places.map(function (p) { return "<p>• " + esc(p.name) + " — " + esc(p.type) + " · " + esc(p.area) + " · " + esc(p.note) + "<br><span class=\"small\">Dianping: search the shop name to see its score. No score copied here.</span></p>"; }).join("");
      div.innerHTML = html;
      cityEl.appendChild(div);
    });
  }
  renderCities();

  // ---- Share helpers ----
  function setMeta(name, content) {
    var el = document.querySelector('meta[name="' + name + '"]') ||
             document.querySelector('meta[property="' + name + '"]');
    if (el) el.setAttribute("content", content);
  }
  // Per-dish SEO: title + meta follow the verdict (share / search preview).
  function updateDishMeta(dish, v) {
    var t = dish.en + " — " + v.t + " | Jade Bite";
    document.title = t;
    var d = dish.en + " (" + dish.zh + "): " + v.t + ". " + v.why;
    setMeta("description", d);
    setMeta("og:title", t);
    setMeta("og:description", d);
    setMeta("twitter:title", t);
    setMeta("twitter:description", d);
  }
  function shareText(title, text) {
    if (navigator.share) { navigator.share({ title: title, text: text }).then(function () { showToast("Shared."); }).catch(function () {}); }
    else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { showToast("Copied. Paste into WeChat."); });
    } else { showToast("Sharing isn't available here — copy from the slip below."); }
  }
  window.shareText = shareText;

  // ---- Deep links: #/dish/<id> and #/diet/<id> ----
  // Shared dish link opens the verdict directly, no charge (read-only view).
  (function deepLink() {
    var m = (location.hash || "").match(/^#\/dish\/([a-z0-9-]+)/);
    if (m) {
      var dish = D.dishes.find(function (d) { return d.id === m[1]; });
      if (dish) {
        $("dishInput").value = dish.zh;
        renderResult(dish);
        var sec = $("decoder");
        if (sec) sec.scrollIntoView();
        return;
      }
    }
    var dm = (location.hash || "").match(/^#\/diet\/([a-z0-9-]+)/);
    if (dm) {
      var card = D.cards.find(function (c) { return c.id === dm[1]; });
      if (card) {
        var sec2 = $("dietSection");
        if (sec2) { sec2.open = true; sec2.scrollIntoView(); }
        overlayCtx = { kind: "diet", card: card };
        renderCardOverlay();
        $("cardOverlay").classList.remove("hidden");
      }
    }

})();

  // ---- Hotel address card (delivery) — saved on this device only ----
  (function hotelCard() {
    var nameEl = $("hotelName"), roomEl = $("hotelRoom"), btn = $("copyHotelBtn");
    if (!nameEl || !roomEl || !btn) return;
    try {
      // 迁移：先读新 key，没有则读一次旧名 key，读到就用新 key 存回去
      var h = JSON.parse(localStorage.getItem("chinabite_hotel_v1") || localStorage.getItem("eatchina_hotel_v1") || "{}");
      if (h.name) nameEl.value = h.name;
      if (h.room) roomEl.value = h.room;
    } catch (e) {}
    function saveHotel() {
      try { localStorage.setItem("chinabite_hotel_v1", JSON.stringify({ name: nameEl.value, room: roomEl.value })); localStorage.removeItem("eatchina_hotel_v1"); } catch (e) {}
    }
    nameEl.addEventListener("input", saveHotel);
    roomEl.addEventListener("input", saveHotel);
    btn.onclick = function () {
      var text = "酒店：" + (nameEl.value || "____") + " 房号：" + (roomEl.value || "____") +
        "\n您好，我是外国人，请放在前台，不要打电话，发信息即可。谢谢！";
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { showToast("Hotel card copied."); });
      else showToast("Copy isn't available here — long-press the card text instead.");
    };
  })();

  // ---- Referral ----
  $("myRef").textContent = state.myRef;
  $("refLink").textContent = location.origin + location.pathname + "?ref=" + state.myRef;
  $("refNote").textContent = referred
    ? "Friend's link: 6 free today."
    : "Share yours. Friend gets 6 free.";
  $("copyRefBtn").onclick = function () {
    var link = location.origin + location.pathname + "?ref=" + state.myRef;
    if (navigator.clipboard) navigator.clipboard.writeText(link).then(function () { alert("Link copied."); });
  };
  // v6.1: share goes DIRECT to the social app — one tap on the tag opens
  // that platform's share sheet with the invite link ready. Only platforms
  // with a real web share URL are here: X, Facebook, WhatsApp. Instagram
  // and TikTok have no web share-intent URL, so they are NOT listed
  // (do not invent a deep link for them).
  (function wireShareLinks() {
    var link = location.origin + location.pathname + "?ref=" + state.myRef;
    var text = "Jade Bite — I can read any Chinese menu in 3 seconds. Try it free: " + link + " #JadeBite";
    function set(id, href) { var a = $(id); if (a) a.href = href; }
    set("shareXBtn", "https://twitter.com/intent/tweet?text=" + encodeURIComponent(text));
    set("shareFbBtn", "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(link));
    set("shareWaBtn", "https://wa.me/?text=" + encodeURIComponent(text));
  })();
  // PLACEHOLDER — no server, invites not verified.
  $("inviteCount").textContent = "0 (placeholder)";


  // ---- Voice input (v3.4, DEV_MODE: on; v6.7: 6 languages) ----
  // Web Speech API. Tap the language button to cycle:
  // en-US -> zh-CN -> ko-KR -> ja-JP -> de-DE -> fr-FR. Manual choice
  // on purpose — the API has no reliable auto-detect, and a short dish
  // name is exactly where auto-detect guesses wrong. The chat voice
  // button (chat.js) shares this same voiceLang.
  // iOS Safari has no SpeechRecognition: we say so honestly instead of
  // failing silently. Native voice is an App-stage feature.
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var VOICE_LANGS = (I18N && I18N.voiceLangs) || ["en-US", "zh-CN"];
  var VOICE_LABELS = (I18N && I18N.voiceLabels) || { "en-US": "English", "zh-CN": "中文" };
  var VOICE_TO_LANG = (I18N && I18N.voiceToLang) || { "en-US": "en", "zh-CN": "zh" };
  var voiceLang = "en-US";
  function langFromVoice(code) { return VOICE_TO_LANG[code] || "en"; }
  function speakInto(inputEl, statusEl, after) {
    if (!SR) {
      if (statusEl) statusEl.textContent = "Voice typing doesn't work in this browser yet — iOS Safari doesn't offer it. Type the name instead, or wait for the App, where voice is built in.";
      return;
    }
    var rec = new SR();
    rec.lang = voiceLang; rec.interimResults = false; rec.maxAlternatives = 3;
    if (statusEl) statusEl.textContent = "Listening… say the dish name.";
    rec.onresult = function (e) {
      var said = e.results[0][0].transcript || "";
      if (inputEl) inputEl.value = said;
      if (statusEl) statusEl.textContent = 'Heard: "' + said + '"';
      if (after) after(said);
    };
    rec.onerror = function (e) {
      if (statusEl) statusEl.textContent = "Hmm, I didn't catch that (" + (e.error || "error") + "). Say it once more — or just type it.";
    };
    try { rec.start(); } catch (err) {
      if (statusEl) statusEl.textContent = "Voice couldn't start here. Type the name instead — it takes 3 seconds.";
    }
  }
  var voiceBtn = $("voiceBtn"), voiceLangBtn = $("voiceLangBtn");
  function updateVoiceBtn() {
    if (voiceLangBtn) voiceLangBtn.textContent = "Voice: " + (VOICE_LABELS[voiceLang] || voiceLang);
  }
  if (voiceLangBtn) {
    voiceLangBtn.onclick = function () {
      var i = VOICE_LANGS.indexOf(voiceLang);
      voiceLang = VOICE_LANGS[(i + 1) % VOICE_LANGS.length];
      updateVoiceBtn();
    };
    updateVoiceBtn();
  }
  if (voiceBtn) {
    voiceBtn.onclick = function () {
      markWay(voiceBtn);
      // Pass the spoken language through: a Latin-script transcript
      // (e.g. German "Mapo Tofu") would otherwise detect as English.
      speakInto($("dishInput"), $("voiceStatus"), function () { decode(langFromVoice(voiceLang)); });
    };
  }
  // Hotel card voice: hotel name in Chinese, room number in Chinese.
  function hotelVoice(targetId) {
    var saved = voiceLang; voiceLang = "zh-CN";
    speakInto($(targetId), $("hotelVoiceStatus"), null);
    voiceLang = saved;
  }
  var hnBtn = $("hotelNameVoiceBtn");
  if (hnBtn) hnBtn.onclick = function () { hotelVoice("hotelName"); };
  var hrBtn = $("hotelRoomVoiceBtn");
  if (hrBtn) hrBtn.onclick = function () { hotelVoice("hotelRoom"); };

  // ---- Camera: photo + OCR (v3.4, DEV_MODE: on) ----
  // Photo stays on this device, never uploaded. OCR runs in the browser
  // via Tesseract.js (CDN, lazy-loaded on first photo). If the library
  // can't load here (offline / CDN blocked), we say so honestly and fall
  // back to the 132-dish quick pick — we never pretend OCR worked.
  // Low confidence (< 60) or no dish matched: "didn't recognise, tap one
  // below" — never guess. Native OCR is still the App-stage feature.
  var OCR_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
  var ocrLoading = null;
  function loadOCR() {
    if (window.Tesseract) return Promise.resolve(true);
    if (ocrLoading) return ocrLoading;
    ocrLoading = new Promise(function (resolve) {
      var s = document.createElement("script");
      s.src = OCR_URL; s.async = true;
      var done = false;
      function finish(v) { if (!done) { done = true; resolve(v); } }
      s.onload = function () { finish(!!window.Tesseract); };
      s.onerror = function () { finish(false); };
      setTimeout(function () { finish(!!window.Tesseract); }, 15000);
      document.head.appendChild(s);
    });
    return ocrLoading;
  }
  function matchOcrText(text) {
    if (!text) return null;
    var lines = text.split(/[\n\r,，。、；;]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var best = null;
    lines.forEach(function (line) {
      var d = findDish(line);
      if (d && !best) best = d;
      if (!d) {
        var words = line.split(/\s+/);
        words.forEach(function (w) {
          if (w.length >= 2 && !best) { var dd = findDish(w); if (dd) best = dd; }
        });
      }
    });
    return best;
  }
  function downscaleForOcr(dataUrl, maxDim) {
    maxDim = maxDim || 1400;
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (!w || !h || (w <= maxDim && h <= maxDim)) { resolve(dataUrl); return; }
        var scale = maxDim / Math.max(w, h);
        var cw = Math.round(w * scale), ch = Math.round(h * scale);
        var c = document.createElement("canvas");
        c.width = cw; c.height = ch;
        var ctx = c.getContext("2d");
        if (!ctx) { resolve(dataUrl); return; }
        ctx.drawImage(img, 0, 0, cw, ch);
        try { resolve(c.toDataURL("image/jpeg", 0.88)); } catch (e) { resolve(dataUrl); }
      };
      img.onerror = function () { resolve(dataUrl); };
      img.src = dataUrl;
    });
  }
  var cameraBtn = $("cameraBtn"), photoInput = $("photoInput");
  if (cameraBtn && photoInput) {
    cameraBtn.onclick = function () { markWay(cameraBtn); photoInput.click(); };
    photoInput.addEventListener("change", function () {
      var f = photoInput.files && photoInput.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var prev = $("photoPreview"), st = $("photoStatus");
        if (prev) {
          prev.classList.remove("hidden");
          prev.innerHTML = '<img src="' + reader.result + '" alt="Menu photo" style="width:100%;border-radius:20px;display:block">';
        }
        if (!st) return;
        st.classList.remove("hidden");
        st.textContent = "Photo saved on this device — not uploaded. Reading the menu…";
        Promise.all([loadOCR(), downscaleForOcr(reader.result, 1400)]).then(function (pair) {
          var ok = pair[0], ocrSrc = pair[1];
          if (!ok || !window.Tesseract) {
            st.textContent = "Photo's saved on your phone — I didn't upload it. I couldn't load the menu reader here (it needs network). Tap Dishes below and pick one — I'll tell you in 3 seconds. Or type the name.";
            return;
          }
          return window.Tesseract.recognize(ocrSrc, "eng+chi_sim", {
            logger: function (m) {
              if (m && m.status === "recognizing text" && typeof m.progress === "number") {
                st.textContent = "Reading the menu… " + Math.round(m.progress * 100) + "%";
              }
            }
          }).then(function (res) {
            var conf = res && res.data ? res.data.confidence : 0;
            var dish = matchOcrText(res && res.data ? res.data.text : "");
            if (dish && conf >= 60) {
              st.textContent = 'I think this is "' + dish.en + '" — checking it for you now.';
              $("dishInput").value = dish.zh;
              decode();
            } else {
              st.textContent = "Hmm, I couldn't quite read that photo (confidence " + Math.round(conf) + "). Tap Dishes below and pick one — I'll tell you in 3 seconds. No guessing.";
            }
          }).catch(function () {
            st.textContent = "That photo didn't read well. Tap Dishes below and pick one — I'll tell you in 3 seconds.";
          });
        });
      };
      reader.readAsDataURL(f);
    });
  }

  // ---- Counts ----
  function updateCounts() {
    // PAYWALL：DEV_MODE 下显示无限，不显示剩余次数/广告进度。
    if (DEV_MODE) {
      $("countText").textContent = "Dev mode · unlimited checks ∞ · everything unlocked";
      $("countBar").style.width = "100%";
      return;
    }
    if (subState && subState.tier === "pro") {
      $("countText").textContent = "Pro Active · unlimited checks ∞ · no ads";
      $("countBar").style.width = "100%";
      return;
    }
    if (IS_LAUNCH_PROMO) {
      $("countText").textContent = "Launch Free Pass · unlimited checks ∞ · free for 60 days (until Jan 30, 2027)";
      $("countBar").style.width = "100%";
      return;
    }
    if (isPro()) {
      $("countText").textContent = "Pro Active · unlimited checks ∞ · no ads";
      $("countBar").style.width = "100%";
      return;
    }
    $("countText").textContent = "Left today: " + remaining() + " of " + (baseFree + state.bonus) +
      " · Ads: " + state.adsToday + "/" + PAYWALL.maxAdsPerDay;
    var pct = Math.min(100, Math.round(remaining() / Math.max(1, baseFree + state.bonus) * 100));
    $("countBar").style.width = pct + "%";
  }
  updateCounts();

  // ---- Google AdSense Display + H5 Rewarded Ad (Free users only) ----
  // PAYWALL：DEV_MODE 或 Pro 用户绝不加载广告脚本、不展示广告位。
  var adsInitialized = false;
  var adsReady = false;
  var sponsorIdx = Math.floor(Math.random() * SPONSOR_ADS.length);
  function nextSponsorAd() {
    var item = SPONSOR_ADS[sponsorIdx % SPONSOR_ADS.length];
    sponsorIdx = (sponsorIdx + 1) % SPONSOR_ADS.length;
    return item;
  }
  function renderSponsorStrip() {
    var strip = $("sponsorSlotCard");
    if (!strip) return;
    if (isPro() || !SPONSOR_ADS.length) {
      strip.classList.add("hidden");
      strip.innerHTML = "";
      return;
    }
    var item = SPONSOR_ADS[sponsorIdx % SPONSOR_ADS.length];
    strip.classList.remove("hidden");
    strip.innerHTML =
      '<div class="sponsor-kicker">Sponsored · ' + esc(item.partner) + '</div>' +
      '<h4>' + esc(item.headline) + '</h4>' +
      '<p>' + esc(item.desc) + '</p>' +
      (item.url ? '<a class="btn-link" href="' + esc(item.url) + '" target="_blank" rel="noopener sponsored">' + esc(item.cta) + '</a>' : '');
  }
  function grantAdBonus() {
    state.bonus += PAYWALL.adBonusPerWatch;
    state.adsToday++;
    save();
    updateCounts();
    alert("+" + PAYWALL.adBonusPerWatch + " decodes. Bonus today: +" + state.bonus + ".");
  }
  function initAdSense() {
    if (adsInitialized || isPro() || !ADS_CONFIG.adsenseClient) return;
    adsInitialized = true;
    window.adsbygoogle = window.adsbygoogle || [];
    if (ADS_CONFIG.rewardedEnabled) {
      window.adBreak = window.adBreak || function (o) { window.adsbygoogle.push(o); };
      window.adConfig = window.adConfig || function (o) { window.adsbygoogle.push(o); };
    }
    var s = document.createElement("script");
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(ADS_CONFIG.adsenseClient);
    if (ADS_CONFIG.adTestMode) s.setAttribute("data-adbreak-test", "on");
    s.onload = function () {
      adsReady = true;
      if (ADS_CONFIG.rewardedEnabled && typeof window.adConfig === "function") {
        try { window.adConfig({ preloadAdBreaks: "on", sound: "off" }); } catch (e) {}
      }
    };
    document.head.appendChild(s);

    var slotWrap = $("adSlotContainer");
    if (slotWrap && ADS_CONFIG.displaySlot && !isPro()) {
      slotWrap.classList.remove("hidden");
      slotWrap.innerHTML = '<ins class="adsbygoogle" style="display:block" data-ad-client="' + esc(ADS_CONFIG.adsenseClient) +
        '" data-ad-slot="' + esc(ADS_CONFIG.displaySlot) + '" data-ad-format="auto" data-full-width-responsive="true"' +
        (ADS_CONFIG.adTestMode ? ' data-adtest="on"' : '') + '></ins>';
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    }
  }
  initAdSense();
  renderSponsorStrip();

  var adTimer = null;
  function runFallbackAdOverlay() {
    var item = nextSponsorAd();
    if ($("adPartnerName")) $("adPartnerName").textContent = item.partner;
    if ($("adHeadline")) $("adHeadline").textContent = item.headline;
    if ($("adDesc")) $("adDesc").textContent = item.desc;
    if ($("adCtaWrap") && $("adCtaLink")) {
      if (item.url) {
        $("adCtaLink").href = item.url;
        $("adCtaLink").textContent = item.cta;
        $("adCtaWrap").classList.remove("hidden");
      } else {
        $("adCtaWrap").classList.add("hidden");
      }
    }
    var n = 5;
    $("adOverlay").classList.remove("hidden");
    $("adCount").textContent = n;
    $("adSkip").classList.add("hidden");
    clearInterval(adTimer);
    adTimer = setInterval(function () {
      n--;
      if (n <= 0) {
        clearInterval(adTimer);
        $("adCount").textContent = "Done";
        $("adSkip").classList.remove("hidden");
        $("adSkip").textContent = "Back (+3 decodes)";
      } else { $("adCount").textContent = n; }
    }, 1000);
  }
  $("watchAdBtn").onclick = function () {
    if (DEV_MODE || isPro()) return;
    if (state.adsToday >= PAYWALL.maxAdsPerDay) { alert("Ad limit: 5/day. Back tomorrow."); return; }
    if (ADS_CONFIG.adsenseClient && ADS_CONFIG.rewardedEnabled && typeof window.adBreak === "function" && adsReady) {
      var settled = false;
      $("watchAdBtn").disabled = true;
      try {
        window.adBreak({
          type: "reward",
          name: "jadebite-extra-decodes",
          beforeAd: function () { /* pause any UI audio if needed */ },
          afterAd: function () { $("watchAdBtn").disabled = false; },
          beforeReward: function (showAdFn) { showAdFn(); },
          adDismissed: function () {
            settled = true;
            $("watchAdBtn").disabled = false;
            alert("Ad closed early — watch until the end to get +3 decodes.");
          },
          adViewed: function () {
            settled = true;
            $("watchAdBtn").disabled = false;
            grantAdBonus();
          },
          adBreakDone: function (info) {
            $("watchAdBtn").disabled = false;
            if (!settled && (!info || (info.breakStatus !== "viewed" && info.breakStatus !== "dismissed"))) {
              runFallbackAdOverlay();
            }
          }
        });
        return;
      } catch (e) {
        $("watchAdBtn").disabled = false;
      }
    }
    runFallbackAdOverlay();
  };
  $("adSkip").onclick = function () {
    clearInterval(adTimer);
    $("adOverlay").classList.add("hidden");
    grantAdBonus();
  };
  $("closeAdBtn").onclick = function () { clearInterval(adTimer); $("adOverlay").classList.add("hidden"); };

  // ---- Subscribe ----
  // 订阅接口在 Dashboard Worker 的 /api/subscribe（见 subscribe.js）。
  // API 域名用 api.jadebite.otto-lux.com（Worker 自定义域名路由）：
  // workers.dev 生产域名 2026-11-26 14:38 起全站报 404 error code 1042，
  // 脚本本身正常（版本预览 URL 200），是生产路由故障，改走自定义域名绕过。
  var API_BASE = "https://api.jadebite.otto-lux.com";
  var SUBSCRIBE_API = API_BASE + "/api/subscribe";
  var CHECKOUT_API = API_BASE + "/api/checkout";
  var PORTAL_API = API_BASE + "/api/portal";
  var STATUS_API = API_BASE + "/api/subscription/status";
  // v6.1: sign-up copy — "new dishes first" is gone (Oliver: no use).
  // Your email IS your account: no password. We email only when there's
  // something new worth sending.
  // v6.1: Account copy is English-only (Oliver: the user is a native
  // foreigner; Chinese appears only where shown to Chinese people — the
  // waiter-facing lines and dish names). The language dropdown below only
  // picks the confirmation EMAIL language; the card itself stays English.
  var SUBSCRIBE_COPY = {
    en: { title: "Register & Plans", line: "Pick your plan and leave your email — no charge until checkout opens.", btnMonthly: "Subscribe · Monthly ($3.99/mo)", btnAnnual: "Subscribe · Annual ($29.99/yr)", privacy: "Includes 132 dishes, 12 diet cards, 15 cities, unlimited checks & no ads. Auto-renews unless cancelled anytime.", done: "You're in.", doneLineMonthly: "Monthly ($3.99/mo) saved. We'll email you when checkout opens — no charge until then.", doneLineAnnual: "Annual ($29.99/yr) saved. We'll email you when checkout opens — no charge until then.", already: "Already subscribed.", bad: "That email doesn't look right.", pending: "Couldn't reach the server. Saved on this device.", checkoutCancel: "Checkout cancelled — no charge was made.", proActive: "Pro Active", proLine: "Unlimited checks, all 132 dishes, 12 diet cards & zero ads." }
  };
  var subForm = $("subscribeForm"), subEmail = $("subscribeEmail");
  var selectedPlan = (subState && subState.plan === "monthly") ? "monthly" : "annual";
  function subCopy() { return SUBSCRIBE_COPY.en; }
  function refreshPlanUI() {
    var c = subCopy();
    var picker = $("planPicker");
    if (picker) {
      Array.prototype.forEach.call(picker.querySelectorAll(".plan-box"), function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-plan") === selectedPlan ? "true" : "false");
      });
    }
    if ($("subscribeBtn")) $("subscribeBtn").textContent = selectedPlan === "monthly" ? c.btnMonthly : c.btnAnnual;
  }
  function applySubCopy() {
    var c = subCopy();
    $("subTitle").textContent = c.title;
    $("subLine").textContent = IS_LAUNCH_PROMO
      ? "Launch Offer: Free unlimited access for 60 days (Dec 1, 2026 – Jan 29, 2027). Official plans ($3.99/mo or $29.99/yr) take effect on Jan 30, 2027."
      : c.line;
    $("subPrivacy").textContent = c.privacy;
    refreshPlanUI();
  }
  function showSubMsg(text) {
    var m = $("subscribeMsg");
    if (!m) return;
    m.textContent = text; m.classList.remove("hidden");
  }
  function hideSubMsg() {
    var m = $("subscribeMsg");
    if (m) m.classList.add("hidden");
  }
  function showSubDone(c, already) {
    if (subForm) subForm.classList.add("hidden");
    $("subDoneTitle").textContent = already ? c.already : c.done;
    $("subDoneLine").textContent = selectedPlan === "monthly" ? c.doneLineMonthly : c.doneLineAnnual;
    if ($("manageSubWrap")) $("manageSubWrap").classList.add("hidden");
    $("subscribeDone").classList.remove("hidden");
  }
  function syncProUI() {
    var c = subCopy();
    var pro = !!(subState && subState.tier === "pro");
    if (pro) {
      if (subForm) subForm.classList.add("hidden");
      if ($("subscribeDone")) $("subscribeDone").classList.remove("hidden");
      if ($("subDoneTitle")) $("subDoneTitle").textContent = c.proActive + (subState.plan === "monthly" ? " · Monthly" : " · Annual");
      var extra = [];
      if (subState.email) extra.push(subState.email);
      if (subState.current_period_end) extra.push((subState.cancel_at_period_end ? "Ends " : "Renews ") + String(subState.current_period_end).slice(0, 10));
      if ($("subDoneLine")) $("subDoneLine").textContent = c.proLine + (extra.length ? " (" + extra.join(" · ") + ")" : "");
      if ($("manageSubWrap")) $("manageSubWrap").classList.remove("hidden");
    }
    if ($("adSection") && isPro()) $("adSection").classList.add("hidden");
    if ($("adOverlay") && isPro()) $("adOverlay").classList.add("hidden");
    renderSponsorStrip();
    updateCounts();
  }
  function fetchSubStatus(opts) {
    opts = opts || {};
    var qs = [];
    if (opts.sessionId) qs.push("session_id=" + encodeURIComponent(opts.sessionId));
    var em = opts.email || (subState && subState.email) || "";
    if (em) qs.push("email=" + encodeURIComponent(em));
    if (!qs.length) return Promise.resolve(null);
    return fetch(STATUS_API + "?" + qs.join("&"))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || typeof d.tier !== "string") return null;
        saveSubState({
          tier: d.tier,
          email: d.email || em,
          plan: d.plan || selectedPlan,
          status: d.status || (d.tier === "pro" ? "active" : "free"),
          current_period_end: d.current_period_end || null,
          cancel_at_period_end: !!d.cancel_at_period_end
        });
        syncProUI();
        return d;
      })
      .catch(function () { return null; });
  }
  if ($("manageSubBtn")) {
    $("manageSubBtn").addEventListener("click", function () {
      var em = (subState && subState.email) || (subEmail && subEmail.value.trim()) || "";
      if (!em) { showSubMsg("Enter your subscription email to manage billing."); return; }
      $("manageSubBtn").disabled = true;
      hideSubMsg();
      fetch(PORTAL_API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: em, origin: location.origin })
      }).then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); }).then(function (res) {
        $("manageSubBtn").disabled = false;
        if (res.status === 200 && res.data && res.data.url) {
          window.location.href = res.data.url;
        } else {
          showSubMsg((res.data && res.data.error) || "Could not open billing portal.");
        }
      }).catch(function () {
        $("manageSubBtn").disabled = false;
        showSubMsg("Could not reach the billing server.");
      });
    });
  }
  if (subForm && subEmail) {
    if (subState && subState.email && !subEmail.value) subEmail.value = subState.email;
    var planPicker = $("planPicker");
    if (planPicker) {
      Array.prototype.forEach.call(planPicker.querySelectorAll(".plan-box"), function (b) {
        b.onclick = function () {
          selectedPlan = b.getAttribute("data-plan") || "annual";
          refreshPlanUI();
        };
      });
    }
    applySubCopy();
    syncProUI();
    subForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var c = subCopy();
      var email = subEmail.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showSubMsg(c.bad); return; }
      hideSubMsg();
      $("subscribeBtn").disabled = true;
      fetch(CHECKOUT_API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email,
          plan: selectedPlan,
          origin: location.origin,
          ref: (window.JadeBiteRef && window.JadeBiteRef.get()) || ""
        })
      }).then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); }).then(function (res) {
        if (res.status === 200 && res.data && res.data.url) {
          saveSubState({
            tier: (subState && subState.tier) || "free",
            email: email,
            plan: selectedPlan,
            status: (subState && subState.status) || "checkout_pending"
          });
          window.location.href = res.data.url;
          return;
        }
        if (res.status === 503 && res.data && (res.data.code === "STRIPE_NOT_CONFIGURED" || res.data.error === "STRIPE_NOT_CONFIGURED")) {
          return fetch(SUBSCRIBE_API, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email: email, lang: "en", plan: selectedPlan, source: "chinabite-site" })
          }).then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); }).then(function (subRes) {
            $("subscribeBtn").disabled = false;
            if (subRes.status === 201) showSubDone(c, false);
            else if (subRes.status === 200 && subRes.data && subRes.data.already) showSubDone(c, true);
            else showSubMsg((subRes.data && subRes.data.error) || c.bad);
          });
        }
        $("subscribeBtn").disabled = false;
        showSubMsg((res.data && res.data.error) || c.bad);
      }).catch(function () {
        // Worker 未上线：不假装成功。存本机待同步队列，如实提示。
        $("subscribeBtn").disabled = false;
        try {
          var q = JSON.parse(localStorage.getItem("chinabite_subscribe_pending_v1") || "[]");
          var norm = email.toLowerCase();
          if (!q.some(function (x) { return x.email_norm === norm; })) {
            q.push({ email: email, email_norm: norm, lang: "en", at: new Date().toISOString() });
            localStorage.setItem("chinabite_subscribe_pending_v1", JSON.stringify(q));
          }
        } catch (err) {}
        showSubMsg(c.pending);
      });
    });
  }
  (function handleCheckoutReturn() {
    var ck = params.get("checkout");
    var sid = params.get("session_id");
    if (ck === "success") {
      fetchSubStatus({ sessionId: sid }).then(function () {
        if (window.JadeBite && window.JadeBite.showView) window.JadeBite.showView("account");
      });
      try {
        var cleanUrl = new URL(location.href);
        cleanUrl.searchParams.delete("checkout");
        cleanUrl.searchParams.delete("session_id");
        history.replaceState(null, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
      } catch (e) {}
    } else if (ck === "cancel" || ck === "cancelled") {
      showSubMsg(subCopy().checkoutCancel);
      setTimeout(function () { if (window.JadeBite && window.JadeBite.showView) window.JadeBite.showView("account"); }, 0);
      try {
        var cleanCancel = new URL(location.href);
        cleanCancel.searchParams.delete("checkout");
        history.replaceState(null, "", cleanCancel.pathname + cleanCancel.search + cleanCancel.hash);
      } catch (e) {}
    } else if (subState && subState.email) {
      fetchSubStatus({ email: subState.email });
    }
  })();

  // ---- App mode nav: views (v5.0 — homepage IS the Uber Eats browse;
  // chat is a feature behind the Bun button / Ask Bun, not the homepage) ----
  // v5.0: Home = search + chips + hero + Ask Bun + Signature + cities +
  // decode teaser. Search = the decoder (type / voice / camera / 132
  // quick-pick). Orders = QR order slip. Account = one clean page:
  // Register (email, blinking) + Share + Invite + FAQ. No Kit zone, no
  // separate paid zone (v6.1). Unlock lives only in Account — everywhere
  // else just links there. Views are show/hide only — all sections stay
  // in the DOM, so decode, deep links (#/dish/, #/diet/) and the order
  // slip keep working.
  var VIEW_SECTIONS = ["largeTitle", "homeView", "chatView", "chatComposer", "decoder", "dishPicker", "qrSection", "dietSection", "drinksSection", "adSection", "citiesSection", "meituanSection", "accountDietCard", "accountFavsCard", "shareSection", "referral", "faqSection", "subscribe"];
  var VIEWS = {
    home: ["largeTitle", "homeView"],
    chat: ["chatView", "chatComposer"],
    search: ["largeTitle", "decoder", "dietSection"],
    dishes: ["largeTitle", "dishPicker", "drinksSection"],
    orders: ["qrSection"],
    cities: ["citiesSection"],
    drinks: ["largeTitle", "drinksSection", "dishPicker"],
    account: ["accountDietCard", "accountFavsCard", "subscribe", "shareSection", "referral", "faqSection"],
    qr: ["qrSection"],
    meituan: ["meituanSection"],
    subscribe: ["subscribe"],
  };
  var SECTION_VIEW = { largeTitle: "home", homeView: "home", chatView: "chat", chatComposer: "chat", decoder: "search", dishPicker: "dishes", qrSection: "orders", dietSection: "search", drinksSection: "dishes", adSection: "search", citiesSection: "cities", meituanSection: "meituan", accountDietCard: "account", accountFavsCard: "account", shareSection: "account", referral: "account", faqSection: "account", subscribe: "subscribe" };
  var currentView = "chat";
  function showView(name) {
    // v6.6: any view switch closes the chat drawer first, instantly —
    // its nodes move back home before the section toggles below run,
    // so the toggles always see chatView/composer where they belong.
    closeBunDrawer(false);
    var ids = VIEWS[name] || VIEWS.home;
    currentView = name;
    VIEW_SECTIONS.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      // PAYWALL: DEV_MODE or Pro hides the ad section; never un-hide it here.
      if (id === "adSection" && isPro()) { el.classList.add("hidden"); return; }
      el.classList.toggle("hidden", ids.indexOf(id) < 0);
    });
    // Account view: Register open at the top — no extra tap. The sign-up
    // email input blinks, so the empty field reads as "fill me in".
    if (name === "account") {
      var sb = $("subscribe"); if (sb) sb.open = true;
    }
    // v6.0: Orders opens the QR Order card — the bottom-nav tap used to
    // switch views but leave the card collapsed, so it looked dead.
    if (name === "orders") {
      var q = $("qrSection"); if (q) q.open = true;
    }
    // 29 Nov 2026, Oliver: Decode is themed health + allergies — the
    // Health & Allergies cards live in the Decode view now (they used
    // to be their own "diet" view). Open the card on entry, otherwise
    // the view is one collapsed card under the decoder.
    if (name === "search") {
      var ds = $("dietSection"); if (ds) ds.open = true;
    }
    if (name === "drinks") {
      var dr = $("drinksSection"); if (dr) dr.open = true;
    }
    // 29 Nov 2026: Dishes is its own view (title + menu, no decoder) —
    // the tab used to show the Search view, so Dishes and Decode looked
    // identical. Keep the menu open on entry, same as Orders/Diet/Drinks.
    if (name === "dishes") {
      var dp = $("dishPicker"); if (dp) dp.open = true;
    }
    window.scrollTo(0, 0);
    document.querySelectorAll(".bottomnav a").forEach(function (x) {
      x.classList.toggle("active", x.getAttribute("data-view") === name);
    });
    // v6.6: the Ask Bun edge tab lives on every view, chat included —
    // tapping it in chat opens the drawer with the same chat inside.
    // In chat it sits higher (see .bun-tab.in-chat) so it clears the
    // composer. (The drawer hides it while open; closeBunDrawer
    // brings it back.) A dragged tab keeps its spot — clampBunTab
    // re-checks it against the new view's bounds.
    var tab = $("bunTab"); if (tab) tab.classList.toggle("in-chat", name === "chat");
    if (tab) clampBunTab();
  }
  // ---- v6.6: Ask Bun drawer (curtain) ----
  // The chat view + composer are real DOM nodes, not a copy: opening
  // the drawer moves them into #bunDrawer, closing moves them back to
  // the exact spots they came from. Nothing else about chat changes.
  var bunDrawer = $("bunDrawer"), bunDrawerBody = $("bunDrawerBody"),
      bunDrawerFoot = $("bunDrawerFoot"), bunScrim = $("bunDrawerScrim"),
      bunTab = $("bunTab");
  var chatViewHome = null, composerHome = null;
  (function rememberChatHome() {
    var v = $("chatView"), c = $("chatComposer");
    if (v) chatViewHome = { parent: v.parentNode, next: v.nextSibling };
    if (c) composerHome = { parent: c.parentNode, next: c.nextSibling };
  })();
  function syncChatHidden() {
    var inChat = (currentView === "chat");
    var v = $("chatView"); if (v) v.classList.toggle("hidden", !inChat);
    var c = $("chatComposer"); if (c) c.classList.toggle("hidden", !inChat);
  }
  function openBunDrawer() {
    if (!bunDrawer || !bunDrawerBody || !bunDrawerFoot) return;
    if (bunRestoreTimer) { clearTimeout(bunRestoreTimer); bunRestoreTimer = null; }
    var v = $("chatView"), c = $("chatComposer");
    if (v) { v.classList.remove("hidden"); bunDrawerBody.appendChild(v); }
    if (c) { c.classList.remove("hidden"); bunDrawerFoot.appendChild(c); }
    document.body.classList.add("bun-drawer-open");
    bunDrawer.classList.add("open");
    bunDrawer.setAttribute("aria-hidden", "false");
    if (bunScrim) bunScrim.classList.remove("hidden");
    if (bunTab) bunTab.classList.add("hidden");
    var log = $("chatLog"); if (log) log.scrollTop = log.scrollHeight;
  }
  var bunRestoreTimer = null;
  function closeBunDrawer(animate) {
    if (!bunDrawer) return;
    if (bunRestoreTimer) { clearTimeout(bunRestoreTimer); bunRestoreTimer = null; }
    var restore = function () {
      var v = $("chatView"), c = $("chatComposer");
      if (v && chatViewHome && chatViewHome.parent) {
        if (chatViewHome.next) chatViewHome.parent.insertBefore(v, chatViewHome.next);
        else chatViewHome.parent.appendChild(v);
      }
      if (c && composerHome && composerHome.parent) {
        if (composerHome.next) composerHome.parent.insertBefore(c, composerHome.next);
        else composerHome.parent.appendChild(c);
      }
      syncChatHidden();
    };
    document.body.classList.remove("bun-drawer-open");
    bunDrawer.classList.remove("open");
    bunDrawer.setAttribute("aria-hidden", "true");
    if (bunScrim) bunScrim.classList.add("hidden");
    if (bunTab) bunTab.classList.remove("hidden");
    if (animate === false) restore();
    else bunRestoreTimer = setTimeout(restore, 300);
  }
  // Tab: tap opens the drawer; the small ‹ collapses it to an edge
  // strip; tapping the strip restores it. The entry is never hidden
  // for good — collapsed is session-only, a reload brings it back.
  if (bunTab) {
    var bunTabOpen = $("bunTabOpen"), bunTabCollapse = $("bunTabCollapse");
    if (bunTabOpen) bunTabOpen.addEventListener("click", function () {
      if (bunTab.classList.contains("collapsed")) {
        bunTab.classList.remove("collapsed");
        bunTabOpen.setAttribute("aria-label", "Ask Bun — open chat");
      } else openBunDrawer();
    });
    if (bunTabCollapse) bunTabCollapse.addEventListener("click", function () {
      bunTab.classList.add("collapsed");
      if (bunTabOpen) bunTabOpen.setAttribute("aria-label", "Show Ask Bun button");
    });
  }
  // Tab drag: the edge tab slides up/down the right edge (touch + mouse).
  // A press that moves < 8px is a tap (opens the drawer / restores the
  // strip); a longer move is a drag and its click is swallowed, so a
  // drag never opens the drawer. Position is an inline top + bottom:auto,
  // session-only — a reload restores the default spot. Bounds are read
  // from the live layout: never above the top, never over the bottom
  // nav, and in chat never over the composer.
  function bunTabLimit() {
    var limit = window.innerHeight - 84; // keep clear of the bottom nav
    var nav = document.querySelector(".bottomnav");
    if (nav) limit = Math.min(limit, nav.getBoundingClientRect().top - 8);
    if (currentView === "chat") {
      var comp = $("chatComposer");
      if (comp && !comp.classList.contains("hidden")) {
        limit = Math.min(limit, comp.getBoundingClientRect().top - 8);
      }
    }
    return limit;
  }
  function clampBunTab() {
    if (!bunTab || !bunTab.style.top) return; // never dragged: CSS owns it
    if (bunTab.classList.contains("hidden")) return;
    var r = bunTab.getBoundingClientRect();
    if (!r.height) return;
    var minTop = 12;
    var maxTop = Math.max(minTop, bunTabLimit() - r.height);
    var top = Math.min(Math.max(r.top, minTop), maxTop);
    if (top !== r.top) bunTab.style.top = top + "px";
  }
  var bunTabDrag = null, bunTabSwallowClick = false;
  if (bunTab) {
    bunTab.addEventListener("pointerdown", function (e) {
      if (e.isPrimary === false) return;
      if (e.button !== undefined && e.button !== 0) return; // left / touch only
      if (bunTabDrag) return; // one finger at a time
      bunTabSwallowClick = false; // a new press starts a new gesture
      var r = bunTab.getBoundingClientRect();
      bunTabDrag = { startY: e.clientY, startTop: r.top, moved: false };
    });
    // Move/up live on window, not on the tab: once a drag starts, the
    // pointer can leave the tab, and (unlike setPointerCapture, which
    // would retarget every tap's click onto the tab and break the
    // buttons) window listeners leave taps alone. Touch keeps working
    // because touch pointers are implicitly captured to their target.
    window.addEventListener("pointermove", function (e) {
      if (!bunTabDrag) return;
      var dy = e.clientY - bunTabDrag.startY;
      if (!bunTabDrag.moved && Math.abs(dy) < 8) return;
      bunTabDrag.moved = true;
      bunTab.classList.add("dragging");
      var h = bunTab.getBoundingClientRect().height;
      var top = Math.min(Math.max(bunTabDrag.startTop + dy, 12), Math.max(12, bunTabLimit() - h));
      bunTab.style.top = top + "px";
      bunTab.style.bottom = "auto";
    });
    var bunTabEndDrag = function () {
      if (!bunTabDrag) return;
      if (bunTabDrag.moved) bunTabSwallowClick = true;
      bunTabDrag = null;
      bunTab.classList.remove("dragging");
    };
    window.addEventListener("pointerup", bunTabEndDrag);
    window.addEventListener("pointercancel", bunTabEndDrag);
    // Swallow the click that follows a drag (capture phase runs before
    // the buttons' own handlers, so a drag never opens the drawer).
    bunTab.addEventListener("click", function (e) {
      if (bunTabSwallowClick) {
        bunTabSwallowClick = false;
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }
  window.addEventListener("resize", clampBunTab);
  var bunDrawerClose = $("bunDrawerClose");
  if (bunDrawerClose) bunDrawerClose.addEventListener("click", function () { closeBunDrawer(true); });
  if (bunScrim) bunScrim.addEventListener("click", function () { closeBunDrawer(true); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && bunDrawer && bunDrawer.classList.contains("open")) closeBunDrawer(true);
  });
  // Tap a nav item: switch to the view holding that section, open the card
  // if it is collapsed, then scroll to it.
  function gotoSection(id) {
    var el = $(id);
    if (!el) return;
    showView(SECTION_VIEW[id] || "chat");
    if (el.tagName === "DETAILS") el.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  // v4.1: open the FAQ card and one answer inside it.
  function openFaq(id) {
    gotoSection("faqSection");
    if (!id) return;
    var f = $(id);
    if (f) { f.open = true; f.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }
  // Homepage order (28 Nov 2026, Oliver): decoder first — it's the hero on Home.
  // Tapping a dish anywhere (signature card, city must-eat, deep link,
  // search result) must switch to the Search view FIRST, otherwise the
  // verdict would render inside the hidden decoder and the user would
  // see nothing.
  window.checkDish = function (zh) {
    $("dishInput").value = zh;
    showView("search");
    decode();
    // The verdict renders in #result, below the diet chips / input —
    // scrolling the whole decoder to the top leaves it below the fold
    // (400x800), so a picker tap looked dead. Scroll the result itself
    // into view; the decoder is the fallback if #result is ever gone.
    var res = $("result");
    if (res) res.scrollIntoView({ behavior: "smooth", block: "start" });
    else { var sec = $("decoder"); if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" }); }
  };
  document.querySelectorAll("[data-goto]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      var t = a.getAttribute("data-goto");
      if (t === "delivery") { goDelivery(); return; }
      gotoSection(t);
    });
  });
  document.querySelectorAll("[data-view]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      showView(a.getAttribute("data-view"));
    });
  });
  // Bottom nav, Decode (28 Nov 2026, Oliver): Decode is the App's main
  // feature, so its centre button also scrolls to the decoder and focuses
  // the input — the user can type at once. Runs after the generic
  // [data-view] handler above, which already called showView("search").
  var navDecode = $("navDecode");
  if (navDecode) navDecode.addEventListener("click", function () {
    var d = $("decoder");
    if (d) d.scrollIntoView({ behavior: "smooth", block: "start" });
    var inp = $("dishInput");
    if (inp) inp.focus({ preventScroll: true });
  });
  // Bottom nav, Dishes: its own view — title + the full menu, no decoder.
  // (29 Nov 2026: it used to showView("search"), so Dishes and Decode
  // were the same screen; only the menu's open state differed.)
  var navDishes = $("navDishes");
  if (navDishes) navDishes.addEventListener("click", function (e) {
    e.preventDefault();
    openDishPicker();
    document.querySelectorAll(".bottomnav a").forEach(function (x) { x.classList.toggle("active", x === navDishes); });
  });
  // v5.2: keep aria-expanded in sync on every <details> summary.
  // <summary> is natively keyboard-operable (Enter/Space); the attribute
  // makes the open/closed state explicit for assistive tech.
  document.querySelectorAll("details").forEach(function (d) {
    var s = d.querySelector(":scope > summary");
    if (!s) return;
    function sync() { s.setAttribute("aria-expanded", d.open ? "true" : "false"); }
    sync();
    d.addEventListener("toggle", sync);
  });
  var appTitle = $("appTitle");
  if (appTitle) {
    var goHome = function () { showView("home"); };
    appTitle.addEventListener("click", goHome);
    appTitle.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goHome(); } });
  }
  // First paint: home, unless a deep link asked for a dish or diet card.
  (function initView() {
    var h = location.hash || "";
    if (/^#\/diet\//.test(h)) showView("search");
    else if (/^#\/dish\//.test(h)) { showView("search"); var _res = $("result"); if (_res && !_res.classList.contains("hidden")) _res.scrollIntoView(); }
    else if (/^#\/orders\/delivery/.test(h)) {
      // v6.0: #/orders/delivery[/<dish-id>] — the single delivery entry;
      // dish pages link here instead of keeping their own deep links.
      // Handled here (not in deepLink above) because showView needs
      // VIEWS, which is assigned just before this point.
      var om = h.match(/^#\/orders\/delivery(?:\/([a-z0-9-]+))?/);
      if (om && om[1]) {
        var od = D.dishes.find(function (d) { return d.id === om[1]; });
        if (od) lastDish = od;
      }
      showView("orders");
      setOrderTab("delivery");
      updateDeliveryNote();
      var dp = $("deliveryPanel");
      if (dp) dp.scrollIntoView();
    }
    else if (/^#\/orders/.test(h)) showView("orders");
    else showView("home");
  })();

  // ---- Paid preview toggle (no real payment) ----
  // PAYWALL：DEV_MODE 下强制等同已购（paidPreview=true），开关锁定在 ON，
  // 广告区保持隐藏；DEV_MODE=false 时恢复手动切换。
  // v6.10: the paid-preview checkbox is an iOS switch — the visual
  // .switch span follows the real checkbox.
  function syncPaidSwitch() {
    var sw = $("paidToggleSwitch"), tgl = $("paidToggle");
    if (sw && tgl) sw.classList.toggle("on", !!tgl.checked);
  }
  $("paidToggle").onchange = function (e) {
    if (DEV_MODE) {
      paidPreview = true;
      e.target.checked = true;
      $("adSection").classList.add("hidden");
      $("paidNote").textContent = "Dev mode: all unlocked, no ads.";
      updateCounts();
      syncPaidSwitch();
      return;
    }
    paidPreview = e.target.checked;
    $("adSection").classList.toggle("hidden", paidPreview);
    $("paidNote").textContent = paidPreview
      ? "Paid preview ON: no ads. Unlimited."
      : "Free version. Demo ads on.";
    updateCounts();
    syncPaidSwitch();
  };
  syncPaidSwitch();


  // ---- Theme follows the phone (v3.4) ----
  // No toggle button, no manual override, nothing in localStorage.
  // <head> sets data-theme from prefers-color-scheme before CSS loads;
  // this listener keeps it in step if the phone switches while open.
  function syncThemeFromSystem() {
    var dark = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#000000" : "#F2F2F7");
  }
  syncThemeFromSystem();
  try {
    var mq = matchMedia("(prefers-color-scheme: dark)");
    if (mq.addEventListener) mq.addEventListener("change", syncThemeFromSystem);
    else if (mq.addListener) mq.addListener(syncThemeFromSystem);
  } catch (e) {}

  // ---- DEV MODE 初始化：页面标记 + 解锁展示（付费逻辑本身不动，只绕过） ----
  // 角标 #devBadge、锁文案 .paywall-lock 都在 index.html；
  // DEV_MODE=false 时角标隐藏、锁文案恢复显示、广告区恢复显示。
  if (DEV_MODE) {
    try { document.body.classList.add("dev-mode"); } catch (e) {}
    var devBadge = $("devBadge");
    if (devBadge) devBadge.classList.remove("hidden");
    var adSec = $("adSection");
    if (adSec) adSec.classList.add("hidden");
    var paidTgl = $("paidToggle");
    if (paidTgl) { paidTgl.checked = true; syncPaidSwitch(); }
    var paidN = $("paidNote");
    if (paidN) paidN.textContent = "Dev mode: all unlocked, no ads.";
    document.querySelectorAll(".paywall-lock").forEach(function (el) { el.classList.add("hidden"); });
  } else {
    var paidTglProd = $("paidToggle");
    if (paidTglProd && paidTglProd.closest("p")) paidTglProd.closest("p").classList.add("hidden");
    var paidNProd = $("paidNote");
    if (paidNProd) paidNProd.classList.add("hidden");
  }
    // ---- v5.0: minimal public API for the chat layer (chat.js) ----
  // The chat is a feature now (Bun button / Ask Bun open it); it answers
  // through these, so the verdict / order / voice / OCR logic stays in
  // one place (here).
  // LLM hook lives in chat.js (sendToAssistant -> Worker /api/chat);
  // this file only exposes the local tools the chat needs.
  function recognizePhoto(file) {
    return new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onload = function () {
        Promise.all([loadOCR(), downscaleForOcr(reader.result, 1400)]).then(function (pair) {
          var ok = pair[0], ocrSrc = pair[1];
          if (!ok || !window.Tesseract) return resolve({ dish: null, confidence: 0, reason: "no-ocr" });
          return window.Tesseract.recognize(ocrSrc, "eng+chi_sim", { logger: function () {} }).then(function (res) {
            var conf = res && res.data ? res.data.confidence : 0;
            var dish = matchOcrText(res && res.data ? res.data.text : "");
            resolve({ dish: dish || null, confidence: conf, reason: dish ? "ok" : "no-match" });
          }).catch(function () { resolve({ dish: null, confidence: 0, reason: "ocr-error" }); });
        });
      };
      reader.onerror = function () { resolve({ dish: null, confidence: 0, reason: "read-error" }); };
      reader.readAsDataURL(file);
    });
  }
  window.JadeBite = {
    D: D, DEV_MODE: DEV_MODE,
    DR: DR, findDrink: findDrink, showDrink: showDrink, addDrinkToOrder: addDrinkToOrder,
    findDish: findDish, findDishBest: findDishBest, suggestDishes: suggestDishes,
    dishMatchesQuery: dishMatchesQuery, askBunAbout: askBunAbout,
    verdictFor: verdictFor, renderResult: renderResult,
    detectInputLang: detectInputLang, getInputLang: getInputLang,
    getZhVariant: getZhVariant, toggleZhVariant: toggleZhVariant, zhOut: zhOut,
    getLocation: getLocation, applyIpLocation: applyIpLocation,
    checkDish: window.checkDish, gotoSection: gotoSection, showView: showView, openFaq: openFaq, goDelivery: goDelivery,
    openBunDrawer: openBunDrawer, closeBunDrawer: closeBunDrawer,
    addToOrder: addToOrder, speakInto: speakInto, recognizePhoto: recognizePhoto,
    esc: esc, containsEn: containsEn, spiceLabel: spiceLabel,
    dishInCat: dishInCat, SIGNATURE_IDS: SIGNATURE_IDS, HALAL_IDS: HALAL_IDS,
    // v4.3: diet profile is an array (multi-select). Accepts an array, a
    // single id, or "none"/empty (= no restriction). Syncs the decoder chips.
    getProfile: function () { return profile.slice(); },
    setProfile: function (ids) {
      var arr = Array.isArray(ids) ? ids : (!ids || ids === "none" ? [] : [ids]);
      profile = arr.filter(function (id) { return !!profileById(id); });
      saveProfileToStorage();
      refreshProfileUI();
      if (lastDish) renderResult(lastDish);
    }
  };

})();
