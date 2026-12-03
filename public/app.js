function createElement(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function createThumb(src, alt, badges = []) {
  const wrap = createElement('div', 'card-thumb-wrap');
  const img = createElement('img', 'card-thumb');
  img.src = src;
  img.alt = alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  wrap.appendChild(img);

  if (badges.length > 0) {
    const badgeWrap = createElement('div', 'card-badges');
    for (const badge of badges) {
      badgeWrap.appendChild(
        createElement('span', `badge ${badge.variant === 'accent' ? 'badge--accent' : 'badge--dark'}`, badge.label),
      );
    }
    wrap.appendChild(badgeWrap);
  }
  return wrap;
}

function renderEventCard(item) {
  const card = createElement('a', 'snippet-card snippet-card--event');
  card.href = item.url;
  card.target = '_blank';
  card.rel = 'noopener noreferrer';

  const badges = [{ label: item.badge || '진행 중', variant: 'accent' }];
  for (const extra of item.extraBadges || []) {
    badges.push({ label: extra, variant: 'dark' });
  }
  card.appendChild(createThumb(item.image, item.title, badges));

  const body = createElement('div', 'card-body');
  body.appendChild(createElement('h3', 'card-title', item.title));
  if (item.description) {
    body.appendChild(createElement('p', 'card-desc', item.description));
  }

  const footer = createElement('div', 'card-footer');
  footer.appendChild(createElement('span', 'card-date', item.period || '진행 중'));
  footer.appendChild(createElement('span', 'card-btn', '참여하기 →'));
  body.appendChild(footer);

  card.appendChild(body);
  return card;
}

function renderArticleCard(item) {
  const card = createElement('a', 'snippet-card');
  card.href = item.url;
  card.target = '_blank';
  card.rel = 'noopener noreferrer';

  const badges = [];
  if (item.isFree) badges.push({ label: '무료공개', variant: 'accent' });
  if (item.isVideo) badges.push({ label: '영상', variant: 'dark' });

  card.appendChild(createThumb(item.image, item.title, badges));

  const body = createElement('div', 'card-body');
  body.appendChild(createElement('p', 'card-series', item.series || '더중앙플러스'));
  body.appendChild(createElement('h3', 'card-title', item.title));

  const footer = createElement('div', 'card-footer');
  footer.appendChild(createElement('span', 'card-date', item.date || ''));
  footer.appendChild(createElement('span', 'card-btn', '읽기 →'));
  body.appendChild(footer);

  card.appendChild(body);
  return card;
}

function renderMoreArticlesCard(moreCard) {
  const card = createElement('a', 'more-card');
  card.href = moreCard.url;
  card.target = '_blank';
  card.rel = 'noopener noreferrer';

  const top = createElement('div');
  top.appendChild(createElement('span', 'more-card-icon', '+'));
  top.appendChild(createElement('h3', 'more-card-title', moreCard.title));
  top.appendChild(createElement('p', 'more-card-desc', moreCard.description));
  card.appendChild(top);

  card.appendChild(createElement('span', 'more-card-btn', '더중앙플러스 가기 →'));
  return card;
}

function renderIntroCard(item) {
  const card = createElement('a', 'snippet-card snippet-card--intro');
  card.href = item.url;
  card.target = '_blank';
  card.rel = 'noopener noreferrer';

  card.appendChild(createThumb(item.image, item.title));

  const body = createElement('div', 'card-body');
  body.appendChild(createElement('h3', 'card-title', item.title));
  if (item.description) {
    body.appendChild(createElement('p', 'card-desc', item.description));
  }

  const footer = createElement('div', 'card-footer');
  footer.appendChild(
    createElement('span', 'card-btn card-btn--full', `${item.ctaLabel || '바로가기'} →`),
  );
  body.appendChild(footer);

  card.appendChild(body);
  return card;
}

function setupSwipeInteractions() {
  document.querySelectorAll('.nav-arrow').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.scrollTarget;
      const dir = Number(btn.dataset.dir || 1);
      const track = document.getElementById(targetId);
      if (!track) return;
      const step = Math.min(track.clientWidth * 0.8, 320);
      track.scrollBy({ left: dir * step, behavior: 'smooth' });
    });
  });

  document.querySelectorAll('.swipe-track').forEach((track) => {
    let isDown = false;
    let startX = 0;
    let startScrollLeft = 0;
    let dragged = false;

    track.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDown = true;
      dragged = false;
      startX = e.pageX;
      startScrollLeft = track.scrollLeft;
      track.classList.add('is-dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      const dx = e.pageX - startX;
      if (Math.abs(dx) > 5) dragged = true;
      track.scrollLeft = startScrollLeft - dx;
    });

    window.addEventListener('mouseup', () => {
      if (!isDown) return;
      isDown = false;
      track.classList.remove('is-dragging');
    });

    track.addEventListener(
      'click',
      (e) => {
        if (dragged) {
          e.preventDefault();
          dragged = false;
        }
      },
      true,
    );
  });
}

async function init() {
  setupSwipeInteractions();

  const params = new URLSearchParams(window.location.search);
  const query = params.get('demoEvent') === '1' ? '?demoEvent=1' : '';

  try {
    const res = await fetch(`/api/feed${query}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const eventsSection = document.getElementById('events-section');
    const eventsTrack = document.getElementById('events-track');
    const eventsCount = document.getElementById('events-count');

    if (Array.isArray(data.events) && data.events.length > 0) {
      eventsTrack.replaceChildren(...data.events.map(renderEventCard));
      eventsCount.textContent = `${data.events.length}건`;
      eventsSection.hidden = false;
    } else {
      eventsSection.hidden = true;
      eventsTrack.replaceChildren();
    }

    const articlesTrack = document.getElementById('articles-track');
    const articleCards = (data.articles || []).slice(0, 20).map(renderArticleCard);
    if (data.moreArticlesCard) {
      articleCards.push(renderMoreArticlesCard(data.moreArticlesCard));
    }
    articlesTrack.replaceChildren(...articleCards);

    const introTrack = document.getElementById('intro-track');
    introTrack.replaceChildren(...(data.intro || []).map(renderIntroCard));
  } catch (err) {
    const articlesTrack = document.getElementById('articles-track');
    articlesTrack.replaceChildren(
      renderMoreArticlesCard({
        title: '더 많은 콘텐트 보러가기',
        description: '현재 콘텐트를 불러오는 데 일시적인 문제가 있습니다. 홈페이지에서 바로 확인하세요.',
        url: 'https://www.joongang.co.kr/plus',
      }),
    );
    console.error('Feed load error:', err);
  }
}

init();
