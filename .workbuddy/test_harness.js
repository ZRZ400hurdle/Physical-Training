'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');

function harness(options = {}) {
  const elements = new Map();
  const pending = new Map();
  let timerId = 0;
  function element(id = '') {
    let value = '';
    const classes = new Set();
    return {
      id, style: {}, dataset: {}, children: [], innerHTML: '', textContent: '',
      checked: false, disabled: false, events: {},
      get value() { return value; }, set value(v) { value = String(v); },
      classList: { add(v) { classes.add(v); }, remove(v) { classes.delete(v); },
        contains(v) { return classes.has(v); },
        toggle(v, on = !classes.has(v)) { if (on) classes.add(v); else classes.delete(v); } },
      addEventListener(type, fn) { this.events[type] = fn; },
      appendChild(v) { this.children.push(v); }, remove() {}, focus() {}, click() {},
      setAttribute() {}, getAttribute() { return null; },
      querySelector(selector) { return get(id + ' ' + selector); },
      querySelectorAll() { return []; }
    };
  }
  function get(id) { if (!elements.has(id)) elements.set(id, element(id)); return elements.get(id); }
  const storage = Object.assign({}, options.storage);
  const localStorage = {
    getItem(k) { return storage[k] ?? null; },
    setItem(k, v) { storage[k] = String(v); }, removeItem(k) { delete storage[k]; }
  };
  const document = {
    querySelector: get, querySelectorAll() { return []; }, createElement: element,
    body: element('body'), head: element('head'), documentElement: { scrollTop: 0, style: {} }
  };
  const context = vm.createContext({
    console, document, localStorage: options.localStorage || localStorage, indexedDB: options.indexedDB, TextEncoder, TextDecoder, AbortController,
    Blob, URL, Date, confirm() { return true; },
    location: options.location || { reload() {} },
    navigator: options.navigator || {}, fetch: options.fetch, crypto: globalThis.crypto, AbortSignal,
    setInterval() { return 0; },
    FileReader: class {
      readAsText(file) { this.result = file.content; this.onload(); }
    },
    window: { addEventListener() {}, scrollTo() {}, scrollY: 0 },
    setTimeout(fn, delay) { pending.set(++timerId, { fn, delay }); return timerId; },
    clearTimeout(id) { pending.delete(id); }
  });
  if (options.standalone) {
    const html = fs.readFileSync(path.join(root, '篮球体能训练工作台_单文件版.html'), 'utf8');
    const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)];
    scripts.forEach((match) => vm.runInContext(match[1], context));
  } else {
    for (const name of ['data.js', 'typing.js', 'training.js', 'cloud-sync.js', 'app.js']) {
      vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), context, { filename: name });
    }
  }
  return { context, get, storage, document, pending,
    run(code) { return vm.runInContext(code, context); } };
}
module.exports = { harness, root };
