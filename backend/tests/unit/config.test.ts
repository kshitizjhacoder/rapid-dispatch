import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../src/config';

describe('parseConfig', () => {
  it('applies development defaults', () => {
    const config = parseConfig({});
    expect(config.env).toBe('development');
    expect(config.port).toBe(4000);
    expect(config.otp).toMatchObject({ testMode: true, ttlSeconds: 300, resendSeconds: 60, maxAttempts: 5 });
  });

  it('parses numbers and booleans from strings', () => {
    const config = parseConfig({ PORT: '5000', OTP_TEST_MODE: 'false', OTP_MAX_ATTEMPTS: '3' });
    expect(config.port).toBe(5000);
    expect(config.otp.testMode).toBe(false);
    expect(config.otp.maxAttempts).toBe(3);
  });

  it('rejects invalid values with the variable name', () => {
    expect(() => parseConfig({ PORT: 'abc' })).toThrow(/PORT/);
    expect(() => parseConfig({ OTP_TEST_MODE: 'yes' })).toThrow(/OTP_TEST_MODE/);
    expect(() => parseConfig({ JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });

  it('defaults to the in-memory queue and requires a queue URL for SQS', () => {
    expect(parseConfig({}).queue.driver).toBe('memory');
    expect(() => parseConfig({ QUEUE_DRIVER: 'sqs' })).toThrow(/SQS_QUEUE_URL/);
    const sqs = parseConfig({
      QUEUE_DRIVER: 'sqs',
      SQS_QUEUE_URL: 'http://localhost:4566/000000000000/booking-events',
      SQS_ENDPOINT: 'http://localhost:4566',
    });
    expect(sqs.queue).toEqual({
      driver: 'sqs',
      sqs: {
        queueUrl: 'http://localhost:4566/000000000000/booking-events',
        region: 'ap-south-1',
        endpoint: 'http://localhost:4566',
      },
    });
  });

  it('refuses the dev secrets in production', () => {
    expect(() => parseConfig({ NODE_ENV: 'production' })).toThrow(/production/);
    expect(() =>
      parseConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'a-real-production-secret-of-sufficient-length',
        OTP_SECRET: 'another-real-secret-value',
      }),
    ).not.toThrow();
  });
});
