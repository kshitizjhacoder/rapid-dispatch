import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createTestContext, uniquePhone } from '../helpers/testApp';

const ctx = createTestContext();
afterAll(() => ctx.pool.end());

const SEED_ADMIN_PHONE = '+919000000000';
const SEED_USER_PHONE = '+919876543200'; // Asha Rao

let emailCounter = 0;
function signupBody(overrides: Record<string, unknown> = {}) {
  emailCounter += 1;
  return {
    name: 'Test Person',
    email: `person${emailCounter}@test.local`,
    phone: uniquePhone(),
    address: 'Flat 4B, Test Residency',
    locationId: 1,
    ...overrides,
  };
}

/** Move the newest OTP for a phone back in time, past the resend cooldown. */
async function ageLatestOtp(phone: string, minutes: number) {
  await ctx.pool.query(
    `UPDATE otp_codes SET created_at = created_at - make_interval(mins => $2)
     WHERE id = (SELECT id FROM otp_codes WHERE phone = $1 ORDER BY created_at DESC LIMIT 1)`,
    [phone, minutes],
  );
}

const signup = (body: Record<string, unknown>) => request(ctx.app).post('/auth/signup').send(body);
const login = (phone: string) => request(ctx.app).post('/auth/login').send({ phone });
const verify = (phone: string, code: string) => request(ctx.app).post('/auth/verify-otp').send({ phone, code });

describe('GET /locations and /hospitals', () => {
  it('lists the seeded presets', async () => {
    const locations = await request(ctx.app).get('/locations');
    expect(locations.status).toBe(200);
    expect(locations.body.data).toHaveLength(10);
    expect(locations.body.data[0]).toEqual({
      id: expect.any(Number),
      name: expect.any(String),
      address: expect.any(String),
      lat: expect.any(Number),
      lng: expect.any(Number),
    });

    const hospitals = await request(ctx.app).get('/hospitals');
    expect(hospitals.status).toBe(200);
    expect(hospitals.body.data).toHaveLength(6);
  });
});

describe('signup → verify → me', () => {
  it('creates an unverified user, sends an OTP, and logs in on verify', async () => {
    const body = signupBody({ email: '  Mixed.Case@Test.LOCAL ', phone: '98765 11111' });

    const res = await signup(body);
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: 'Test Person',
      email: 'mixed.case@test.local', // trimmed + lower-cased
      phone: '+919876511111', // normalised
      role: 'user',
      phoneVerifiedAt: null,
    });
    expect(res.body.otp).toMatchObject({
      phone: '+919876511111',
      expiresInSeconds: 300,
      resendAfterSeconds: 60,
      devOtp: expect.stringMatching(/^\d{6}$/),
    });

    // the same code reached the "phone"
    const code = ctx.sms.lastCodeFor('+919876511111');
    expect(res.body.otp.devOtp).toBe(code);

    const verified = await verify('+919876511111', code);
    expect(verified.status).toBe(200);
    expect(verified.body).toMatchObject({ tokenType: 'Bearer', expiresInSeconds: 28800 });
    expect(verified.body.user.phoneVerifiedAt).not.toBeNull();

    const payload = jwt.verify(verified.body.token, ctx.config.jwt.secret) as jwt.JwtPayload;
    expect(payload).toMatchObject({ sub: res.body.user.id, role: 'user' });

    const me = await request(ctx.app).get('/auth/me').set('Authorization', `Bearer ${verified.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ id: res.body.user.id, email: 'mixed.case@test.local' });
  });

  it('stores only a hash of the OTP', async () => {
    const body = signupBody();
    const res = await signup(body);
    const { rows } = await ctx.pool.query<{ code_hash: string; purpose: string }>(
      'SELECT code_hash, purpose FROM otp_codes WHERE phone = $1',
      [body.phone],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.purpose).toBe('signup');
    expect(rows[0]!.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]!.code_hash).not.toContain(res.body.otp.devOtp);
  });
});

describe('signup validation', () => {
  it('400 VALIDATION_ERROR lists every bad field', async () => {
    const res = await signup({ name: 'A', email: 'nope', phone: '12345', address: '', locationId: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d: { field: string }) => d.field).sort();
    expect(fields).toEqual(['address', 'email', 'locationId', 'name', 'phone']);
  });

  it('400 when the body is missing', async () => {
    const res = await request(ctx.app).post('/auth/signup');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('400 for unknown fields, so nobody can sign up as admin', async () => {
    const res = await signup(signupBody({ role: 'admin' }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('400 INVALID_LOCATION for a location that does not exist, and no user is created', async () => {
    const body = signupBody({ locationId: 999 });
    const res = await signup(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_LOCATION');
    const { rowCount } = await ctx.pool.query('SELECT 1 FROM users WHERE phone = $1', [body.phone]);
    expect(rowCount).toBe(0);
  });

  it('409 USER_ALREADY_EXISTS for a registered phone', async () => {
    const res = await signup(signupBody({ phone: SEED_USER_PHONE }));
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'USER_ALREADY_EXISTS',
      details: [{ field: 'phone', message: expect.any(String) }],
    });
  });

  it('409 USER_ALREADY_EXISTS for a registered email in different case', async () => {
    const res = await signup(signupBody({ email: 'USER1@RapidDispatch.test' }));
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual([{ field: 'email', message: expect.any(String) }]);
  });

  it('two parallel signups with the same phone: exactly one succeeds', async () => {
    const phone = uniquePhone();
    const results = await Promise.all([signup(signupBody({ phone })), signup(signupBody({ phone }))]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});

describe('login', () => {
  it('sends a login OTP to a seeded user and verifies them', async () => {
    const res = await login('98765 43200'); // any accepted format
    expect(res.status).toBe(200);
    expect(res.body.otp.phone).toBe(SEED_USER_PHONE);

    const verified = await verify(SEED_USER_PHONE, ctx.sms.lastCodeFor(SEED_USER_PHONE));
    expect(verified.status).toBe(200);
    expect(verified.body.user).toMatchObject({ name: 'Asha Rao', role: 'user' });
  });

  it('the seeded admin gets a token with role admin', async () => {
    await login(SEED_ADMIN_PHONE);
    const verified = await verify(SEED_ADMIN_PHONE, ctx.sms.lastCodeFor(SEED_ADMIN_PHONE));
    expect(verified.status).toBe(200);
    expect(jwt.decode(verified.body.token)).toMatchObject({ role: 'admin' });
  });

  it('404 USER_NOT_FOUND for an unregistered phone, and no OTP is created', async () => {
    const phone = uniquePhone();
    const res = await login(phone);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('USER_NOT_FOUND');
    const { rowCount } = await ctx.pool.query('SELECT 1 FROM otp_codes WHERE phone = $1', [phone]);
    expect(rowCount).toBe(0);
  });

  it('400 for an invalid phone', async () => {
    const res = await login('12345');
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({ field: 'phone' });
  });
});

describe('OTP rules', () => {
  async function newUser(): Promise<string> {
    const body = signupBody();
    const res = await signup(body);
    expect(res.status).toBe(201);
    return body.phone as string;
  }

  it('429 OTP_RATE_LIMITED when requesting again within the cooldown', async () => {
    const phone = await newUser();
    const res = await login(phone);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('OTP_RATE_LIMITED');
    expect(res.body.error.details.retryAfterSeconds).toBeGreaterThan(0);
    expect(res.body.error.details.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it('parallel OTP requests for one phone: only one is sent', async () => {
    const phone = await newUser();
    await ageLatestOtp(phone, 2);
    const results = await Promise.all([login(phone), login(phone), login(phone)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 429, 429]);
  });

  it('a new OTP invalidates the previous one', async () => {
    const phone = await newUser();
    const firstCode = ctx.sms.lastCodeFor(phone);
    await ageLatestOtp(phone, 2);

    expect((await login(phone)).status).toBe(200);
    const secondCode = ctx.sms.lastCodeFor(phone);

    if (firstCode !== secondCode) {
      const old = await verify(phone, firstCode);
      expect(old.status).toBe(400);
      expect(old.body.error.code).toBe('INVALID_OTP');
    }
    expect((await verify(phone, secondCode)).status).toBe(200);
  });

  it('an OTP works only once', async () => {
    const phone = await newUser();
    const code = ctx.sms.lastCodeFor(phone);
    expect((await verify(phone, code)).status).toBe(200);

    const again = await verify(phone, code);
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('OTP_NOT_FOUND');
  });

  it('parallel verifies with the right code: exactly one gets a token', async () => {
    const phone = await newUser();
    const code = ctx.sms.lastCodeFor(phone);
    const results = await Promise.all(Array.from({ length: 5 }, () => verify(phone, code)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 400 && r.body.error.code === 'OTP_NOT_FOUND')).toHaveLength(4);
  });

  it('400 OTP_EXPIRED after the expiry time', async () => {
    const phone = await newUser();
    await ctx.pool.query(
      `UPDATE otp_codes SET created_at = now() - interval '10 minutes', expires_at = now() - interval '1 minute'
       WHERE phone = $1`,
      [phone],
    );
    const res = await verify(phone, ctx.sms.lastCodeFor(phone));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('OTP_EXPIRED');
  });

  it('counts wrong attempts and locks after 5, even for the right code', async () => {
    const phone = await newUser();
    const code = ctx.sms.lastCodeFor(phone);
    const wrong = code === '000000' ? '111111' : '000000';

    for (const left of [4, 3, 2, 1]) {
      const res = await verify(phone, wrong);
      expect(res.status).toBe(400);
      expect(res.body.error).toMatchObject({ code: 'INVALID_OTP', details: { attemptsLeft: left } });
    }
    const fifth = await verify(phone, wrong);
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe('OTP_LOCKED');

    const right = await verify(phone, code);
    expect(right.status).toBe(429);
    expect(right.body.error.code).toBe('OTP_LOCKED');
  });

  it('400 for a code that is not 6 digits', async () => {
    const res = await verify(SEED_USER_PHONE, '12ab');
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({ field: 'code', message: 'OTP must be 6 digits' });
  });
});

describe('test mode off', () => {
  const prod = createTestContext({ OTP_TEST_MODE: 'false' });
  afterAll(() => prod.pool.end());

  it('does not return the OTP in the response; it only goes by SMS', async () => {
    const body = signupBody();
    const res = await request(prod.app).post('/auth/signup').send(body);
    expect(res.status).toBe(201);
    expect(res.body.otp.devOtp).toBeUndefined();

    const code = prod.sms.lastCodeFor(body.phone as string);
    const verified = await request(prod.app).post('/auth/verify-otp').send({ phone: body.phone, code });
    expect(verified.status).toBe(200);
  });
});

describe('GET /auth/me', () => {
  it('401 without a token', async () => {
    const res = await request(ctx.app).get('/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('401 when the user in a valid token no longer exists', async () => {
    const token = jwt.sign({ role: 'user' }, ctx.config.jwt.secret, {
      subject: '00000000-0000-0000-0000-000000000000',
      expiresIn: 60,
    });
    const res = await request(ctx.app).get('/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });
});
