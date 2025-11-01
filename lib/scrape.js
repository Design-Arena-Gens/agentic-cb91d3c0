import { load } from 'cheerio';

function normalizeUrl(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    if (u.pathname.endsWith('/')) u.pathname = u.pathname.slice(0, -1);
    return u.toString();
  } catch {
    return url;
  }
}

function unique(array) {
  return Array.from(new Set(array.filter(Boolean)));
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function fetchWithTimeout(url, { timeoutMs = 10000, headers = {} } = {}) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': 'Mozilla/5.0 (LeadFinderBot)', ...headers },
      redirect: 'follow',
      signal: controller.signal
    });
    return res;
  } finally {
    clearTimeout(t);
  }
}

export async function searchDuckDuckGo(query, limit = 5) {
  const q = encodeURIComponent(query);
  const url = `https://html.duckduckgo.com/html/?q=${q}`;
  const res = await fetchWithTimeout(url, { timeoutMs: 12000 });
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  const html = await res.text();
  const $ = load(html);
  const results = [];
  $('a.result__a').each((_, el) => {
    const a = $(el);
    const rawHref = a.attr('href') || '';
    const title = a.text().trim();
    let finalUrl = rawHref;
    try {
      const u = new URL(rawHref, 'https://duckduckgo.com');
      const uddg = u.searchParams.get('uddg');
      if (uddg) finalUrl = decodeURIComponent(uddg);
      if (finalUrl.startsWith('/l/?')) {
        // Fallback decode
        const m = /uddg=([^&]+)/.exec(rawHref);
        if (m) finalUrl = decodeURIComponent(m[1]);
      }
    } catch {
      // ignore
    }
    if (!finalUrl.startsWith('http')) return;
    const container = a.closest('.result');
    const snippet = container.find('.result__snippet').text().trim() || '';
    results.push({ title, url: normalizeUrl(finalUrl), snippet });
  });

  // Dedup by domain and keep first N
  const seenDomain = new Set();
  const deduped = [];
  for (const r of results) {
    try {
      const d = new URL(r.url).hostname.replace(/^www\./, '');
      if (seenDomain.has(d)) continue;
      seenDomain.add(d);
      deduped.push(r);
      if (deduped.length >= limit) break;
    } catch {
      continue;
    }
  }
  return deduped.map(r => ({ title: r.title, website: r.url, snippet: r.snippet }));
}

function extractEmailsFromHtml(html) {
  const emails = [];
  // mailto links
  const $ = load(html);
  $('a[href^="mailto:"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const email = href.replace(/^mailto:/i, '').split('?')[0];
    if (email) emails.push(email);
  });
  // raw text emails
  const regex = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const m = html.match(regex);
  if (m) emails.push(...m);
  return unique(emails).filter(e => !e.toLowerCase().endsWith('@example.com'));
}

function discoverContactLikeLinks(baseUrl, html) {
  const $ = load(html);
  const keywords = ['contact', 'about', 'team', 'support', 'connect'];
  const links = [];
  $('a[href]').each((_, el) => {
    const a = $(el);
    const href = a.attr('href');
    const text = a.text().toLowerCase();
    if (!href) return;
    const lowerHref = href.toLowerCase();
    if (keywords.some(k => text.includes(k) || lowerHref.includes(k))) {
      try {
        const u = new URL(href, baseUrl);
        if (u.protocol.startsWith('http')) links.push(u.toString());
      } catch {}
    }
  });
  // also try common paths
  try {
    const origin = new URL(baseUrl).origin;
    ['/contact', '/about', '/team', '/support'].forEach(p => links.push(origin + p));
  } catch {}
  return unique(links).slice(0, 5);
}

async function fetchTextSafe(url, opts) {
  try {
    const res = await fetchWithTimeout(url, opts);
    if (!res.ok) return '';
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('text/html') && !ct.includes('text/plain')) return '';
    return await res.text();
  } catch {
    return '';
  }
}

async function mapWithConcurrency(items, limit, mapper) {
  const ret = [];
  let i = 0;
  async function worker() {
    while (true) {
      const idx = i++;
      if (idx >= items.length) return;
      ret[idx] = await mapper(items[idx], idx);
    }
  }
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, () => worker());
  await Promise.all(workers);
  return ret;
}

export async function enrichWebsitesWithEmails(items, { concurrency = 5, timeoutMs = 12000, maxPerSitePages = 3 } = {}) {
  const results = await mapWithConcurrency(items, concurrency, async (item) => {
    const website = item.website;
    const base = website;
    const mainHtml = await fetchTextSafe(base, { timeoutMs });
    const emailsMain = extractEmailsFromHtml(mainHtml);

    const contactLinks = discoverContactLikeLinks(base, mainHtml).slice(0, maxPerSitePages);
    const pagesHtml = await Promise.all(contactLinks.map(u => fetchTextSafe(u, { timeoutMs })));

    const emailsOthers = pagesHtml.flatMap(html => extractEmailsFromHtml(html));

    const emails = unique([...emailsMain, ...emailsOthers]).filter(e => {
      // Basic filtering for non-personal addresses that are still useful
      return !e.toLowerCase().includes('noreply');
    });

    const contactPage = contactLinks[0] || '';

    return {
      title: item.title,
      website: base,
      snippet: item.snippet,
      contactPage,
      emails
    };
  });

  // Filter out empty ones (no emails) but keep if at least one was found
  return results.filter(r => r && r.website);
}
