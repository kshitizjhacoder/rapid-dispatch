/** Every error response from the API: { error: { code, message, details? } }. */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

/** VALIDATION_ERROR and USER_ALREADY_EXISTS carry a list of field problems. */
export interface FieldIssue {
  field: string;
  message: string;
}

export interface Page<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ListResponse<T> {
  data: T[];
}
