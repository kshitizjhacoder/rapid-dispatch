import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { USER_ROLES, type UserRole } from '../entities';
import { forbidden, unauthorized } from '../http/errors';

export interface AuthUser {
  id: string;
  role: UserRole;
}

// Adds `req.auth` to Express's Request type.
declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthUser;
  }
}

// z.guid(): any 8-4-4-4-12 hex id. z.uuid() would reject the seed's readable fixed ids.
const tokenPayload = z.object({
  sub: z.guid(),
  role: z.enum(USER_ROLES),
});

/** Requires `Authorization: Bearer <jwt>`. Sets req.auth = { id, role }. */
export function requireAuth(jwtSecret: string): RequestHandler {
  return (req, _res, next) => {
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '');
    if (!match) throw unauthorized('UNAUTHENTICATED', 'Please log in to continue.');

    let decoded: unknown;
    try {
      // algorithms is pinned so a token signed with "none" or another algorithm is rejected.
      decoded = jwt.verify(match[1]!, jwtSecret, { algorithms: ['HS256'] });
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        throw unauthorized('TOKEN_EXPIRED', 'Your session has expired. Please log in again.');
      }
      throw unauthorized('INVALID_TOKEN', 'Your session is invalid. Please log in again.');
    }

    const payload = tokenPayload.safeParse(decoded);
    if (!payload.success) throw unauthorized('INVALID_TOKEN', 'Your session is invalid. Please log in again.');

    req.auth = { id: payload.data.sub, role: payload.data.role };
    next();
  };
}

/** Use after requireAuth. 403 unless the user has one of the roles. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw unauthorized('UNAUTHENTICATED', 'Please log in to continue.');
    if (!roles.includes(req.auth.role)) throw forbidden();
    next();
  };
}
