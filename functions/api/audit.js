// Cloudflare Pages Function: website opportunity audit.
// This endpoint delegates website analysis to Google PageSpeed Insights and the
// Internet Archive. It does not crawl or submit forms on the prospect's website.
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  }
});

function validateTarget(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a valid website URL."); }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP and HTTPS websites can be audited.");
  if (url.username || url.password) throw new Error("Website URLs cannot contain login credentials.");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("That host is not eligible for an external audit.");
  }
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(":")) {
    throw new Error("Direct IP-address audits are not supported. Use the business domain.");
  }
  if (!host.includes(".") || host.length > 253) throw new Error("Enter a public website domain.");
  url.hash = "";
  return url;
}

async function fetchJson(url, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "accept": "application/json", "user-agent": "LynxLeadFinder/1.0 website-audit" },
      redirect: "error"
    });
    if (!response.ok) throw new Error("External audit service returned HTTP " + response.status + ".");
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getPageSpeed(url) {
  const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  endpoint.searchParams.set("url", url.href);
  endpoint.searchParams.set("strategy", "mobile");
  for (const category of ["PERFORMANCE", "ACCESSIBILITY", "SEO"]) {
    endpoint.searchParams.append("category", category);
  }
  const data = await fetchJson(endpoint.toString(), 55000);
  const lighthouse = data.lighthouseResult || {};
  const categories = lighthouse.categories || {};
  const audits = lighthouse.audits || {};
  const score = key => Number.isFinite(categories[key]?.score) ? Math.round(categories[key].score * 100) : null;
  const metric = key => audits[key]?.displayValue || null;
  const viewport = audits.viewport?.score === 1;
  return {
    performance: score("performance"),
    accessibility: score("accessibility"),
    seo: score("seo"),
    metrics: {
      firstContentfulPaint: metric("first-contentful-paint"),
      largestContentfulPaint: metric("largest-contentful-paint"),
      totalBlockingTime: metric("total-blocking-time"),
      cumulativeLayoutShift: metric("cumulative-layout-shift"),
      speedIndex: metric("speed-index")
    },
    viewportConfigured: audits.viewport ? viewport : null,
    testedAt: lighthouse.fetchTime || new Date().toISOString(),
    finalUrl: lighthouse.finalDisplayedUrl || url.href
  };
}

async function getArchiveHistory(url) {
  const endpoint = new URL("https://web.archive.org/cdx/search/cdx");
  endpoint.searchParams.set("url", url.hostname + "/");
  endpoint.searchParams.set("output", "json");
  endpoint.searchParams.set("filter", "statuscode:200");
  endpoint.searchParams.set("fl", "timestamp,original");
  endpoint.searchParams.set("collapse", "timestamp:4");
  endpoint.searchParams.set("limit", "8");
  const rows = await fetchJson(endpoint.toString(), 18000);
  if (!Array.isArray(rows) || rows.length < 2) return { captures: [], oldestCapture: null, newestCapture: null };
  const captures = rows.slice(1).filter(row => Array.isArray(row) && /^\d{14}$/.test(String(row[0]))).map(row => ({
    timestamp: row[0],
    date: row[0].slice(0,4) + "-" + row[0].slice(4,6) + "-" + row[0].slice(6,8),
    url: row[1] || null
  }));
  const sorted = captures.slice().sort((a,b) => a.timestamp.localeCompare(b.timestamp));
  return {
    captures,
    oldestCapture: sorted[0] || null,
    newestCapture: sorted[sorted.length - 1] || null
  };
}

export async function onRequestGet({ request }) {
  const requestUrl = new URL(request.url);
  const raw = requestUrl.searchParams.get("url") || "";
  let target;
  try { target = validateTarget(raw); }
  catch (error) { return json({ error: error.message }, 400); }

  const [pageSpeedResult, archiveResult] = await Promise.allSettled([
    getPageSpeed(target),
    getArchiveHistory(target)
  ]);

  const pageSpeed = pageSpeedResult.status === "fulfilled" ? pageSpeedResult.value : null;
  const archive = archiveResult.status === "fulfilled" ? archiveResult.value : null;
  const errors = [];
  if (!pageSpeed) errors.push("PageSpeed: " + (pageSpeedResult.reason?.message || "Unavailable"));
  if (!archive) errors.push("Archive history: " + (archiveResult.reason?.message || "Unavailable"));

  if (!pageSpeed && !archive) {
    return json({
      error: "Both audit services were unavailable. Try again later.",
      details: errors,
      website: target.href,
      auditedAt: new Date().toISOString()
    }, 502);
  }

  return json({
    website: target.href,
    auditedAt: new Date().toISOString(),
    pageSpeed,
    archive,
    errors,
    disclaimer: "Automated indicators are screening signals, not proof of poor service, lost sales, or owner dissatisfaction. Manually verify before outreach."
  });
}
