import { NotideusError } from './errors.js';

const DEFAULT_BASE_URL = 'https://api.notideus.io';
const DEFAULT_TIMEOUT_MS = 30_000;
const VERSION = '2.2.0';

export interface ClientOptions {
  apiKey?: string;
  baseURL?: string;
  timeout?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface RequestOptions {
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  authenticated?: boolean;
  /** Sent as the Idempotency-Key header, for endpoints that read it there. */
  idempotencyKey?: string;
  /** The API makes this POST safe to repeat in some other way. */
  idempotent?: boolean;
  signal?: AbortSignal;
}

export interface BinaryResult {
  data: Uint8Array;
  contentType: string;
  filename: string | null;
}

export class ApiClient {
  private readonly apiKey?: string;
  private readonly baseURL: string;
  private readonly timeout: number;
  private readonly maxRetries: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: ClientOptions = {}) {
    this.apiKey = options.apiKey;
    this.baseURL = options.baseURL ?? DEFAULT_BASE_URL;
    this.timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? 2;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    const idempotent =
      method !== 'POST' ||
      options.idempotent === true ||
      Boolean(options.idempotencyKey?.trim()) ||
      hasIdempotencyKey(options.body);
    let attempt = 0;
    for (;;) {
      try {
        return await this.attempt<T>(method, path, options);
      } catch (err) {
        if (!idempotent || !isRetriable(err) || attempt >= this.maxRetries) {
          throw err;
        }
        await this.sleep(this.delayMs(err, attempt));
        attempt += 1;
      }
    }
  }

  // requestBinary downloads a binary endpoint (raw MIME, attachments, WhatsApp files). Auth
  // headers are attached like request(); non-2xx responses raise NotideusError
  // with the standard envelope. No retries — callers can re-invoke.
  async requestBinary(path: string, options: { signal?: AbortSignal } = {}): Promise<BinaryResult> {
    const headers: Record<string, string> = {
      'User-Agent': `notideus-node/${VERSION}`
    };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);
    const onCallerAbort = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    try {
      const res = await fetch(new URL(path, this.baseURL), { headers, signal: controller.signal });
      if (!res.ok) throw await this.toError(res);
      return {
        data: new Uint8Array(await res.arrayBuffer()),
        contentType: res.headers.get('content-type') ?? 'application/octet-stream',
        filename: dispositionFilename(res.headers.get('content-disposition') ?? '')
      };
    } catch (err) {
      if (err instanceof NotideusError) throw err;
      if (options.signal?.aborted) throw err;
      throw new NotideusError({
        code: controller.signal.aborted ? 'request_timeout' : 'network_error',
        message: err instanceof Error ? err.message : String(err),
        status: 0
      });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onCallerAbort);
    }
  }

  private delayMs(err: unknown, attempt: number): number {
    if (err instanceof NotideusError && err.retryAfter != null) {
      return err.retryAfter * 1000;
    }
    return Math.min(1000 * 2 ** attempt, 8000) + Math.floor(Math.random() * 250);
  }

  private async attempt<T>(method: string, path: string, options: RequestOptions): Promise<T> {
    const url = this.buildUrl(path, options.query);
    const headers: Record<string, string> = {
      'User-Agent': `notideus-node/${VERSION}`
    };
    if (options.authenticated !== false && this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    if (options.idempotencyKey !== undefined) headers['Idempotency-Key'] = options.idempotencyKey;
    let body: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);
    const onCallerAbort = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    try {
      const response = await fetch(url, { method, headers, body, signal: controller.signal });
      if (response.status === 204) return undefined as T;
      if (!response.ok) throw await this.toError(response);
      return (await response.json()) as T;
    } catch (err) {
      if (err instanceof NotideusError) throw err;
      if (options.signal?.aborted) throw err;
      throw new NotideusError({
        code: controller.signal.aborted ? 'request_timeout' : 'network_error',
        message: err instanceof Error ? err.message : String(err),
        status: 0
      });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onCallerAbort);
    }
  }

  private buildUrl(path: string, query?: RequestOptions['query']): string {
    const url = new URL(path, this.baseURL);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
    }
    return url.toString();
  }

  private async toError(response: Response): Promise<NotideusError> {
    let code = 'unknown_error';
    let message = response.statusText || `HTTP ${response.status}`;
    let reason: string | undefined;
    let fields: Record<string, string> | undefined;
    let issues: string[] | undefined;
    let filename: string | undefined;
    let index: number | undefined;
    let details: Record<string, unknown> | undefined;
    try {
      const parsed = (await response.json()) as {
        error?: {
          code?: string;
          message?: string;
          reason?: string;
          fields?: unknown;
          issues?: unknown;
          filename?: unknown;
          index?: unknown;
        };
      };
      if (parsed.error?.code) code = parsed.error.code;
      if (parsed.error?.message) message = parsed.error.message;
      if (typeof parsed.error?.reason === 'string') reason = parsed.error.reason;
      fields = parseFields(parsed.error?.fields);
      issues = parseIssues(parsed.error?.issues);
      if (typeof parsed.error?.filename === 'string') filename = parsed.error.filename;
      if (Number.isInteger(parsed.error?.index)) index = parsed.error?.index as number;
      details = parseDetails(parsed.error);
    } catch {
      // non-JSON error body — keep the defaults
    }
    const retryAfterHeader = response.headers.get('retry-after');
    return new NotideusError({
      code,
      message,
      status: response.status,
      retryAfter: retryAfterHeader ? Number(retryAfterHeader) : undefined,
      reason,
      fields,
      issues,
      filename,
      index,
      details
    });
  }
}

// parseFields keeps the envelope's `fields` (request field -> error code)
// when it is an object of strings; anything else is ignored.
function parseFields(value: unknown): Record<string, string> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const fields: Record<string, string> = {};
  for (const [key, code] of Object.entries(value)) {
    if (typeof code === 'string') fields[key] = code;
  }
  return fields;
}

// parseIssues keeps the envelope's `issues` (broadcast launch checks) when it
// is an array; non-string entries are dropped.
function parseIssues(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((issue): issue is string => typeof issue === 'string');
}

const NAMED_IN_ENVELOPE = new Set(['code', 'message', 'reason', 'fields', 'issues', 'filename', 'index']);

// parseDetails keeps what the envelope says beyond the properties of
// NotideusError, e.g. `left` and `resets_at` on wa_allowance_reached.
function parseDetails(error: unknown): Record<string, unknown> | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const rest = Object.entries(error).filter(([key]) => !NAMED_IN_ENVELOPE.has(key));
  return rest.length > 0 ? Object.fromEntries(rest) : undefined;
}

// dispositionFilename reads the name of a download. A name with accents comes
// percent-encoded in filename*= (RFC 6266), the others in filename=.
function dispositionFilename(header: string): string | null {
  const encoded = /filename\*=utf-8''([^;\s]+)/i.exec(header);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1]);
    } catch {
      // malformed encoding — fall through to the plain name
    }
  }
  const quoted = /filename="((?:[^"\\]|\\.)*)"/i.exec(header);
  if (quoted) return quoted[1].replace(/\\(.)/g, '$1') || null;
  return /filename=([^";]+)/i.exec(header)?.[1].trim() || null;
}

function hasIdempotencyKey(body: unknown): boolean {
  return (
    typeof body === 'object' &&
    body !== null &&
    (body as Record<string, unknown>).idempotency_key != null
  );
}

function isRetriable(err: unknown): boolean {
  if (!(err instanceof NotideusError)) return false;
  if (err.code === 'network_error' || err.code === 'request_timeout') return true;
  return err.status === 429 || err.status >= 500;
}
