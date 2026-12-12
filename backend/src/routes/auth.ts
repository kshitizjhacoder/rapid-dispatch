import { Router, type RequestHandler } from 'express';
import type { AuthService } from '../services/authService';
import { loginSchema, signupSchema, verifyOtpSchema } from '../validation/auth';

/**
 * POST /auth/signup      create account → OTP sent          201
 * POST /auth/login       registered phone → OTP sent        200
 * POST /auth/verify-otp  phone + code → JWT + user          200
 * GET  /auth/me          current user (needs Bearer token)  200
 *
 * zod .parse() throws on bad input; the error handler turns it into 400 VALIDATION_ERROR.
 */
export function authRouter(auth: AuthService, requireAuth: RequestHandler): Router {
  const router = Router();

  router.post('/auth/signup', async (req, res) => {
    const input = signupSchema.parse(req.body);
    const { user, otp } = await auth.signup(input);
    res.status(201).json({ user, otp });
  });

  router.post('/auth/login', async (req, res) => {
    const input = loginSchema.parse(req.body);
    res.json({ otp: await auth.login(input) });
  });

  router.post('/auth/verify-otp', async (req, res) => {
    const input = verifyOtpSchema.parse(req.body);
    res.json(await auth.verifyOtp(input));
  });

  router.get('/auth/me', requireAuth, async (req, res) => {
    res.json({ user: await auth.getUser(req.auth!.id) });
  });

  return router;
}
