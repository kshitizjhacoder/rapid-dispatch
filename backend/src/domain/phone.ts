/**
 * Normalises an Indian mobile number to +91XXXXXXXXXX, or returns null if invalid.
 * Accepts: 9876543210, 09876543210, 919876543210, +919876543210, "+91 98765-43210".
 * Indian mobile numbers are 10 digits starting with 6, 7, 8 or 9.
 */
export function normalizeIndianPhone(input: string): string | null {
  const compact = input.replace(/[\s\-().]/g, '');
  const match = /^(?:\+91|91|0)?([6-9]\d{9})$/.exec(compact);
  return match ? `+91${match[1]}` : null;
}

/** +919876543210 → +91 98xxxxxx10 (for logs). */
export function maskPhone(phone: string): string {
  const digits = phone.slice(-10);
  return `+91 ${digits.slice(0, 2)}xxxxxx${digits.slice(-2)}`;
}
