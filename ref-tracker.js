// Lightweight 30-day channel attribution tracker for JadeBite (?ref=guide, ?ref=kol, etc.)
(function () {
  "use strict";
  var STORAGE_KEY = "jadebite_ref_attr_v1";
  var TTL_MS = 30 * 24 * 60 * 60 * 1000;

  function readStored() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || !obj.ref || !obj.expiresAt || Date.now() > obj.expiresAt) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return obj;
    } catch (e) {
      return null;
    }
  }

  function captureFromUrl() {
    try {
      var params = new URLSearchParams(window.location.search || "");
      var ref = (params.get("ref") || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
      if (ref) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          ref: ref,
          landing: window.location.pathname,
          capturedAt: new Date().toISOString(),
          expiresAt: Date.now() + TTL_MS
        }));
        return ref;
      }
    } catch (e) {}
    var existing = readStored();
    return existing ? existing.ref : "";
  }

  var currentRef = captureFromUrl();

  function getRef() {
    if (currentRef) return currentRef;
    var st = readStored();
    return st ? st.ref : "";
  }

  function appendToStripeUrl(url) {
    var ref = getRef();
    if (!ref || !url) return url;
    try {
      var u = new URL(url, window.location.origin);
      if (!u.searchParams.has("client_reference_id")) {
        u.searchParams.set("client_reference_id", ref);
      }
      return u.toString();
    } catch (e) {
      return url;
    }
  }

  function appendToAffiliateUrl(url, partner) {
    var ref = getRef();
    if (!ref || !url) return url;
    try {
      var u = new URL(url);
      if (partner === "amazon") u.searchParams.set("ascsubtag", "jb_" + ref);
      else if (partner === "viator") u.searchParams.set("campaign", "jb_" + ref);
      else if (partner === "klook") u.searchParams.set("aff_ext", "jb_" + ref);
      else u.searchParams.set("utm_content", "jb_" + ref);
      return u.toString();
    } catch (e) {
      return url;
    }
  }

  window.JadeBiteRef = {
    get: getRef,
    appendToStripeUrl: appendToStripeUrl,
    appendToAffiliateUrl: appendToAffiliateUrl
  };
})();
