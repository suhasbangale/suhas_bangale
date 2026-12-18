import { h, youtubeId, coverUrl, safeUrl, monthYear } from './lib.js?v=mxt5zjun';

const $ = (id) => document.getElementById(id);
const alt = (p) => [p.title, p.place].filter(Boolean).join(', ') || 'Photograph';

const photoImg = (p, sizes, eager) => h('img', {
  srcset: p.thumb ? `${p.thumb} ${p.tw}w, ${p.src} ${p.w}w` : null,
  sizes: p.thumb ? sizes : null,
  src: p.src, alt: alt(p), width: p.w, height: p.h,
  loading: eager ? 'eager' : 'lazy', fetchpriority: eager ? 'high' : null, decoding: 'async',
});
const num = (n) => String(n).padStart(2, '0');
const caption = (p) => h('figcaption', {}, p.title ? h('h3', {}, p.title) : null, p.place ? h('span', { class: 'place' }, p.place) : null);
const head = (n, label) => h('div', { class: 'head mono' }, h('span', { class: 'chip' }, num(n)), h('span', {}, label || ''));

/* ---------- Opening ---------- */
function showOpening(data, opening) {
  const ring = (cls, r, vars = {}) => h('div', { class: `ring ${cls}`, vars: { '--r': r, ...vars } });
  const others = data.photos.filter((p) => p !== opening);
  const tiles = (others.length ? others : data.photos).slice(0, 8);
  $('sky').replaceChildren(
    ring('dash', 'calc(var(--r1)*.72)'), ring('ticks', 'calc(var(--r1)*.88)'), ring('ticks', 'calc(var(--r2)*1.12)'),
    ring('arc', 'var(--r1)', { '--from': '200deg', '--t': '90s' }), ring('arc', 'var(--r2)', { '--from': '20deg', '--t': '140s' }),
    // Photographs alternate between the inner and outer orbit, evenly spaced on each.
    ...tiles.map((p, i) => {
      const outer = i % 2, each = outer ? Math.floor(tiles.length / 2) : Math.ceil(tiles.length / 2);
      return h('div', { class: 'tile', vars: { '--a': `calc(${(i >> 1) * 360 / each + (outer ? 8 : 32)}deg + var(--start))`, '--r': `var(--r${outer + 1})`, '--t': outer ? '260s' : '180s' } },
        h('img', { src: p.thumb || p.src, alt: '', decoding: 'async' }));
    }));
  $('lead').textContent = data.site.about.split(/\n\s*\n/)[0];
  const count = (n, one, many) => n ? h('span', {}, `${n} ${n === 1 ? one : many}`) : null;
  $('counts').replaceChildren(...[count(data.photos.length, 'photograph', 'photographs'), count(data.films.length, 'film', 'films'), count(data.travels.length, 'journey', 'journeys')].filter(Boolean));
  if (opening) $('opening').replaceChildren(h('figure', { class: 'opening', vars: { '--focus': { left: '5%', right: '95%' }[opening.focus] || '50%' } },
    h('button', { type: 'button', 'aria-label': `View ${alt(opening)}`, onclick: () => view(data.photos, data.photos.indexOf(opening)) }, photoImg(opening, '100vw', true)),
    caption(opening)));
}

/* ---------- Photographs ---------- */
const ALL = 'All';
const ratio = (p) => p.w / p.h;

/** Fill rows of cells. Each row shares one height and nothing is cropped. `end` fills a short last row. */
function hang(photos, open, end) {
  const rows = [];
  let row = [], sum = 0;
  const close = () => { if (row.length) rows.push({ row, sum }); row = []; sum = 0; };
  for (const p of photos) {
    // Start a new row rather than squeeze a photograph into a sliver.
    if (sum >= 1.5 && Math.min(...row.map(ratio), ratio(p)) / (sum + ratio(p)) < .16) close();
    row.push(p);
    sum += ratio(p);
    if (sum >= 2.1) close();
  }
  const short = sum > 0;
  close();
  let n = 0;
  return rows.map(({ row, sum }, i) => {
    const spare = short && i === rows.length - 1 ? 2.6 - sum : 0;
    return h('div', { class: 'row' },
      row.map((p) => h('figure', { vars: { '--r': ratio(p) } }, head(++n, p.category),
        h('button', { type: 'button', 'aria-label': `View ${alt(p)}`, onclick: () => open(p) },
          photoImg(p, `(max-width:800px) 100vw, ${Math.round(84 * ratio(p) / (sum + spare))}vw`)), caption(p))),
      spare ? h('div', { class: 'more', vars: { '--r': spare } }, end) : null);
  });
}

function showPhotos(data, category, opening) {
  const list = category === ALL ? data.photos.filter((p) => p !== opening) : data.photos.filter((p) => p.category === category);
  const follow = data.site.links.find((l) => /instagram/i.test(l.url) && safeUrl(l.url));
  const end = follow ? [h('h3', {}, 'More on ', h('em', {}, 'Instagram'), '.'), h('a', { class: 'box out', href: safeUrl(follow.url), target: '_blank', rel: 'noopener' }, 'Follow')] : null;
  $('gallery').replaceChildren(...(list.length ? hang(list, (p) => view(list, list.indexOf(p)), end)
    : [h('p', { class: 'empty' }, 'More photographs are on their way.')]));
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
  const btn = h('button', { type: 'button', class: 'screen', 'aria-label': `Play ${item.title}` }, img, h('span', { class: 'play box solid' }, 'Play'));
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
const film = (f, i) => h('article', { class: `film ${f.shape === 'tall' ? '' : 'wide'}` }, head(i + 1, monthYear(f.date)), screen(f),
  h('div', { class: 'text' }, h('h3', {}, f.title), f.note ? h('p', {}, f.note) : null));

function showFilms(films) {
  for (const [id, list] of [['reel', films.filter((f) => f.shape !== 'tall')], ['shorts', films.filter((f) => f.shape === 'tall')]]) {
    $(id).replaceChildren(...list.map((f) => film(f, films.indexOf(f))));
    $(id).hidden = !list.length;
  }
  $('films').hidden = !films.length;
}

/* ---------- Travel ---------- */
function showTravels(data) {
  $('stops').replaceChildren(...data.travels.map((t, i) => {
    const photos = (t.photos || []).map((id) => data.photos.find((p) => p.id === id)).filter(Boolean);
    const cover = coverUrl(t) || photos[0]?.src;
    return h('details', { class: 'stop', name: 'travel', open: i === 0 },
      h('summary', {}, h('span', { class: 'chip' }, num(i + 1)),
        h('div', {}, h('h3', {}, t.title), h('p', {}, [t.place, monthYear(t.date)].filter(Boolean).join(', '))),
        cover ? h('img', { src: cover, alt: '', loading: 'lazy' }) : null),
      h('div', { class: 'inside' },
        coverUrl(t) ? h('div', { class: 'film' }, screen(t)) : null,
        t.text ? h('p', {}, t.text) : null,
        photos.length ? hang(photos, (p) => view(photos, photos.indexOf(p))) : null));
  }));
  $('travel').hidden = !data.travels.length;
}

/* ---------- Menu on small screens ---------- */
const menu = (open) => $('menu').setAttribute('aria-expanded', String(open));
$('menu').onclick = () => menu($('menu').getAttribute('aria-expanded') !== 'true');
$('nav').addEventListener('click', (e) => { if (e.target.closest('a')) menu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') menu(false); });

/* ---------- Start ---------- */
try {
  const res = await fetch('content/site.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`content/site.json: ${res.status}`);
  const data = await res.json();

  showFilms(data.films);
  showTravels(data);
  $('about-text').replaceChildren(...data.site.about.split(/\n\s*\n/).map((t) => h('p', {}, t)));
  const links = data.site.links.filter((l) => safeUrl(l.url));
  const link = (l, cls) => h('a', { class: `out ${cls}`, href: safeUrl(l.url), rel: 'me noopener', target: '_blank' }, l.label);
  $('links').replaceChildren(...links.map((l) => h('li', {}, link(l, ''))));
  $('copyright').textContent = `© ${new Date().getFullYear()} ${data.site.name}`;
  const insta = links.find((l) => /instagram/i.test(l.url)), tube = links.find((l) => /youtube|youtu\.be/i.test(l.url));
  $('social').replaceChildren(...[insta && link(insta, ''), tube && link({ ...tube, label: 'YouTube' }, 'main')].filter(Boolean));

  const opening = data.photos.find((p) => p.id === data.site.opening) || data.photos.find((p) => p.w > p.h * 1.2);
  showOpening(data, opening);
  const names = [...new Set(data.photos.map((p) => p.category).filter(Boolean))].sort();
  const choose = (name) => {
    for (const b of $('filter').children) b.setAttribute('aria-pressed', String(b.value === name));
    showPhotos(data, name, opening);
  };
  $('filter').replaceChildren(...[ALL, ...names].map((n) => h('button', { type: 'button', value: n, onclick: () => {
    choose(n);
    if ($('photographs').getBoundingClientRect().top < 0) $('photographs').scrollIntoView();
  } }, n)));
  $('filter').hidden = !names.length;
  choose(names.includes(data.site.start) ? data.site.start : ALL);

  // Number the sections that are showing, and drop links to empty ones.
  const sections = ['photographs', 'films', 'travel', 'about'].map($).filter((s) => !s.hidden);
  sections.forEach((s, i) => { const t = s.querySelector('.strip span'); t.textContent = `${num(i + 1)} / ${t.textContent.split(' / ')[1]}`; });
  const jumps = [...document.querySelectorAll('#sections a, #rail a')];
  for (const a of jumps) a.hidden = $(a.hash.slice(1)).hidden;
  const spy = () => {
    const here = [$('top'), ...sections].filter((s) => s.getBoundingClientRect().top <= innerHeight * .4).pop()?.id;
    for (const a of jumps) {
      if (a.hash === `#${here}`) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    // The index steps aside while the full-width photograph passes behind it.
    const photo = $('opening').getBoundingClientRect();
    $('rail').classList.toggle('away', photo.height > 0 && photo.top < innerHeight - 20 && photo.bottom > innerHeight * .55);
    $('rail').style.setProperty('--p', .995 * Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
  };
  let due = 0;
  const soon = () => { due ||= requestAnimationFrame(() => { due = 0; spy(); }); };
  addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon);
  spy();

  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
} catch (err) {
  console.error(err);
  $('gallery').replaceChildren(h('p', { class: 'empty' }, 'The photographs could not be loaded. Please refresh the page.'));
}
