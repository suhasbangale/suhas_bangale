// Saves several files to the repository as one commit, using GitHub's REST API.
export const REPO = { owner: 'suhasbangale', name: 'suhas_bangale', branch: 'main' };
export const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
export const CONTENT = 'content/site.json';

const API = `${LOCAL ? '/api' : 'https://api.github.com'}/repos/${REPO.owner}/${REPO.name}`;
let token = null;
export const setToken = (t) => { token = t; };

async function call(path, { method = 'GET', body, raw } = {}) {
  let res;
  try {
    res = await fetch(API + path, {
      method,
      cache: 'no-store',
      headers: {
        Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('GitHub could not be reached. Check your connection and try again.');
  }
  if (!res.ok) {
    const { message = '' } = await res.json().catch(() => ({}));
    const why = {
      401: 'GitHub did not accept this token. It may be mistyped or expired.',
      403: 'This token is not allowed to do that. It needs Contents set to Read and write.',
      404: `This token cannot see ${REPO.owner}/${REPO.name}. Give it access to that repository.`,
    }[res.status];
    throw Object.assign(new Error(why || `GitHub said: ${message || res.status}`), { status: res.status });
  }
  return raw ? res.text() : res.json();
}

const headSha = async () => (await call(`/git/ref/heads/${REPO.branch}`)).object.sha;
const readContent = (sha) => call(`/contents/${CONTENT}?ref=${sha}`, { raw: true });

/** Checks access and returns the text of the content file as it is on GitHub right now. */
export async function load() {
  const repo = await call('');
  if (!repo.permissions?.push) throw new Error('This token can only read. It needs Contents set to Read and write.');
  return readContent(await headSha());
}

const base64 = (blob) => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(r.result.slice(r.result.indexOf(',') + 1));
  r.onerror = () => fail(r.error);
  r.readAsDataURL(blob);
});

/**
 * files: [{ path, blob }], removed: [path], text: new content file, was: the text we started from.
 * Nothing on the site changes until the very last call, so a failure part way is harmless.
 */
export async function publish({ files, removed, text, was, message, progress }) {
  const head = await headSha();
  if ((await readContent(head)) !== was) {
    throw new Error('The site was changed somewhere else since you opened this page. Copy anything you need, then reload to continue from the latest version.');
  }
  const tree = [{ path: CONTENT, mode: '100644', type: 'blob', content: text }];
  for (const [i, f] of files.entries()) {
    progress(`Uploading ${i + 1} of ${files.length}`);
    const { sha } = await call('/git/blobs', { method: 'POST', body: { content: await base64(f.blob), encoding: 'base64' } });
    tree.push({ path: f.path, mode: '100644', type: 'blob', sha });
  }
  for (const path of removed) tree.push({ path, mode: '100644', type: 'blob', sha: null });
  progress('Saving');
  const base = (await call(`/git/commits/${head}`)).tree.sha;
  const made = await call('/git/trees', { method: 'POST', body: { base_tree: base, tree } });
  const commit = await call('/git/commits', { method: 'POST', body: { message, tree: made.sha, parents: [head] } });
  await call(`/git/refs/heads/${REPO.branch}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
}
