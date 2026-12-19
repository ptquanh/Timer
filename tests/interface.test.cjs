const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const timer = fs.readFileSync(path.join(__dirname, '../timer.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');

// A small DOM adapter verifies UI event wiring without requiring a browser.
class Element {
  constructor() {
    this.textContent = '';
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.dataset = {};
    this.style = {};
    this.events = {};
    this.attributes = {};
    this.children = [];
    this.classList = { toggle: () => {} };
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
    createTextNode: text => text,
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

test('UI wires start, mark/undo, warnings, automatic transition, reload and finish', () => {
  const ui = mount();
  assert.equal(ui.$('clock').textContent, '10:00');
  ui.$('primary').fire('click');
  ui.$('primary').fire('click');
  assert.equal(ui.$('answered').textContent, '1');
  ui.$('undo').fire('click');
  assert.equal(ui.$('answered').textContent, '0');
  ui.at(540000);
  assert.equal(ui.$('phase-label').textContent, '1 phút cuối');
  ui.at(590000);
  assert.equal(ui.$('phase-label').textContent, '10 giây cuối');
  ui.at(601000);
  assert.equal(ui.$('section-name').textContent, 'Verbal Reasoning');
  assert.equal(ui.$('clock').textContent, '09:59');
  const reloaded = mount(ui.storage, 605000);
  assert.equal(reloaded.$('clock').textContent, '09:55');
  reloaded.at(2520000);
  assert.equal(reloaded.$('section-name').textContent, 'Hoàn thành phiên luyện');
  assert.equal(reloaded.$('result-list').children.length, 4);
});

test('UI wires explicit break, early finish, reset, single section, theme', () => {
  const ui = mount();
  ui.$('wait-between').checked = true;
  ui.$('wait-between').fire('change');
  ui.$('primary').fire('click');
  ui.$('finish').fire('click');
  assert.equal(ui.$('phase-label').textContent, 'Chờ bắt đầu');
  ui.at(1000000);
  assert.equal(ui.$('clock').textContent, '10:00');
  ui.$('primary').fire('click');
  assert.equal(ui.$('phase-label').textContent, 'Đang tính giờ');
  ui.$('reset').fire('click');
  ui.$('mode').value = 'section-2';
  ui.$('mode').fire('change');
  assert.equal(ui.$('section-name').textContent, 'Abstract Reasoning');
  assert.equal(ui.$('pace').children[0], '12');
  ui.$('primary').fire('click');
  ui.at(1600000);
  assert.equal(ui.$('result-list').children.length, 1);
  ui.$('theme').fire('click');
  assert.equal(ui.document.documentElement.dataset.theme, 'light');
});
