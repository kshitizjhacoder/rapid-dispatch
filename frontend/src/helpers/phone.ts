/**
 * Accepts the same Indian mobile formats as the API (+91 / 91 / 0 prefix, spaces, dashes)
 * and returns +91XXXXXXXXXX, or null. Used to validate before sending.
 */
export function normalizeIndianPhone(input: string): string | null {
  const digits = input.replace(/[\s\-()]/g, '');
  const m = /^(?:\+91|91|0)?([6-9]\d{9})$/.exec(digits);
  return m ? `+91${m[1]}` : null;
}
