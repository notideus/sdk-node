import { afterEach, describe, expect, it, vi } from 'vitest';
import { Notideus, NotideusError } from '../src/index.js';
import { jsonResponse, mockFetch } from './helpers/mock-fetch.js';

const MESSAGE = {
  id: 'wm-1',
  conversation_id: 'wc-1',
  status: 'queued',
  type: 'template',
  created_at: '2026-12-22T09:14:03.512Z',
  delivered_at: null,
  read_at: null
};

function client(): Notideus {
  return new Notideus('nt_live_k', { sleep: () => Promise.resolve() });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('whatsapp.messages', () => {
  it('sends a template, with the idempotency key in its header and out of the body', async () => {
    const { calls } = mockFetch(() => jsonResponse(202, MESSAGE));
    const message = await client().whatsapp.messages.send({
      to: '+33612345678',
      name: 'Jane Doe',
      template: { name: 'order_shipped', language: 'en', variables: { order_number: '1042' } },
      idempotency_key: 'order-1042-shipped'
    });
    expect(message).toEqual(MESSAGE);
    expect(calls[0].url).toBe('https://api.notideus.io/v1/whatsapp/messages');
    expect(calls[0].init.method).toBe('POST');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer nt_live_k');
    expect(headers['Idempotency-Key']).toBe('order-1042-shipped');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      to: '+33612345678',
      name: 'Jane Doe',
      template: { name: 'order_shipped', language: 'en', variables: { order_number: '1042' } }
    });
  });

  it('sends a file, buttons, a location and contacts as they are given', async () => {
    const { calls } = mockFetch(() => jsonResponse(202, MESSAGE));
    const { messages } = client().whatsapp;
    const sent = [
      { to: '+33612345678', document: { url: 'https://acme.com/1042.pdf', filename: 'Facture 1042.pdf', caption: 'Votre facture' } },
      { to: '+33612345678', text: 'Quand ?', image: { content: 'aGVsbG8=', content_type: 'image/png' }, buttons: ['Matin', 'Soir'] },
      { to: '+33612345678', audio: { url: 'https://acme.com/a.ogg', voice: true }, reply_to: 'wm-0', from: '+33700000000' },
      { to: '+33612345678', location: { latitude: 0, longitude: 9.7, name: 'Boutique' } },
      { to: '+33612345678', contacts: [{ name: 'Ada', phones: ['+33611111111'], company: 'Acme' }] }
    ];
    for (const params of sent) await messages.send(params);
    expect(calls.map((call) => JSON.parse(call.init.body as string))).toEqual(sent);
    expect(calls[0].init.headers as Record<string, string>).not.toHaveProperty('Idempotency-Key');
  });

  it('repeats a send only when it has an idempotency key', async () => {
    let attempts = 0;
    const { calls } = mockFetch(() => {
      attempts += 1;
      return attempts === 1 ? jsonResponse(503, {}) : jsonResponse(202, MESSAGE);
    });
    await client().whatsapp.messages.send({ to: '+33612345678', text: 'Hi', idempotency_key: 'k-1' });
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect((call.init.headers as Record<string, string>)['Idempotency-Key']).toBe('k-1');
    }

    for (const idempotency_key of [undefined, '  ']) {
      const { calls: once } = mockFetch(() => jsonResponse(503, {}));
      await expect(
        client().whatsapp.messages.send({ to: '+33612345678', text: 'Hi', idempotency_key })
      ).rejects.toBeInstanceOf(NotideusError);
      expect(once).toHaveLength(1);
    }
  });

  it('gets a message, with the reason of a failure', async () => {
    const error = { code: 131026, message: 'This number is not on WhatsApp' };
    const { calls } = mockFetch(() => jsonResponse(200, { ...MESSAGE, status: 'failed', error }));
    const message = await client().whatsapp.messages.get('wm/1');
    expect(message.status).toBe('failed');
    expect(message.error).toEqual(error);
    expect(calls[0].url).toBe('https://api.notideus.io/v1/whatsapp/messages/wm%2F1');
  });

  it('reacts to a message, and takes the reaction back with an empty emoji', async () => {
    const { calls } = mockFetch((_url, init) =>
      jsonResponse(200, { id: 'wm-1', ...(JSON.parse(init.body as string) as object) })
    );
    expect(await client().whatsapp.messages.react('wm-1', '👍')).toEqual({ id: 'wm-1', emoji: '👍' });
    await client().whatsapp.messages.react('wm-1', '');
    expect(calls[0].url).toBe('https://api.notideus.io/v1/whatsapp/messages/wm-1/react');
    expect(JSON.parse(calls[1].init.body as string)).toEqual({ emoji: '' });
  });

  it.each([
    ["inline; filename*=utf-8''facture%20%C3%A9t%C3%A9.pdf", 'facture été.pdf'],
    ['inline; filename="Invoice 1042.pdf"', 'Invoice 1042.pdf'],
    ['inline; filename="a \\"b\\"; c.pdf"', 'a "b"; c.pdf'],
    ['inline; filename=photo.jpg', 'photo.jpg'],
    ["inline; filename*=utf-8''%E0%A4%A; filename=plain.pdf", 'plain.pdf'],
    ['inline', null]
  ])('downloads the file of a message named by %s', async (disposition, filename) => {
    const { calls } = mockFetch(
      () =>
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': disposition }
        })
    );
    const file = await client().whatsapp.messages.file('wm-1');
    expect(file).toEqual({ data: new Uint8Array([1, 2, 3]), contentType: 'application/pdf', filename });
    expect(calls[0].url).toBe('https://api.notideus.io/v1/whatsapp/messages/wm-1/file');
  });

  it('says when to come back for a file still on its way', async () => {
    mockFetch(() => jsonResponse(409, { error: { code: 'wa_media_pending', message: 'soon' } }, { 'Retry-After': '5' }));
    await expect(client().whatsapp.messages.file('wm-1')).rejects.toMatchObject({
      code: 'wa_media_pending',
      status: 409,
      retryAfter: 5
    });
  });

  it('keeps what an error says beyond its code', async () => {
    mockFetch(() =>
      jsonResponse(402, {
        error: { code: 'wa_allowance_reached', message: 'no', left: 0, included: 250, needed: 1, resets_at: '2027-01-01T00:00:00Z' }
      })
    );
    const err = await client().whatsapp.messages.send({ to: '+33612345678', text: 'Hi' }).catch((e: unknown) => e);
    expect((err as NotideusError).details).toEqual({ left: 0, included: 250, needed: 1, resets_at: '2027-01-01T00:00:00Z' });

    mockFetch(() => jsonResponse(400, { error: { code: 'unknown', message: 'no', fields: { from: 'unknown' } } }));
    const plain = await client().whatsapp.messages.send({ to: '+33612345678', text: 'Hi' }).catch((e: unknown) => e);
    expect((plain as NotideusError).details).toBeUndefined();
    expect((plain as NotideusError).fields).toEqual({ from: 'unknown' });
  });
});

describe('whatsapp.sales', () => {
  const sale = {
    id: 'ws-1',
    amount: 89.9,
    currency: 'EUR',
    reference: '1042',
    note: '',
    person_id: 'wp-1',
    campaign_id: null,
    sold_at: '2026-12-22T09:38:12Z'
  };

  it('records a sale, dates as RFC 3339, and keeps an empty campaign', async () => {
    const { calls } = mockFetch(() => jsonResponse(201, { sale, created: true }));
    const result = await client().whatsapp.sales.record({
      to: '+33612345678',
      amount: 89.9,
      currency: 'EUR',
      reference: '1042',
      sold_at: new Date('2026-12-22T09:38:12Z'),
      campaign_id: ''
    });
    expect(result).toEqual({ sale, created: true });
    expect(calls[0].url).toBe('https://api.notideus.io/v1/whatsapp/sales');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      to: '+33612345678',
      amount: 89.9,
      currency: 'EUR',
      reference: '1042',
      sold_at: '2026-12-22T09:38:12.000Z',
      campaign_id: ''
    });
  });

  it('repeats a sale only when it has a reference', async () => {
    let attempts = 0;
    const { calls } = mockFetch(() => {
      attempts += 1;
      return attempts === 1 ? jsonResponse(500, {}) : jsonResponse(200, { sale, created: false });
    });
    const params = { to: '+33612345678', amount: 89.9, currency: 'EUR' };
    expect((await client().whatsapp.sales.record({ ...params, reference: '1042' })).created).toBe(false);
    expect(calls).toHaveLength(2);

    const { calls: once } = mockFetch(() => jsonResponse(500, {}));
    await expect(client().whatsapp.sales.record(params)).rejects.toBeInstanceOf(NotideusError);
    expect(once).toHaveLength(1);
  });
});
