import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../src/http/errors';
import { requireAuth, requireRole } from '../../src/middleware/auth';

const SECRET = 'unit-test-jwt-secret-0123456789abcdef';
const USER_ID = 'a0000000-0000-0000-0000-000000000101';

function run(handler: ReturnType<typeof requireAuth>, req: Partial<Request>) {
  const next = vi.fn() as unknown as NextFunction;
  try {
    handler(req as Request, {} as Response, next);
    return { error: null, next, req };
  } catch (err) {
    return { error: err as HttpError, next, req };
  }
}

const withToken = (token: string): Partial<Request> => ({ headers: { authorization: `Bearer ${token}` } });

describe('requireAuth', () => {
  const mw = requireAuth(SECRET);

  it('accepts a valid token and sets req.auth', () => {
    const token = jwt.sign({ role: 'user' }, SECRET, { subject: USER_ID, expiresIn: 60 });
    const { error, next, req } = run(mw, withToken(token));
    expect(error).toBeNull();
    expect(next).toHaveBeenCalledOnce();
    expect(req.auth).toEqual({ id: USER_ID, role: 'user' });
  });

  it.each([
    ['no header', { headers: {} }],
    ['not Bearer', { headers: { authorization: 'Basic abc' } }],
  ])('401 UNAUTHENTICATED: %s', (_name, req) => {
    const { error } = run(mw, req as Partial<Request>);
    expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
  });

  it('401 TOKEN_EXPIRED for an expired token', () => {
    const token = jwt.sign({ role: 'user', exp: Math.floor(Date.now() / 1000) - 10 }, SECRET, { subject: USER_ID });
    expect(run(mw, withToken(token)).error).toMatchObject({ status: 401, code: 'TOKEN_EXPIRED' });
  });

  it.each([
    ['garbage', 'not.a.jwt'],
    ['wrong secret', jwt.sign({ role: 'user' }, 'a-different-secret-0123456789abcdef', { subject: USER_ID })],
    ['alg none', jwt.sign({ role: 'admin' }, '', { subject: USER_ID, algorithm: 'none' })],
    ['unknown role', jwt.sign({ role: 'superuser' }, SECRET, { subject: USER_ID })],
    ['missing subject', jwt.sign({ role: 'user' }, SECRET)],
  ])('401 INVALID_TOKEN: %s', (_name, token) => {
    expect(run(mw, withToken(token)).error).toMatchObject({ status: 401, code: 'INVALID_TOKEN' });
  });
});

describe('requireRole', () => {
  it('passes for an allowed role', () => {
    const { error, next } = run(requireRole('admin'), { auth: { id: USER_ID, role: 'admin' } });
    expect(error).toBeNull();
    expect(next).toHaveBeenCalledOnce();
  });

  it('403 FORBIDDEN for another role', () => {
    const { error, next } = run(requireRole('admin'), { auth: { id: USER_ID, role: 'user' } });
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(next).not.toHaveBeenCalled();
  });

  it('401 when requireAuth did not run', () => {
    expect(run(requireRole('admin'), {}).error).toMatchObject({ status: 401 });
  });
});
