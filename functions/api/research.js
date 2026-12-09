// Researches publicly published business information from the business's own website.
// Extracted details are source-linked; the UI must still ask the user to review them.
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
});

function validUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("No valid business website URL was provided."); }
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("Only public HTTP or HTTPS websites are supported.");
  if (url.username || url.password || url.port) throw new Error("Website URLs with credentials or custom ports are not supported.");
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") ||
      /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(":")) throw new Error("That does not look like a public business domain.");
  url.hash = "";
  return url;
}
function clean(s) {
  return String(s || "").replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ")
    .replace(/<[^>]+>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&")
    .replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">")
    .replace(/\s+/g," ").trim().slice(0,16000);
}
function walk(node, out, source, parentName = "") {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { for (const item of node) walk(item,out,source,parentName); return; }
  const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"] || ""];
  const names = types.map(t => String(t).split("/").pop());
  const isService = names.some(t => /^(Service|Product|MenuItem)$/i.test(t));
  const name = typeof node.name === "string" ? node.name.trim() : "";
  const itemName = name || parentName;
  const description = typeof node.description === "string" ? node.description.trim() : "";
  const firstOffer = Array.isArray(node.offers) ? node.offers[0] : node.offers;
  const price = node.price ?? firstOffer?.price ?? firstOffer?.lowPrice ?? node.priceSpecification?.price;
  const currency = node.priceCurrency ?? firstOffer?.priceCurrency ?? node.priceSpecification?.priceCurrency ?? "";
  const priceText = price != null && String(price).trim() ? String(price).trim() + (currency ? " " + currency : "") : "";
  if ((isService && name) || (priceText && itemName)) {
    out.push({ name:itemName, description, price:priceText, source, schemaType:names.join(", "), isService });
  }
  for (const value of Object.values(node)) walk(value,out,source,itemName);
}
function structuredData(html, source) {
  const found = [];
  const re = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html)) && found.length < 100) {
    try { walk(JSON.parse(match[1].trim()),found,source); } catch {}
  }
  return found;
}
function visibleBusinessItems(html, source) {
  const blocks = [];
  const re = /<(li|tr|p|h[2-4]|dt)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match;
  while ((match = re.exec(html)) && blocks.length < 350) {
    const value = clean(match[2]);
    if (value.length >= 4 && value.length <= 220) blocks.push({tag:match[1].toLowerCase(),value});
  }
  const services = [], prices = [];
  const skip = /^(home|about|contact|services?|pricing|menu|gallery|reviews?|book now|learn more|read more|view all|opening hours|our story)$/i;
  for (const block of blocks) {
    const {tag,value}=block;
    if (skip.test(value)) continue;
    if ((/^h[2-4]$/.test(tag)||tag==="li"||tag==="dt") &&
        /\b(services?|repairs?|maintenance|installation|detailing|diagnostics|treatment|cut|color|colour|consultation|menu|package|cleaning|inspection|tune[- ]?up|brake|oil change|hair|nails|massage|training|class|membership)\b/i.test(value) &&
        !/(?:US\$|USD\s*|\$)\s?\d/i.test(value) && value.length < 100) {
      services.push({name:value,source,sourceType:"Visible business website text"});
    }
    const amount = value.match(/(?:US\$|USD\s*|\$)\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?(?:\s*(?:-|–|to)\s*(?:US\$|USD\s*|\$)?\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?)?/i);
    if (amount) {
      const before = value.slice(0,amount.index).trim().replace(/[|:–—-]+\s*$/,"").trim();
      const name = before.length >= 3 ? before.slice(-90) : "Published price";
      prices.push({name,price:amount[0].replace(/\s+/g," ").trim(),description:value,source,sourceType:"Visible business website text — confirm current price"});
    }
  }
  return {services,prices};
}
function contactDetails(pages) {
  const emails = new Set(), phones = new Set();
  for (const page of pages) {
    for (const m of page.html.matchAll(/(?:mailto:)([^"'?\s]+)/gi)) {
      try { const e = decodeURIComponent(m[1]).trim().toLowerCase(); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) emails.add(e); } catch {}
    }
    for (const m of page.html.matchAll(/(?:tel:)([^"'?\s]+)/gi)) {
      try { const p = decodeURIComponent(m[1]).trim(); if (p.length >= 7 && p.length <= 25) phones.add(p); } catch {}
    }
  }
  return {emails:[...emails].slice(0,5),phones:[...phones].slice(0,5)};
}
function metaValue(html, wanted) {
  const re = /<meta\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const name = (tag.match(/\b(?:name|property)=["']([^"']+)["']/i)||[])[1]||"";
    const content = (tag.match(/\bcontent=["']([^"']*)["']/i)||[])[1]||"";
    if (name.toLowerCase() === wanted.toLowerCase() && content.trim()) return clean(content).slice(0,320);
  }
  return "";
}
function homepageCopy(html) {
  const headingMatch = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const heading = headingMatch ? clean(headingMatch[1]).slice(0,120) : "";
  const description = metaValue(html,"description") || metaValue(html,"og:description");
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return {heading,description,title:titleMatch?clean(titleMatch[1]).slice(0,140):""};
}
function sameOriginLinks(html, base) {
  const links = [];
  const re = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) && links.length < 150) {
    const label = clean(m[2]).toLowerCase();
    let url;
    try { url = new URL(m[1],base); } catch { continue; }
    if (url.origin !== base.origin || !["http:","https:"].includes(url.protocol)) continue;
    if (!/(service|pricing|price|menu|treatment|repair|maintenance|package|rate|cost|book)/i.test(url.pathname + " " + label)) continue;
    url.hash = "";
    if (!links.some(x => x.href === url.href)) links.push(url);
  }
  return links.slice(0,5);
}
async function fetchPage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    let current = new URL(url.href);
    const baseHost = current.hostname.toLowerCase().replace(/^www\./,"");
    for (let hop=0; hop<4; hop++) {
      const res = await fetch(current.href,{redirect:"manual",signal:controller.signal,headers:{
        "accept":"text/html,application/xhtml+xml;q=0.9",
        "user-agent":"LynxCoBusinessResearch/1.0"
      }});
      if ([301,302,303,307,308].includes(res.status)) {
        const location = res.headers.get("location");
        if (!location) return null;
        let next;
        try { next = new URL(location,current); } catch { return null; }
        const nextHost = next.hostname.toLowerCase().replace(/^www\./,"");
        if (!["http:","https:"].includes(next.protocol) || next.username || next.password || next.port ||
            nextHost !== baseHost || next.hostname === "localhost" || next.hostname.endsWith(".local") ||
            /^(\d{1,3}\.){3}\d{1,3}$/.test(next.hostname) || next.hostname.includes(":")) return null;
        current = next;
        continue;
      }
      if (!res.ok) return null;
      const type = res.headers.get("content-type") || "";
      if (!/text\/html|application\/xhtml\+xml/i.test(type)) return null;
      const declared = Number(res.headers.get("content-length")||0);
      if (declared > 1200000) return null;
      const html = (await res.text()).slice(0,1200000);
      return html;
    }
    return null;
  } catch { return null; }
  finally { clearTimeout(timer); }
}
export async function onRequestGet({request}) {
  const params = new URL(request.url).searchParams;
  let target;
  try { target = validUrl(params.get("url") || ""); }
  catch (e) { return json({error:e.message},400); }
  const home = await fetchPage(target);
  if (!home) return json({error:"Could not read the business website. It may block automated access or be temporarily unavailable.",website:target.href},502);
  const homepage = homepageCopy(home);
  const pages = [{url:target,html:home}];
  const links = sameOriginLinks(home,target).slice(0,4);
  const linkedPages = await Promise.all(links.map(async link => ({url:link,html:await fetchPage(link)})));
  for (const page of linkedPages) if (page.html) pages.push(page);
  const records = [];
  const pageSummaries = [];
  const visibleServices = [];
  const visiblePrices = [];
  for (const page of pages) {
    const source = page.url.href;
    records.push(...structuredData(page.html,source));
    const visible = visibleBusinessItems(page.html,source);
    visibleServices.push(...visible.services);
    visiblePrices.push(...visible.prices);
    const text = clean(page.html);
    const title = (page.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1] || "";
    pageSummaries.push({url:source,title:clean(title).slice(0,140),text:text.slice(0,4500)});
  }
  const deduped = [];
  for (const item of records) {
    const key = [item.name,item.price,item.source].join("|").toLowerCase();
    if (!deduped.some(x => [x.name,x.price,x.source].join("|").toLowerCase() === key)) deduped.push(item);
  }
  const serviceItems = [...deduped.filter(x => x.isService && x.name), ...visibleServices];
  const pricingItems = [...deduped.filter(x => x.price), ...visiblePrices];
  const contact = contactDetails(pages);
  const textEvidence = pageSummaries.filter(p => /(\$\s?\d|\d+\s?(usd|dollars)|starting at|from \$|price list|pricing)/i.test(p.text))
    .map(p => ({url:p.url,title:p.title,excerpt:(p.text.match(/.{0,90}(?:\$\s?\d[\d,.]*|starting at|from \$|price list|pricing).{0,130}/i)||[])[0] || ""}));
  const services = [...new Set(serviceItems.map(x=>x.name).filter(Boolean))].slice(0,20);
  const hoursMatch = pageSummaries.map(p => p.text.match(/(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[^.!?]{0,120}(?:AM|PM|closed)/i)).find(Boolean);
  return json({
    website:target.href, researchedAt:new Date().toISOString(),
    services:services.map(name=>{const item=serviceItems.find(x=>x.name===name)||{};return{name,description:item.description||"",source:item.source||target.href,sourceType:item.sourceType||"Structured website data"};}),
    pricing:pricingItems.slice(0,40),
    pricingTextEvidence:textEvidence.slice(0,8),
    emails:contact.emails,phones:contact.phones,
    businessName:homepage.title,homeHeading:homepage.heading,homeDescription:homepage.description,
    hoursSnippet:hoursMatch ? hoursMatch[0] : "",
    pages:pageSummaries.map(p=>({url:p.url,title:p.title})),
    note:"Information was extracted from public pages on the supplied business domain. A source link is provided for each result where possible. Review accuracy and current availability with the business before publishing. No result means the pages we could access did not expose that information in the available page markup."
  });
}
