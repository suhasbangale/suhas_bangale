import { h, youtubeId, YT_COVERS, ytCover, coverUrl, safeUrl } from './lib.js';
import { REPO, LOCAL, setToken, load, publish } from './github.js';

const $ = (id) => document.getElementById(id);
const KEY = 'bysuhasbangale-token';
const SIZES = { full: 2400, thumb: 900 };

let saved = '';            // content file text as last loaded or published
let data = null;           // what is being edited
let tab = 'photos';
let busy = false;
const pending = new Map(); // path -> { blob, url } for new images not yet published
const previews = new Map(); // path -> object URL, kept after publishing until the live site catches up

const toText = (d) => `${JSON.stringify(d, null, 2)}\n`;
const changed = () => data && toText(data) !== toText(JSON.parse(saved));
const imgSrc = (path) => previews.get(path) || path;
const uid = (name) => `${(name || 'item').toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item'}-${crypto.randomUUID().slice(0, 6)}`;

/* ---------- Sign in ---------- */
const stored = () => sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
function forget() { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); setToken(null); }

async function start(token) {
  setToken(token);
  saved = await load();
  data = JSON.parse(saved);
  $('signin').hidden = true;
  $('editor').hidden = false;
  $('signout').hidden = LOCAL;
  render();
}

$('signin-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const token = $('token').value.trim();
  $('signin-error').textContent = '';
  $('signin-button').disabled = true;
  try {
    await start(token);
    ($('remember').checked ? localStorage : sessionStorage).setItem(KEY, token);
    $('token').value = '';
  } catch (err) {
    forget();
    $('signin-error').textContent = err.message;
  }
  $('signin-button').disabled = false;
});
$('signout').onclick = () => {
  if (changed() && !confirm('You have changes that are not published. Sign out and lose them?')) return;
  data = null;
  forget();
  location.reload();
};

/* ---------- Images: resized here, which also strips GPS and other hidden data ---------- */
async function toBlob(bitmap, longest, quality) {
  const k = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const c = h('canvas', { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  const make = (type) => new Promise((done) => c.toBlob(done, type, quality));
  let blob = await make('image/webp');
  if (blob?.type !== 'image/webp') blob = await make('image/jpeg'); // Safari cannot write WebP
  if (!blob) throw new Error('could not be resized');
  return { blob, w: c.width, h: c.height, ext: blob.type === 'image/webp' ? 'webp' : 'jpg' };
}
function averageTone(source) {
  const c = h('canvas', { width: 8, height: 8 });
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, 8, 8);
  const px = ctx.getImageData(0, 0, 8, 8).data;
  return `#${[0, 1, 2].map((o) => {
    let s = 0;
    for (let i = o; i < px.length; i += 4) s += px[i];
    return Math.round(s / 64).toString(16).padStart(2, '0');
  }).join('')}`;
}
function hold(path, blob) {
  const url = URL.createObjectURL(blob);
  pending.set(path, blob);
  previews.set(path, url);
}
async function importPhoto(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const id = uid(file.name);
  const full = await toBlob(bitmap, SIZES.full, 0.86);
  const thumb = await toBlob(bitmap, SIZES.thumb, 0.8);
  const photo = { id, src: `media/photos/${id}.${full.ext}`, thumb: `media/photos/${id}-small.${thumb.ext}`, tw: thumb.w, w: full.w, h: full.h, tone: averageTone(bitmap), title: '', place: '', category: '' };
  bitmap.close();
  hold(photo.src, full.blob);
  hold(photo.thumb, thumb.blob);
  return photo;
}
async function addPhotos(fileList) {
  const added = [], failed = [];
  busy = true;
  for (const [i, file] of [...fileList].entries()) {
    bar(`Preparing ${i + 1} of ${fileList.length}`);
    try { added.push(await importPhoto(file)); } catch (err) { console.error(err); failed.push(file.name); }
  }
  busy = false;
  data.photos.unshift(...added);
  render();
  if (failed.length) alert(`These files could not be opened: ${failed.join(', ')}.\n\nIf they are HEIC photos from an iPhone, export them as JPEG first, or add them from the phone itself.`);
}

/* ---------- YouTube ---------- */
async function videoTitle(id) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);
    return r.ok ? (await r.json()).title.replace(/\s*#\S+/g, '').trim() : '';
  } catch { return ''; }
}
const exists = (src) => new Promise((done) => {
  const i = new Image();
  i.onload = () => done(i.naturalWidth > 120); // YouTube's "missing" picture is 120 px wide
  i.onerror = () => done(false);
  i.src = src;
});
async function newVideo(input) {
  const id = youtubeId(input);
  if (!id) throw new Error('That does not look like a YouTube link.');
  const shape = input.includes('/shorts/') ? 'tall' : 'wide';
  const best = shape === 'tall' ? 'oardefault' : 'maxresdefault';
  const [title, found] = await Promise.all([videoTitle(id), exists(ytCover(id, best))]);
  return { id: uid(title || id), youtube: id, title: title || 'Untitled', date: '', cover: found ? best : 'hqdefault', shape, tone: '#18191b' };
}

/* ---------- Form pieces ---------- */
function field(obj, key, label, props = {}) {
  const { area, full, options, ...rest } = props;
  const on = { oninput: (e) => { obj[key] = e.target.value; bar(); } };
  let el;
  if (options) {
    el = h('select', { onchange: on.oninput }, options.map(([v, t]) => h('option', { value: v }, t)));
  } else el = h(area ? 'textarea' : 'input', { ...on, ...rest });
  el.value = obj[key] || '';
  return h('label', { class: full || area ? 'full' : null }, label, el);
}

let dragged = null;
function card(list, item, image, fields, extra = []) {
  const i = list.indexOf(item);
  const move = (to) => { list.splice(i, 1); list.splice(to, 0, item); render(); };
  const img = h('img', { src: image || 'assets/icon.svg', alt: '', draggable: true, title: 'Drag to reorder', loading: 'lazy' });
  const el = h('article', { class: 'card' }, img, h('div', { class: 'fields' }, fields.filter(Boolean)),
    h('div', { class: 'actions' }, extra,
      h('button', { class: 'box quiet', onclick: () => move(i - 1), disabled: i === 0 }, 'Move up'),
      h('button', { class: 'box quiet', onclick: () => move(i + 1), disabled: i === list.length - 1 }, 'Move down'),
      h('button', { class: 'box quiet', onclick: () => { list.splice(i, 1); render(); } }, 'Remove')));
  img.addEventListener('dragstart', (e) => { dragged = { list, item }; e.dataTransfer.setDragImage(el, 20, 20); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
  img.addEventListener('dragend', () => { dragged = null; el.classList.remove('dragging'); });
  el.addEventListener('dragover', (e) => { if (dragged?.list === list && dragged.item !== item) { e.preventDefault(); el.classList.add('target'); } });
  el.addEventListener('dragleave', () => el.classList.remove('target'));
  el.addEventListener('drop', (e) => {
    if (dragged?.list !== list) return;
    e.preventDefault();
    const to = list.indexOf(item);
    list.splice(list.indexOf(dragged.item), 1);
    list.splice(to, 0, dragged.item);
    render();
  });
  return el;
}

/** Choose a cover: one of YouTube's frames, or any photograph already in the gallery. */
function coverPicker(item) {
  const box = h('div', { class: 'covers' });
  const draw = (names) => box.replaceChildren(...names.map((n) => h('button', {
    type: 'button', 'aria-pressed': String(item.cover === n), 'aria-label': 'Use this cover',
    onclick: () => { item.cover = n; render(); },
  }, h('img', { src: n.startsWith('media/') ? imgSrc(n) : ytCover(item.youtube, n), alt: '' }))));
  const own = item.cover?.startsWith('media/') ? [item.cover] : [];
  draw([...own, item.cover].filter((n, i, a) => n && a.indexOf(n) === i));
  if (item.youtube) {
    Promise.all(YT_COVERS.map(async (n) => (await exists(ytCover(item.youtube, n))) && n))
      .then((found) => { const ok = found.filter(Boolean); draw([...own, ...(ok.length > 1 ? ok.filter((n) => n !== 'hqdefault' || item.cover === n) : ok)]); });
  }
  const pick = h('select', { onchange: (e) => { if (e.target.value) { const p = data.photos.find((x) => x.id === e.target.value); item.cover = p.src; item.tone = p.tone; render(); } } },
    h('option', { value: '' }, 'Choose from photographs'), data.photos.map((p) => h('option', { value: p.id }, p.title || p.id)));
  return [h('div', { class: 'full' }, h('label', {}, 'Cover'), box), h('label', { class: 'full' }, 'Or use a photograph as the cover', pick)];
}

function videoAdder(button, make) {
  const input = h('input', { id: 'video-url', type: 'text', inputmode: 'url', autocomplete: 'off', required: true, placeholder: 'https://www.youtube.com/watch?v=...' });
  const error = h('p', { class: 'error', role: 'alert' });
  const form = h('form', { class: 'add' }, h('label', {}, 'YouTube link', input), h('button', { class: 'box solid' }, button));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    try { make(await newVideo(input.value)); render(); } catch (err) { error.textContent = err.message; }
  });
  return [form, error];
}

/* ---------- Panels ---------- */
const panels = {
  photos() {
    const input = h('input', { type: 'file', id: 'files', class: 'sr', multiple: true, accept: 'image/jpeg,image/png,image/webp,image/avif', onchange: (e) => addPhotos(e.target.files) });
    const drop = h('div', { class: 'drop' }, h('label', { class: 'box solid', for: 'files' }, 'Add photographs'), input,
      h('p', {}, 'Or drop them here. They are resized for the web, and location data is removed.'));
    drop.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); drop.classList.add('over'); } });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); addPhotos(e.dataTransfer.files); } });
    return [drop, h('div', { class: 'cards' }, data.photos.map((p) => {
      const opens = data.site.opening === p.id;
      return card(data.photos, p, imgSrc(p.thumb || p.src), [
        field(p, 'title', 'Title'), field(p, 'place', 'Place'), field(p, 'category', 'Category', { list: 'categories' }),
        opens && field(p, 'focus', 'Keep in view on phones', { options: [['', 'Centre'], ['left', 'Left side'], ['right', 'Right side']] }),
      ], [h('button', { class: `box ${opens ? 'solid' : 'quiet'}`, 'aria-pressed': String(opens), onclick: () => { data.site.opening = p.id; render(); } }, opens ? 'Opening photo' : 'Set as opening')]);
    }))];
  },
  films() {
    return [...videoAdder('Add film', (v) => data.films.unshift({ ...v, note: '' })),
      h('p', { class: 'note' }, 'The first wide film is shown largest. Vertical films go in the strip below it.'),
      h('div', { class: 'cards' }, data.films.map((f) => card(data.films, f, imgSrc(coverUrl(f)), [
        field(f, 'title', 'Title'), field(f, 'date', 'Date', { type: 'date' }),
        field(f, 'shape', 'Shape', { options: [['wide', 'Wide'], ['tall', 'Vertical']] }),
        field(f, 'note', 'Short note', { full: true }), ...coverPicker(f)])))];
  },
  travels() {
    const blank = () => { data.travels.unshift({ id: uid('journey'), title: 'New journey', place: '', date: '', youtube: '', cover: '', text: '', photos: [], tone: '#18191b' }); render(); };
    return [...videoAdder('Add journey', ({ shape, ...v }) => data.travels.unshift({ ...v, place: '', text: '', photos: [] })),
      h('p', { class: 'note' }, 'A journey can also be photographs and words only. ', h('button', { class: 'box quiet', onclick: blank }, 'Add one without a video')),
      h('div', { class: 'cards' }, data.travels.map((t) => card(data.travels, t, imgSrc(coverUrl(t)), [
        field(t, 'title', 'Title'), field(t, 'place', 'Place'), field(t, 'date', 'Date', { type: 'date' }),
        field(t, 'text', 'Story', { area: true, rows: 4 }), ...coverPicker(t),
        h('div', { class: 'full' }, h('label', {}, 'Photographs from this journey'), h('div', { class: 'covers' }, data.photos.map((p) => h('button', {
          type: 'button', 'aria-pressed': String(t.photos.includes(p.id)), 'aria-label': p.title || p.id,
          onclick: (e) => {
            t.photos = t.photos.includes(p.id) ? t.photos.filter((x) => x !== p.id) : [...t.photos, p.id];
            e.currentTarget.setAttribute('aria-pressed', String(t.photos.includes(p.id)));
            bar();
          },
        }, h('img', { src: imgSrc(p.thumb || p.src), alt: '', loading: 'lazy' })))))])))];
  },
  site() {
    const s = data.site;
    return [h('div', { class: 'fields' }, field(s, 'name', 'Name in the footer', { full: true }), field(s, 'about', 'About. Leave an empty line between paragraphs.', { area: true, rows: 9 })),
      h('h2', {}, 'Links'),
      h('p', { class: 'note' }, 'Links start with https://. For email, use mailto:you@example.com.'),
      h('div', { class: 'cards' }, s.links.map((l) => card(s.links, l, null, [field(l, 'label', 'Label'), field(l, 'url', 'Link', { type: 'url' })]))),
      h('p', {}, h('button', { class: 'box', onclick: () => { s.links.push({ label: '', url: '' }); render(); } }, 'Add link'))];
  },
};

function render() {
  const y = scrollY;
  for (const b of $('tabs').children) b.dataset.tab === tab ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
  $('categories').replaceChildren(...[...new Set(data.photos.map((p) => p.category).filter(Boolean))].sort().map((c) => h('option', { value: c })));
  $('panel').replaceChildren(...panels[tab]());
  scrollTo(0, y);
  bar();
}
$('tabs').onclick = (e) => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; render(); scrollTo(0, 0); } };

/* ---------- Publish ---------- */
function bar(message) {
  const dirty = changed();
  $('publish-bar').hidden = !dirty && !message;
  $('status').textContent = message || (dirty ? 'You have changes that are not published yet.' : '');
  $('publish').disabled = $('discard').disabled = busy;
  $('publish').hidden = $('discard').hidden = !dirty && !busy;
}

/** Every media file the content points to. */
function mediaIn(d) {
  return new Set([...d.photos.flatMap((p) => [p.src, p.thumb]), ...d.films.map((f) => f.cover), ...d.travels.map((t) => t.cover)]
    .filter((p) => p?.startsWith('media/')));
}

$('publish').onclick = async () => {
  if (busy) return;
  const bad = data.site.links.find((l) => !l.label || !safeUrl(l.url));
  if (bad) { tab = 'site'; render(); bar(`The link "${bad.label || 'without a label'}" needs a label and a full address.`); return; }
  busy = true;
  $('editor').inert = true;
  try {
    // Forget references to photographs that were removed.
    const ids = new Set(data.photos.map((p) => p.id));
    for (const t of data.travels) t.photos = t.photos.filter((id) => ids.has(id));
    const now = mediaIn(data), before = mediaIn(JSON.parse(saved)), text = toText(data);
    await publish({
      text, was: saved, message: 'Update portfolio from the admin page',
      files: [...pending].filter(([path]) => now.has(path)).map(([path, blob]) => ({ path, blob })),
      removed: [...before].filter((p) => !now.has(p)),
      progress: bar,
    });
    saved = text;
    pending.clear();
    busy = false;
    render();
    bar(LOCAL ? 'Saved to this folder. Commit and push to put it online.' : 'Published. It appears on your site in a minute or two.');
  } catch (err) {
    console.error(err);
    busy = false;
    bar(`Not published. ${err.message}`);
  }
  $('editor').inert = false;
};
$('discard').onclick = () => {
  if (!confirm('Discard every change since you last published?')) return;
  data = JSON.parse(saved);
  pending.clear();
  render();
};
addEventListener('beforeunload', (e) => { if (busy || changed()) e.preventDefault(); });

/* ---------- Start ---------- */
$('repo-name').textContent = `${REPO.owner}/${REPO.name}`;
$('token-link').href = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Portfolio admin', description: 'Publishes photographs and text to my portfolio', contents: 'write' })}`;
if (LOCAL || stored()) {
  try { await start(stored()); } catch (err) {
    if (err.status === 401) forget();
    $('signin').hidden = false;
    $('signin-error').textContent = err.message;
  }
} else $('signin').hidden = false;
