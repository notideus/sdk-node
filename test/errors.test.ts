import { describe, expect, it } from 'vitest';
import { NotideusError } from '../src/errors.js';

describe('NotideusError', () => {
  it('carries code, status, message and retryAfter', () => {
    const err = new NotideusError({
      code: 'rate_limited',
      message: 'slow down',
      status: 429,
      retryAfter: 3
    });
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(NotideusError);
    expect(err.name).toBe('NotideusError');
    expect(err.code).toBe('rate_limited');
    expect(err.status).toBe(429);
    expect(err.retryAfter).toBe(3);
    expect(err.message).toBe('slow down');
  });

  it('works without retryAfter', () => {
    const err = new NotideusError({ code: 'unauthorized', message: 'bad key', status: 401 });
    expect(err.retryAfter).toBeUndefined();
  });

  it('carries the optional admin reason', () => {
    const err = new NotideusError({
      code: 'account_suspended',
      message: 'this account is suspended',
      status: 403,
      reason: 'spam complaints'
    });
    expect(err.reason).toBe('spam complaints');
    const noReason = new NotideusError({ code: 'unauthorized', message: 'bad key', status: 401 });
    expect(noReason.reason).toBeUndefined();
  });

  it('carries optional validation fields and launch-check issues', () => {
    const err = new NotideusError({
      code: 'broadcast_not_ready',
      message: 'the broadcast cannot be sent yet: no_audience',
      status: 422,
      fields: { from: 'required' },
      issues: ['no_audience']
    });
    expect(err.fields).toEqual({ from: 'required' });
    expect(err.issues).toEqual(['no_audience']);
    const bare = new NotideusError({ code: 'unauthorized', message: 'bad key', status: 401 });
    expect(bare.fields).toBeUndefined();
    expect(bare.issues).toBeUndefined();
  });
});
