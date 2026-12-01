'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const createAccountHandler = require('../api/admin/create-account');
const resetPasswordAdminHandler = require('../api/admin/reset-password');
const resetPasswordAuthHandler = require('../api/auth/reset-password');

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; }
  };
  return res;
}

function mockFetchResponse(ok, status, data) {
  return {
    ok,
    status,
    async text() { return JSON.stringify(data); },
    async json() { return data; }
  };
}

test('B3/B5: niet-admin krijgt 403 op create-account en reset-password', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  global.fetch = async (url) => {
    if (String(url).includes('/auth/v1/user')) {
      return mockFetchResponse(true, 200, { id: 'user-normal', email: 'josse.mast@gmail.com' });
    }
    if (String(url).includes('/rest/v1/sd_admins')) {
      return mockFetchResponse(true, 200, []);
    }
    throw new Error('Onverwachte fetch: ' + url);
  };

  try {
    const res1 = createMockRes();
    await createAccountHandler(
      { method: 'POST', headers: { authorization: 'Bearer tok' }, body: { huisgenoot_id: 'hg-1', email: 'test@example.com' } },
      res1
    );
    assert.equal(res1.statusCode, 403);

    const res2 = createMockRes();
    await resetPasswordAdminHandler(
      { method: 'POST', headers: { authorization: 'Bearer tok' }, body: { huisgenoot_id: 'hg-1' } },
      res2
    );
    assert.equal(res2.statusCode, 403);
  } finally {
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
    global.fetch = origFetch;
  }
});

test('B5: admin kan account aanmaken met standaardwachtwoord huizesimba', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  let createdPayload = null;
  let linkedPayload = null;

  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('/auth/v1/user')) {
      return mockFetchResponse(true, 200, { id: 'admin-1', email: 'huizesimba1@gmail.com' });
    }
    if (u.includes('/rest/v1/sd_admins')) {
      return mockFetchResponse(true, 200, [{ user_id: 'admin-1', email: 'huizesimba1@gmail.com' }]);
    }
    if (u.includes('/auth/v1/admin/users') && opts.method === 'POST') {
      createdPayload = JSON.parse(opts.body);
      return mockFetchResponse(true, 200, { id: 'new-uid-1', email: createdPayload.email });
    }
    if (u.includes('/rest/v1/sd_huisgenoot_accounts')) {
      linkedPayload = JSON.parse(opts.body);
      return mockFetchResponse(true, 201, {});
    }
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    const res = createMockRes();
    await createAccountHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer admin-tok' },
        body: { huisgenoot_id: 'hg-2', email: 'lars@example.com' }
      },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(createdPayload.password, 'huizesimba');
    assert.equal(createdPayload.email_confirm, true);
    assert.equal(linkedPayload.huisgenoot_id, 'hg-2');
    assert.equal(linkedPayload.user_id, 'new-uid-1');
  } finally {
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
    global.fetch = origFetch;
  }
});

test('B3: admin kan wachtwoord van huisgenoot terugzetten naar huizesimba', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  let updatedUrl = null;
  let updatedBody = null;

  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('/auth/v1/user')) {
      return mockFetchResponse(true, 200, { id: 'admin-1', email: 'huizesimba1@gmail.com' });
    }
    if (u.includes('/rest/v1/sd_admins')) {
      return mockFetchResponse(true, 200, [{ user_id: 'admin-1', email: 'huizesimba1@gmail.com' }]);
    }
    if (u.includes('/rest/v1/sd_huisgenoot_accounts')) {
      return mockFetchResponse(true, 200, [{ huisgenoot_id: 'hg-2', email: 'lars@example.com', user_id: 'uid-lars' }]);
    }
    if (u.includes('/auth/v1/admin/users/uid-lars') && opts.method === 'PUT') {
      updatedUrl = u;
      updatedBody = JSON.parse(opts.body);
      return mockFetchResponse(true, 200, { id: 'uid-lars' });
    }
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    const res = createMockRes();
    await resetPasswordAdminHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer admin-tok' },
        body: { huisgenoot_id: 'hg-2' }
      },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.ok(updatedUrl.includes('uid-lars'));
    assert.equal(updatedBody.password, 'huizesimba');
  } finally {
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
    global.fetch = origFetch;
  }
});

test('B1: wachtwoord vergeten voor huisgenoot gebruikt app-URL en lekt geen e-mailadres', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  let recoverCall = null;

  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('/rest/v1/sd_huisgenoot_accounts')) {
      return mockFetchResponse(true, 200, [{ huisgenoot_id: 'hg-1', email: 'geheim@example.com' }]);
    }
    if (u.includes('/auth/v1/recover')) {
      recoverCall = { url: u, body: JSON.parse(opts.body) };
      return mockFetchResponse(true, 200, {});
    }
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    const res = createMockRes();
    await resetPasswordAuthHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          huisgenoot_id: 'hg-1',
          redirect_to: 'https://studentenhuis-dashboard.vercel.app/'
        }
      },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.ok(!JSON.stringify(res.body).includes('geheim@example.com'), 'E-mailadres mag niet terugkomen in response');
    assert.equal(recoverCall.body.email, 'geheim@example.com');
    assert.equal(recoverCall.body.redirect_to, 'https://studentenhuis-dashboard.vercel.app/');
    assert.ok(recoverCall.url.includes('redirect_to=https%3A%2F%2Fstudentenhuis-dashboard.vercel.app%2F'));
  } finally {
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
    global.fetch = origFetch;
  }
});
