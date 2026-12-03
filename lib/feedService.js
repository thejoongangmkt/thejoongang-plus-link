import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const ARTICLES_API =
  'https://lima.joongang.co.kr/plus/1.0/pub/itembasicList?sort=1&count=20&page=1&useTotal=Y';
const EVENTS_API =
  'https://lima.joongang.co.kr/plusEvent/1.0/pub/list?evtStatus=Y&count=24&page=1&useTotal=Y';
const PROMOTIONS_API = 'https://lima.joongang.co.kr/event/1.0/pub/promotions';

const JOONGANG_ORIGIN = 'https://www.joongang.co.kr';
const FETCH_TIMEOUT_MS = 6500;

export const DEFAULT_INTRO_ITEMS = [
  {
    id: 'intro-home',
    title: "👉 '더중앙플러스' 바로가기",
    description: '인사이트를 더하다 더중앙플러스 — 전문가의 깊이를 더한 프리미엄 구독 서비스',
    image: 'https://assets.joongang.co.kr/images/share/ja-opengraph-img-plus.png',
    url: 'https://www.joongang.co.kr/plus?utm_source=FBIG_linktree&utm_medium=owned',
    ctaLabel: '바로가기',
    badge: '홈페이지',
  },
  {
    id: 'intro-kakao',
    title: '💬 더중앙플러스 카카오톡 채널 친구 추가',
    description: '당신의 세상이 깊어지는 중. 카카오톡에서 가장 먼저 더중플 소식을 받아보세요.',
    image: 'https://k.kakaocdn.net/dn/mit1i/btszYEBNk7W/iORTtkjWHgktBSM94YHkMK/img_m.jpg',
    url: 'http://pf.kakao.com/_Krxoxcxj?utm_source=FBIG_link&utm_medium=owned&utm_content=kakaotalk01',
    ctaLabel: '채널 추가',
    badge: '카카오톡',
  },
  {
    id: 'intro-openchat',
    title: '📰 더중앙플러스 카카오톡 오픈채팅방',
    description: '매일 아침 업데이트되는 주요 콘텐트들을 오픈채팅방에서 바로 받아보세요.',
    image: 'https://iopen.kakaocdn.net/img/og/v2/en_scrap_sv_002.png',
    url: 'https://open.kakao.com/o/g64mCqWi',
    ctaLabel: '입장하기',
    badge: '오픈채팅',
  },
  {
    id: 'intro-story',
    title: "✨ '더중앙플러스' 브랜드 스토리",
    description: '지금 더중플에서 만나는 지식으로, 더 깊은 세상으로. 당신의 세상이 깊어지는 중',
    image: 'https://assets.joongang.co.kr/images/event/2025/brand/intro/og/img_SNS_facebook.jpg',
    url: 'https://www.joongang.co.kr/2025brand-campaign_plus-story?thejoongang_open_browser=y&utm_source=FBIG_linktree&utm_medium=owned&utm_campaign=mkt_2025brand-campaign',
    ctaLabel: '스토리 보기',
    badge: '브랜드',
  },
];

const memoryCache = {
  feed: null,
  feedExpiresAt: 0,
  og: new Map(),
};

const DEFAULT_CONFIG = {
  googleSheetCsvUrl:
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vRDHJSdKTBrypULo394_m-2F9w68NKbIVQ4uqGjGqTOKubJu8m3fiDcCdiemRF0VuTNklPZI6WYqCRw/pub?gid=0&single=true&output=csv',
  articleLimit: 20,
  cacheTtlSeconds: 300,
  utm: {
    source: 'FBIG_link',
    medium: 'owned',
  },
};

async function readConfig() {
  try {
    const raw = await fs.readFile(path.join(ROOT_DIR, 'config.json'), 'utf8');
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; TheJoongAngPlusLinkBot/1.0; +https://www.joongang.co.kr/plus)',
        ...options.headers,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtmlEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .trim();
}

function extractMetaTag(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`,
      'i',
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`,
      'i',
    ),
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) return decodeHtmlEntities(match[1]);
  }
  return '';
}

export async function scrapeOpenGraph(rawUrl) {
  const cached = memoryCache.og.get(rawUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const res = await fetchWithTimeout(rawUrl, { redirect: 'follow' });
    if (!res.ok) return null;
    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const data = {
      title:
        extractMetaTag(html, 'og:title') ||
        extractMetaTag(html, 'twitter:title') ||
        decodeHtmlEntities(titleMatch?.[1] || ''),
      description:
        extractMetaTag(html, 'og:description') ||
        extractMetaTag(html, 'description'),
      image:
        extractMetaTag(html, 'og:image') ||
        extractMetaTag(html, 'twitter:image'),
    };
    if (data.image && data.image.startsWith('/')) {
      data.image = new URL(data.image, rawUrl).toString();
    }
    memoryCache.og.set(rawUrl, { data, expiresAt: Date.now() + 30 * 60 * 1000 });
    return data;
  } catch {
    return null;
  }
}

function appendUtm(rawUrl, utmConfig = {}, extraUtm = {}) {
  try {
    const u = new URL(rawUrl, JOONGANG_ORIGIN);
    const hasCustomUtm = Array.from(u.searchParams.keys()).some((k) =>
      k.toLowerCase().startsWith('utm_'),
    );
    if (hasCustomUtm && !extraUtm.campaign && !extraUtm.content) {
      return u.toString();
    }
    if (utmConfig.source && !u.searchParams.has('utm_source')) {
      u.searchParams.set('utm_source', utmConfig.source);
    }
    if (utmConfig.medium && !u.searchParams.has('utm_medium')) {
      u.searchParams.set('utm_medium', utmConfig.medium);
    }
    if (extraUtm.campaign && !u.searchParams.has('utm_campaign')) {
      u.searchParams.set('utm_campaign', extraUtm.campaign);
    }
    if (extraUtm.content && !u.searchParams.has('utm_content')) {
      u.searchParams.set('utm_content', extraUtm.content);
    }
    return u.toString();
  } catch {
    return rawUrl;
  }
}

function formatDateDot(rawDate = '') {
  const match = rawDate.match(/^(\d{4})[-.](\d{2})[-.](\d{2})/);
  return match ? `${match[1]}.${match[2]}.${match[3]}` : rawDate;
}

export async function fetchLatestArticles(limit = 20, utmConfig = {}) {
  const res = await fetchWithTimeout(ARTICLES_API);
  if (!res.ok) throw new Error(`Articles API HTTP ${res.status}`);
  const payload = await res.json();
  const items = Array.isArray(payload?.data) ? payload.data : [];

  return items
    .map((entry) => {
      const info = entry.cardInfo || {};
      const series = entry.plusSeriesItemMin || {};
      const relLink = info.relLink || (info.orgId ? `/article/${info.orgId}` : '/plus');
      return {
        id: String(info.cardSeq || info.orgId || relLink),
        title: info.cardTitle || info.mobTitle || '',
        series: series.pkgNm || info.orgTypeName || '더중앙플러스',
        date: formatDateDot(info.cardSdt),
        publishedAt: info.cardSdt || '',
        image: info.thumbUrl || '',
        url: appendUtm(relLink, utmConfig),
        isFree: info.freeYN === 'Y',
        isVideo: info.multiIcon === 'V',
      };
    })
    .filter((item) => item.title && item.image)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, limit);
}

/**
 * Mirrors JoongAng Plus `paidEvent.js` logic:
 * Only events with evtStatus === "1" (ONGOING) that are NOT in FULL/REGISTRATION_CLOSED
 * render the active "진행중" badge on https://www.joongang.co.kr/plus/guides/event.
 */
export async function fetchActiveEvents(utmConfig = {}) {
  const [eventsRes, promosRes] = await Promise.all([
    fetchWithTimeout(EVENTS_API),
    fetchWithTimeout(PROMOTIONS_API, {
      headers: { Referer: `${JOONGANG_ORIGIN}/` },
    }).catch(() => null),
  ]);

  if (!eventsRes.ok) throw new Error(`Events API HTTP ${eventsRes.status}`);
  const eventsPayload = await eventsRes.json();
  const events = Array.isArray(eventsPayload?.data) ? eventsPayload.data : [];

  const fullCodes = new Set();
  if (promosRes?.ok) {
    const promosPayload = await promosRes.json().catch(() => null);
    for (const promo of promosPayload?.data || []) {
      if (
        (promo?.status === 'FULL' || promo?.status === 'REGISTRATION_CLOSED') &&
        promo?.promotionCode
      ) {
        fullCodes.add(promo.promotionCode);
      }
    }
  }

  return events
    .filter((ev) => {
      if (ev.evtStatus !== '1') return false;
      const isFull = Boolean(ev.evtCode) && fullCodes.has(ev.evtCode);
      return !isFull;
    })
    .map((ev) => {
      let targetUrl = ev.evtUrl || `${JOONGANG_ORIGIN}/plus/guides/event`;
      if (ev.webOnly && !targetUrl.includes('thejoongang_open_browser=')) {
        targetUrl += `${targetUrl.includes('?') ? '&' : '?'}${ev.webOnly}`;
      }
      const periodParts = [ev.sdate, ev.edate].filter(Boolean).map(formatDateDot);
      const period =
        periodParts.length > 0
          ? `${ev.sname ? `${ev.sname} ` : ''}${periodParts.join(' ~ ')}`
          : '';
      return {
        id: `event-${ev.evtSeq || ev.evtCode || ev.evtTitle}`,
        title: ev.evtTitle || '',
        description: ev.evtDesc || '',
        image: ev.evtImage || '',
        url: appendUtm(targetUrl, utmConfig),
        badge: '진행 중',
        extraBadges: [ev.evtLabel === 'Y' ? 'seminar' : '', ev.area1 || ''].filter(Boolean),
        period,
        publishedAt: ev.sdate || '',
      };
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

function parseCsv(csvText) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const char = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== '')) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.toLowerCase().trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((key, idx) => {
      obj[key] = cols[idx] ?? '';
    });
    return obj;
  });
}

async function fetchGoogleSheetEntries(csvUrl, utmConfig) {
  if (!csvUrl) return { events: [], articles: [], intro: [] };

  try {
    const res = await fetchWithTimeout(csvUrl);
    if (!res.ok) return { events: [], articles: [], intro: [] };
    const csvText = await res.text();
    const records = parseCsv(csvText);

    const activeRecords = records.filter((r) => {
      const flag = (r.active || 'Y').toUpperCase();
      return Boolean(r.url) && !['N', 'NO', 'FALSE', '0'].includes(flag);
    });

    const enriched = await Promise.all(
      activeRecords.map(async (r, index) => {
        const needsOg = !r.title || !r.image;
        const og = needsOg ? await scrapeOpenGraph(r.url) : null;
        return {
          id: `sheet-${r.section || 'article'}-${index}`,
          section: (r.section || 'article').toLowerCase(),
          title: r.title || og?.title || r.url,
          description: r.description || og?.description || '',
          image: r.image || og?.image || '',
          url: appendUtm(r.url, utmConfig, {
            campaign: r.utm_campaign || '',
            content: r.utm_content || '',
          }),
          badge: r.badge || (r.section === 'event' ? '진행 중' : ''),
          series: r.badge || '더중앙플러스',
          date: r.date || '',
          publishedAt: r.date || '9999-12-31',
          ctaLabel: r.cta || '자세히 보기',
        };
      }),
    );

    return {
      events: enriched.filter((item) => item.section === 'event'),
      articles: enriched.filter((item) => item.section === 'article'),
      intro: enriched.filter((item) => item.section === 'intro'),
    };
  } catch {
    return { events: [], articles: [], intro: [] };
  }
}

async function readFallbackFeed() {
  try {
    const raw = await fs.readFile(path.join(ROOT_DIR, 'data', 'fallback-feed.json'), 'utf8');
    return JSON.parse(raw);
  } catch {
    return { events: [], articles: [] };
  }
}

export async function getFeedData({ forceRefresh = false, demoEvent = false } = {}) {
  const config = await readConfig();
  const ttlMs = (config.cacheTtlSeconds || 300) * 1000;
  const sheetUrl = process.env.GOOGLE_SHEET_CSV_URL || config.googleSheetCsvUrl || '';
  const articleLimit = config.articleLimit || 20;
  const utmConfig = config.utm || {};

  if (!forceRefresh && !demoEvent && memoryCache.feed && memoryCache.feedExpiresAt > Date.now()) {
    return memoryCache.feed;
  }

  let events = [];
  let articles = [];
  let intro = DEFAULT_INTRO_ITEMS;
  let source = 'live';

  const [eventsResult, articlesResult, sheetResult] = await Promise.allSettled([
    fetchActiveEvents(utmConfig),
    fetchLatestArticles(articleLimit, utmConfig),
    fetchGoogleSheetEntries(sheetUrl, utmConfig),
  ]);

  if (eventsResult.status === 'fulfilled') {
    events = eventsResult.value;
  }

  if (articlesResult.status === 'fulfilled' && articlesResult.value.length > 0) {
    articles = articlesResult.value;
  } else {
    const fallback = await readFallbackFeed();
    articles = (fallback.articles || []).slice(0, articleLimit);
    if (events.length === 0) events = fallback.events || [];
    source = 'fallback';
  }

  if (sheetResult.status === 'fulfilled') {
    const sheet = sheetResult.value;
    if (sheet.events.length > 0) {
      events = [...sheet.events, ...events];
    }
    if (sheet.articles.length > 0) {
      const seen = new Set(sheet.articles.map((a) => a.url));
      articles = [...sheet.articles, ...articles.filter((a) => !seen.has(a.url))].slice(
        0,
        articleLimit,
      );
    }
    if (sheet.intro.length > 0) {
      intro = sheet.intro;
    }
  }

  if (demoEvent && events.length === 0) {
    events = [
      {
        id: 'demo-active-event',
        title: '더중앙플러스 신규 구독 첫 달 1,000원 프로모션',
        description: '인스타그램 프로필 링크 방문자 전용 특별 혜택 (미리보기용 예시 카드)',
        image: 'https://assets.joongang.co.kr/images/share/ja-opengraph-img-plus.png',
        url: 'https://www.joongang.co.kr/plus/guides/event',
        badge: '진행 중',
        extraBadges: ['프로모션'],
        period: '진행 중 · 예시 카드',
      },
    ];
  }

  const result = {
    updatedAt: new Date().toISOString(),
    source,
    events,
    articles,
    intro,
    moreArticlesCard: {
      title: '더 많은 콘텐트 보러가기',
      description: '더중앙플러스의 모든 시리즈와 프리미엄 아티클을 만나보세요.',
      url: appendUtm(`${JOONGANG_ORIGIN}/plus`, utmConfig),
    },
  };

  if (!demoEvent) {
    memoryCache.feed = result;
    memoryCache.feedExpiresAt = Date.now() + ttlMs;
  }

  return result;
}
