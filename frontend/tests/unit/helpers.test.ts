import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/client';
import { bookingRef, formatKm, formatPhone, mmss, timeAgo } from '@/helpers/format';
import { googleMapsUrl } from '@/helpers/maps';
import { normalizeIndianPhone } from '@/helpers/phone';
import { errorMessage, fieldErrors } from '@/utils/errors';

describe('format helpers', () => {
  it('formats Indian phone numbers', () => {
    expect(formatPhone('+919876543210')).toBe('+91 98765 43210');
    expect(formatPhone('12345')).toBe('12345');
  });

  it('describes elapsed time', () => {
    const now = Date.parse('2026-12-12T10:00:00Z');
    expect(timeAgo('2026-12-12T09:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-12-12T09:56:00Z', now)).toBe('4 min ago');
    expect(timeAgo('2026-12-12T07:00:00Z', now)).toBe('3 h ago');
    expect(timeAgo('2026-12-10T10:00:00Z', now)).toBe('2 d ago');
  });

  it('formats distance, countdowns and references', () => {
    expect(formatKm(3.456)).toBe('3.5 km');
    expect(formatKm(null)).toBe('–');
    expect(mmss(300)).toBe('5:00');
    expect(mmss(-5)).toBe('0:00');
    expect(bookingRef('b0000000-0000-0000-0000-000000000061')).toBe('#000061');
  });

  it('builds a Google Maps link', () => {
    expect(googleMapsUrl(17.44, 78.35)).toBe('https://www.google.com/maps/search/?api=1&query=17.44,78.35');
  });
});

describe('normalizeIndianPhone', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['098765-43210', '+919876543210'],
    ['919876543210', '+919876543210'],
  ])('accepts %s', (input, expected) => expect(normalizeIndianPhone(input)).toBe(expected));

  it.each(['12345', '5876543210', '+1 9876543210', ''])('rejects %s', (input) =>
    expect(normalizeIndianPhone(input)).toBeNull(),
  );
});

describe('error helpers', () => {
  it('uses the API message and falls back for unknown errors', () => {
    expect(errorMessage(new ApiError(409, 'X', 'Taken'))).toBe('Taken');
    expect(errorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });

  it('maps field issues, keeping the first message per field', () => {
    const err = new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', [
      { field: 'phone', message: 'Bad phone' },
      { field: 'phone', message: 'Second' },
      { field: 'email', message: 'Bad email' },
    ]);
    expect(fieldErrors(err)).toEqual({ phone: 'Bad phone', email: 'Bad email' });
    expect(fieldErrors(new ApiError(409, 'X', 'y'))).toEqual({});
  });
});
