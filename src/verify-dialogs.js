// Run the actual menu callbacks without a display or rendering loop.
// Browser checks cover hit testing, viewport insets and native touch events.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { test } = require('node:test');
const app = ['battle.js', 'app.js'].map(name => readFileSync(join(__dirname, name), 'utf8')).join('\n');

function menu() {
  const noop = () => {};
  const elements = new Map();
  function element() {
    return {
      style: {}, dataset: {}, children: [], classList: { toggle: noop, remove: noop },
      appendChild(child) { this.children.push(child) },
      replaceChildren(...children) { this.children = children },
      listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn },
      contains(node) { return this === node }, prepend: noop, removeAttribute: noop
    };
  }
  function get(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  const context = {
    innerWidth: 667, innerHeight: 320,
    document: { body: element(), createElement: element, getElementById: get,
      querySelectorAll: () => [], addEventListener: noop },
    view: element(), field: null, matchMedia: () => ({ matches: true }), addEventListener: noop,
    requestAnimationFrame: () => 1, cancelAnimationFrame: noop, performance,
    initArt: noop, size: noop, tankSprite: noop, mapArt: noop, onEvent: noop
  };
  context.window = context;
  runInNewContext(app, context);
  const click = id => get(id).onclick({ target: get(id) });
  const action = name => get('actions').children.find(b => b.textContent.startsWith(name)).onclick();
  function closed() {
    assert.equal(get('overlay').hidden, true, 'Still showing ' + get('heading').textContent);
    assert.equal(get('lobby').inert, false);
    assert.equal(get('arena').inert, false);
  }
  return { get, click, action, closed, context };
}

for (const target of ['back', 'overlay']) {
  test(target + ' fully dismisses extended level selection', () => {
    const { click, action, closed } = menu();
    click('garage'); action('选关'); click(target); closed();
  });
  test(target + ' dismisses the manual opened from pause and resumes once', () => {
    const { click, action, closed, get } = menu();
    click('start'); click('pause'); action('作战手册'); click(target); closed();
    assert.equal(get('arena').hidden, false);
    click('pause'); assert.equal(get('heading').textContent, '战斗暂停');
    action('作战手册'); action('返回暂停菜单');
    assert.equal(get('heading').textContent, '战斗暂停');
    assert.equal(get('arena').inert, true);
    action('继续战斗'); closed();
  });
}

test('explicit back button still goes to vehicle selection', () => {
  const { click, action, get } = menu();
  click('garage'); action('选关'); action('返回选车');
  assert.equal(get('overlay').hidden, false);
  assert.match(get('heading').textContent, /选车升级/);
});

test('touch release closes once and ignores drags into another element', () => {
  const { click, get, context, closed } = menu();
  click('garage');
  const layer = get('overlay'), control = get('back');
  let prevented = 0;
  const event = {
    target: control, touches: [], changedTouches: [{ clientX: 20, clientY: 20 }],
    cancelable: true, preventDefault() { prevented++ }
  };
  context.document.elementFromPoint = () => get('content');
  layer.listeners.touchend(event);
  assert.equal(layer.hidden, false);
  assert.equal(prevented, 0);
  context.document.elementFromPoint = () => control;
  layer.listeners.touchend(event);
  layer.listeners.touchend(event);
  assert.equal(prevented, 1);
  closed();
});

test('the results screen can be dismissed without playing another match', () => {
  const { click, closed, get, context } = menu();
  click('start');
  runInNewContext('match.finish(0,"test"); end()', context);
  assert.equal(get('heading').textContent, '战斗胜利');
  assert.notEqual(get('back').hidden, true);
  click('back'); closed();
  assert.equal(get('lobby').hidden, false);
  assert.equal(get('arena').hidden, true);
});

test('an embedded browser owning window.close cannot intercept dismissals', () => {
  const { click, closed, context } = menu();
  context.close = () => {};
  for (const name of ['record', 'choose', 'garage', 'guide']) {
    click(name); click('back'); closed();
  }
});
