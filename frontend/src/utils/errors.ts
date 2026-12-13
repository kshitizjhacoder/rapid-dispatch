import { ApiError } from '@/api/client';
import type { FieldIssue } from '@/types';

/** A message that is safe to show to the user. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

export function errorCode(err: unknown): string | undefined {
  return err instanceof ApiError ? err.code : undefined;
}

/** Field problems from VALIDATION_ERROR / USER_ALREADY_EXISTS, keyed by field name. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !Array.isArray(err.details)) return {};
  const out: Record<string, string> = {};
  for (const issue of err.details as FieldIssue[]) {
    if (issue && typeof issue.field === 'string' && !(issue.field in out)) out[issue.field] = issue.message;
  }
  return out;
}
