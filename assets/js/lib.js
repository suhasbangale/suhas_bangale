// Shared by the public site and the admin page.

/** Tiny DOM builder. Strings always become text nodes, so content can never inject markup. */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) el.style.setProperty(n, x);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}

/** Accepts any YouTube link (watch, shorts, youtu.be, embed, live) or a bare id. */
export function youtubeId(input) {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/);
  return m ? m[1] : null;
}

/** YouTube's own thumbnail names. oardefault is the vertical cover of a Short, and maxres1 to maxres3 are clean frames taken from the video. */
export const YT_COVERS = ['oardefault', 'maxresdefault', 'maxres1', 'maxres2', 'maxres3', 'hqdefault'];
export const ytCover = (id, name) => `https://i.ytimg.com/vi/${id}/${name}.jpg`;

/** A cover is either a file in media/ or one of YT_COVERS. */
export function coverUrl(item) {
  const c = item.cover || '';
  if (c.startsWith('media/')) return c;
  const id = youtubeId(item.youtube);
  return id ? ytCover(id, YT_COVERS.includes(c) ? c : 'hqdefault') : '';
}

export function safeUrl(u) {
  try {
    const x = new URL(u);
    return ['https:', 'http:', 'mailto:'].includes(x.protocol) ? x.href : null;
  } catch { return null; }
}

export const safeTone = (t) => (/^#[0-9a-f]{6}$/i.test(t || '') ? t : '#18191b');

/** Dates are stored as YYYY-MM-DD and shown as "Aug 2026", with no time zone shift. */
export function monthYear(d) {
  const m = /^(\d{4})-(\d\d)/.exec(d || '');
  return m ? new Date(+m[1], +m[2] - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '';
}
