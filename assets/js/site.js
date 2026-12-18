import { h, youtubeId, coverUrl, safeUrl, safeTone, monthYear } from './lib.js';

const $ = (id) => document.getElementById(id);
const alt = (p) => [p.title, p.place].filter(Boolean).join(', ') || 'Photograph';

const photoImg = (p, sizes, eager) => h('img', {
  srcset: p.thumb ? `${p.thumb} ${p.tw}w, ${p.src} ${p.w}w` : null,
  sizes: p.thumb ? sizes : null,
  src: p.src, alt: alt(p), width: p.w, height: p.h,
  loading: eager ? 'eager' : 'lazy', fetchpriority: eager ? 'high' : null, decoding: 'async',
});
const caption = (p) => h('figcaption', {}, p.title || null, p.place ? h('span', {}, p.place) : null);

/* ---------- The room takes on the light of whatever is on screen ---------- */
const light = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) {
    document.documentElement.style.setProperty('--room', `color-mix(in srgb, #18191b 80%, ${e.target.dataset.tone})`);
  }
}, { rootMargin: '-49% 0px -49% 0px' });
function lit(el, tone) { el.dataset.tone = safeTone(tone); light.observe(el); return el; }

/* ---------- Photographs ---------- */
const ALL = 'All photographs';

/** Hang photos in rows of 1, 2, 3, 2. Each row shares one height and nothing is cropped. */
function hang(photos, open) {
  const counts = [1, 2, 3, 2], rows = [];
  for (let i = 0, k = 0; i < photos.length; k++) {
    const group = photos.slice(i, i += counts[k % 4]);
    const sum = group.reduce((s, p) => s + p.w / p.h, 0);
    const tall = group.length === 2 && group.every((p) => p.h > p.w);
    rows.push(h('div', { class: `row${group.length === 1 ? ' solo' : ''}${tall ? ' tall' : ''}`, vars: { '--sum': sum } },
      group.map((p) => lit(h('figure', { class: p.h > p.w ? 'p' : null, vars: { '--r': p.w / p.h } },
        h('button', { type: 'button', 'aria-label': `View ${alt(p)}`, onclick: () => open(p) },
          photoImg(p, `(max-width:800px) 100vw, ${Math.round(88 * (p.w / p.h) / sum)}vw`)), caption(p)), p.tone))));
  }
  return rows;
}

function showPhotos(data, category) {
  const all = category === ALL;
  const list = all ? data.photos : data.photos.filter((p) => p.category === category);
  const first = (all && list.find((p) => p.id === data.site.opening)) || list.find((p) => p.w > p.h * 1.2);
  const rest = list.filter((p) => p !== first);
  const order = first ? [first, ...rest] : rest;
  const open = (p) => view(order, order.indexOf(p));
  const parts = [];
  if (first) parts.push(lit(h('figure', { class: 'opening', vars: { '--focus': { left: '5%', right: '95%' }[first.focus] || '50%' } },
    h('button', { type: 'button', 'aria-label': `View ${alt(first)}`, onclick: () => open(first) }, photoImg(first, '100vw', true)),
    caption(first)), first.tone));
  if (rest.length) parts.push(h('div', { class: `wall${first ? '' : ' first'}` }, hang(rest, open)));
  if (!order.length) parts.push(h('p', { class: 'wall empty' }, 'Photographs are on their way.'));
  $('gallery').replaceChildren(...parts);
}

/* ---------- Viewer ---------- */
let set = [], at = 0;
function view(list, i) { set = list; show(i); if (!$('viewer').open) $('viewer').showModal(); }
function show(i) {
  at = (i + set.length) % set.length;
  const p = set[at];
  $('viewer-img').src = p.src;
  $('viewer-img').alt = alt(p);
  $('viewer-cap').replaceChildren(...caption(p).childNodes);
  $('prev').hidden = $('next').hidden = set.length < 2;
  if (set.length > 1) new Image().src = set[(at + 1) % set.length].src;
}
$('prev').onclick = () => show(at - 1);
$('next').onclick = () => show(at + 1);
$('close').onclick = () => $('viewer').close();
$('viewer').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') show(at - 1);
  if (e.key === 'ArrowRight') show(at + 1);
});
$('viewer').addEventListener('click', (e) => { if (e.target.className === 'stage') $('viewer').close(); });
let from = null;
$('viewer-img').addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
$('viewer-img').addEventListener('touchend', (e) => {
  if (from == null || set.length < 2 || (window.visualViewport?.scale ?? 1) > 1.05) return;
  const d = e.changedTouches[0].clientX - from;
  if (Math.abs(d) > 50) show(at + (d < 0 ? 1 : -1));
});

/* ---------- Films. The YouTube player loads only after someone presses play ---------- */
function screen(item) {
  const id = youtubeId(item.youtube);
  const img = h('img', { src: coverUrl(item), alt: '', loading: 'lazy', decoding: 'async' });
  if (!id) return h('div', { class: 'screen' }, img);
  const btn = h('button', { type: 'button', class: 'screen', 'aria-label': `Play ${item.title}` }, img, h('span', { class: 'play box' }, 'Play'));
  btn.onclick = () => {
    const frame = h('iframe', {
      src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`, title: item.title,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin',
    });
    btn.replaceWith(frame);
    frame.focus();
  };
  return btn;
}
const film = (f) => lit(h('article', { class: `film ${f.shape === 'tall' ? '' : 'wide'}` }, screen(f),
  h('div', { class: 'text' }, h('h3', {}, f.title), h('p', {}, [f.note, monthYear(f.date)].filter(Boolean).join(' ')))), f.tone);

function showFilms(films) {
  for (const [id, list] of [['reel', films.filter((f) => f.shape !== 'tall')], ['shorts', films.filter((f) => f.shape === 'tall')]]) {
    $(id).replaceChildren(...list.map(film));
    $(id).hidden = !list.length;
  }
  hideIf('films', !films.length);
}

/* ---------- Travel ---------- */
function showTravels(data) {
  $('stops').replaceChildren(...data.travels.map((t, i) => {
    const photos = (t.photos || []).map((id) => data.photos.find((p) => p.id === id)).filter(Boolean);
    const cover = coverUrl(t) || photos[0]?.src;
    return lit(h('details', { class: 'stop', name: 'travel', open: i === 0 },
      h('summary', {},
        h('div', {}, h('h3', {}, t.title), h('p', {}, [t.place, monthYear(t.date)].filter(Boolean).join(', '))),
        cover ? h('img', { src: cover, alt: '', loading: 'lazy' }) : null),
      h('div', { class: 'inside' },
        coverUrl(t) ? h('div', { class: 'film' }, screen(t)) : null,
        t.text ? h('p', {}, t.text) : null,
        photos.length ? hang(photos, (p) => view(photos, photos.indexOf(p))) : null)), t.tone);
  }));
  hideIf('travel', !data.travels.length);
}

function hideIf(id, empty) {
  $(id).hidden = empty;
  document.querySelector(`header a[href="#${id}"]`).parentElement.hidden = empty;
}

/* ---------- Start ---------- */
try {
  const res = await fetch('content/site.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`content/site.json: ${res.status}`);
  const data = await res.json();

  const names = [...new Set(data.photos.map((p) => p.category).filter(Boolean))].sort();
  const pick = $('category');
  pick.replaceChildren(...[ALL, ...names].map((n) => h('option', { value: n }, n)));
  pick.parentElement.hidden = names.length < 2;
  pick.onchange = () => {
    showPhotos(data, pick.value);
    if (scrollY > innerHeight * 0.3) $('photographs').scrollIntoView();
  };

  showPhotos(data, ALL);
  showFilms(data.films);
  showTravels(data);
  $('about-text').replaceChildren(...data.site.about.split(/\n\s*\n/).map((t) => h('p', {}, t)));
  $('links').replaceChildren(...data.site.links.filter((l) => safeUrl(l.url)).map((l) =>
    h('li', {}, h('a', { href: safeUrl(l.url), rel: 'me noopener', target: '_blank' }, l.label))));
  $('copyright').textContent = `© ${new Date().getFullYear()} ${data.site.name}`;

  const nav = new IntersectionObserver((es) => es.forEach((e) => {
    const a = document.querySelector(`header a[href="#${e.target.id}"]`);
    if (e.isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  }), { rootMargin: '-50% 0px -50% 0px' });
  document.querySelectorAll('main section').forEach((s) => nav.observe(s));
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
} catch (err) {
  console.error(err);
  $('gallery').replaceChildren(h('p', { class: 'wall first' }, 'The photographs could not be loaded. Please refresh the page.'));
}
