import { afterEach, describe, expect, it, vi } from 'vitest';
import { Notideus, NotideusError } from '../src/index.js';
import { jsonResponse, mockFetch } from './helpers/mock-fetch.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const broadcastFixture = {
  id: '01a2516d-0486-778f-b746-bd19d4830f2b',
  name: 'December newsletter',
  subject: "What's new in December",
  from: 'Acme <news@acme.com>',
  reply_to: 'support@acme.com',
  html: '<p>Hello {{first_name}}</p><p><a href="{{unsubscribe_url}}">Unsubscribe</a></p>',
  template_id: null,
  list_ids: ['01a2516d-046a-7be3-b03b-f6ebbe35abe8'],
  segment_ids: ['01a2516d-047f-7d2a-b9c7-837d65c2b405'],
  topic_ids: [],
  status: 'draft',
  scheduled_at: null,
  track_opens: true,
  track_clicks: true,
  recipient_count: 0,
  sent_count: 0,
  failed_count: 0,
  created_at: '2026-12-07T16:53:48.806326Z',
  updated_at: '2026-12-07T16:53:48.806326Z'
};

const statsFixture = {
  recipient_count: 1250,
  sent_count: 1250,
  failed_count: 0,
  total: 1250,
  sent: 1250,
  delivered: 1238,
  bounced: 12,
  complained: 1,
  opens: 512,
  clicks: 97,
  unsubscribes: 4,
  open_rate: 0.4136,
  click_rate: 0.0784,
  links: [
    { url: 'https://acme.com/december', clicks: 81 },
    { url: 'https://acme.com/pricing', clicks: 16 }
  ],
  daily: [
    { day: '2026-12-08T00:00:00Z', opens: 431, clicks: 85 },
    { day: '2026-12-09T00:00:00Z', opens: 81, clicks: 12 }
  ]
};

const broadcastId = broadcastFixture.id;
const broadcastUrl = `https://api.notideus.io/v1/broadcasts/${broadcastId}`;

describe('broadcasts', () => {
  it('lists broadcasts with filters and maps the page envelope', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { data: [broadcastFixture], next_cursor: '20' }));
    const notideus = new Notideus('k');
    const page = await notideus.broadcasts.list({ cursor: '0', limit: 20, status: 'draft' });
    expect(page.data).toHaveLength(1);
    expect(page.data[0].status).toBe('draft');
    expect(page.next_cursor).toBe('20');
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).toBe('https://api.notideus.io/v1/broadcasts?cursor=0&limit=20&status=draft');
  });

  it('lists broadcasts without params', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { data: [] }));
    const notideus = new Notideus('k');
    const page = await notideus.broadcasts.list();
    expect(page.data).toEqual([]);
    expect(calls[0].url).toBe('https://api.notideus.io/v1/broadcasts');
  });

  it('creates a draft broadcast', async () => {
    const { calls } = mockFetch(() => jsonResponse(201, broadcastFixture));
    const notideus = new Notideus('k');
    const params = {
      name: 'December newsletter',
      subject: "What's new in December",
      from: 'Acme <news@acme.com>',
      reply_to: 'support@acme.com',
      html: '<p>Hello {{first_name}}</p><p><a href="{{unsubscribe_url}}">Unsubscribe</a></p>',
      list_ids: ['01a2516d-046a-7be3-b03b-f6ebbe35abe8'],
      segment_ids: ['01a2516d-047f-7d2a-b9c7-837d65c2b405'],
      topic_ids: [],
      track_opens: true,
      track_clicks: false
    };
    const broadcast = await notideus.broadcasts.create(params);
    expect(broadcast).toEqual(broadcastFixture);
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toBe('https://api.notideus.io/v1/broadcasts');
    expect(JSON.parse(calls[0].init.body as string)).toEqual(params);
  });

  it('creates a scheduled broadcast, sending a Date as RFC 3339', async () => {
    const { calls } = mockFetch(() =>
      jsonResponse(201, { ...broadcastFixture, status: 'scheduled', scheduled_at: '2030-01-15T09:00:00Z' })
    );
    const notideus = new Notideus('k');
    const broadcast = await notideus.broadcasts.create({
      subject: 'Hi',
      from: 'news@acme.com',
      template_id: 'tpl-1',
      topic_ids: ['7b1c'],
      scheduled_at: new Date(Date.UTC(2030, 0, 15, 9, 0, 0))
    });
    expect(broadcast.status).toBe('scheduled');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      subject: 'Hi',
      from: 'news@acme.com',
      template_id: 'tpl-1',
      topic_ids: ['7b1c'],
      scheduled_at: '2030-01-15T09:00:00.000Z'
    });
  });

  it('creates a scheduled broadcast, passing a string scheduled_at through', async () => {
    const { calls } = mockFetch(() => jsonResponse(201, broadcastFixture));
    const notideus = new Notideus('k');
    await notideus.broadcasts.create({ subject: 'Hi', scheduled_at: '2030-01-15T10:00:00+01:00' });
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      subject: 'Hi',
      scheduled_at: '2030-01-15T10:00:00+01:00'
    });
  });

  it('gets a broadcast by id, URL-encoding the path segment', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, broadcastFixture));
    const notideus = new Notideus('k');
    const broadcast = await notideus.broadcasts.get(broadcastId);
    expect(broadcast.template_id).toBeNull();
    expect(broadcast.scheduled_at).toBeNull();
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).toBe(broadcastUrl);

    await notideus.broadcasts.get('a/b');
    expect(calls[1].url).toBe('https://api.notideus.io/v1/broadcasts/a%2Fb');
  });

  it('updates only the fields given', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, broadcastFixture));
    const notideus = new Notideus('k');
    await notideus.broadcasts.update(broadcastId, { subject: "What's new in December 🎄", segment_ids: [] });
    expect(calls[0].init.method).toBe('PATCH');
    expect(calls[0].url).toBe(broadcastUrl);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      subject: "What's new in December 🎄",
      segment_ids: []
    });
  });

  it('sends null to clear reply_to, html and template_id on update', async () => {
    const { calls } = mockFetch(() =>
      jsonResponse(200, { ...broadcastFixture, reply_to: null, html: null, template_id: null })
    );
    const notideus = new Notideus('k');
    const broadcast = await notideus.broadcasts.update(broadcastId, {
      reply_to: null,
      html: null,
      template_id: null
    });
    expect(broadcast.reply_to).toBeNull();
    expect(calls[0].init.body).toBe('{"reply_to":null,"html":null,"template_id":null}');
  });

  it('deletes a broadcast and resolves undefined on 204', async () => {
    const { calls } = mockFetch(() => new Response(null, { status: 204 }));
    const notideus = new Notideus('k');
    await expect(notideus.broadcasts.delete(broadcastId)).resolves.toBeUndefined();
    expect(calls[0].init.method).toBe('DELETE');
    expect(calls[0].url).toBe(broadcastUrl);
    expect(calls[0].init.body).toBeUndefined();
  });

  it('sends a broadcast and returns it on 202', async () => {
    const { calls } = mockFetch(() => jsonResponse(202, { ...broadcastFixture, status: 'sending' }));
    const notideus = new Notideus('k');
    const broadcast = await notideus.broadcasts.send(broadcastId);
    expect(broadcast.status).toBe('sending');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toBe(`${broadcastUrl}/send`);
    expect(calls[0].init.body).toBeUndefined();
  });

  it('surfaces broadcast_not_ready with its issues and does not retry the send', async () => {
    const { calls } = mockFetch(() =>
      jsonResponse(422, {
        error: {
          code: 'broadcast_not_ready',
          issues: ['no_audience', 'missing_unsubscribe_link'],
          message: 'the broadcast cannot be sent yet: no_audience, missing_unsubscribe_link'
        }
      })
    );
    const notideus = new Notideus('k');
    const err = (await notideus.broadcasts.send(broadcastId).catch((e: unknown) => e)) as NotideusError;
    expect(err).toBeInstanceOf(NotideusError);
    expect(err.status).toBe(422);
    expect(err.code).toBe('broadcast_not_ready');
    expect(err.issues).toEqual(['no_audience', 'missing_unsubscribe_link']);
    expect(err.fields).toBeUndefined();
    expect(calls).toHaveLength(1);
  });

  it('surfaces broadcast_incomplete with its fields', async () => {
    mockFetch(() =>
      jsonResponse(422, {
        error: {
          code: 'broadcast_incomplete',
          fields: { subject: 'required', from: 'required' },
          message: 'the broadcast needs a subject and a from address'
        }
      })
    );
    const notideus = new Notideus('k');
    const err = (await notideus.broadcasts
      .schedule(broadcastId, '2030-01-15T09:00:00Z')
      .catch((e: unknown) => e)) as NotideusError;
    expect(err.code).toBe('broadcast_incomplete');
    expect(err.fields).toEqual({ subject: 'required', from: 'required' });
  });

  it('schedules a broadcast from a Date, sending RFC 3339', async () => {
    const { calls } = mockFetch(() =>
      jsonResponse(200, { ...broadcastFixture, status: 'scheduled', scheduled_at: '2030-01-15T09:00:00Z' })
    );
    const notideus = new Notideus('k');
    const broadcast = await notideus.broadcasts.schedule(broadcastId, new Date('2030-01-15T10:00:00+01:00'));
    expect(broadcast.status).toBe('scheduled');
    expect(broadcast.scheduled_at).toBe('2030-01-15T09:00:00Z');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toBe(`${broadcastUrl}/schedule`);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ scheduled_at: '2030-01-15T09:00:00.000Z' });
  });

  it('schedules a broadcast from a string, passing it through', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { ...broadcastFixture, status: 'scheduled' }));
    const notideus = new Notideus('k');
    await notideus.broadcasts.schedule(broadcastId, '2030-01-15T09:00:00Z');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ scheduled_at: '2030-01-15T09:00:00Z' });
  });

  it('unschedules a broadcast back to draft', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, broadcastFixture));
    const notideus = new Notideus('k');
    const broadcast = await notideus.broadcasts.unschedule(broadcastId);
    expect(broadcast.status).toBe('draft');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toBe(`${broadcastUrl}/unschedule`);
    expect(calls[0].init.body).toBeUndefined();
  });

  it('cancels a broadcast', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { ...broadcastFixture, status: 'cancelled' }));
    const notideus = new Notideus('k');
    const broadcast = await notideus.broadcasts.cancel(broadcastId);
    expect(broadcast.status).toBe('cancelled');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toBe(`${broadcastUrl}/cancel`);
    expect(calls[0].init.body).toBeUndefined();
  });

  it('test-sends to one address and resolves undefined on 204', async () => {
    const { calls } = mockFetch(() => new Response(null, { status: 204 }));
    const notideus = new Notideus('k');
    await expect(notideus.broadcasts.test(broadcastId, 'you@acme.com')).resolves.toBeUndefined();
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toBe(`${broadcastUrl}/test`);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ to: 'you@acme.com' });
  });

  it('test-sends to several addresses', async () => {
    const { calls } = mockFetch(() => new Response(null, { status: 204 }));
    const notideus = new Notideus('k');
    await notideus.broadcasts.test(broadcastId, ['marketing@acme.com', 'ceo@acme.com']);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ to: ['marketing@acme.com', 'ceo@acme.com'] });
  });

  it('reads broadcast stats', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, statsFixture));
    const notideus = new Notideus('k');
    const stats = await notideus.broadcasts.stats(broadcastId);
    expect(stats).toEqual(statsFixture);
    expect(stats.links[0]).toEqual({ url: 'https://acme.com/december', clicks: 81 });
    expect(stats.daily[1].day).toBe('2026-12-09T00:00:00Z');
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).toBe(`${broadcastUrl}/stats`);
  });
});
