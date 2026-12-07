export interface NotideusErrorOptions {
  code: string;
  message: string;
  status: number;
  retryAfter?: number;
  /** Admin-provided note, present on account_suspended errors. */
  reason?: string;
  /**
   * Request field -> error code, present on validation errors
   * (e.g. `{ 'conditions[0].operator': 'invalid' }` on invalid_segment).
   */
  fields?: Record<string, string>;
  /** Failing launch checks, present on broadcast_not_ready errors. */
  issues?: string[];
}

export class NotideusError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfter?: number;
  readonly reason?: string;
  readonly fields?: Record<string, string>;
  readonly issues?: string[];

  constructor(options: NotideusErrorOptions) {
    super(options.message);
    this.name = 'NotideusError';
    this.code = options.code;
    this.status = options.status;
    this.retryAfter = options.retryAfter;
    this.reason = options.reason;
    this.fields = options.fields;
    this.issues = options.issues;
  }
}
