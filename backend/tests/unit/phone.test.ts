import { describe, expect, it } from 'vitest';
import { maskPhone, normalizeIndianPhone } from '../../src/domain/phone';

describe('normalizeIndianPhone', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['919876543210', '+919876543210'],
    ['+919876543210', '+919876543210'],
    ['+91 98765-43210', '+919876543210'],
    ['(+91) 98765 43210', '+919876543210'],
    ['6000000000', '+916000000000'],
    // 10 digits that happen to start with 91 are a plain number, not a country code
    ['9123456789', '+919123456789'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeIndianPhone(input)).toBe(expected);
  });

  it.each([
    ['', 'empty'],
    ['5876543210', 'starts with 5'],
    ['987654321', '9 digits'],
    ['98765432101', '11 digits'],
    ['+449876543210', 'other country code'],
    ['98765abcde', 'letters'],
  ])('rejects %s (%s)', (input) => {
    expect(normalizeIndianPhone(input)).toBeNull();
  });
});

describe('maskPhone', () => {
  it('hides the middle digits', () => {
    expect(maskPhone('+919876543210')).toBe('+91 98xxxxxx10');
  });
});
