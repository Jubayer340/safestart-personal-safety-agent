'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkScam, parseMemoryCommand, parseReminder, safetyAnswer, dueReminders } = require('../src/logic');
const { extractGatewayBaseUrl, discoverGithubGateway, githubSafetyBrief } = require('../src/connector');
const { Store } = require('../src/store');

test('scam checker flags seed phrase and urgent free money', () => {
  const r = checkScam('Urgent official support DM claim your free USDT now connect your wallet and enter your seed phrase');
  assert.equal(r.level, 'high');
  assert.ok(r.score < 45);
  assert.ok(r.reasons.some(x => x.includes('secret')));
});

test('scam checker gives low risk to ordinary official message', () => {
  const r = checkScam('Your monthly statement is ready in the official app');
  assert.equal(r.level, 'low');
  assert.ok(r.score >= 75);
});

test('memory commands parse remember recall forget', () => {
  assert.deepEqual(parseMemoryCommand('remember my favourite chain is Solana'), { type: 'remember', key: 'favourite_chain', value: 'Solana' });
  assert.deepEqual(parseMemoryCommand('what is my favourite chain?'), { type: 'recall', key: 'favourite_chain' });
  assert.deepEqual(parseMemoryCommand('forget my favourite chain'), { type: 'forget', key: 'favourite_chain' });
});

test('reminders parse relative time and due list', () => {
  const now = new Date('2026-12-31T00:00:00Z');
  const r = parseReminder('remind me to review approvals in 2 hours', now);
  assert.equal(r.title, 'review approvals');
  assert.equal(r.dueAt, '2026-12-31T02:00:00.000Z');
  assert.equal(dueReminders([{ title: 'x', dueAt: '2026-12-30T00:00:00Z', done: false }], now).length, 1);
});

test('store persists profile notes tasks and forget all', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'safestart-')), 'state.json');
  const a = new Store(file);
  a.remember('name', 'Jubayer Hossain');
  a.addNote('Check approvals weekly');
  const task = a.addTask('Review GitHub notifications', null);
  const b = new Store(file);
  assert.equal(b.recall('name'), 'Jubayer Hossain');
  assert.equal(b.state.notes.length, 1);
  assert.equal(b.completeTask(task.id).done, true);
  b.forgetAll();
  assert.deepEqual(new Store(file).state.profile, {});
});

test('connector gateway extraction supports nested discovery JSON', () => {
  const url = extractGatewayBaseUrl({ connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/github/conn_123' } });
  assert.equal(url, 'http://sprite.internal/v1/gateway/github/conn_123');
});

test('connector discovery uses sprite-env find output', async () => {
  const runner = async () => ({ ok: true, stdout: JSON.stringify({ match: 'connected', connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/github/conn_abc' } }) });
  const d = await discoverGithubGateway({}, runner, async () => { throw new Error('no fetch'); });
  assert.equal(d.status, 'connected');
  assert.equal(d.gatewayBaseUrl, 'http://sprite.internal/v1/gateway/github/conn_abc');
});

test('connector discovery is honest when not configured', async () => {
  const runner = async () => ({ ok: false, error: 'sprite-env missing' });
  const d = await discoverGithubGateway({}, runner, async () => { throw new Error('outside sprite'); });
  assert.equal(d.status, 'not_configured');
  assert.equal(d.gatewayBaseUrl, undefined);
});

test('github brief calls gateway without authorization header', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, headers: options.headers });
    const body = url.endsWith('/user') ? { login: 'Jubayer340', name: 'Jubayer Hossain', public_repos: 10, followers: 1, html_url: 'https://github.com/Jubayer340' }
      : url.includes('/notifications') ? [{ reason: 'mention', unread: true, subject: { title: 'Review', type: 'Issue' }, repository: { full_name: 'Jubayer340/safestart' }, updated_at: '2026-12-31T00:00:00Z' }]
      : [{ title: 'Fix safety copy', state: 'open', repository: { full_name: 'Jubayer340/safestart' }, html_url: 'https://github.com/x', updated_at: '2026-12-31T00:00:00Z' }];
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  };
  const brief = await githubSafetyBrief({ SAFESTART_GITHUB_GATEWAY_BASE_URL: 'http://sprite.internal/v1/gateway/github/conn_test' }, { fetchImpl });
  assert.equal(brief.mode, 'live_connector');
  assert.equal(brief.profile.login, 'Jubayer340');
  assert.equal(brief.notifications.length, 1);
  assert.ok(calls.every(c => !('authorization' in c.headers) && !('Authorization' in c.headers)));
});

test('safety answer refuses seed phrase sharing', () => {
  assert.match(safetyAnswer('should I send my seed phrase'), /Never/);
});
