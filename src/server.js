'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { checkScam, parseMemoryCommand, parseReminder, safetyAnswer, dueReminders } = require('./logic');
const { Store } = require('./store');
const { githubSafetyBrief, discoverGithubGateway } = require('./connector');

const store = new Store();
const publicDir = path.join(__dirname, '..', 'public');

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; if (data.length > 100000) req.destroy(new Error('Body too large')); });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

async function handleAgent(message) {
  const text = String(message || '').trim();
  if (!text) return { reply: 'Tell me what to check, remember or remind you about.' };
  const memory = parseMemoryCommand(text);
  if (memory) {
    if (memory.type === 'remember') { store.remember(memory.key, memory.value); return { reply: `Saved. I will remember your ${memory.key.replace(/_/g, ' ')} is ${memory.value}.`, memory: store.state.profile }; }
    if (memory.type === 'note') { const note = store.addNote(memory.value); return { reply: `Saved note: ${note.value}`, notes: store.state.notes }; }
    if (memory.type === 'recall') { const value = store.recall(memory.key); return { reply: value ? `Your ${memory.key.replace(/_/g, ' ')} is ${value}.` : `I do not know your ${memory.key.replace(/_/g, ' ')} yet. Say: remember my ${memory.key.replace(/_/g, ' ')} is ...` }; }
    if (memory.type === 'forget') { const existed = store.forget(memory.key); return { reply: existed ? `Forgot your ${memory.key.replace(/_/g, ' ')}.` : `I had no saved ${memory.key.replace(/_/g, ' ')}.` }; }
    if (memory.type === 'forget_all') { store.forgetAll(); return { reply: 'Forgot all saved memory, notes, tasks and checks on this Sprite.' }; }
  }
  const reminder = parseReminder(text);
  if (reminder) {
    const task = store.addTask(reminder.title, reminder.dueAt);
    return { reply: task.dueAt ? `Reminder saved: ${task.title} at ${task.dueAt}.` : `Task saved: ${task.title}.`, task, tasks: store.state.tasks };
  }
  if (/^(check|scan|is this (a )?scam)\b/i.test(text) || /https?:\/\//i.test(text)) {
    const input = text.replace(/^(check|scan|is this (a )?scam)[:\s]*/i, '');
    const result = checkScam(input);
    store.recordCheck(result, input);
    return { reply: `Safety score ${result.score}/100. Risk level ${result.level}. ${result.reasons.join('. ')}.`, check: result };
  }
  const answer = safetyAnswer(text);
  if (answer) return { reply: answer };
  return { reply: 'I can check a suspicious link or message, remember facts, save reminders and tasks, explain wallet safety, and read GitHub safety signals through the Sprites GitHub connector. Try: check https://example.com or remind me to review approvals in 2 hours.' };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(publicDir, 'index.html')));
    }
    if (req.method === 'GET' && url.pathname === '/healthz') return sendJson(res, 200, { ok: true, app: 'SafeStart Personal Safety Agent', runtime: 'Fly Sprite ready', port: Number(process.env.PORT || 8080) });
    if (req.method === 'GET' && url.pathname === '/api/state') return sendJson(res, 200, { profile: store.state.profile, notes: store.state.notes, tasks: store.state.tasks, due: dueReminders(store.state.tasks), checks: store.state.checks.slice(0, 10) });
    if (req.method === 'GET' && url.pathname === '/api/connector/status') return sendJson(res, 200, await discoverGithubGateway());
    if (req.method === 'GET' && url.pathname === '/api/github/brief') {
      try { return sendJson(res, 200, await githubSafetyBrief()); }
      catch (err) { return sendJson(res, 502, { connector: 'github', mode: 'connector_error', error: err.message, status: err.status || null, detail: 'Connector was discovered but the GitHub request failed. Check connector access policy and scopes in the Fly dashboard.' }); }
    }
    if (req.method === 'POST' && url.pathname === '/api/agent') { const body = await readBody(req); return sendJson(res, 200, await handleAgent(body.message)); }
    if (req.method === 'POST' && url.pathname === '/api/check') { const body = await readBody(req); const result = checkScam(body.text || body.url || ''); store.recordCheck(result, body.text || body.url || ''); return sendJson(res, 200, result); }
    if (req.method === 'POST' && url.pathname === '/api/tasks') { const body = await readBody(req); if (!body.title) return sendJson(res, 400, { error: 'title required' }); return sendJson(res, 201, store.addTask(String(body.title), body.dueAt || null)); }
    if (req.method === 'POST' && url.pathname.startsWith('/api/tasks/') && url.pathname.endsWith('/done')) { const id = url.pathname.split('/')[3]; const task = store.completeTask(id); return task ? sendJson(res, 200, task) : sendJson(res, 404, { error: 'task not found' }); }
    return sendJson(res, 404, { error: 'not found' });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
});

if (require.main === module) {
  const port = Number(process.env.PORT || 8080);
  server.listen(port, '0.0.0.0', () => console.log(`SafeStart Personal Safety Agent listening on 0.0.0.0:${port}`));
}
module.exports = { server, handleAgent, store };
