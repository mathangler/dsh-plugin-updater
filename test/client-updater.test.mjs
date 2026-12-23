import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SOURCE_URL = new URL('../lib/client.js', import.meta.url);
const source = readFileSync(SOURCE_URL, 'utf8');

function makeStore() {
  const data = new Map();
  return {
    data,
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
}

function loadClient(storage = makeStore()) {
  let registration;
  let styleTag = null;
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
        appendChild(tag) { styleTag = tag; },
      },
    },
    localStorage: storage,
    crypto: { randomUUID: () => '11111111-1111-4111-8111-111111111111' },
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    Date,
    Math,
  };
  vm.runInNewContext(source, context, { filename: SOURCE_URL.pathname });
  assert.ok(registration, 'classic loader registration must run');
  const React = { createElement() { return null; } };
  const mod = registration.factory((id) => {
    if (id === 'react') return React;
    throw new Error('unexpected client require: ' + id);
  });
  return {
    registration,
    mod,
    test: mod.__test,
    context,
    storage,
    getStyleTag: () => styleTag,
  };
}

function plain(value) { return JSON.parse(JSON.stringify(value)); }

function updateAvailable(overrides = {}) {
  return {
    status: 'update-available',
    bundle: {
      name: 'demo', version: '1.0.0', enabled: true,
      source: 'github:acme/demo#1111111111111111111111111111111111111111',
      repo: { owner: 'acme', repo: 'demo' }, mode: 'pinned',
      commit: '1111111111111111111111111111111111111111',
    },
    checkedAt: 1,
    mode: 'atomic',
    target: {
      version: '1.2.0',
      commit: '2222222222222222222222222222222222222222',
      spec: 'github:acme/demo#2222222222222222222222222222222222222222',
      branch: 'HEAD',
    },
    ...overrides,
  };
}

test('classic loader registers a native Plugins tab and reads DSH events', () => {
  const { registration, mod, test: t } = loadClient();
  assert.equal(registration.id, 'dsh-plugin-updater');
  assert.equal(typeof registration.factory, 'function');
  assert.deepEqual(Array.from(mod.inject), ['slots', 'locale', 'remote']);
  assert.equal(typeof mod.apply, 'function');
  assert.equal(t.NS, 'dshPluginUpdater');
  assert.equal(t.ENTRY_ID, 'dsh-plugin-updater');
  assert.equal(t.TAB_ID, 'github-updater');
  assert.equal(t.API_PREFIX, '/plugin-updater');
});

test('source stays a classic client bundle with theme tokens only', () => {
  const { test: t } = loadClient();
  assert.equal(source.includes("require('@deepseek-ai/"), false);
  assert.equal(source.includes('dangerouslySetInnerHTML'), false);
  assert.equal(source.includes('__html'), false);
  assert.doesNotMatch(t.CSS, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(t.CSS, /\brgba?\s*\(|\bhsla?\s*\(/);
  const vars = [...t.CSS.matchAll(/var\((--[a-z0-9-]+)\)/gi)].map((match) => match[1]);
  assert.ok(vars.length > 10);
  assert.ok(vars.every((name) => name.startsWith('--dsw-alias-') || name.startsWith('--dsw-focus-ring-')), vars.join(', '));
  assert.match(t.CSS, /\.dshpu-tab\{/);
  assert.match(t.CSS, /@media \(max-width:560px\)/);
  assert.equal(/plugins\.detail\.actions|self-pending|useDocumentPortal/.test(source), false, 'old detail/self-update UI is removed');
});

test('apply registers one stylesheet, bilingual locale, host refresh events and the native tab', () => {
  const { mod, getStyleTag } = loadClient();
  const effects = [];
  const slots = [];
  const events = [];
  const locales = [];
  const disposers = [];
  let registered = null;
  let remoteDisposed = false;
  const ctx = {
    effect(fn) {
      const dispose = fn();
      effects.push(dispose);
      if (typeof dispose === 'function') disposers.push(dispose);
      return dispose;
    },
    locale: {
      register(ns, dictionaries) { locales.push({ ns, dictionaries }); return () => {}; },
      bind(ns) { return (key) => (ns === 'dshPluginUpdater' ? key : 'wrong'); },
    },
    remote: {
      $on(event, listener) {
        events.push({ event, listener });
        return () => { remoteDisposed = true; };
      },
    },
    slots: {
      inject(name, factory) { slots.push({ name, value: factory() }); },
      register(definition, component) {
        registered = { definition, component };
        return () => {};
      },
    },
  };
  mod.apply(ctx);
  assert.ok(getStyleTag(), 'style tag injected');
  assert.equal(getStyleTag().textContent, mod.__test.CSS);
  assert.equal(locales.length, 1);
  assert.equal(locales[0].ns, 'dshPluginUpdater');
  assert.deepEqual(Object.keys(locales[0].dictionaries).sort(), ['en', 'zh']);
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'plugin-manager/changed');
  assert.deepEqual(slots.map((slot) => slot.name), ['plugins.tab']);
  assert.equal(registered.definition.name, 'plugins.tab');
  assert.equal(registered.definition.id, 'github-updater');
  assert.equal(registered.definition.locale, 'dshPluginUpdater');
  assert.equal(registered.definition.label(), 'tabTitle');
  assert.equal(typeof registered.component, 'function');
  // The remote subscription is routed through notifyPluginChanged; dispose it via the effect disposer.
  let notified = 0;
  const unsubscribe = mod.__test.subscribePluginChanges(() => { notified += 1; });
  events[0].listener();
  unsubscribe();
  assert.equal(notified, 1);
  assert.equal(typeof disposers[0], 'function');
  disposers[0]();
  assert.equal(getStyleTag().removed, true);
  disposers[2]();
  assert.equal(remoteDisposed, true);
});

test('English and Chinese dictionaries have matching keys and placeholders', () => {
  const { test: t } = loadClient();
  assert.deepEqual(Object.keys(t.EN).sort(), Object.keys(t.ZH).sort());
  for (const key of Object.keys(t.EN)) {
    const placeholders = (text) => [...String(text).matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(placeholders(t.EN[key]), placeholders(t.ZH[key]), `placeholders ${key}`);
  }
  for (const map of [t.BLOCKED_KEYS, t.ERROR_KEYS, t.PHASE_KEYS]) {
    for (const key of Object.values(map)) {
      assert.ok(Object.hasOwn(t.EN, key), `EN key ${key}`);
      assert.ok(Object.hasOwn(t.ZH, key), `ZH key ${key}`);
    }
  }
});

test('findings: normalize check and self status responses safely', () => {
  const { test: t } = loadClient();
  const check = updateAvailable();
  assert.equal(t.normalizeCheckResult(check).status, 'update-available');
  assert.equal(t.normalizeCheckResult(null).status, 'unknown');
  assert.equal(t.normalizeCheckResult({ status: 'other' }).status, 'unknown');
  assert.equal(t.normalizeCheckResult({ status: 'update-available', bundle: {}, target: {} }).status, 'unknown');
  assert.equal(t.normalizeCheckResult({ status: 'up-to-date', bundle: { version: '1.0.0' } }).status, 'up-to-date');
  assert.equal(t.normalizeCheckResult({ status: 'blocked', code: 'prerelease' }).status, 'blocked');
  assert.equal(t.normalizeSelfStatus({ status: 'in-progress' }).status, 'in-progress');
  assert.equal(t.normalizeSelfStatus({ status: 'unknown' }).status, 'unknown');
  assert.equal(t.normalizeSelfStatus({ status: 'weird' }).status, 'in-progress');
  assert.equal(t.normalizeSelfStatus(null).status, 'in-progress');
});

test('migration expected payload is only built for a rolling migrate check', () => {
  const { test: t } = loadClient();
  const item = { bundle: { name: 'demo', version: '1.0.0', mode: 'rolling' } };
  const check = updateAvailable({ mode: 'migrate', bundle: { ...updateAvailable().bundle, mode: 'rolling' } });
  assert.deepEqual(plain(t.buildMigrationExpected(item, check)), {
    fromVersion: '1.0.0', targetVersion: '1.2.0',
    commit: '2222222222222222222222222222222222222222',
    spec: 'github:acme/demo#2222222222222222222222222222222222222222',
    mode: 'migrate',
  });
  assert.equal(t.buildMigrationExpected(item, { ...check, mode: 'atomic' }), null);
  assert.equal(t.buildMigrationExpected(item, { ...check, status: 'up-to-date' }), null);
  assert.equal(t.buildMigrationExpected({}, check), null);
});

test('fixed-commit updates go to the native update dialog; rolling updates use migration', () => {
  const { test: t } = loadClient();
  const pinned = { supported: true, bundle: { name: 'demo', version: '1.0.0', mode: 'pinned' } };
  const rolling = { supported: true, bundle: { name: 'demo', version: '1.0.0', mode: 'rolling' } };
  const update = () => {};
  assert.deepEqual(plain(t.chooseItemAction(pinned, { phase: 'idle' }, { update })), { kind: 'check' });
  assert.deepEqual(plain(t.chooseItemAction(pinned, { phase: 'checking' }, { update })), { kind: 'checking' });
  assert.deepEqual(plain(t.chooseItemAction(pinned, { phase: 'error', error: {} }, { update })), { kind: 'check' });
  const atomic = updateAvailable();
  assert.deepEqual(plain(t.chooseItemAction(pinned, { phase: 'ready', check: atomic }, { update })), {
    kind: 'native-update', packageName: 'demo', version: '1.2.0',
    spec: 'github:acme/demo#2222222222222222222222222222222222222222',
  });
  // Self updates are native as soon as the updater itself is pinned.
  const self = { supported: true, self: true, bundle: { name: 'dsh-plugin-updater', version: '0.1.7', mode: 'pinned' } };
  assert.equal(t.chooseItemAction(self, { phase: 'ready', check: updateAvailable({ mode: 'self' }) }, { update }).kind, 'native-update');
  // Without the native owner callback a pinned update is refused rather than falling back to a custom rollback.
  assert.equal(t.chooseItemAction(pinned, { phase: 'ready', check: atomic }, {}).kind, 'unsupported-update');
  const migrate = updateAvailable({ mode: 'migrate', bundle: { ...atomic.bundle, mode: 'rolling' } });
  assert.deepEqual(plain(t.chooseItemAction(rolling, { phase: 'ready', check: migrate }, { update })), {
    kind: 'migrate', target: migrate.target,
  });
  assert.equal(t.chooseItemAction(pinned, { phase: 'ready', check: migrate }, { update }).kind, 'unsupported-update');
  assert.equal(t.chooseItemAction(rolling, { phase: 'ready', check: atomic }, { update }).kind, 'unsupported-update');
  assert.equal(t.chooseItemAction(pinned, { phase: 'ready', check: { status: 'up-to-date', bundle: { version: '1.0.0' } } }, { update }).kind, 'up-to-date');
  assert.equal(t.chooseItemAction(pinned, { phase: 'ready', check: { status: 'blocked', code: 'prerelease' } }, { update }).kind, 'blocked');
  assert.equal(t.chooseItemAction(pinned, { phase: 'ready', check: { status: 'error', error: { code: 'network' } } }, { update }).kind, 'check-error');
  assert.equal(t.chooseItemAction({ selfUnpinned: true, pin: { commit: 'a'.repeat(40), version: '0.1.7' } }, { phase: 'idle' }, { update }).kind, 'pin');
  assert.equal(t.chooseItemAction({ selfUnpinned: true }, { phase: 'idle' }, { update }).kind, 'none');
  assert.equal(t.chooseItemAction({ supported: false }, { phase: 'idle' }, { update }).kind, 'none');
});

test('error, blocked, phase and placeholder messages are localized with a stable fallback', () => {
  const { test: t } = loadClient();
  assert.equal(t.errorText(null, { code: 'network' }), t.EN.errNetwork);
  assert.equal(t.errorText(null, { code: 'something-else', message: 'raw detail' }), 'raw detail');
  assert.equal(t.errorText(null, null), t.EN.errUnknown);
  assert.match(t.blockedText(null, { status: 'blocked', code: 'prerelease' }), /prerelease/i);
  assert.match(t.blockedText(null, { status: 'blocked', code: 'incompatible', requirements: { 'engines.dsh': '^0.4.0' } }), /engines\.dsh \^0\.4\.0/);
  assert.equal(t.phaseText(null, { phase: 'removing' }), t.EN.phaseRemoving);
  assert.equal(t.phaseText(null, null), t.EN.phasePreparing);
  const zh = t.translate((key, vars) => t.interpolate(t.ZH[key], vars), 'pinSuccessBody', { name: 'n', version: '1.0.0', commit: 'abcdef0123' });
  assert.match(zh, /已固定到 abcdef0123/);
});

test('pin pending record persists only valid pin intents and can be cleared', () => {
  const storage = makeStore();
  const { test: t } = loadClient(storage);
  const pending = {
    name: t.SELF_NAME, requestId: '11111111-1111-4111-8111-111111111111',
    fromVersion: '0.1.7', toVersion: '0.1.7', targetCommit: 'a'.repeat(40), startedAt: 123,
  };
  assert.equal(t.savePinPending(pending), true);
  assert.deepEqual(plain(t.loadPinPending()), pending);
  // A pin never changes the installed version.
  assert.equal(t.savePinPending({ ...pending, toVersion: '0.2.0' }), true);
  assert.equal(t.loadPinPending(), null);
  assert.equal(t.savePinPending({ ...pending, requestId: 'bad' }), true);
  assert.equal(t.loadPinPending(), null);
  assert.equal(t.savePinPending({ ...pending, targetCommit: 'main' }), true);
  assert.equal(t.loadPinPending(), null);
  storage.setItem(t.PIN_PENDING_KEY, '{not json');
  assert.equal(t.loadPinPending(), null);
  t.savePinPending(pending);
  t.clearPinPending();
  assert.equal(t.loadPinPending(), null);
});

test('postJson unwraps Host envelopes and distinguishes transport failures', async () => {
  const { test: t } = loadClient();
  const ok = await t.postJson(async () => new Response(JSON.stringify({ ok: true, value: { x: 1 } }), { status: 200 }), 'list', {});
  assert.deepEqual(plain(ok), { ok: true, value: { x: 1 } });
  const refused = await t.postJson(async () => new Response(JSON.stringify({ ok: false, error: { code: 'github-unreachable', message: 'no' } }), { status: 500 }), 'check', {});
  assert.equal(refused.ok, false);
  assert.equal(refused.error.code, 'github-unreachable');
  assert.equal(refused.status, 500);
  const malformed = await t.postJson(async () => new Response('not json', { status: 502 }), 'check', {});
  assert.equal(malformed.ok, false);
  assert.equal(malformed.error.code, 'unknown');
  assert.equal(malformed.error.message, 'not json');
  const offline = await t.postJson(async () => { throw new TypeError('offline'); }, 'list', {});
  assert.equal(offline.ok, false);
  assert.equal(offline.error.code, 'network');
  assert.equal(offline.transport, true);
  const aborted = await t.postJson(async () => { const e = new Error('abort'); e.name = 'AbortError'; throw e; }, 'list', {});
  assert.equal(aborted.aborted, true);
  assert.equal(aborted.error.code, 'aborted');
});
