import jwt from 'jsonwebtoken';
import type { Pool } from 'pg';
import type { Config } from '../config';
import { isPgError, PG_ERROR, withTransaction, type Queryable } from '../db/pool';
import { generateOtp, hashOtp, otpMatches, otpSmsText } from '../domain/otp';
import { maskPhone } from '../domain/phone';
import type { OtpPurpose, User } from '../entities';
import {
  badRequest,
  conflict,
  HttpError,
  notFound,
  tooManyRequests,
  unauthorized,
} from '../http/errors';
import {
  consumeOtp,
  expireActiveOtps,
  findLatestUnconsumedOtpForUpdate,
  incrementOtpAttempts,
  insertOtp,
  lockPhone,
  secondsUntilResendAllowed,
} from '../repositories/otpRepo';
import {
  findTakenIdentifiers,
  findUserById,
  findUserByPhone,
  insertUser,
  markPhoneVerified,
} from '../repositories/userRepo';
import type { LoginInput, SignupInput, VerifyOtpInput } from '../validation/auth';
import type { SmsSender } from './sms';

/** What the client gets back after an OTP is sent. */
export interface OtpChallenge {
  message: string;
  phone: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  /** Only present when OTP_TEST_MODE=true, so the flow can be tested without a real SMS. */
  devOtp?: string;
}

export interface AuthSession {
  token: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
  user: User;
}

type VerifyOutcome = { ok: true; user: User } | { ok: false; error: HttpError };

export class AuthService {
  constructor(
    private readonly pool: Pool,
    private readonly config: Config,
    private readonly sms: SmsSender,
  ) {}

  /** Creates an unverified user and sends a signup OTP. Verifying it logs the user in. */
  async signup(input: SignupInput): Promise<{ user: User; otp: OtpChallenge }> {
    const { user, code } = await withTransaction(this.pool, async (tx) => {
      await lockPhone(tx, input.phone);

      const taken = await findTakenIdentifiers(tx, input.phone, input.email);
      if (taken.phone || taken.email) throw alreadyExists(taken);

      let created: User;
      try {
        created = await insertUser(tx, input);
      } catch (err) {
        if (isPgError(err, PG_ERROR.FOREIGN_KEY_VIOLATION)) {
          throw badRequest('INVALID_LOCATION', 'The selected area does not exist', [
            { field: 'locationId', message: 'Unknown location' },
          ]);
        }
        // Same email signed up in parallel with a different phone (phone is covered by lockPhone).
        if (isPgError(err, PG_ERROR.UNIQUE_VIOLATION)) throw alreadyExists({ phone: false, email: true });
        throw err;
      }

      return { user: created, code: await this.issueOtp(tx, input.phone, 'signup') };
    });

    // Send only after COMMIT: never text a code that was rolled back.
    await this.sms.send(input.phone, otpSmsText(code, this.config.otp.ttlSeconds));
    return { user, otp: this.challenge(input.phone, code) };
  }

  /** Sends a login OTP to a registered phone. */
  async login(input: LoginInput): Promise<OtpChallenge> {
    const code = await withTransaction(this.pool, async (tx) => {
      await lockPhone(tx, input.phone);
      const user = await findUserByPhone(tx, input.phone);
      if (!user) throw notFound('USER_NOT_FOUND', 'No account found for this phone number. Please sign up first.');
      return this.issueOtp(tx, input.phone, 'login');
    });

    await this.sms.send(input.phone, otpSmsText(code, this.config.otp.ttlSeconds));
    return this.challenge(input.phone, code);
  }

  /**
   * Checks the newest OTP for the phone. On success it is consumed (single use),
   * the phone is marked verified and a JWT is issued.
   *
   * Wrong-code errors are *returned* from the transaction rather than thrown, so the
   * attempts counter increment is committed; a throw would roll it back and allow
   * unlimited guesses.
   */
  async verifyOtp(input: VerifyOtpInput): Promise<AuthSession> {
    const { maxAttempts, secret } = this.config.otp;

    const outcome = await withTransaction(this.pool, async (tx): Promise<VerifyOutcome> => {
      const otp = await findLatestUnconsumedOtpForUpdate(tx, input.phone);
      if (!otp) {
        return { ok: false, error: badRequest('OTP_NOT_FOUND', 'No active OTP for this number. Please request a new one.') };
      }
      if (otp.expired) {
        return { ok: false, error: badRequest('OTP_EXPIRED', 'This OTP has expired. Please request a new one.') };
      }
      if (otp.attempts >= maxAttempts) return { ok: false, error: otpLocked() };

      if (!otpMatches(input.code, input.phone, secret, otp.codeHash)) {
        const attempts = await incrementOtpAttempts(tx, otp.id);
        const attemptsLeft = maxAttempts - attempts;
        return {
          ok: false,
          error:
            attemptsLeft > 0
              ? badRequest('INVALID_OTP', `Incorrect OTP. ${attemptsLeft} attempt(s) left.`, { attemptsLeft })
              : otpLocked(),
        };
      }

      await consumeOtp(tx, otp.id);
      const user = await findUserByPhone(tx, input.phone);
      if (!user) return { ok: false, error: notFound('USER_NOT_FOUND', 'No account found for this phone number.') };
      const verified = await markPhoneVerified(tx, user.id);
      return { ok: true, user: verified! };
    });

    if (!outcome.ok) throw outcome.error;
    return this.createSession(outcome.user);
  }

  async getUser(id: string): Promise<User> {
    const user = await findUserById(this.pool, id);
    if (!user) throw unauthorized('INVALID_TOKEN', 'Your account no longer exists. Please log in again.');
    return user;
  }

  /** Enforces the resend cooldown, invalidates older codes and stores the new code's hash. */
  private async issueOtp(tx: Queryable, phone: string, purpose: OtpPurpose): Promise<string> {
    const { resendSeconds, ttlSeconds, secret } = this.config.otp;

    const wait = await secondsUntilResendAllowed(tx, phone, resendSeconds);
    if (wait > 0) {
      throw tooManyRequests('OTP_RATE_LIMITED', `Please wait ${wait} s before requesting another OTP.`, {
        retryAfterSeconds: wait,
      });
    }

    await expireActiveOtps(tx, phone);
    const code = generateOtp();
    await insertOtp(tx, { phone, purpose, codeHash: hashOtp(code, phone, secret), ttlSeconds });
    return code;
  }

  private challenge(phone: string, code: string): OtpChallenge {
    const { testMode, ttlSeconds, resendSeconds } = this.config.otp;
    return {
      message: `OTP sent to ${maskPhone(phone)}`,
      phone,
      expiresInSeconds: ttlSeconds,
      resendAfterSeconds: resendSeconds,
      ...(testMode ? { devOtp: code } : {}),
    };
  }

  private createSession(user: User): AuthSession {
    const { secret, expiresInSeconds } = this.config.jwt;
    const token = jwt.sign({ role: user.role }, secret, {
      subject: user.id,
      expiresIn: expiresInSeconds,
      algorithm: 'HS256',
    });
    return { token, tokenType: 'Bearer', expiresInSeconds, user };
  }
}

function alreadyExists(taken: { phone: boolean; email: boolean }): HttpError {
  const fields = [
    ...(taken.phone ? [{ field: 'phone', message: 'This phone number is already registered' }] : []),
    ...(taken.email ? [{ field: 'email', message: 'This email is already registered' }] : []),
  ];
  return conflict('USER_ALREADY_EXISTS', 'An account already exists. Please log in instead.', fields);
}

function otpLocked(): HttpError {
  return tooManyRequests('OTP_LOCKED', 'Too many incorrect attempts. Please request a new OTP.');
}
