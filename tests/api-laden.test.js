// Laadtest voor alle serverroutes in api/.
// Waarom: op Vercel crashte elke route die api/_push-helper.js laadde al bij het opstarten,
// omdat web-push 4.x een ES-module is en met require() werd geladen (ERR_REQUIRE_ESM).
// Daardoor gaf o.a. inloggen HTTP 500. Lokaal viel dat niet op, omdat nieuwere Node-versies
// require() van ES-modules soms wel toestaan. Deze test laadt daarom elke route in een
// apart Node-proces in de strenge modus (--no-experimental-require-module), net als Vercel.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const API_DIR = path.join(ROOT, 'api');

function vindJsBestanden(dir) {
  const uit = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const vol = path.join(dir, entry.name);
    if (entry.isDirectory()) uit.push(...vindJsBestanden(vol));
    else if (entry.isFile() && entry.name.endsWith('.js')) uit.push(vol);
  }
  return uit.sort();
}

const strengeVlag = '--no-experimental-require-module';
const nodeArgs = process.allowedNodeEnvironmentFlags.has(strengeVlag) ? [strengeVlag] : [];

function draaiNode(code) {
  return spawnSync(process.execPath, [...nodeArgs, '-e', code], {
    cwd: ROOT,
    encoding: 'utf8',
    // Geen echte geheimen nodig: de routes mogen bij het laden niets met env doen.
    env: { PATH: process.env.PATH }
  });
}

const bestanden = vindJsBestanden(API_DIR);
assert.ok(bestanden.length >= 9, `Verwacht minstens 9 api-bestanden, gevonden: ${bestanden.length}`);

for (const bestand of bestanden) {
  const rel = path.relative(ROOT, bestand);
  const isHelper = path.basename(bestand).startsWith('_');
  const code = `
    const mod = require(${JSON.stringify(bestand)});
    if (${!isHelper} && typeof mod !== 'function') {
      console.error('Route exporteert geen handler-functie');
      process.exit(2);
    }
  `;
  const res = draaiNode(code);
  assert.strictEqual(
    res.status,
    0,
    `${rel} laat zich niet laden:\n${(res.stderr || '').split('\n').slice(0, 6).join('\n')}`
  );
  console.log(`PASS: ${rel} laadt zonder fout.`);
}

// web-push moet via de helper (dynamische import) wél bruikbaar zijn.
const pushRes = draaiNode(`
  const h = require('./api/_push-helper.js');
  h.loadWebPush().then((wp) => {
    if (typeof wp.sendNotification !== 'function' || typeof wp.setVapidDetails !== 'function') {
      console.error('web-push mist sendNotification/setVapidDetails');
      process.exit(2);
    }
  }).catch((e) => { console.error(e && e.message); process.exit(3); });
`);
assert.strictEqual(pushRes.status, 0, `web-push laadt niet via loadWebPush():\n${pushRes.stderr}`);
console.log('PASS: web-push laadt via loadWebPush() (dynamische import).');

// nodemailer moet met require() een CommonJS-versie geven.
const mailRes = draaiNode(`
  const nm = require('nodemailer');
  if (typeof nm.createTransport !== 'function') { process.exit(2); }
`);
assert.strictEqual(mailRes.status, 0, `nodemailer laadt niet met require():\n${mailRes.stderr}`);
console.log('PASS: nodemailer laadt met require().');

console.log(`PASS: alle ${bestanden.length} api-bestanden laden in strenge modus${nodeArgs.length ? '' : ' (vlag niet beschikbaar, gewone modus)'}.`);
