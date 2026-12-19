// Optional sync across devices. Progress is saved to a JSON file in a GitHub repo you choose,
// through the GitHub API, using a fine-grained token that you paste once per device.
// The token stays in this browser's localStorage and is never written to the repo.

const SYNC_KEY = 'edtech-research-sync-v1';

const Sync = {
  get() {
    try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || null; } catch (e) { return null; }
  },
  set(cfg) { localStorage.setItem(SYNC_KEY, JSON.stringify(cfg)); },
  clear() { try { localStorage.removeItem(SYNC_KEY); } catch (e) {} },
  ready() { const c = this.get(); return !!(c && c.repo && c.token); }
};

function b64enc(str) { return btoa(unescape(encodeURIComponent(str))); }
function b64dec(b64) { return decodeURIComponent(escape(atob(b64.replace(/\s/g, '')))); }

async function gh(cfg, method, path, body) {
  const res = await fetch('https://api.github.com' + path, {
    method,
    headers: Object.assign({
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + cfg.token,
      'X-GitHub-Api-Version': '2022-11-28'
    }, body ? { 'Content-Type': 'application/json' } : {}),
    body: body ? JSON.stringify(body) : undefined
  });
  let json = null;
  try { json = await res.json(); } catch (e) {}
  return { status: res.status, json };
}

function ghError(r) {
  if (r.status === 401) return 'GitHub rejected the token. Make a new one and paste it again.';
  if (r.status === 403) return 'The token is not allowed to do that. It needs "Contents: Read and write" on this repo.';
  if (r.status === 404) return 'GitHub could not find that repo or branch. Check the repo name, and that the token covers it.';
  if (r.status === 409 || r.status === 422) return 'Another device saved at the same moment. Try again.';
  return 'GitHub returned an error (' + r.status + ').';
}

// Make sure the progress branch exists. It is created from the default branch the first time.
async function ensureBranch(cfg) {
  const b = await gh(cfg, 'GET', '/repos/' + cfg.repo + '/branches/' + encodeURIComponent(cfg.branch));
  if (b.status === 200) return;
  if (b.status !== 404) throw new Error(ghError(b));
  const repo = await gh(cfg, 'GET', '/repos/' + cfg.repo);
  if (repo.status !== 200) throw new Error(ghError(repo));
  const def = repo.json.default_branch;
  const ref = await gh(cfg, 'GET', '/repos/' + cfg.repo + '/git/ref/heads/' + encodeURIComponent(def));
  if (ref.status !== 200) throw new Error(ghError(ref));
  const made = await gh(cfg, 'POST', '/repos/' + cfg.repo + '/git/refs', { ref: 'refs/heads/' + cfg.branch, sha: ref.json.object.sha });
  if (made.status !== 201) throw new Error(ghError(made));
}

// Returns {data, sha}. data is null when the file does not exist yet.
async function syncPull(cfg) {
  const url = '/repos/' + cfg.repo + '/contents/' + cfg.path.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(cfg.branch);
  let r = await gh(cfg, 'GET', url);
  if (r.status === 404) {
    await ensureBranch(cfg);
    r = await gh(cfg, 'GET', url);
    if (r.status === 404) return { data: null, sha: null };
  }
  if (r.status !== 200) throw new Error(ghError(r));
  let data = null;
  try { data = JSON.parse(b64dec(r.json.content)); } catch (e) { throw new Error('The progress file on GitHub is not valid. Fix or delete it, then sync again.'); }
  return { data, sha: r.json.sha };
}

async function syncPush(cfg, payload, sha) {
  const url = '/repos/' + cfg.repo + '/contents/' + cfg.path.split('/').map(encodeURIComponent).join('/');
  const body = {
    message: 'Update reading progress',
    content: b64enc(JSON.stringify(payload, null, 1) + '\n'),
    branch: cfg.branch
  };
  if (sha) body.sha = sha;
  const r = await gh(cfg, 'PUT', url, body);
  if (r.status !== 200 && r.status !== 201) { const e = new Error(ghError(r)); e.status = r.status; throw e; }
}

if (typeof module !== 'undefined') module.exports = { b64enc, b64dec };
