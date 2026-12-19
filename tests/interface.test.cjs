const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const timer = fs.readFileSync(path.join(__dirname, '../timer.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');

// Small DOM adapter for checking real app event wiring without browser dependencies.
class Element {
  constructor() {
    this.textContent = '';
    this.hidden = false;
    this.checked = false;
    this.dataset = {};
    this.style = {};
    this.events = {};
    this.attributes = {};
    this.children = [];
    this.classes = {};
    this.classList = { toggle: (name, enabled) => { this.classes[name] = enabled; } };
  }
  addEventListener(name, callback) { this.events[name] = callback; }
  fire(name) { return this.events[name]?.(); }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
}
function mount(storage = new Map(), initialTime = 0) {
  let now = initialTime;
  let loop;
  const nodes = new Map([...html.matchAll(/id="([^"]+)"/g)].map(m => [m[1], new Element()]));
  const document = {
    getElementById: id => nodes.get(id),
    createElement: () => new Element(),
    documentElement: new Element(),
    querySelector: () => new Element(),
    addEventListener: () => {}
  };
  const localStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
  const window = { confirm: () => true, addEventListener: () => {} };
  vm.runInNewContext(timer + '\nwindow.ExamTimer = ExamTimer;\n' + app, { document, localStorage, window, Date: { now: () => now }, setInterval: fn => { loop = fn; } });
  return { $, at(time) { now = time; loop(); }, storage, document };
  function $(id) { return nodes.get(id); }
}

test('exactly two timers and no mode selector or manual answer controls', () => {
  assert.equal([...html.matchAll(/role="timer"/g)].length, 2);
  assert.ok(!html.includes('id="view-mode"'));
  assert.ok(!html.includes('id="mode"'));
  assert.ok(!html.includes('id="undo"'));
  const ui = mount();
  assert.equal(ui.$('question-clock').textContent, '00:50');
  assert.equal(ui.$('total-clock').textContent, '42:00');
  assert.equal(ui.$('sound').textContent, 'Âm thanh: tắt');
});

test('dual clocks update automatically, warn near question deadline, and roll over', () => {
  const ui = mount();
  ui.$('primary').fire('click');
  assert.equal(ui.$('primary').hidden, true);
  ui.at(45000);
  assert.equal(ui.$('question-clock').textContent, '00:05');
  assert.equal(ui.$('total-clock').textContent, '41:15');
  assert.equal(ui.$('question-card').classes.warning, true);
  ui.at(47000);
  assert.equal(ui.$('question-card').classes.danger, true);
  ui.at(50000);
  assert.equal(ui.$('question-clock').textContent, '00:50');
  assert.equal(ui.$('question-number').textContent, 'Câu mục tiêu 2 / 12');
  assert.equal(ui.$('global-question').textContent, 'Câu mục tiêu 2 / 93');
  assert.equal(ui.$('total-clock').textContent, '41:10');
  assert.equal(ui.$('question-card').classes.danger, false);
});

test('full sequence: section changes, data restoration, finish and restart', () => {
  const ui = mount();
  ui.$('primary').fire('click');
  ui.at(600000);
  assert.equal(ui.$('section-name').textContent, 'Verbal Reasoning');
  assert.equal(ui.$('question-clock').textContent, '00:40');
  assert.equal(ui.$('total-clock').textContent, '32:00');
  const resumed = mount(ui.storage, 1200000);
  assert.equal(resumed.$('section-name').textContent, 'Abstract Reasoning');
  assert.equal(resumed.$('question-clock').textContent, '00:12');
  assert.equal(resumed.$('total-clock').textContent, '22:00');
  resumed.at(1800000);
  assert.equal(resumed.$('section-name').textContent, 'Critical Thinking');
  assert.equal(resumed.$('question-clock').textContent, '00:45');
  assert.equal(resumed.$('total-clock').textContent, '12:00');
  resumed.at(2510000);
  assert.equal(resumed.$('total-card').classes.danger, true);
  resumed.at(2520000);
  assert.equal(resumed.$('total-clock').textContent, '00:00');
  assert.equal(resumed.$('question-clock').textContent, '00:00');
  assert.equal(resumed.$('overall').textContent, '4 / 4 đã kết thúc');
  assert.equal(resumed.$('primary').hidden, false);
  resumed.$('primary').fire('click');
  assert.equal(resumed.$('total-clock').textContent, '42:00');
  assert.equal(resumed.$('question-clock').textContent, '00:50');
});

test('optional wait freezes both clocks; reset and theme still work', () => {
  const ui = mount();
  ui.$('wait-between').checked = true;
  ui.$('wait-between').fire('change');
  ui.$('primary').fire('click');
  ui.at(600000);
  assert.equal(ui.$('phase-label').textContent, 'Chờ bắt đầu phần tiếp theo');
  ui.at(900000);
  assert.equal(ui.$('question-clock').textContent, '00:40');
  assert.equal(ui.$('total-clock').textContent, '32:00');
  ui.$('primary').fire('click');
  ui.at(940000);
  assert.equal(ui.$('question-number').textContent, 'Câu mục tiêu 2 / 15');
  assert.equal(ui.$('total-clock').textContent, '31:20');
  ui.$('reset').fire('click');
  assert.equal(ui.$('total-clock').textContent, '42:00');
  assert.equal(ui.$('question-clock').textContent, '00:50');
  ui.$('theme').fire('click');
  assert.equal(ui.document.documentElement.dataset.theme, 'light');
});
