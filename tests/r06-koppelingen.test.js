const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');
const { spawn } = require('node:child_process');

const APP_ROOT = process.env.SD_APP_ROOT || path.resolve(__dirname, '..');
const MOCK_SERVER_PATH = process.env.SD_MOCK_SERVER_PATH || path.resolve(__dirname, 'mock', 'server.js');

function loadSDFromPublic(appRoot) {
  const html = fs.readFileSync(path.join(appRoot, 'public', 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\s+src="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((s) => s.startsWith('/js/') || s.startsWith('js/'));

  const noop = () => {};
  const dummyEl = () => ({
    style: {},
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    setAttribute: noop,
    removeAttribute: noop,
    getAttribute: () => null,
    addEventListener: noop,
    removeEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    appendChild: noop,
    remove: noop,
    closest: () => null,
    focus: noop,
    dataset: {},
    innerHTML: '',
    textContent: ''
  });
  const storage = new Map();
  const sandbox = {
    console,
    setTimeout: () => 0,
    clearTimeout: noop,
    setInterval: () => 0,
    clearInterval: noop,
    Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Promise, URL, URLSearchParams, Set, Map,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    navigator: { onLine: true, userAgent: '', serviceWorker: { register: () => Promise.resolve({}), addEventListener: noop } },
    location: { href: 'http://127.0.0.1:4173/', origin: 'http://127.0.0.1:4173', pathname: '/', search: '', hash: '' },
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    addEventListener: noop,
    removeEventListener: noop,
    document: {
      readyState: 'loading',
      documentElement: dummyEl(),
      body: dummyEl(),
      head: dummyEl(),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => dummyEl(),
      addEventListener: noop,
      removeEventListener: noop,
      hidden: false,
      visibilityState: 'visible'
    },
    supabase: {
      createClient: () => ({
        auth: {
          getSession: () => Promise.resolve({ data: { session: null } }),
          onAuthStateChange: noop
        },
        rpc: () => Promise.resolve({ data: null, error: null }),
        channel: () => ({ on() { return this; }, subscribe: noop })
      })
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  for (const s of scripts) {
    const filePath = path.join(appRoot, 'public', s.replace(/^\//, ''));
    vm.runInContext(fs.readFileSync(filePath, 'utf8'), sandbox, { filename: filePath });
  }
  return sandbox.SD;
}

function findMissingSDReferences(appRoot, SD) {
  const jsDir = path.join(appRoot, 'public', 'js');
  const files = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort();
  const missing = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
    src.split('\n').forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
      const re = /\bSD\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)\b/g;
      let m;
      while ((m = re.exec(line))) {
        const mod = m[1];
        const prop = m[2];
        const after = line.slice(m.index + m[0].length);
        if (/^\s*=[^=]/.test(after)) continue;
        const isCall = /^\s*\(/.test(after);
        if (!SD[mod]) {
          missing.push(`${f}:${idx + 1} -> SD.${mod}.${prop} (module ontbreekt)`);
        } else if (!(prop in SD[mod])) {
          missing.push(`${f}:${idx + 1} -> SD.${mod}.${prop} (eigenschap/functie ontbreekt)`);
        } else if (isCall && typeof SD[mod][prop] !== 'function') {
          missing.push(`${f}:${idx + 1} -> SD.${mod}.${prop}() (geen functie, type: ${typeof SD[mod][prop]})`);
        }
      }
    });
  }
  return missing;
}

function postJson(port, pathname, payload, token) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload || {});
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(data)
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request({ hostname: '127.0.0.1', port, path: pathname, method: 'POST', headers }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(body); } catch (e) { parsed = body; }
        resolve({ status: res.statusCode, body: parsed });
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function startMockServer(port) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [MOCK_SERVER_PATH], {
      env: Object.assign({}, process.env, { MOCK_PORT: String(port) }),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('Mock-server startte niet op tijd'));
    }, 5000);
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('actief')) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('exit', (code) => {
      if (code !== null && code !== 0) {
        clearTimeout(timer);
        reject(new Error(`Mock-server stopte met code ${code}`));
      }
    });
  });
}

test('R06 koppelingen: elke SD.<module>.<functie/prop> in public/js bestaat echt', () => {
  const SD = loadSDFromPublic(APP_ROOT);
  const missing = findMissingSDReferences(APP_ROOT, SD);
  assert.deepEqual(missing, [], `Ontbrekende SD-koppelingen gevonden:\n${missing.join('\n')}`);
});

test('R06 mock-server: geeft HTTP 400 bij ongeldige RPC-argumenten en geeft echt sd_add_turf-formaat terug', async () => {
  const port = 4200 + Math.floor(Math.random() * 500);
  const child = await startMockServer(port);
  try {
    const loginRes = await postJson(port, '/api/auth/login', { huisgenoot_id: 'hg-josse' });
    const token = loginRes.body && loginRes.body.access_token;

    // 1. Ongeldige p_client_created_at ("telefoon") -> HTTP 400
    const badTs = await postJson(port, '/rest/v1/rpc/sd_add_turf', {
      p_huisgenoot_id: 'hg-josse',
      p_product_id: 'prod-bier',
      p_client_id: '00000000-0000-4000-8000-000000000001',
      p_client_created_at: 'telefoon',
      p_bron: 'telefoon'
    }, token);
    assert.equal(badTs.status, 400, 'sd_add_turf met p_client_created_at="telefoon" moet HTTP 400 geven');

    // 2. Onbekende p_bron -> HTTP 400
    const badBron = await postJson(port, '/rest/v1/rpc/sd_add_turf', {
      p_huisgenoot_id: 'hg-josse',
      p_product_id: 'prod-bier',
      p_client_id: '00000000-0000-4000-8000-000000000002',
      p_client_created_at: new Date().toISOString(),
      p_bron: 'onbekend'
    }, token);
    assert.equal(badBron.status, 400, 'sd_add_turf met onbekende p_bron moet HTTP 400 geven');

    // 3. sd_save_eetpoll zonder p_datum -> HTTP 400
    const badEet = await postJson(port, '/rest/v1/rpc/sd_save_eetpoll', {
      p_id: null,
      p_wat: 'Pasta'
    }, token);
    assert.equal(badEet.status, 400, 'sd_save_eetpoll zonder p_datum moet HTTP 400 geven');

    // 4. sd_ipad_create_woonkamer_reservering zonder p_datum -> HTTP 400
    const badWk = await postJson(port, '/rest/v1/rpc/sd_ipad_create_woonkamer_reservering', {
      p_maker_id: 'hg-josse'
    }, token);
    assert.equal(badWk.status, 400, 'sd_ipad_create_woonkamer_reservering zonder p_datum moet HTTP 400 geven');

    // 5. sd_add_activiteit_turf met UUID als p_aantal -> HTTP 400
    const badActTurf = await postJson(port, '/rest/v1/rpc/sd_add_activiteit_turf', {
      p_activiteit_id: 'act-1',
      p_aantal: '11111111-1111-4111-8111-111111111111',
      p_bron: 'telefoon'
    }, token);
    assert.equal(badActTurf.status, 400, 'sd_add_activiteit_turf met UUID als p_aantal moet HTTP 400 geven');

    // 6. Geldige sd_add_turf geeft echt migration_r02-formaat (duplicate + turf + nieuwe_voorraad, GEEN huisgenoten)
    const okTurf = await postJson(port, '/rest/v1/rpc/sd_add_turf', {
      p_huisgenoot_id: 'hg-josse',
      p_product_id: 'prod-bier',
      p_client_id: '00000000-0000-4000-8000-000000000009',
      p_client_created_at: new Date().toISOString(),
      p_bron: 'telefoon'
    }, token);
    assert.equal(okTurf.status, 200);
    assert.equal(okTurf.body.duplicate, false);
    assert.ok(okTurf.body.turf && okTurf.body.turf.id);
    assert.equal(okTurf.body.huisgenoten, undefined, 'sd_add_turf geeft geen volledige dashboardstand terug');

    // 7. Deduplicatie op client_id geeft duplicate: true
    const dupTurf = await postJson(port, '/rest/v1/rpc/sd_add_turf', {
      p_huisgenoot_id: 'hg-josse',
      p_product_id: 'prod-bier',
      p_client_id: '00000000-0000-4000-8000-000000000009',
      p_client_created_at: new Date().toISOString(),
      p_bron: 'offline'
    }, token);
    assert.equal(dupTurf.status, 200);
    assert.equal(dupTurf.body.duplicate, true);
  } finally {
    child.kill();
  }
});
