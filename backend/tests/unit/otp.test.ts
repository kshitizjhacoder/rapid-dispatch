import { describe, expect, it } from 'vitest';
import { generateOtp, hashOtp, otpMatches, otpSmsText } from '../../src/domain/otp';

const SECRET = 'unit-test-otp-secret';
const PHONE = '+919876543210';

describe('generateOtp', () => {
  it('always returns exactly 6 digits, including leading zeros', () => {
    for (let i = 0; i < 2000; i++) {
      expect(generateOtp()).toMatch(/^\d{6}$/);
    }
  });

  it('is not constant', () => {
    const codes = new Set(Array.from({ length: 50 }, generateOtp));
    expect(codes.size).toBeGreaterThan(40);
  });
});

describe('hashOtp / otpMatches', () => {
  it('stores a 64-char hex hash, never the code itself', () => {
    const hash = hashOtp('123456', PHONE, SECRET);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain('123456');
  });

  it('matches the right code', () => {
    const hash = hashOtp('123456', PHONE, SECRET);
    expect(otpMatches('123456', PHONE, SECRET, hash)).toBe(true);
  });

  it('rejects a wrong code', () => {
    const hash = hashOtp('123456', PHONE, SECRET);
    expect(otpMatches('123457', PHONE, SECRET, hash)).toBe(false);
  });

  it('is bound to the phone: same code, different phone does not match', () => {
    const hash = hashOtp('123456', PHONE, SECRET);
    expect(otpMatches('123456', '+919876543211', SECRET, hash)).toBe(false);
  });

  it('is bound to the secret', () => {
    const hash = hashOtp('123456', PHONE, SECRET);
    expect(otpMatches('123456', PHONE, 'another-secret', hash)).toBe(false);
  });

  it('returns false (does not throw) for a malformed stored hash', () => {
    expect(otpMatches('123456', PHONE, SECRET, 'not-a-hash')).toBe(false);
  });
});

describe('otpSmsText', () => {
  it('contains the code and the expiry in minutes', () => {
    expect(otpSmsText('042917', 300)).toBe(
      '042917 is your RapidDispatch login code. It expires in 5 min. Do not share it with anyone.',
    );
  });
});
