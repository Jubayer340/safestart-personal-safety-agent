'use strict';
const fs = require('node:fs');
const path = require('node:path');

class Store {
  constructor(file) {
    this.file = file || process.env.SAFESTART_DATA_FILE || path.join(__dirname, '..', 'data', 'state.json');
    this.state = { profile: {}, notes: [], tasks: [], checks: [] };
    this.load();
  }
  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      this.state = { profile: parsed.profile || {}, notes: parsed.notes || [], tasks: parsed.tasks || [], checks: parsed.checks || [] };
    } catch { /* first run */ }
    return this.state;
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2));
    fs.renameSync(tmp, this.file);
  }
  remember(key, value) { this.state.profile[key] = value; this.save(); return value; }
  recall(key) { return this.state.profile[key]; }
  forget(key) { const existed = key in this.state.profile; delete this.state.profile[key]; this.save(); return existed; }
  addNote(value) { const note = { id: Date.now().toString(36), value, createdAt: new Date().toISOString() }; this.state.notes.push(note); this.save(); return note; }
  addTask(title, dueAt) { const task = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title, dueAt: dueAt || null, done: false, createdAt: new Date().toISOString() }; this.state.tasks.push(task); this.save(); return task; }
  completeTask(id) { const task = this.state.tasks.find(t => t.id === id); if (!task) return null; task.done = true; task.completedAt = new Date().toISOString(); this.save(); return task; }
  recordCheck(result, inputPreview) { this.state.checks.unshift({ at: new Date().toISOString(), level: result.level, score: result.score, inputPreview: String(inputPreview).slice(0, 120) }); this.state.checks = this.state.checks.slice(0, 50); this.save(); }
  forgetAll() { this.state = { profile: {}, notes: [], tasks: [], checks: [] }; this.save(); }
}
module.exports = { Store };
