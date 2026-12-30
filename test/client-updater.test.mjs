import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SOURCE_URL = new URL('../lib/client.js', import.meta.url);
const source = readFileSync(SOURCE_URL, 'utf8');

function loadClient() {
  let registration;
  let styleTag = null;
  let appended = 0;
  const context = {
    window: {
      __ModuleLoader__: {
        load(value) { registration = value; },
      },
    },
    document: {
      createElement() {
        return {
          attributes: {},
          textContent: '',
          removed: false,
          setAttribute(name, value) { this.attributes[name] = value; },
          remove() { this.removed = true; },
        };
      },
      head: {
        appendChild(tag) {
          styleTag = tag;
          appended += 1;
        },
      },
    },
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    Date,
    Math,
  };
  vm.runInNewContext(source, context, { filename: SOURCE_URL.pathname });
  assert.ok(registration, 'classic loader registration must run');
  const React = {
    createElement() { return null; },
  };
  const ReactDOM = {
    createPortal(node, target) { return { portal: node, target }; },
  };
  const mod = registration.factory((id) => {
    if (id === 'react') return React;
    if (id === 'react-dom') return ReactDOM;
    if (id === '@deepseek-ai/dsh-client-ui-primitives/client') {
      return new Proxy({}, {
        get(_target, key) {
          if (key === 'Button' || key === 'Modal' || key === 'StateDot') return function Stub() { return null };
          return function IconStub() { return null };
        },
      });
    }
    throw new Error('unexpected client require: ' + id);
  });
  return {
    registration,
    mod,
    test: mod.__test,
    context,
    getStyleTag: () => styleTag,
    getAppended: () => appended,
  };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function makeStore() {
  const data = new Map();
  return {
    data,
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
}

function updateAvailable(overrides = {}) {
  return {
    status: 'update-available',
    bundle: {
      name: '@acme/demo', version: '1.0.0', enabled: true,
      source: 'github:acme/demo#1111111111111111111111111111111111111111',
      repo: { owner: 'acme', repo: 'demo' }, mode: 'pinned',
    },
    checkedAt: 1,
    mode: 'atomic',
    target: {
      version: '1.2.0',
      commit: '2222222222222222222222222222222222222222',
      spec: 'github:acme/demo#2222222222222222222222222222222222222222',
      branch: 'main',
    },
    ...overrides,
  };
}

function runningJob(overrides = {}) {
  return {
    id: 'job-1',
    name: '@acme/demo',
    requestId: 'request-1',
    mode: 'atomic',
    fromVersion: '1.0.0',
    toVersion: '1.2.0',
    targetCommit: '2222222222222222222222222222222222222222',
    targetSpec: 'github:acme/demo#2222222222222222222222222222222222222222',
    enabled: true,
    state: 'running',
    phase: 'installing',
    startedAt: 100,
    ...overrides,
  };
}

function supportedInfo(overrides = {}) {
  return {
    supported: true,
    self: false,
    bundle: { ...updateAvailable().bundle },
    ...overrides,
  };
}

function viewState(t, check, options = {}) {
  return {
    ...t.makeInitialState(),
    activeName: options.activeName || '@acme/demo',
    inspect: options.inspect || { phase: 'ready', value: options.info || supportedInfo() },
    check,
    ...(options.patch || {}),
  };
}

test('classic loader registration and narrow public exports', () => {
  const { registration, mod, test: t } = loadClient();
  assert.equal(registration.id, 'dsh-plugin-updater');
  assert.equal(typeof registration.factory, 'function');
  assert.deepEqual(Array.from(mod.inject), ['slots', 'locale', 'remote']);
  assert.equal(typeof mod.apply, 'function');
  assert.equal(t.NS, 'dshPluginUpdater');
  assert.equal(t.ENTRY_ID, 'dsh-plugin-updater');
  assert.equal(t.API_PREFIX, '/plugin-updater');
  assert.equal(t.SELF_PENDING_KEY, 'dsh-plugin-updater:self-pending');
});

test('source stays within the classic client boundary and theme tokens', () => {
  const { test: t } = loadClient();
  const requires = [...new Set([...source.matchAll(/require\('([^']+)'\)/g)].map((match) => match[1]))].sort();
  assert.deepEqual(requires, [
    '@deepseek-ai/dsh-client-ui-primitives/client',
    'react',
    'react-dom',
  ]);
  assert.equal(source.includes('dangerouslySetInnerHTML'), false);
  assert.equal(source.includes('__html'), false);
  assert.doesNotMatch(t.CSS, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(t.CSS, /\brgba?\s*\(|\bhsla?\s*\(/);
  const vars = [...t.CSS.matchAll(/var\((--[a-z0-9-]+)\)/gi)].map((match) => match[1]);
  assert.ok(vars.length > 20);
  // --dshpu-* are our own aliases; every color they hold is a DSH theme token.
  assert.ok(vars.every((name) => name.startsWith('--dsw-') || name.startsWith('--dshpu-') || name.startsWith('--ds-font-family-')), vars.join(', '));
  assert.match(t.CSS, /\.dshpu-section\{display:flex/);
  assert.match(t.CSS, /\.dshpu-sectionSummary\{/);
  assert.match(t.CSS, /\.dshpu-sectionFacts\{/);
  assert.match(t.CSS, /\.dshpu-firstScreenWarning\{/);
  assert.match(t.CSS, /\.dshpu-firstScreenWarning\[data-tone="error"\]/);
  assert.match(t.CSS, /:has\(> \[data-dshpu-portal-host\]\)\{display:contents!important\}/);
  assert.match(t.CSS, /\.dshpu-nativeActions\{display:contents\}/);
  assert.doesNotMatch(t.CSS, /dshpu-(?:hint|badge)/);
  assert.doesNotMatch(source, /NativeHint|dshpu-hint|dismissStatus|HINT_INFO_MS|HINT_WARN_MS/);
  assert.match(source, /h\(Toast, \{/);
  assert.equal((source.match(/h\(Toast, \{/g) || []).length, 1);
  assert.match(source, /text: tr\('statusUpToDate'\)/);
  assert.doesNotMatch(source, /h\(Tooltip, \{|h\(Tag, \{|PluginUpdaterBadge|plugins\.detail\.badge/);
  assert.doesNotMatch(source, /badgeCheckFailed|badgeBlocked|badgeInspectFailed|badgePinNeeded/);
  assert.match(t.CSS, /\.dshpu-updateOutputPre\{/);
  assert.doesNotMatch(t.CSS, /dshpu-actionsRoot|dshpu-btnText|dshpu-dialogHead/);
});

test('apply registers the stylesheet, locale and all detail contributions', () => {
  const { mod, test: t, context, getStyleTag, getAppended } = loadClient();
  const effectDisposers = [];
  const effects = [];
  const localeCalls = [];
  const injected = [];
  const registrations = [];
  const remoteEvents = [];
  let remoteDisposed = 0;
  const ctx = {
    effect(fn, label) {
      const dispose = fn();
      effectDisposers.push(dispose);
      effects.push(label);
    },
    locale: {
      register(ns, dicts) {
        localeCalls.push({ ns, dicts });
        return () => {};
      },
    },
    remote: {
      $on(name, callback) {
        remoteEvents.push({ name, callback });
        return () => { remoteDisposed += 1; };
      },
    },
    slots: {
      inject(name, callback) {
        injected.push(name);
        callback();
      },
      register(options, component) {
        registrations.push({ options, component });
        return () => {};
      },
    },
  };
  mod.apply(ctx);
  assert.equal(getAppended(), 1);
  const tag = getStyleTag();
  assert.equal(tag.attributes['data-plugin'], 'dsh-plugin-updater');
  assert.equal(tag.textContent, t.CSS);
  assert.equal(localeCalls.length, 1);
  assert.equal(localeCalls[0].ns, 'dshPluginUpdater');
  assert.deepEqual(Object.keys(localeCalls[0].dicts).sort(), ['en', 'zh']);
  assert.deepEqual(Array.from(injected), ['plugins.detail.actions', 'plugins.detail.section', 'shell.overlay']);
  assert.deepEqual(remoteEvents.map((entry) => entry.name), ['plugin-manager/changed']);
  t.AUTO_CHECK_CACHE.write('seed', { status: 'up-to-date' }, Date.now());
  remoteEvents[0].callback();
  assert.equal(t.AUTO_CHECK_CACHE.size(), 0);
  assert.equal(registrations.length, 3);
  assert.deepEqual(plain(registrations[0].options), {
    name: 'plugins.detail.actions',
    id: 'dsh-plugin-updater',
    order: 0,
    locale: 'dshPluginUpdater',
  });
  assert.equal(typeof registrations[0].component, 'function');
  assert.deepEqual(plain(registrations[1].options), {
    name: 'plugins.detail.section',
    id: 'dsh-plugin-updater-section',
    order: 0,
    locale: 'dshPluginUpdater',
  });
  assert.equal(typeof registrations[1].component, 'function');
  assert.deepEqual(plain(registrations[2].options), {
    name: 'shell.overlay',
    id: 'dsh-plugin-updater-overlay',
    locale: 'dshPluginUpdater',
  });
  assert.equal(typeof registrations[2].component, 'function');
  assert.equal(context.appended, undefined);
  for (const dispose of effectDisposers) {
    if (typeof dispose === 'function') dispose();
  }
  assert.equal(tag.removed, true);
  assert.equal(remoteDisposed, 1);
});

test('automatic check results are cached by installed bundle identity and expire', () => {
  const { test: t } = loadClient();
  assert.equal(t.AUTO_CHECK_TTL_MS, 300000);
  const info = {
    supported: true,
    bundle: {
      name: '@acme/demo', version: '1.0.0', mode: 'pinned',
      source: 'github:acme/demo#1111111111111111111111111111111111111111',
    },
  };
  const key = t.checkCacheKey(info);
  assert.equal(key, '@acme/demo|1.0.0|pinned|github:acme/demo#1111111111111111111111111111111111111111');
  assert.equal(t.checkCacheKey({ supported: false, selfUnpinned: true, bundle: info.bundle }), '');
  assert.equal(t.checkCacheKey({ supported: true }), '');
  assert.equal(t.checkCacheKey(null), '');
  assert.equal(t.checkCacheKey({
    supported: true,
    bundle: { ...info.bundle, enabled: false },
  }), '');
  const cache = t.createAutoCheckCache(1000);
  assert.equal(cache.read(key, 100), null);
  assert.equal(cache.write('', { status: 'up-to-date' }, 100), false);
  assert.equal(cache.write(key, undefined, 100), false);
  assert.equal(cache.write(key, { status: 'up-to-date' }, 100), true);
  assert.equal(cache.size(), 1);
  assert.deepEqual(plain(cache.read(key, 1100)), { status: 'up-to-date' });
  cache.write(key, { status: 'update-available' }, 1100);
  assert.deepEqual(plain(cache.read(key, 2100)), { status: 'update-available' });
  assert.equal(cache.read(key, 2101), null);
  assert.equal(cache.size(), 0);
  cache.write(key, { status: 'up-to-date' }, 100);
  cache.remove(key);
  assert.equal(cache.read(key, 100), null);
  cache.write(key, { status: 'up-to-date' }, 100);
  cache.clear();
  assert.equal(cache.read(key, 100), null);
});

test('a background check keeps running after its detail closes and caches its answer', async () => {
  const { test: t } = loadClient();
  const cache = t.createAutoCheckCache(300000);
  const dispatched = [];
  const calls = [];
  let settle;
  const pending = new Promise((resolve) => { settle = resolve; });
  const runner = t.createCheckRunner({
    dispatch: (action) => { dispatched.push(action); },
    cache,
    post: (name, signal) => { calls.push({ name, signal }); return pending; },
    now: () => 100,
  });
  const key = '@acme/demo|1.0.0|pinned|github:acme/demo#1111111111111111111111111111111111111111';
  assert.equal(runner.start({ name: '@acme/demo', key }), true);
  assert.equal(runner.start({ name: '@acme/demo', key }), false);
  assert.equal(runner.isRunning(key), true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, '@acme/demo');
  assert.equal(calls[0].signal.aborted, false);
  settle({ ok: true, value: updateAvailable() });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(runner.isRunning(key), false);
  assert.equal(cache.read(key, 100).status, 'update-available');
  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0].type, 'CHECK_RESULT');
  assert.equal(dispatched[0].key, key);
  assert.equal(dispatched[0].name, '@acme/demo');
  assert.equal(dispatched[0].result.status, 'update-available');
});

test('background check failures are cached and invalidation aborts without publishing', async () => {
  const { test: t } = loadClient();
  const cache = t.createAutoCheckCache(300000);
  const dispatched = [];
  let settle;
  const pending = new Promise((resolve) => { settle = resolve; });
  const runner = t.createCheckRunner({
    dispatch: (action) => { dispatched.push(action); },
    cache,
    post: () => pending,
    now: () => 100,
  });
  assert.equal(runner.start({ name: '@acme/demo', key: 'error-key' }), true);
  await new Promise((resolve) => setImmediate(resolve));
  settle({ ok: false, aborted: false, error: { code: 'github-unreachable', message: 'timeout' } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(plain(cache.read('error-key', 100)), {
    status: 'error', code: 'github-unreachable', detail: 'timeout',
  });
  assert.equal(dispatched[0].result.status, 'error');

  let settleAborted;
  const abortedPending = new Promise((resolve) => { settleAborted = resolve; });
  let signal;
  const abortedRunner = t.createCheckRunner({
    dispatch: (action) => { dispatched.push(action); },
    cache,
    post: (_name, requestSignal) => { signal = requestSignal; return abortedPending; },
    now: () => 200,
  });
  assert.equal(abortedRunner.start({ name: '@acme/demo', key: 'stale-key' }), true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(signal);
  abortedRunner.invalidateAll();
  assert.equal(signal.aborted, true);
  assert.equal(abortedRunner.isRunning('stale-key'), false);
  settleAborted({ ok: true, value: updateAvailable() });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(cache.read('stale-key', 200), null);
  assert.equal(dispatched.length, 1);
});

test('check results are accepted only by the matching active detail and identity', () => {
  const { test: t } = loadClient();
  const targetA = { isConnected: true };
  const targetB = { isConnected: true };
  const keyA = '@acme/demo|1.0.0|pinned|github:acme/demo#1111111111111111111111111111111111111111';
  const keyB = '@acme/other|2.0.0|pinned|github:acme/other#2222222222222222222222222222222222222222';
  let state = t.reducer(t.makeInitialState(), { type: 'DETAIL_MOUNT', name: '@acme/demo', target: targetA });
  state = t.reducer(state, { type: 'CHECK_START', name: '@acme/demo', key: keyA });
  assert.equal(state.check.status, 'checking');
  assert.equal(state.checkKey, keyA);
  assert.equal(t.reducer(state, { type: 'CHECK_START', name: '@acme/other', key: keyB }), state);

  state = t.reducer(state, { type: 'DETAIL_MOUNT', name: '@acme/other', target: targetB });
  const before = state;
  state = t.reducer(state, { type: 'CHECK_RESULT', name: '@acme/demo', key: keyA, result: updateAvailable() });
  assert.equal(state, before);
  assert.equal(state.check, null);
  assert.equal(state.checkKey, '');

  state = t.reducer(state, { type: 'CHECK_RESULT', name: '@acme/other', key: keyB, result: { status: 'up-to-date', checkedAt: 5 } });
  assert.equal(state.check.status, 'up-to-date');
  assert.equal(state.checkKey, keyB);
  assert.equal(state.check.checkedAt, 5);

  state = t.reducer(state, { type: 'DETAIL_MOUNT', name: '@acme/demo', target: targetA });
  assert.equal(state.check, null);
  assert.equal(state.checkKey, '');
  state = t.reducer(state, { type: 'CHECK_RESULT', name: '@acme/demo', key: keyA, result: updateAvailable() });
  assert.equal(state.check.status, 'update-available');
  assert.equal(state.checkKey, keyA);
  assert.equal(state.activeName, '@acme/demo');

  const cleared = t.reducer(state, { type: 'CHECK_CLEAR' });
  assert.equal(cleared.check, null);
  assert.equal(cleared.checkKey, '');
  assert.equal(t.reducer(cleared, { type: 'CHECK_CLEAR' }), cleared);
});

test('only enabled profile bundle details are eligible for updater controls', () => {
  const { test: t } = loadClient();
  const pkg = {
    name: '@acme/demo', version: '1.0.0', installed: true, availability: 'profile',
    official: false, enabled: true, rows: [],
  };
  assert.equal(t.isUpdaterDetailSubject({ kind: 'bundle', pkg }), true);
  for (const variant of [
    { ...pkg, enabled: false },
    { ...pkg, official: true },
    { ...pkg, availability: 'installation' },
    { ...pkg, installed: false },
    { ...pkg, name: '' },
  ]) {
    assert.equal(t.isUpdaterDetailSubject({ kind: 'bundle', pkg: variant }), false);
  }
  assert.equal(t.isUpdaterDetailSubject({ kind: 'row', pkg, row: { rowId: 'r', enabled: true } }), false);
  assert.equal(t.isUpdaterDetailSubject({ kind: 'item', id: 'npm' }), false);
  assert.equal(t.isUpdaterDetailSubject(null), false);

  const info = { supported: true, bundle: { ...pkg, source: 'github:acme/demo' } };
  assert.equal(t.isSupportedBundleInfo(info), true);
  assert.equal(t.isSupportedBundleInfo({ ...info, supported: false }), false);
  assert.equal(t.isSupportedBundleInfo({ ...info, bundle: { ...info.bundle, enabled: false } }), false);
  assert.equal(t.isSupportedBundleInfo(null), false);
});

test('disabling the open GitHub bundle clears its check and confirmation dialog', () => {
  const { test: t } = loadClient();
  let state = t.makeInitialState();
  const bundle = updateAvailable().bundle;
  state = {
    ...state,
    activeName: '@acme/demo',
    detailTarget: { isConnected: true },
    inspect: { phase: 'ready', value: { supported: true, bundle } },
    check: updateAvailable(),
    dialog: { kind: 'confirm' },
  };
  const next = t.reducer(state, {
    type: 'INSPECT_OK',
    info: { supported: true, bundle: { ...bundle, enabled: false } },
  });
  assert.equal(next.check, null);
  assert.equal(next.dialog, null);
  assert.equal(next.inspect.phase, 'ready');
});

test('plugin manager change events clear automatic checks and notify mounted detail views', () => {
  const { test: t } = loadClient();
  const calls = [];
  t.AUTO_CHECK_CACHE.write('seed', { status: 'up-to-date' }, Date.now());
  const offA = t.subscribeManagerChanges(() => { calls.push('a'); });
  const offBroken = t.subscribeManagerChanges(() => { throw new Error('broken listener'); });
  const offC = t.subscribeManagerChanges(() => { calls.push('c'); });
  assert.doesNotThrow(() => t.notifyManagerChanges());
  assert.deepEqual(calls, ['a', 'c']);
  assert.equal(t.AUTO_CHECK_CACHE.size(), 0);
  offA();
  offBroken();
  offC();
  t.AUTO_CHECK_CACHE.write('seed', { status: 'up-to-date' }, Date.now());
  t.notifyManagerChanges();
  assert.deepEqual(calls, ['a', 'c']);
  assert.equal(t.AUTO_CHECK_CACHE.size(), 0);
});

test('client source uses public detail contributions and auto-check wiring, not a native tab', () => {
  const { test: t } = loadClient();
  assert.match(source, /ctx\.slots\.inject\('plugins\.detail\.actions'/);
  assert.match(source, /ctx\.slots\.inject\('plugins\.detail\.section'/);
  assert.match(source, /ctx\.slots\.inject\('shell\.overlay'/);
  assert.doesNotMatch(source, /ctx\.slots\.inject\('plugins\.detail\.badge'/);
  assert.match(source, /ReactDOM\.createPortal\(content, headerTarget\)/);
  assert.doesNotMatch(source, /sectionPortal|sectionContent/);
  assert.match(source, /require\('@deepseek-ai\/dsh-client-ui-primitives\/client'\)/);
  assert.match(source, /h\(Modal, \{/);
  assert.match(source, /h\(Button, \{/);
  assert.match(source, /h\(Toast, \{/);
  assert.match(source, /h\(Toast, \{\s+key: toastNotice\.key,\s+text: tr\('statusUpToDate'\),\s+tone: 'success',/);
  assert.match(source, /className: 'dshpu-nativeActions'/);
  assert.match(source, /className: 'dshpu-firstScreenWarning'/);
  assert.match(source, /'data-dshpu-warning': ''/);
  assert.match(source, /role: statusModel\.warningTone === 'error' \? 'alert' : 'status'/);
  assert.match(source, /className: 'dshpu-section'/);
  assert.match(source, /className: 'dshpu-sectionPanel'/);
  assert.match(source, /className: 'dshpu-sectionToggle'/);
  assert.doesNotMatch(source, /NativeHint|dshpu-hint|dismissStatus|HINT_INFO_MS|HINT_WARN_MS/);
  assert.match(source, /function PluginUpdaterSection\(props\)/);
  assert.doesNotMatch(source, /function PluginUpdaterBadge\(props\)/);
  assert.match(source, /function sectionViewModel\(state, tr\)/);
  assert.match(source, /function updaterSurface\(state\)/);
  assert.match(source, /function manualToastKey\(state\)/);
  assert.match(source, /warningText: warningLine\(tr\('statusCheckError'\), tr\(errorMessageKey\(code\)\)\)/);
  assert.match(source, /const valid = isUpdaterDetailSubject\(subject\)/);
  assert.match(source, /\}, \[name, valid\]\);/);
  assert.match(source, /const toastNode = toastNotice !== null && toastKey !== '' && toastNotice\.key === toastKey\s+&& toastNotice\.name === state\.activeName && state\.dialog === null/);
  assert.match(source, /const warning = statusModel\.warningText !== ''/);
  assert.match(source, /checkButton, secondary, warning\)/);
  assert.equal((source.match(/data-dshpu-warning/g) || []).length, 1);
  assert.match(source, /if \(model\.retryKind === 'inspect'\) retryInspect\(\)/);
  assert.match(source, /const outputNode = function \(output\)/);
  assert.match(source, /h\('details', \{ className: 'dshpu-updateOutput' \}/);
  assert.match(source, /tr\('updateOutput'\)/);
  assert.match(source, /outputNode\(job\.output\)/);
  assert.equal((source.match(/outputNode\(job\.output\)/g) || []).length, 2);
  assert.match(source, /className: 'dshpu-updateOutputPre'/);
  assert.doesNotMatch(source, /buildDialogView|actionButton|showsDismissStatus|DETAIL_SECTION_MOUNT|dshpu-btnPrimary|dshpu-versionOverview/);
  assert.match(source, /checkEpoch: \(Number\(state\.checkEpoch\) \|\| 0\) \+ 1/);
  assert.match(source, /variant: 'outline',\s+size: 'md'/);
  assert.match(source, /disabled: checkDisabled/);
  assert.match(source, /UPDATER_STORE\.dispatch\(\{ type: 'DETAIL_MOUNT'/);
  assert.match(source, /ctx\.remote\.\$on\('plugin-manager\/changed', notifyManagerChanges\)/);
  assert.match(source, /AUTO_CHECK_CACHE\.read\(autoKey/);
  assert.match(source, /const cached = AUTO_CHECK_CACHE\.read\(autoKey/);
  assert.match(source, /cache\.write\(key, value, now\(\)\)/);
  assert.match(source, /dispatch\(\{ type: 'CHECK_START', key: autoKey, name: name \}\)/);
  assert.match(source, /dispatch\(\{ type: 'CHECK_START', key: key, name: name, manual: true \}\)/);
  assert.match(source, /result: cached, manual: false/);
  assert.match(source, /checkRunner\.isRunning\(autoKey\)/);
  assert.match(source, /case 'CHECK_CLEAR'/);
  assert.match(source, /const actionKey = typeof action\.key === 'string'/);
  assert.match(source, /\.dshpu-updateOutputPre\{margin:16px 0 0;.*font-size:11\.5px;line-height:16px/);
  assert.match(source, /rotate\(180deg\)/);
  assert.doesNotMatch(source, /plugins\.tab/);
  assert.equal(t.ENTRY_ID, 'dsh-plugin-updater');
});

test('manual check results alone select the native Toast identity and new checks bump the epoch', () => {
  const { test: t } = loadClient();
  const base = { ...t.makeInitialState(), activeName: '@acme/demo' };
  assert.equal(base.checkEpoch, 0);
  assert.equal(base.checkManual, false);
  assert.equal(t.manualToastKey(base), '');
  const manual = t.reducer(base, { type: 'CHECK_START', key: 'k', name: '@acme/demo', manual: true });
  assert.equal(manual.checkEpoch, 1);
  assert.equal(manual.checkManual, true);
  assert.equal(t.manualToastKey(manual), '');
  const error = t.reducer(manual, { type: 'CHECK_RESULT', result: { status: 'error', code: 'network', detail: 'boom' } });
  assert.equal(error.checkEpoch, 1);
  assert.equal(t.manualToastKey(error), '');
  assert.equal(t.manualToastKey(t.reducer(manual, { type: 'CHECK_RESULT', result: updateAvailable() })), '');
  assert.equal(t.manualToastKey(t.reducer(manual, { type: 'CHECK_RESULT', result: { status: 'blocked', code: 'incompatible' } })), '');
  const upToDate = t.reducer(manual, { type: 'CHECK_RESULT', result: { status: 'up-to-date', checkedAt: 1 } });
  assert.equal(t.manualToastKey(upToDate), '@acme/demo|1');
  const auto = t.reducer(base, { type: 'CHECK_START', key: 'k', name: '@acme/demo' });
  assert.equal(auto.checkManual, false);
  const autoUpToDate = t.reducer(auto, { type: 'CHECK_RESULT', result: { status: 'up-to-date', checkedAt: 1 } });
  assert.equal(t.manualToastKey(autoUpToDate), '');
  const cachedAuto = t.reducer(manual, {
    type: 'CHECK_RESULT', result: { status: 'up-to-date', checkedAt: 1 }, manual: false,
  });
  assert.equal(cachedAuto.checkManual, false);
  assert.equal(t.manualToastKey(cachedAuto), '');
  const second = t.reducer(upToDate, { type: 'CHECK_START', key: 'k', name: '@acme/demo', manual: true });
  assert.equal(second.checkEpoch, 2);
  const secondResult = t.reducer(second, { type: 'CHECK_RESULT', result: { status: 'up-to-date', checkedAt: 2 } });
  assert.equal(t.manualToastKey(secondResult), '@acme/demo|2');
  assert.equal(t.manualToastKey({ ...secondResult, activeName: '@acme/other' }), '');
  assert.equal(t.manualToastKey({ ...secondResult, checkManualName: '@acme/other' }), '');
});

test('manual Toast identity is kept only while the live manual result still matches', () => {
  const { test: t } = loadClient();
  const state = {
    ...t.makeInitialState(), activeName: '@acme/demo',
    check: { status: 'up-to-date', checkedAt: 1 }, checkManual: true, checkManualName: '@acme/demo', checkEpoch: 1,
  };
  const notice = t.nextToastNotice(null, state);
  assert.deepEqual(plain(notice), { key: '@acme/demo|1', name: '@acme/demo' });
  assert.equal(t.nextToastNotice(notice, state), notice);
  assert.equal(t.nextToastNotice(notice, { ...state, check: { status: 'checking' } }), null);
  assert.equal(t.nextToastNotice(notice, { ...state, check: updateAvailable() }), null);
  assert.equal(t.nextToastNotice(notice, { ...state, activeName: '@acme/other' }), null);
  assert.deepEqual(plain(t.nextToastNotice(notice, { ...state, checkEpoch: 2 })), { key: '@acme/demo|2', name: '@acme/demo' });
});

test('updaterSurface exposes only eligible bundles and recoverable inspection states', () => {
  const { test: t } = loadClient();
  let surface = t.updaterSurface(t.makeInitialState());
  assert.equal(surface.showControls, false);
  assert.equal(surface.inspectProblem, false);
  assert.equal(surface.supported, false);

  let state = t.reducer(t.makeInitialState(), { type: 'INSPECT_OK', info: supportedInfo() });
  surface = t.updaterSurface(state);
  assert.equal(surface.supported, true);
  assert.equal(surface.showControls, true);
  assert.equal(surface.inspectProblem, false);

  const disabled = supportedInfo({ bundle: { ...updateAvailable().bundle, enabled: false } });
  state = t.reducer(t.makeInitialState(), { type: 'INSPECT_OK', info: disabled });
  surface = t.updaterSurface(state);
  assert.equal(surface.supported, false);
  assert.equal(surface.showControls, false);

  state = t.reducer(t.makeInitialState(), { type: 'INSPECT_FAIL', error: { code: 'network', message: 'offline' } });
  surface = t.updaterSurface(state);
  assert.equal(surface.inspectFailed, true);
  assert.equal(surface.inspectProblem, true);
  assert.equal(surface.showControls, true);

  const retrying = t.reducer(state, { type: 'INSPECT_RETRY' });
  surface = t.updaterSurface(retrying);
  assert.equal(retrying.inspect.phase, 'loading');
  assert.equal(retrying.inspect.retrying, true);
  assert.equal(retrying.inspect.error.code, 'network');
  assert.equal(retrying.inspectNonce, 1);
  assert.equal(surface.inspectRetrying, true);
  assert.equal(surface.inspectProblem, true);
  assert.equal(surface.showControls, true);

  state = t.reducer(t.makeInitialState(), { type: 'INSPECT_OK', info: { supported: false, code: 'manager-unavailable' } });
  surface = t.updaterSurface(state);
  assert.equal(surface.managerUnavailable, true);
  assert.equal(surface.inspectProblem, true);
  assert.equal(surface.showControls, true);

  const retryingUnavailable = t.reducer(state, { type: 'INSPECT_RETRY' });
  surface = t.updaterSurface(retryingUnavailable);
  assert.equal(retryingUnavailable.inspect.value.code, 'manager-unavailable');
  assert.equal(surface.managerUnavailable, true);
  assert.equal(surface.inspectRetrying, true);
  assert.equal(surface.showControls, true);

  state = t.reducer(t.makeInitialState(), { type: 'INSPECT_OK', info: { supported: false, code: 'unknown' } });
  surface = t.updaterSurface(state);
  assert.equal(surface.inspectProblem, true);
  assert.equal(surface.managerUnavailable, false);
  assert.equal(surface.showControls, true);

  state = t.reducer(t.makeInitialState(), { type: 'INSPECT_OK', info: { supported: false, code: 'npm' } });
  surface = t.updaterSurface(state);
  assert.equal(surface.inspectProblem, false);
  assert.equal(surface.showControls, false);

  const pin = { commit: 'a'.repeat(40), version: '0.6.2', repo: { owner: 'mathangler', repo: 'dsh-plugin-updater' } };
  state = { ...t.makeInitialState(), inspect: { phase: 'ready', value: { supported: false, self: true, selfUnpinned: true, pin } } };
  surface = t.updaterSurface(state);
  assert.equal(surface.selfUnpinned, true);
  assert.equal(surface.showControls, true);
  assert.equal(surface.pin, pin);
  state = { ...state, inspect: { phase: 'ready', value: { supported: false, self: true, selfUnpinned: true, pin: { ...pin, commit: 'abc' } } } };
  surface = t.updaterSurface(state);
  assert.equal(surface.pin, null);
});

test('retryInspect retries failed and unavailable inspections without starting a second request', () => {
  const { test: t } = loadClient();
  t.UPDATER_STORE.dispatch({ type: 'DETAIL_MOUNT', name: '@acme/demo', target: { isConnected: true } });
  t.UPDATER_STORE.dispatch({ type: 'INSPECT_FAIL', error: { code: 'network', message: 'offline' } });
  const before = t.UPDATER_STORE.getState();
  assert.equal(t.retryInspect(), true);
  let state = t.UPDATER_STORE.getState();
  assert.equal(state.inspect.phase, 'loading');
  assert.equal(state.inspect.retrying, true);
  assert.equal(state.inspect.error.code, 'network');
  assert.equal(state.inspectNonce, before.inspectNonce + 1);
  assert.equal(t.retryInspect(), false);
  // The overlay's follow-up INSPECT_LOADING must keep the retry state and error.
  t.UPDATER_STORE.dispatch({ type: 'INSPECT_LOADING' });
  state = t.UPDATER_STORE.getState();
  assert.equal(state.inspect.phase, 'loading');
  assert.equal(state.inspect.retrying, true);
  assert.equal(state.inspect.error.code, 'network');

  t.UPDATER_STORE.dispatch({ type: 'INSPECT_OK', info: { supported: false, code: 'manager-unavailable' } });
  assert.equal(t.retryInspect(), true);
  state = t.UPDATER_STORE.getState();
  assert.equal(state.inspect.phase, 'loading');
  assert.equal(state.inspect.retrying, true);
  assert.equal(state.inspect.value.code, 'manager-unavailable');
  assert.equal(t.updaterSurface(state).managerUnavailable, true);
  assert.equal(t.updaterSurface(state).inspectRetrying, true);
  assert.equal(t.retryInspect(), false);
  t.UPDATER_STORE.dispatch({ type: 'INSPECT_LOADING' });
  state = t.UPDATER_STORE.getState();
  assert.equal(state.inspect.phase, 'loading');
  assert.equal(state.inspect.retrying, true);
  assert.equal(state.inspect.value.code, 'manager-unavailable');

  const tr = (key, vars) => t.translate((name) => t.ZH[name], key, vars);
  const model = t.sectionViewModel(state, tr);
  assert.equal(model.kind, 'inspect-error');
  assert.equal(model.canRetry, true);
  assert.equal(model.retryBusy, true);

  t.UPDATER_STORE.dispatch({ type: 'INSPECT_OK', info: supportedInfo() });
  assert.equal(t.retryInspect(), false);
});

test('requestManualCheck marks only explicit manual runs and deduplicates the in-flight request', async () => {
  const { test: t, context } = loadClient();
  let calls = 0;
  context.fetch = async () => {
    calls += 1;
    return { status: 200, text: async () => JSON.stringify({ ok: true, value: { status: 'up-to-date', checkedAt: Date.now() } }) };
  };
  assert.equal(t.requestManualCheck(), false);
  t.UPDATER_STORE.dispatch({ type: 'DETAIL_MOUNT', name: '@acme/demo', target: { isConnected: true } });
  assert.equal(t.requestManualCheck(), false);
  t.UPDATER_STORE.dispatch({ type: 'INSPECT_OK', info: supportedInfo() });

  assert.equal(t.requestManualCheck(), true);
  let state = t.UPDATER_STORE.getState();
  assert.equal(state.check.status, 'checking');
  assert.equal(state.checkManual, true);
  assert.equal(state.checkManualName, '@acme/demo');
  assert.equal(t.manualToastKey(state), '');
  assert.equal(t.requestManualCheck(), false);
  await new Promise((resolve) => setTimeout(resolve, 20));
  state = t.UPDATER_STORE.getState();
  assert.equal(calls, 1);
  assert.equal(state.check.status, 'up-to-date');
  assert.equal(state.checkManual, true);
  assert.equal(t.manualToastKey(state), '@acme/demo|1');

  assert.equal(t.requestManualCheck(), true);
  state = t.UPDATER_STORE.getState();
  assert.equal(state.check.status, 'checking');
  assert.equal(state.checkEpoch, 2);
  assert.equal(t.manualToastKey(state), '');
  await new Promise((resolve) => setTimeout(resolve, 20));
  state = t.UPDATER_STORE.getState();
  assert.equal(calls, 2);
  assert.equal(state.check.status, 'up-to-date');
  assert.equal(t.manualToastKey(state), '@acme/demo|2');
});

test('status section mirrors check state and limits first-screen warnings to blocking outcomes', () => {
  const { test: t } = loadClient();
  const tr = (key, vars) => t.translate((name) => t.ZH[name], key, vars);

  let model = t.sectionViewModel(viewState(t, null), tr);
  assert.equal(model.visible, true);
  assert.equal(model.kind, 'idle');
  assert.equal(model.title, t.ZH.idle);
  assert.equal(model.warningText, '');

  model = t.sectionViewModel(viewState(t, { status: 'checking' }), tr);
  assert.equal(model.visible, true);
  assert.equal(model.kind, 'checking');
  assert.equal(model.tone, 'info');
  assert.equal(model.busy, true);
  assert.equal(model.title, t.ZH.statusChecking);
  assert.equal(model.warningText, '');

  model = t.sectionViewModel(viewState(t, { status: 'up-to-date', checkedAt: Date.now() }), tr);
  assert.equal(model.kind, 'up-to-date');
  assert.equal(model.tone, 'success');
  assert.equal(model.title, t.ZH.statusUpToDate);
  assert.match(model.sub, /^上次检查于 \d{2}:\d{2}$/);
  assert.equal(model.warningText, '');
  assert.equal(model.canRetry, false);
  assert.equal('badgeLabel' in model, false);

  // Update-job results stay in the modal; a failed job never leaks into the section.
  const failedJob = t.sectionViewModel({
    ...viewState(t, { status: 'up-to-date', checkedAt: Date.now() }),
    job: runningJob({ state: 'failed', phase: 'done', output: 'SECRET-OUTPUT', error: { code: 'network', message: 'boom' } }),
  }, tr);
  assert.equal(failedJob.kind, 'up-to-date');
  assert.equal(failedJob.warningText, '');
  assert.equal(JSON.stringify(failedJob).includes('SECRET-OUTPUT'), false);

  model = t.sectionViewModel(viewState(t, updateAvailable()), tr);
  assert.equal(model.kind, 'update-available');
  assert.equal(model.tone, 'info');
  assert.equal(model.title, t.translate((name) => t.ZH[name], 'statusUpdateAvailable', { version: '1.2.0' }));
  assert.equal(model.sub, '当前 1.0.0 → 1.2.0 · 目标提交 2222222');
  assert.equal(model.warningText, '');
  assert.ok(model.details.some((item) => item.label === t.ZH.targetCommitLabel
    && item.value === '2'.repeat(40) && item.mono === true));
  assert.ok(model.details.some((item) => item.label === t.ZH.updateSource && item.value === 'github:acme/demo'));

  const blocked = {
    status: 'blocked', bundle: updateAvailable().bundle, checkedAt: 1, code: 'incompatible',
    detail: 'needs a newer DSH', requirements: { '@deepseek-ai/dsh': '^9.0.0' },
    target: { version: '1.2.0', commit: '2'.repeat(40), branch: 'main' },
  };
  model = t.sectionViewModel(viewState(t, blocked), tr);
  assert.equal(model.kind, 'blocked');
  assert.equal(model.tone, 'warn');
  assert.equal(model.title, t.ZH.sectionBlockedTitle);
  assert.equal(model.sub, t.ZH.blockedIncompatible);
  assert.equal(model.warningText, t.ZH.statusBlocked + ' — ' + t.ZH.blockedIncompatible);
  assert.equal(model.warningTone, 'warn');
  assert.equal(model.canRetry, false);
  assert.ok(model.details.some((item) => item.label === t.ZH.requirementsLabel
    && item.value.includes('@deepseek-ai/dsh ^9.0.0')));

  model = t.sectionViewModel(viewState(t, { status: 'error', code: 'network', detail: 'offline' }), tr);
  assert.equal(model.kind, 'error');
  assert.equal(model.tone, 'error');
  assert.equal(model.title, t.ZH.statusCheckError);
  assert.equal(model.sub, t.ZH.errNetwork);
  assert.equal(model.warningText, t.ZH.statusCheckError + ' — ' + t.ZH.errNetwork);
  assert.equal(model.warningTone, 'error');
  assert.equal(model.canRetry, true);
  assert.equal(model.retryKind, 'check');
  assert.ok(model.details.some((item) => item.label === t.ZH.rawDetailLabel && item.value === 'offline'));

  model = t.sectionViewModel(viewState(t, { status: 'unsupported', code: 'npm' }), tr);
  assert.equal(model.visible, false);
  assert.equal(model.kind, 'hidden');
  model = t.sectionViewModel(viewState(t, null, { info: { supported: false, code: 'npm' } }), tr);
  assert.equal(model.visible, false);

  model = t.sectionViewModel(viewState(t, null, {
    inspect: { phase: 'failed', error: { code: 'network', message: 'offline' } },
  }), tr);
  assert.equal(model.visible, true);
  assert.equal(model.kind, 'inspect-error');
  assert.equal(model.tone, 'error');
  assert.equal(model.warningTone, 'error');
  assert.match(model.warningText, /无法连接更新服务/);
  assert.equal(model.canRetry, true);
  assert.equal(model.retryKind, 'inspect');

  model = t.sectionViewModel(viewState(t, null, {
    inspect: { phase: 'loading', error: { code: 'network', message: 'offline' } },
  }), tr);
  assert.equal(model.kind, 'inspect-error');
  assert.equal(model.canRetry, true);
  assert.equal(model.retryBusy, true);

  model = t.sectionViewModel(viewState(t, null, { info: { supported: false, code: 'manager-unavailable' } }), tr);
  assert.equal(model.kind, 'inspect-error');
  assert.equal(model.warningText, t.ZH.errManagerUnavailable);
  assert.equal(model.canRetry, true);
  assert.equal(model.retryKind, 'inspect');

  const pin = { commit: 'a'.repeat(40), version: '0.6.2', repo: { owner: 'mathangler', repo: 'dsh-plugin-updater' } };
  const pinInfo = { supported: false, self: true, selfUnpinned: true, pin, pinDetail: 'verified' };
  model = t.sectionViewModel(viewState(t, null, { activeName: t.SELF_NAME, info: pinInfo }), tr);
  assert.equal(model.visible, true);
  assert.equal(model.kind, 'self-pin');
  assert.equal(model.tone, 'warn');
  assert.equal(model.warningText, t.ZH.pinNeededDetail);
  assert.equal(model.warningTone, 'warn');
  assert.equal(model.canRetry, false);
  assert.ok(model.details.some((item) => item.label === t.ZH.pinCurrentVersion && item.value === pin.commit));

  const { pin: _pin, ...unverified } = pinInfo;
  model = t.sectionViewModel(viewState(t, null, { activeName: t.SELF_NAME, info: unverified }), tr);
  assert.equal(model.kind, 'self-pin');
  assert.equal(model.tone, 'error');
  assert.equal(model.warningText, t.ZH.selfUnpinned);
  assert.equal(model.warningTone, 'error');
  assert.equal(model.canRetry, false);
});

test('detail bridge mounts the active subject and keeps an update dialog alive across native refresh', () => {
  const { test: t } = loadClient();
  const target = { connected: true };
  let state = t.reducer(t.makeInitialState(), { type: 'DETAIL_MOUNT', name: '@acme/demo', target });
  assert.equal(state.activeName, '@acme/demo');
  assert.equal(state.detailTarget, target);
  assert.equal(state.inspect.phase, 'loading');
  state = t.reducer(state, { type: 'INSPECT_OK', info: updateAvailable() });
  state = t.reducer(state, { type: 'CHECK_START' });
  state = t.reducer(state, { type: 'CHECK_RESULT', result: updateAvailable() });
  state = t.reducer(state, { type: 'DIALOG_OPEN_CONFIRM' });
  assert.equal(state.dialog.kind, 'confirm');
  state = t.reducer(state, { type: 'JOB_ACCEPTED', job: runningJob() });
  assert.equal(state.dialog.kind, 'job');
  const unmounted = t.reducer(state, { type: 'DETAIL_UNMOUNT', target });
  assert.equal(unmounted.activeName, null);
  assert.equal(unmounted.detailTarget, null);
  assert.equal(unmounted.dialog.kind, 'job');
  assert.equal(unmounted.job.id, 'job-1');
  assert.equal(t.reducer(state, { type: 'DETAIL_UNMOUNT', target: { connected: false } }), state);
  const completed = t.reducer(state, {
    type: 'JOB_POLL_OK',
    job: runningJob({ state: 'succeeded', phase: 'done', installedVersion: '1.2.0' }),
  });
  assert.equal(completed.dialog.kind, 'job');
  const closed = t.reducer(completed, { type: 'DIALOG_CLOSE' });
  assert.equal(closed.dialog, null);
  const reopened = t.reducer(closed, { type: 'DETAIL_MOUNT', name: '@acme/demo', target });
  assert.equal(reopened.job, null);
  assert.equal(reopened.inspect.phase, 'loading');
  const rechecking = t.reducer(closed, { type: 'CHECK_START' });
  assert.equal(rechecking.job, null);
  assert.equal(rechecking.check.status, 'checking');
  const resultReplacesSummary = t.reducer(closed, { type: 'CHECK_RESULT', result: updateAvailable() });
  assert.equal(resultReplacesSummary.job, null);
  assert.equal(resultReplacesSummary.check.status, 'update-available');
  const selfSettled = { ...t.makeInitialState(), activeName: t.SELF_NAME, selfStatus: { status: 'succeeded', installedVersion: '1.0.0' } };
  const selfRechecking = t.reducer(selfSettled, { type: 'CHECK_START' });
  assert.equal(selfRechecking.selfStatus, null);
  assert.equal(selfRechecking.selfRecord, null);
  const pinPending = { requestId: 'request-1', intent: 'pin', fromVersion: '1.0.0', toVersion: '1.0.0', targetCommit: 'a'.repeat(40), startedAt: 1 };
  const view = t.headerViewState({ ...state, activeName: '@acme/other', selfPending: pinPending, selfRecord: pinPending });
  assert.equal(view.selfPending, null);
  assert.equal(view.job, null);
  const selfView = t.headerViewState({ ...state, activeName: t.SELF_NAME, job: { ...runningJob(), name: t.SELF_NAME } });
  assert.equal(selfView.job.id, 'job-1');
  const calls = [];
  const off = t.UPDATER_STORE.subscribe(() => { calls.push(1); });
  t.UPDATER_STORE.dispatch({ type: 'DETAIL_MOUNT', name: '@acme/demo', target });
  assert.equal(t.UPDATER_STORE.getState().activeName, '@acme/demo');
  assert.equal(calls.length, 1);
  off();
  t.UPDATER_STORE.dispatch({ type: 'DETAIL_UNMOUNT', target });
  assert.equal(t.UPDATER_STORE.getState().activeName, null);
  assert.equal(calls.length, 1);
});

test('English and Chinese dictionaries have matching keys, placeholders and mapped copy', () => {
  const { test: t } = loadClient();
  assert.deepEqual(Object.keys(t.EN).sort(), Object.keys(t.ZH).sort());
  for (const key of Object.keys(t.EN)) {
    assert.equal(typeof t.EN[key], 'string', key);
    assert.equal(typeof t.ZH[key], 'string', key);
    assert.notEqual(t.EN[key], '', key);
    assert.notEqual(t.ZH[key], '', key);
    const en = [...t.EN[key].matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]).sort();
    const zh = [...t.ZH[key].matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(en, zh, 'placeholder mismatch in ' + key);
  }
  for (const map of [t.BLOCKED_KEYS, t.ERROR_KEYS, t.MODE_KEYS, t.PHASE_KEYS]) {
    for (const key of Object.values(map)) assert.ok(Object.hasOwn(t.EN, key), key);
  }
  const used = new Set([...source.matchAll(/\btr\('([A-Za-z0-9]+)'/g)].map((m) => m[1]));
  for (const key of used) assert.ok(Object.hasOwn(t.EN, key), 'missing locale key ' + key);
  assert.equal(t.EN.updateOutput, 'View installation output');
  assert.equal(t.ZH.updateOutput, '查看安装输出');
  assert.ok(used.size > 60);
});

test('translation falls back to English and interpolates named values', () => {
  const { test: t } = loadClient();
  assert.equal(t.translate(undefined, 'updateTo', { version: '2.0.0' }), 'Update to 2.0.0');
  assert.equal(t.translate((key) => key, 'check'), 'Check for updates');
  assert.equal(t.translate(() => '本地化 {version}', 'updateTo', { version: '3.1.0' }), '本地化 3.1.0');
  assert.equal(t.translate(() => '', 'cancel'), 'Cancel');
});

test('postJson sends only the expected POST envelope and classifies failures', async () => {
  const { test: t } = loadClient();
  const calls = [];
  const okFetch = async (url, init) => {
    calls.push({ url, init });
    return { status: 200, text: async () => JSON.stringify({ ok: true, value: { supported: true } }) };
  };
  let result = await t.postJson(okFetch, 'inspect', { name: '@acme/demo' });
  assert.deepEqual(plain(result), { ok: true, value: { supported: true } });
  assert.equal(calls[0].url, '/plugin-updater/inspect');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(plain(calls[0].init.headers), { 'content-type': 'application/json' });
  assert.equal(calls[0].init.body, '{"name":"@acme/demo"}');

  result = await t.postJson(async () => ({
    status: 409,
    text: async () => JSON.stringify({ ok: false, error: { code: 'invalid-builds', message: 'no' } }),
  }), 'job/approve', { jobId: 'j', builds: [] });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'invalid-builds');
  assert.equal(result.transport, undefined);

  result = await t.postJson(async () => ({ status: 404, text: async () => 'Not Found' }), 'self-status', {});
  assert.equal(result.ok, false);
  assert.notEqual(result.transport, true);
  assert.match(result.error.message, /Not Found/);

  result = await t.postJson(async () => ({ status: 200, text: async () => '<html>not json</html>' }), 'self-status', {});
  assert.equal(result.ok, false);

  result = await t.postJson(async () => { throw new Error('offline'); }, 'inspect', {});
  assert.equal(result.ok, false);
  assert.equal(result.transport, true);
  assert.equal(result.error.code, 'network');

  const aborted = Object.assign(new Error('aborted'), { name: 'AbortError' });
  result = await t.postJson(async () => { throw aborted; }, 'inspect', {});
  assert.equal(result.aborted, true);
  assert.equal(result.transport, true);
});

test('check and self-status response normalizers reject malformed payloads safely', () => {
  const { test: t } = loadClient();
  assert.equal(t.normalizeCheckResult(updateAvailable()).status, 'update-available');
  assert.equal(t.normalizeCheckResult({ status: 'up-to-date' }).status, 'up-to-date');
  assert.equal(t.normalizeCheckResult({ status: 'blocked', code: 'incompatible' }).status, 'blocked');
  assert.deepEqual(plain(t.normalizeCheckResult({ status: 'error', code: 'network', message: 'down' })), {
    status: 'error', code: 'network', detail: 'down',
  });
  assert.deepEqual(plain(t.normalizeCheckResult({ status: 'unexpected', message: 'huh' })), {
    status: 'error', code: 'unknown', detail: 'huh',
  });
  assert.equal(t.normalizeCheckResult({ status: 'update-available', mode: 'atomic' }).status, 'error');
  assert.equal(t.normalizeCheckResult(null).status, 'error');

  assert.deepEqual(plain(t.normalizeSelfStatus({ status: 'in-progress' })), { status: 'in-progress' });
  assert.deepEqual(plain(t.normalizeSelfStatus({
    status: 'succeeded', installedVersion: '0.2.0', requiresRestart: true,
  })), { status: 'succeeded', installedVersion: '0.2.0', requiresRestart: true });
  assert.equal(t.normalizeSelfStatus({ status: 'succeeded', installedVersion: '0.2.0' }).requiresRestart, false);
  assert.deepEqual(plain(t.normalizeSelfStatus({ status: 'rolled-back', installedVersion: '0.1.0' })), {
    status: 'rolled-back', installedVersion: '0.1.0',
  });
  assert.equal(t.normalizeSelfStatus({ status: 'succeeded' }), null);
  assert.equal(t.normalizeSelfStatus({ status: 'bogus' }), null);
  assert.equal(t.normalizeSelfStatus(null), null);
  assert.equal(t.isSelfTerminal('succeeded'), true);
  assert.equal(t.isSelfTerminal('in-progress'), false);
});

test('debates, build names and expected update targets are normalized', () => {
  const { test: t } = loadClient();
  assert.deepEqual(plain(t.uniqueBuilds(['z', 'a', 'z', '', 3, 'a'])), ['a', 'z']);
  assert.equal(t.uniqueBuilds(null).length, 0);
  assert.equal(t.shortCommit('abcdef0123456789'), 'abcdef0');
  const check = updateAvailable({ mode: 'migrate' });
  assert.deepEqual(plain(t.buildExpected(check)), {
    fromVersion: '1.0.0', targetVersion: '1.2.0',
    commit: '2222222222222222222222222222222222222222',
    spec: 'github:acme/demo#2222222222222222222222222222222222222222',
    mode: 'migrate',
  });
  assert.equal(t.buildExpected({ ...check, target: null }), null);
  assert.equal(t.buildExpected({ ...check, mode: 'other' }), null);
  assert.equal(t.buildExpected({ ...check, status: 'blocked' }), null);
});

test('self pending record is persisted before polling, validated and cleared by exact id', () => {
  const { test: t } = loadClient();
  const store = makeStore();
  const expected = t.buildExpected(updateAvailable({ mode: 'self' }));
  const pending = t.selfPendingFromExpected(expected, '11111111-1111-4111-8111-111111111111', 1000);
  assert.deepEqual(plain(pending), {
    name: 'dsh-plugin-updater',
    requestId: '11111111-1111-4111-8111-111111111111',
    intent: 'update',
    fromVersion: '1.0.0',
    toVersion: '1.2.0',
    targetCommit: '2222222222222222222222222222222222222222',
    startedAt: 1000,
  });
  assert.equal(t.selfPendingFromExpected(t.buildExpected(updateAvailable()), 'id', 1), null);
  assert.equal(t.saveSelfPending(pending, store), true);
  assert.deepEqual(plain(t.loadSelfPending('dsh-plugin-updater', store)), plain(pending));
  assert.equal(t.loadSelfPending('@acme/demo', store), null);
  assert.equal(t.clearSelfPendingIf('wrong-id', store), false);
  assert.ok(store.data.has(t.SELF_PENDING_KEY));
  assert.equal(t.clearSelfPendingIf(pending.requestId, store), true);
  assert.equal(store.data.has(t.SELF_PENDING_KEY), false);

  store.setItem(t.SELF_PENDING_KEY, '{broken');
  assert.equal(t.loadSelfPending('dsh-plugin-updater', store), null);
  assert.equal(store.data.has(t.SELF_PENDING_KEY), false);

  store.setItem(t.SELF_PENDING_KEY, JSON.stringify({ ...plain(pending), startedAt: 0 }));
  assert.equal(t.loadSelfPending('dsh-plugin-updater', store), null);
  const throwing = { setItem() { throw new Error('quota'); } };
  assert.equal(t.saveSelfPending(pending, throwing), false);
});

test('job started by the Host keeps the same pending id or aligns to the authoritative job id', () => {
  const { test: t } = loadClient();
  const pending = {
    name: 'dsh-plugin-updater', requestId: 'client-id', fromVersion: '1.0.0', toVersion: '2.0.0',
    targetCommit: 'a'.repeat(40), startedAt: 10,
  };
  const job = runningJob({ name: 'dsh-plugin-updater', requestId: 'host-id', mode: 'self' });
  assert.deepEqual(plain(t.alignPendingWithJob(pending, job)), {
    ...pending,
    intent: 'update',
    requestId: 'host-id',
    fromVersion: '1.0.0',
    toVersion: '1.2.0',
    targetCommit: '2222222222222222222222222222222222222222',
  });
  assert.deepEqual(plain(t.alignPendingWithJob(pending, runningJob())), pending);
});

test('a stale terminal self job does not take over a newer pending record', () => {
  const { test: t } = loadClient();
  const pending = {
    name: 'dsh-plugin-updater', requestId: 'client-id', fromVersion: '1.0.0', toVersion: '2.0.0',
    targetCommit: 'a'.repeat(40), startedAt: 10,
  };
  let state = t.reducer(t.makeInitialState(), { type: 'SELF_PENDING_SET', pending });
  const oldTerminal = runningJob({
    name: 'dsh-plugin-updater', requestId: 'old-job', mode: 'self',
    state: 'succeeded', phase: 'done', toVersion: '1.2.0',
    targetCommit: '2'.repeat(40),
  });
  state = t.reducer(state, { type: 'INSPECT_OK', info: { supported: true, job: oldTerminal } });
  assert.deepEqual(plain(state.selfPending), pending);

  let active = t.reducer(t.makeInitialState(), { type: 'SELF_PENDING_SET', pending });
  const otherActive = runningJob({
    name: 'dsh-plugin-updater', requestId: 'other-tab', mode: 'self',
    toVersion: '1.2.0', targetCommit: '2'.repeat(40),
  });
  active = t.reducer(active, { type: 'INSPECT_OK', info: { supported: true, job: otherActive } });
  assert.equal(active.selfPending.requestId, 'other-tab');
  assert.equal(active.selfPending.toVersion, '1.2.0');
});

test('self-pin pending has a pin intent, validates its full commit and survives storage', () => {
  const { test: t } = loadClient();
  const commit = 'a'.repeat(40);
  const pin = { commit, version: '0.1.2', enabled: true, repo: { owner: 'acme', repo: 'dsh-plugin-updater' } };
  const pending = t.selfPinPending(pin, '11111111-1111-4111-8111-111111111111', 1000);
  assert.deepEqual(plain(pending), {
    name: 'dsh-plugin-updater',
    requestId: '11111111-1111-4111-8111-111111111111',
    intent: 'pin',
    fromVersion: '0.1.2',
    toVersion: '0.1.2',
    targetCommit: commit,
    startedAt: 1000,
  });
  assert.equal(t.selfPinPending({ ...pin, commit: 'abc1234' }, 'id', 1), null);
  assert.equal(t.selfPinPending({ ...pin, version: '' }, 'id', 1), null);
  assert.equal(t.selfPinPending(pin, 'id', 0), null);
  const store = makeStore();
  assert.equal(t.saveSelfPending(pending, store), true);
  assert.deepEqual(plain(t.loadSelfPending('dsh-plugin-updater', store)), plain(pending));

  // Recovery records created by 0.1.2 predate this field and remain self-updates.
  const old = plain(pending);
  delete old.intent;
  store.setItem(t.SELF_PENDING_KEY, JSON.stringify(old));
  assert.equal(t.loadSelfPending('dsh-plugin-updater', store).intent, 'update');
});

test('self-pin needs a verified pin candidate and a pin job cannot steal its pending id', () => {
  const { test: t } = loadClient();
  const commit = 'a'.repeat(40);
  const info = {
    supported: false, self: true, selfUnpinned: true, code: 'self-unpinned',
    pin: { commit, version: '0.1.2', enabled: true, repo: { owner: 'acme', repo: 'dsh-plugin-updater' } },
  };
  let state = t.reducer(t.makeInitialState(), { type: 'INSPECT_OK', info });
  assert.equal(t.reducer(state, { type: 'DIALOG_OPEN_CONFIRM' }).dialog, null);
  state = t.reducer(state, { type: 'DIALOG_OPEN_PIN' });
  assert.equal(state.dialog.kind, 'pin');
  assert.equal(t.canCloseDialog(state), true);

  const noPin = t.reducer(t.makeInitialState(), { type: 'INSPECT_OK', info: { ...info, pin: undefined } });
  assert.equal(t.reducer(noPin, { type: 'DIALOG_OPEN_PIN' }).dialog, null);

  const pending = t.selfPinPending(info.pin, '11111111-1111-4111-8111-111111111111', 1000);
  state = t.reducer(state, { type: 'SELF_PENDING_SET', pending, open: false, resetStatus: true });
  state = t.reducer(state, { type: 'PIN_START_BEGIN' });
  assert.equal(state.starting, true);
  assert.equal(state.dialog.kind, 'pin');
  assert.equal(t.canCloseDialog(state), false);
  assert.equal(t.headerDescriptor(state).key, 'statusPinInProgress');
  state = t.reducer(state, { type: 'PIN_START_FAIL', error: { code: 'github-unreachable', message: 'offline' } });
  assert.equal(state.starting, false);
  assert.equal(state.pinError.code, 'github-unreachable');
  assert.equal(state.selfPending, null);
  assert.equal(state.selfRecord, null);
  assert.equal(state.dialog.kind, 'pin');
  assert.equal(t.canCloseDialog(state), true);

  state = { ...t.makeInitialState(), selfPending: pending, selfRecord: pending };
  state = t.reducer(state, { type: 'PIN_STARTED' });
  assert.equal(state.dialog.kind, 'self');
  assert.equal(state.selfPending, pending);
  assert.equal(t.headerDescriptor(state).key, 'statusPinInProgress');
  const job = runningJob({ name: 'dsh-plugin-updater', requestId: 'host-id', mode: 'self' });
  assert.deepEqual(plain(t.alignPendingWithJob(pending, job)), plain(pending));
});

test('pin recovery reports its own success, preserved rollback and unknown outcomes', () => {
  const { test: t } = loadClient();
  const commit = 'a'.repeat(40);
  const pending = t.selfPinPending({ commit, version: '0.1.2' }, '11111111-1111-4111-8111-111111111111', 1000);
  let state = { ...t.makeInitialState(), selfPending: pending, selfRecord: pending, dialog: { kind: 'self' } };
  state = t.reducer(state, {
    type: 'SELF_STATUS', record: pending, open: true,
    value: { status: 'in-progress', installedVersion: '0.1.2' },
  });
  assert.equal(state.selfPending, pending);
  assert.equal(t.headerDescriptor(state).key, 'statusPinInProgress');
  assert.equal(t.headerDescriptor(state).tone, 'info');
  state = t.reducer(state, {
    type: 'SELF_STATUS', record: pending, open: true,
    value: { status: 'succeeded', installedVersion: '0.1.2', requiresRestart: false },
  });
  assert.equal(state.selfPending, null);
  assert.equal(state.selfRecord.intent, 'pin');
  assert.equal(t.headerDescriptor(state).key, 'statusPinSuccess');
  assert.equal(t.headerDescriptor(state).params.commit, 'aaaaaaa');
  assert.equal(state.dialog.kind, 'self');

  let rolled = { ...t.makeInitialState(), selfPending: pending, selfRecord: pending };
  rolled = t.reducer(rolled, {
    type: 'SELF_STATUS', record: pending, open: true,
    value: { status: 'rolled-back', installedVersion: '0.1.2' },
  });
  assert.equal(rolled.selfPending, null);
  assert.equal(t.headerDescriptor(rolled).key, 'statusPinFailedPreserved');
  assert.equal(t.headerDescriptor(rolled).tone, 'warn');

  let unknown = { ...t.makeInitialState(), selfPending: pending, selfRecord: pending };
  unknown = t.reducer(unknown, {
    type: 'SELF_STATUS', record: pending, open: true,
    value: { status: 'unknown', installedVersion: '0.1.2' },
  });
  assert.equal(t.headerDescriptor(unknown).key, 'statusPinUnknown');
  assert.equal(t.headerDescriptor(unknown).tone, 'error');
});

test('dialog close policy blocks running jobs and in-flight confirmations', () => {
  const { test: t } = loadClient();
  const base = t.makeInitialState();
  assert.equal(t.canCloseDialog(base), true);
  assert.equal(t.canCloseDialog({ ...base, dialog: { kind: 'confirm' }, starting: false }), true);
  assert.equal(t.canCloseDialog({ ...base, dialog: { kind: 'confirm' }, starting: true }), false);
  const running = runningJob();
  assert.equal(t.canCloseDialog({ ...base, dialog: { kind: 'job' }, job: running }), false);
  assert.equal(t.canCloseDialog({
    ...base, dialog: { kind: 'job' }, job: runningJob({ state: 'awaiting-builds', phase: 'waiting-approval' }),
  }), true);
  assert.equal(t.canCloseDialog({
    ...base, dialog: { kind: 'job' }, approving: true,
    job: runningJob({ state: 'awaiting-builds', phase: 'waiting-approval' }),
  }), false);
  assert.equal(t.canCloseDialog({
    ...base, dialog: { kind: 'job' }, job: running, jobMissing: true,
  }), true);
  assert.equal(t.canCloseDialog({ ...base, dialog: { kind: 'self' } }), true);
});

test('inspect restores an active job, while historical terminal jobs never obscure a fresh check', () => {
  const { test: t } = loadClient();
  let state = t.makeInitialState();
  state = t.reducer(state, {
    type: 'INSPECT_OK',
    info: { supported: true, self: false, job: runningJob() },
  });
  assert.equal(state.inspect.phase, 'ready');
  assert.equal(state.dialog.kind, 'job');
  assert.equal(state.job.id, 'job-1');

  const terminal = runningJob({ state: 'succeeded', phase: 'done', installedVersion: '1.2.0' });
  const fresh = t.reducer(t.makeInitialState(), {
    type: 'INSPECT_OK',
    info: { supported: true, self: false, job: terminal },
  });
  assert.equal(fresh.dialog, null);
  assert.equal(fresh.job, null);
  assert.equal(t.headerDescriptor(fresh).key, 'idle');

  // A terminal summary stays while the same detail already holds it, and a
  // background inspect refresh must not regress it back to running.
  state = t.reducer(t.makeInitialState(), { type: 'JOB_ACCEPTED', job: terminal });
  state = t.reducer(state, { type: 'DIALOG_CLOSE' });
  assert.equal(t.headerDescriptor(state).key, 'statusJobSuccess');
  state = t.reducer(state, {
    type: 'INSPECT_OK',
    info: { supported: true, self: false, job: runningJob() },
  });
  assert.equal(state.job.state, 'succeeded');
  assert.equal(state.dialog, null);
  assert.equal(t.headerDescriptor(state).key, 'statusJobSuccess');

  state = t.reducer(t.makeInitialState(), { type: 'INSPECT_OK', info: { supported: false, code: 'npm' } });
  assert.equal(state.inspect.value.supported, false);
  assert.equal(state.dialog, null);
});

test('check -> confirm -> running blocks close, awaiting builds requires separate approval', () => {
  const { test: t } = loadClient();
  let state = t.makeInitialState();
  state = t.reducer(state, { type: 'CHECK_START' });
  assert.equal(state.check.status, 'checking');
  assert.equal(t.headerDescriptor(state).key, 'statusChecking');
  state = t.reducer(state, { type: 'CHECK_RESULT', result: updateAvailable() });
  assert.equal(t.headerDescriptor(state).key, 'statusUpdateAvailable');
  state = t.reducer(state, { type: 'DIALOG_OPEN_CONFIRM' });
  assert.equal(state.dialog.kind, 'confirm');
  state = t.reducer(state, { type: 'START_BEGIN' });
  assert.equal(state.starting, true);
  assert.equal(t.canCloseDialog(state), false);
  assert.equal(t.reducer(state, { type: 'DIALOG_CLOSE' }).dialog.kind, 'confirm');
  state = t.reducer(state, { type: 'JOB_ACCEPTED', job: runningJob() });
  assert.equal(state.dialog.kind, 'job');
  assert.equal(state.starting, false);
  assert.equal(t.reducer(state, { type: 'DIALOG_CLOSE' }).dialog.kind, 'job');
  const awaiting = runningJob({
    state: 'awaiting-builds', phase: 'waiting-approval', pendingBuilds: ['esbuild', 'sharp', 'esbuild'],
  });
  state = t.reducer(state, { type: 'JOB_POLL_OK', job: awaiting });
  assert.equal(t.headerDescriptor(state).key, 'statusJobApproval');
  assert.equal(t.headerDescriptor(state).params.count, 2);
  assert.equal(t.reducer(state, { type: 'DIALOG_CLOSE' }).dialog, null);
  state = t.reducer(state, { type: 'DIALOG_OPEN_JOB' });
  assert.equal(state.dialog.kind, 'job');
  state = t.reducer(state, { type: 'APPROVAL_BEGIN' });
  assert.equal(state.approving, true);
  assert.equal(t.reducer(state, { type: 'DIALOG_CLOSE' }).dialog.kind, 'job');
  state = t.reducer(state, { type: 'APPROVAL_ERR', error: { code: 'invalid-builds', message: 'changed' } });
  assert.equal(state.approving, false);
  assert.equal(state.approvalError.code, 'invalid-builds');
  assert.equal(t.canCloseDialog(state), true);
  state = t.reducer(state, { type: 'APPROVAL_OK', job: runningJob({ id: 'job-1', phase: 'installing' }) });
  assert.equal(state.approving, false);
  assert.equal(state.job.state, 'running');
  assert.equal(state.approvalError, null);
});

test('stale start and busy refusal never mutate the displayed job as a new start', () => {
  const { test: t } = loadClient();
  let state = t.makeInitialState();
  state = t.reducer(state, { type: 'CHECK_RESULT', result: updateAvailable() });
  state = t.reducer(state, { type: 'DIALOG_OPEN_CONFIRM' });
  state = t.reducer(state, { type: 'START_BEGIN' });
  const stale = updateAvailable({
    checkedAt: 2,
    target: {
      version: '1.3.0', commit: '3'.repeat(40),
      spec: 'github:acme/demo#' + '3'.repeat(40), branch: 'main',
    },
  });
  state = t.reducer(state, { type: 'START_STALE', check: stale });
  assert.equal(state.starting, false);
  assert.equal(state.dialog, null);
  assert.equal(state.check.target.version, '1.3.0');
  assert.equal(t.headerDescriptor(state).key, 'statusUpdateAvailable');

  state = t.reducer(state, { type: 'START_BEGIN' });
  state = t.reducer(state, { type: 'START_BEGIN' });
  state = t.reducer(state, {
    type: 'JOB_ACCEPTED',
    job: runningJob({ id: 'other', requestId: 'other-req' }),
  });
  assert.equal(state.starting, false);
  assert.equal(state.job.id, 'other');
  assert.equal(state.dialog.kind, 'job');
});

test('success and rollback refresh status, clear stale check and allow a fresh check after close', () => {
  const { test: t } = loadClient();
  let state = t.makeInitialState();
  state = { ...state, check: updateAvailable(), dialog: { kind: 'job' }, job: runningJob() };
  const succeeded = runningJob({
    state: 'succeeded', phase: 'done', installedVersion: '1.2.0', requiresRestart: true,
  });
  let next = t.reducer(state, { type: 'JOB_POLL_OK', job: succeeded });
  assert.equal(next.check, null);
  assert.equal(next.dialog.kind, 'job');
  assert.equal(t.headerDescriptor(next).key, 'statusJobRestart');
  assert.equal(t.headerDescriptor(next).tone, 'warn');

  state = t.makeInitialState();
  state = { ...state, check: updateAvailable(), dialog: { kind: 'job' }, job: runningJob() };
  const restored = runningJob({
    state: 'failed', phase: 'done', fromVersion: '1.0.0', toVersion: '1.2.0',
    installedVersion: '1.0.0',
    rollback: { attempted: true, succeeded: true, version: '1.0.0' },
    error: { code: 'operation-error', message: 'install failed' },
  });
  next = t.reducer(state, { type: 'JOB_POLL_OK', job: restored });
  assert.equal(next.check, null);
  assert.equal(t.headerDescriptor(next).key, 'statusJobFailedRestore');
  assert.equal(t.headerDescriptor(next).params.version, '1.0.0');
  assert.equal(t.canCloseDialog(next), true);
  next = t.reducer(next, { type: 'DIALOG_CLOSE' });
  assert.equal(next.check, null);
  next = t.reducer(next, { type: 'CHECK_START' });
  assert.equal(next.check.status, 'checking');
});

test('failed rollback is surfaced as the critical state and missing jobs stop polling safely', () => {
  const { test: t } = loadClient();
  let state = t.makeInitialState();
  const preserved = runningJob({
    state: 'failed', phase: 'done', fromVersion: '1.0.0', toVersion: '2.0.0',
    installedVersion: '1.0.0', rollback: { attempted: false, succeeded: true, version: '1.0.0' },
    error: { code: 'manager-unavailable', message: 'plugin manager is unavailable' },
  });
  assert.equal(t.headerDescriptor({ ...state, job: preserved }).key, 'statusJobFailedPreserved');
  assert.equal(t.headerDescriptor({ ...state, job: preserved }).tone, 'warn');

  // Missing rollback reports and unverified rollback attempts are both critical:
  // neither establishes that the previous version is still usable.
  const unreported = runningJob({
    state: 'failed', phase: 'done', error: { code: 'unknown', message: 'unexpected failure' },
  });
  assert.equal(t.headerDescriptor({ ...state, job: unreported }).key, 'statusCritical');
  const unverified = runningJob({
    state: 'failed', phase: 'done', rollback: { attempted: false, succeeded: false },
    error: { code: 'manager-unavailable', message: 'plugin manager disappeared' },
  });
  assert.equal(t.headerDescriptor({ ...state, job: unverified }).key, 'statusCritical');

  state = {
    ...state, dialog: { kind: 'job' }, job: runningJob({
      state: 'failed',
      phase: 'done',
      rollback: { attempted: true, succeeded: false, detail: 'old bundle vanished' },
      error: { code: 'operation-error', message: 'target install failed' },
    }),
  };
  assert.equal(t.headerDescriptor(state).key, 'statusCritical');
  assert.equal(t.headerDescriptor(state).tone, 'error');

  state = t.makeInitialState();
  state = {
    ...state, dialog: { kind: 'job' }, job: runningJob(),
    check: updateAvailable(),
  };
  state = t.reducer(state, { type: 'JOB_MISSING', jobId: 'job-1' });
  assert.equal(state.jobMissing, true);
  assert.equal(t.canCloseDialog(state), true);
  assert.equal(t.headerDescriptor(state).key, 'statusJobUnknown');
  const closed = t.reducer(state, { type: 'DIALOG_CLOSE' });
  assert.equal(closed.dialog, null);
  assert.equal(closed.job, null);
  assert.equal(closed.jobMissing, false);
  assert.equal(closed.check, null);
  assert.equal(closed.checkKey, '');
});

test('a lost update job cannot mask a fresh check, a reopened detail or a recovered job', () => {
  const { test: t } = loadClient();
  const target = { isConnected: true };
  const key = '@acme/demo|1.0.0|pinned|github:acme/demo#1111111111111111111111111111111111111111';
  const lost = {
    ...t.makeInitialState(),
    activeName: '@acme/demo', detailTarget: target,
    job: runningJob(), jobMissing: true,
    check: updateAvailable(), checkKey: key,
  };
  assert.equal(t.headerDescriptor(lost).key, 'statusJobUnknown');

  for (const action of [
    { type: 'CHECK_START', name: '@acme/demo', key },
    { type: 'CHECK_RESULT', name: '@acme/demo', key, result: { status: 'up-to-date', checkedAt: 1 } },
  ]) {
    const next = t.reducer(lost, action);
    assert.equal(next.job, null);
    assert.equal(next.jobMissing, false);
    assert.equal(next.checkKey, key);
    assert.notEqual(t.headerDescriptor(next).key, 'statusJobUnknown');
  }

  const withoutCheck = { ...lost, check: null, checkKey: '' };
  const reopened = t.reducer(withoutCheck, { type: 'DETAIL_MOUNT', name: '@acme/demo', target });
  assert.equal(reopened.job, null);
  assert.equal(reopened.jobMissing, false);
  const active = { ...withoutCheck, jobMissing: false };
  const kept = t.reducer(active, { type: 'DETAIL_MOUNT', name: '@acme/demo', target });
  assert.equal(kept.job.id, 'job-1');

  const terminal = runningJob({ state: 'succeeded', phase: 'done', installedVersion: '1.2.0' });
  const inspected = t.reducer(lost, { type: 'INSPECT_OK', info: { supported: true, self: false, job: terminal } });
  assert.equal(inspected.jobMissing, false);
  assert.equal(inspected.job.state, 'succeeded');
  const gone = t.reducer(lost, { type: 'INSPECT_OK', info: { supported: true, self: false, job: null } });
  assert.equal(gone.job, null);
  assert.equal(gone.jobMissing, false);

  const unknown = { ...lost, job: runningJob({ state: 'cancelled' }), jobMissing: false };
  const replaced = t.reducer(unknown, {
    type: 'CHECK_RESULT', name: '@acme/demo', key, result: { status: 'up-to-date', checkedAt: 1 },
  });
  assert.equal(replaced.job, null);
  assert.equal(replaced.check.status, 'up-to-date');
});

test('approval error is cleared by a successful approval and job error is preserved', () => {
  const { test: t } = loadClient();
  let state = t.makeInitialState();
  state = {
    ...state,
    dialog: { kind: 'job' },
    job: runningJob({ state: 'awaiting-builds', phase: 'waiting-approval', pendingBuilds: ['a'] }),
  };
  state = t.reducer(state, { type: 'APPROVAL_BEGIN' });
  state = t.reducer(state, { type: 'APPROVAL_ERR', error: { code: 'network', message: 'offline' } });
  state = t.reducer(state, { type: 'APPROVAL_BEGIN' });
  state = t.reducer(state, { type: 'APPROVAL_OK', job: { ...state.job, state: 'running', phase: 'installing' } });
  assert.equal(state.approvalError, null);
  assert.equal(state.job.state, 'running');
});

test('self pending is opened for recovery, aligned with the Host id and cleared only by terminal status', () => {
  const { test: t } = loadClient();
  const pending = {
    name: 'dsh-plugin-updater',
    requestId: '11111111-1111-4111-8111-111111111111',
    fromVersion: '0.1.0', toVersion: '0.2.0', targetCommit: 'a'.repeat(40), startedAt: 500,
  };
  let state = t.makeInitialState();
  state = t.reducer(state, { type: 'INSPECT_OK', info: { supported: true, self: true } });
  state = t.reducer(state, { type: 'SELF_PENDING_SET', pending, resetStatus: true, open: false });
  state = t.reducer(state, { type: 'START_BEGIN' });
  assert.equal(state.dialog, null);
  assert.equal(t.headerDescriptor(state).key, 'statusStarting');

  const hostJob = runningJob({
    name: 'dsh-plugin-updater', requestId: 'host-used-id', mode: 'self',
    fromVersion: '0.1.0', toVersion: '0.2.0',
  });
  state = t.reducer(state, { type: 'JOB_ACCEPTED', job: hostJob });
  assert.equal(state.selfPending.requestId, 'host-used-id');
  assert.equal(state.dialog.kind, 'job');
  assert.equal(t.headerDescriptor(state).key, 'statusJobRunning');

  state = t.reducer(state, {
    type: 'SELF_STATUS', value: { status: 'in-progress' }, record: state.selfPending, open: true,
  });
  assert.equal(state.selfPending.requestId, 'host-used-id');
  assert.equal(state.job.state, 'running');

  state = t.reducer(state, {
    type: 'SELF_STATUS',
    value: { status: 'succeeded', installedVersion: '0.2.0', requiresRestart: true },
    record: state.selfPending,
    open: true,
  });
  assert.equal(state.selfPending, null);
  assert.equal(state.selfStatus.status, 'succeeded');
  assert.equal(state.dialog.kind, 'self');
  assert.equal(t.headerDescriptor(state).key, 'statusSelfRestart');
  assert.equal(t.headerDescriptor(state).tone, 'warn');
});

test('self recovery timeout is bounded, visible and retryable without dropping the record', () => {
  const { test: t } = loadClient();
  const pending = {
    name: 'dsh-plugin-updater', requestId: 'p', fromVersion: '0.1.0', toVersion: '0.2.0',
    targetCommit: 'b'.repeat(40), startedAt: 1,
  };
  let state = t.makeInitialState();
  state = { ...state, selfPending: pending, selfRecord: pending };
  state = t.reducer(state, {
    type: 'SELF_STATUS_ERROR', error: { code: 'network', message: 'unreachable' }, exhausted: true,
  });
  assert.equal(state.selfExhausted, true);
  assert.equal(state.selfPending.requestId, 'p');
  assert.equal(t.headerDescriptor(state).key, 'statusSelfUnreachable');
  state = t.reducer(state, { type: 'SELF_RETRY' });
  assert.equal(state.selfExhausted, false);
  assert.equal(state.selfNetError, null);
  assert.equal(state.selfPending.requestId, 'p');
  assert.equal(t.headerDescriptor(state).key, 'statusSelfInProgress');
});

test('self-status terminal result is authoritative over a stale running/missing job', () => {
  const { test: t } = loadClient();
  const pending = {
    name: 'dsh-plugin-updater', requestId: 'request-1', fromVersion: '0.1.0', toVersion: '0.2.0',
    targetCommit: 'b'.repeat(40), startedAt: 1,
  };
  let state = t.makeInitialState();
  state = {
    ...state,
    selfPending: pending,
    selfRecord: pending,
    job: runningJob({ name: 'dsh-plugin-updater', state: 'running' }),
    dialog: { kind: 'job' },
  };
  state = t.reducer(state, {
    type: 'SELF_STATUS',
    value: { status: 'rolled-back', installedVersion: '0.1.0' },
    record: pending,
    open: true,
  });
  assert.equal(state.selfPending, null);
  assert.equal(state.dialog.kind, 'self');
  assert.equal(t.headerDescriptor(state).key, 'statusSelfRolledBack');
  assert.equal(t.headerDescriptor(state).params.version, '0.1.0');
});

test('check errors, blocked reasons and start refusals select localized diagnostic codes', () => {
  const { test: t } = loadClient();
  for (const code of ['prerelease', 'incompatible', 'not-bundle', 'name-mismatch',
    'version-invalid', 'invalid-manifest', 'old-commit-unavailable']) {
    assert.ok(Object.hasOwn(t.EN, t.blockedMessageKey(code)));
  }
  assert.equal(t.blockedMessageKey('unknown-code'), 'blockedUnknown');
  for (const code of ['network', 'github-unreachable', 'manifest-too-large', 'manifest-invalid', 'manager-unavailable']) {
    assert.ok(Object.hasOwn(t.EN, t.errorMessageKey(code)));
  }
  assert.equal(t.errorMessageKey('manifest-invalid'), 'errManifestInvalid');
  assert.equal(t.errorMessageKey('unknown'), 'errUnknown');
  assert.equal(t.errorMessageKey('other'), 'errGeneric');

  let state = t.makeInitialState();
  state = t.reducer(state, { type: 'CHECK_START' });
  state = t.reducer(state, {
    type: 'CHECK_RESULT', result: { status: 'blocked', code: 'incompatible', detail: 'needs x' },
  });
  assert.equal(t.headerDescriptor(state).key, 'statusBlocked');
  assert.equal(t.headerDescriptor(state).details, 'check');

  state = t.reducer(state, { type: 'CHECK_START' });
  state = t.reducer(state, {
    type: 'CHECK_RESULT', result: { status: 'error', code: 'network', detail: 'offline' },
  });
  assert.equal(t.headerDescriptor(state).key, 'statusCheckError');
  assert.equal(t.headerDescriptor(state).tone, 'error');

  state = t.reducer(state, { type: 'START_BEGIN' });
  state = t.reducer(state, { type: 'START_STALE', check: { status: 'unsupported', code: 'npm' } });
  assert.equal(state.dialog, null);
  assert.equal(state.inspect.value, undefined);
  // A later check-level unsupported answer hides controls only when inspect had
  // already supplied a supported record on this mounted page.
  let supported = t.makeInitialState();
  supported = t.reducer(supported, { type: 'INSPECT_OK', info: { supported: true } });
  supported = t.reducer(supported, { type: 'CHECK_RESULT', result: { status: 'unsupported', code: 'npm' } });
  assert.equal(supported.inspect.value.supported, false);
  assert.equal(supported.check, null);
});

test('dialog focus keys change only for meaningful modal states', () => {
  const { test: t } = loadClient();
  const base = t.makeInitialState();
  assert.equal(t.dialogFocusKey(base), '');
  assert.equal(t.dialogFocusKey({ ...base, dialog: { kind: 'confirm' } }), 'confirm|idle');
  assert.equal(t.dialogFocusKey({ ...base, dialog: { kind: 'confirm' }, starting: true }), 'confirm|starting');
  assert.equal(
    t.dialogFocusKey({ ...base, dialog: { kind: 'job' }, job: runningJob({ phase: 'removing' }) }),
    'job|running',
  );
  assert.equal(
    t.dialogFocusKey({ ...base, dialog: { kind: 'job' }, job: runningJob({ phase: 'installing' }) }),
    'job|running',
  );
  assert.equal(
    t.dialogFocusKey({
      ...base, dialog: { kind: 'job' }, approving: true,
      job: runningJob({ state: 'awaiting-builds' }),
    }),
    'job|awaiting-builds|approving',
  );
  assert.equal(
    t.dialogFocusKey({ ...base, dialog: { kind: 'job' }, jobMissing: true }),
    'job|missing',
  );
  assert.equal(
    t.dialogFocusKey({ ...base, dialog: { kind: 'self' }, selfExhausted: false }),
    'self|pending|live',
  );
  assert.equal(
    t.dialogFocusKey({ ...base, dialog: { kind: 'self' }, selfStatus: { status: 'succeeded' }, selfExhausted: true }),
    'self|succeeded|exhausted',
  );
});
