// Centralized passive monetization & affiliate matching for JadeBite (zero-backend).
// Update the IDs below once your Amazon Associates, Viator, Klook & Stripe links are ready.
(function () {
  "use strict";

  var AFFILIATES = {
    amazonTag: "jadebite-20",
    viatorPid: "P00000000",
    klookAid: "579590",
    klookUrl: "https://klook.tpx.gr/4ScCUtcB",
    stripeProLink: "https://buy.stripe.com/14A6oI96j0CDh2LdRT6Zy03"
  };
  window.JADEBITE_AFFILIATES = AFFILIATES;

  function withRef(url, partner) {
    if (window.JadeBiteRef && typeof window.JadeBiteRef.appendToAffiliateUrl === "function") {
      return window.JadeBiteRef.appendToAffiliateUrl(url, partner);
    }
    return url;
  }

  function amazonSearchUrl(query) {
    var base = "https://www.amazon.com/s?k=" + encodeURIComponent(query) +
      "&tag=" + encodeURIComponent(AFFILIATES.amazonTag);
    return withRef(base, "amazon");
  }

  function experienceUrl(query) {
    var url = "https://www.viator.com/searchResults/all?text=" + encodeURIComponent(query) +
      "&pid=" + encodeURIComponent(AFFILIATES.viatorPid) + "&mcid=42383&medium=link";
    return withRef(url, "viator");
  }

  function klookSearchUrl(query) {
    if (AFFILIATES.klookUrl) {
      return withRef(AFFILIATES.klookUrl, "klook");
    }
    var base = "https://www.klook.com/en-US/search/result/?query=" + encodeURIComponent(query) +
      "&aid=" + encodeURIComponent(AFFILIATES.klookAid);
    return withRef(base, "klook");
  }

  function getAffiliateRecommendations(dish) {
    if (!dish) return { cook: [], experience: [] };
    var cat = String(dish.category || dish.cuisine || "").toLowerCase();
    var method = String(dish.cooking_method || dish.method || "").toLowerCase();
    var en = String(dish.name_en_menu || dish.en || "").toLowerCase();

    var cook = [];
    if (/sichuan|川/.test(cat) || /mapo|kung pao|dan dan|hot pot|hotpot/.test(en)) {
      cook.push({
        partner: "Amazon",
        title: "Pixian Doubanjiang & Sichuan Peppercorns",
        subtitle: "Essential fermented chili bean paste & numbing peppercorns for authentic Sichuan flavor.",
        cta: "Shop Ingredients →",
        url: amazonSearchUrl("Pixian Doubanjiang Sichuan peppercorns")
      });
    } else if (/steam|蒸|dim sum/.test(method + " " + cat)) {
      cook.push({
        partner: "Amazon",
        title: "2-Tier Bamboo Steamer Basket",
        subtitle: "Steam xiaolongbao, har gow, and buns gently without sticking.",
        cta: "View Bamboo Steamer →",
        url: amazonSearchUrl("bamboo steamer basket dim sum")
      });
    } else if (/noodle|dumpling|面|饺/.test(cat + " " + en)) {
      cook.push({
        partner: "Amazon",
        title: "Chinese Cleaver & Noodle Strainer",
        subtitle: "Make hand-cut noodles, dumplings, and crisp aromatics at home.",
        cta: "View Kitchen Gear →",
        url: amazonSearchUrl("carbon steel chinese cleaver spider strainer")
      });
    } else {
      cook.push({
        partner: "Amazon",
        title: "Authentic Carbon Steel Wok (14-inch)",
        subtitle: "Pre-seasoned flat-bottom wok for high-heat stir-fry & wok hei.",
        cta: "Shop Carbon Steel Wok →",
        url: amazonSearchUrl("authentic carbon steel wok 14 inch")
      });
    }

    var experience = [];
    if (/sichuan|川/.test(cat)) {
      experience.push({
        partner: "Viator",
        title: "Chengdu Street Food & Hotpot Tour",
        subtitle: "Explore hidden alleys with an English-speaking local foodie guide.",
        cta: "Browse Chengdu Tours →",
        url: experienceUrl("Chengdu street food hotpot tour")
      });
    } else if (/dim sum|cantonese|粤/.test(cat)) {
      experience.push({
        partner: "Klook",
        title: "Hong Kong & Guangzhou Dim Sum Walk",
        subtitle: "Taste classic tea-house dim sum & roast meats without language barriers.",
        cta: "Explore Dim Sum Tours →",
        url: klookSearchUrl("Guangzhou Hong Kong dim sum food tour")
      });
    } else if (/beijing|京/.test(cat)) {
      experience.push({
        partner: "Viator",
        title: "Beijing Hutong Food & Peking Duck Tour",
        subtitle: "Guided evening walk through Beijing's historic food lanes.",
        cta: "Browse Beijing Tours →",
        url: experienceUrl("Beijing hutong food tour")
      });
    } else if (/shanghai|jiangnan|沪|苏|浙/.test(cat)) {
      experience.push({
        partner: "Klook",
        title: "Shanghai Xiaolongbao & Alleyway Eats",
        subtitle: "Sample soup dumplings, scallion noodles & local markets.",
        cta: "Explore Shanghai Tours →",
        url: klookSearchUrl("Shanghai street food tour")
      });
    } else if (/halal|xinjiang|清真|新疆/.test(cat)) {
      experience.push({
        partner: "Viator",
        title: "Xi'an Muslim Quarter Night Food Walk",
        subtitle: "Guided tasting of halal lamb skewers, biangbiang noodles & roujiamo.",
        cta: "Browse Xi'an Tours →",
        url: experienceUrl("Xian Muslim Quarter food tour")
      });
    } else {
      experience.push({
        partner: "Viator",
        title: "Local Chinese Cooking Class & Market Tour",
        subtitle: "Visit a morning wet market and cook 3 classic dishes with a local chef.",
        cta: "Find Food Experiences →",
        url: experienceUrl("China local food tour cooking class")
      });
    }

    return { cook: cook, experience: experience };
  }

  function escHtml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderAffiliateBoxHtml(dish) {
    var rec = getAffiliateRecommendations(dish);
    var items = (rec.cook || []).concat(rec.experience || []);
    if (!items.length) return "";
    return '<details class="subcard aff-box" style="margin-top:10px">' +
      '<summary><b>Cook It Yourself / Experience Locally</b></summary>' +
      '<div class="aff-list" style="display:flex;flex-direction:column;gap:10px;margin-top:10px">' +
      items.map(function (it) {
        return '<div style="border:1px solid var(--line);border-radius:14px;padding:10px 12px;background:var(--card)">' +
          '<div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--accent)">' + escHtml(it.partner) + '</div>' +
          '<div style="font-weight:700;font-size:14px;margin:2px 0">' + escHtml(it.title) + '</div>' +
          '<div style="font-size:13px;color:var(--muted);margin-bottom:8px">' + escHtml(it.subtitle) + '</div>' +
          '<a class="ghost" style="display:inline-block;padding:6px 12px;border-radius:999px;border:1px solid var(--line);font-size:12px;font-weight:700;text-decoration:none;color:var(--ink)" href="' +
          escHtml(it.url) + '" target="_blank" rel="noopener sponsored">' + escHtml(it.cta) + '</a>' +
          '</div>';
      }).join("") +
      '</div></details>';
  }

  window.getAffiliateRecommendations = getAffiliateRecommendations;
  window.renderAffiliateBoxHtml = renderAffiliateBoxHtml;
})();
