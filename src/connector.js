'use strict';
const { execFile } = require('node:child_process');

// Sprites connector discovery.
// Docs: https://docs.fly.io/sprites/concepts/connectors
// - Sprites 2 gateway: http://sprite.internal/v1/gateway/<provider>/<connection_id>/<path>
// - Sprites 1 gateway: https://api.sprites.dev/v1/gateway/<provider>/<connection_id>/<path>
// - Inside a Sprite: `sprite-env connectors find github` returns JSON with
//   connector.gateway_base_url when connected.
// - No Authorization header is sent. The gateway identifies the calling Sprite,
//   checks the access policy and attaches the stored GitHub credential.
// The GitHub connector is OAuth based, so Jubayer connects his existing free
// GitHub account in the Fly dashboard. No API key lives in this app or Sprite.

function runSpriteEnv(args, timeoutMs = 6000) {
  return new Promise(resolve => {
    execFile('sprite-env', args, { timeout: timeoutMs }, (err, stdout, stderr) => {
      if (err) return resolve({ ok: false, error: String(stderr || err.message || err).slice(0, 500) });
      resolve({ ok: true, stdout: String(stdout || '') });
    });
  });
}

function extractGatewayBaseUrl(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    const m = value.match(/https?:\/\/[^\s"']+\/v1\/gateway\/github\/[A-Za-z0-9_-]+/);
    return m ? m[0] : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) { const found = extractGatewayBaseUrl(item); if (found) return found; }
    return null;
  }
  if (typeof value === 'object') {
    if (typeof value.gateway_base_url === 'string' && value.gateway_base_url.includes('/github/')) return value.gateway_base_url.replace(/\/$/, '');
    for (const v of Object.values(value)) { const found = extractGatewayBaseUrl(v); if (found) return found; }
  }
  return null;
}

async function discoverGithubGateway(env = process.env, runner = runSpriteEnv, fetchImpl = fetch) {
  const override = env.SAFESTART_GITHUB_GATEWAY_BASE_URL || env.CONNECTOR_GATEWAY_URL;
  if (override) return { status: 'configured', source: 'env_override', gatewayBaseUrl: override.replace(/\/$/, '') };

  const found = await runner(['connectors', 'find', 'github']);
  if (found.ok && found.stdout.trim()) {
    try {
      const parsed = JSON.parse(found.stdout);
      const url = extractGatewayBaseUrl(parsed);
      if (url) return { status: 'connected', source: 'sprite-env connectors find github', gatewayBaseUrl: url };
      return { status: 'not_connected', source: 'sprite-env connectors find github', detail: 'GitHub connector was not reported as connected for this Sprite' };
    } catch {
      const url = extractGatewayBaseUrl(found.stdout);
      if (url) return { status: 'connected', source: 'sprite-env connectors find github', gatewayBaseUrl: url };
    }
  }

  // Gateway list fallback, only meaningful inside a Sprite.
  for (const base of ['http://sprite.internal/v1/gateway', 'https://api.sprites.dev/v1/gateway']) {
    try {
      const res = await fetchImpl(`${base}/list?provider=github`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      const url = extractGatewayBaseUrl(data);
      if (url) return { status: 'connected', source: `${base}/list?provider=github`, gatewayBaseUrl: url };
    } catch { /* outside a Sprite this is expected */ }
  }

  return {
    status: 'not_configured',
    source: 'discovery',
    detail: 'No Sprites GitHub connector found. This is expected outside a Sprite. Inside the Sprite, connect GitHub in the Fly dashboard Connectors page and grant this Sprite access.'
  };
}

async function gatewayGet(gatewayBaseUrl, path, fetchImpl = fetch) {
  const res = await fetchImpl(`${gatewayBaseUrl}${path}`, {
    headers: { accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(12000)
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 1000) }; }
  if (!res.ok) {
    const err = new Error(`GitHub connector request failed with HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function githubSafetyBrief(env = process.env, deps = {}) {
  const discovery = await discoverGithubGateway(env, deps.runner, deps.fetchImpl || fetch);
  if (!discovery.gatewayBaseUrl) return { connector: 'github', mode: 'not_configured', discovery, profile: null, notifications: [], assignedIssues: [] };
  const fetchImpl = deps.fetchImpl || fetch;
  const [profile, notifications, issues] = await Promise.all([
    gatewayGet(discovery.gatewayBaseUrl, '/user', fetchImpl),
    gatewayGet(discovery.gatewayBaseUrl, '/notifications?per_page=20', fetchImpl).catch(e => ({ error: e.message, status: e.status })),
    gatewayGet(discovery.gatewayBaseUrl, '/issues?filter=assigned&state=open&per_page=20', fetchImpl).catch(e => ({ error: e.message, status: e.status }))
  ]);
  return {
    connector: 'github',
    mode: 'live_connector',
    discovery: { status: discovery.status, source: discovery.source },
    profile: profile && profile.login ? { login: profile.login, name: profile.name, publicRepos: profile.public_repos, followers: profile.followers, htmlUrl: profile.html_url } : profile,
    notifications: Array.isArray(notifications) ? notifications.map(n => ({ reason: n.reason, unread: n.unread, title: n.subject && n.subject.title, type: n.subject && n.subject.type, repository: n.repository && n.repository.full_name, updatedAt: n.updated_at })) : notifications,
    assignedIssues: Array.isArray(issues) ? issues.map(i => ({ title: i.title, state: i.state, repository: i.repository && i.repository.full_name, htmlUrl: i.html_url, updatedAt: i.updated_at })) : issues,
    safetyNotes: [
      'Review unread notifications from unknown senders before clicking links',
      'Never paste a GitHub token into this agent chat',
      'The connector credential stays in Fly organization storage, not in the Sprite'
    ]
  };
}

module.exports = { discoverGithubGateway, extractGatewayBaseUrl, gatewayGet, githubSafetyBrief };
