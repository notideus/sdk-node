import { afterEach, describe, expect, it, vi } from 'vitest';
import { Notideus, NotideusError } from '../src/index.js';
import type { SegmentCondition } from '../src/index.js';
import { jsonResponse, mockFetch } from './helpers/mock-fetch.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const conditions: SegmentCondition[] = [
  { field: 'properties.plan', operator: 'equals', value: 'pro' },
  { field: 'properties.country', operator: 'equals', value: 'FR' }
];

const segmentFixture = {
  id: '01a2516d-047f-7d2a-b9c7-837d65c2b405',
  name: 'Pro customers in France',
  match: 'all',
  conditions,
  created_at: '2026-12-07T16:53:48.799767Z',
  updated_at: '2026-12-07T16:53:48.799767Z'
};

const contactFixture = {
  id: '01a2516d-046d-7632-8bc5-8c49933b61dc',
  email: 'jane@example.com',
  status: 'subscribed',
  properties: { country: 'FR', plan: 'pro' },
  list_ids: ['01a2516d-046a-7be3-b03b-f6ebbe35abe8'],
  subscribed_topic_ids: [],
  created_at: '2026-12-07T16:53:48.779675Z',
  updated_at: '2026-12-07T16:53:48.779675Z'
};

const segmentId = segmentFixture.id;
const segmentUrl = `https://api.notideus.io/v1/segments/${segmentId}`;

describe('segments', () => {
  it('lists every segment and unwraps data', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { data: [segmentFixture] }));
    const notideus = new Notideus('k');
    const segments = await notideus.segments.list();
    expect(segments).toHaveLength(1);
    expect(segments[0].contact_count).toBeUndefined();
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).toBe('https://api.notideus.io/v1/segments');
  });

  it('creates a segment', async () => {
    const { calls } = mockFetch(() => jsonResponse(201, segmentFixture));
    const notideus = new Notideus('k');
    const segment = await notideus.segments.create({ name: 'Pro customers in France', match: 'all', conditions });
    expect(segment.id).toBe(segmentId);
    expect(segment.conditions).toEqual(conditions);
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toBe('https://api.notideus.io/v1/segments');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      name: 'Pro customers in France',
      match: 'all',
      conditions
    });
  });

  it('creates a segment without match and with a value-less condition', async () => {
    const { calls } = mockFetch(() => jsonResponse(201, segmentFixture));
    const notideus = new Notideus('k');
    await notideus.segments.create({
      name: 'Has a plan',
      conditions: [{ field: 'properties.plan', operator: 'exists' }]
    });
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      name: 'Has a plan',
      conditions: [{ field: 'properties.plan', operator: 'exists' }]
    });
  });

  it('surfaces invalid_segment with the faulty field', async () => {
    mockFetch(() =>
      jsonResponse(400, {
        error: {
          code: 'invalid_segment',
          fields: { 'conditions[0].operator': 'invalid' },
          message: 'operator "starts_with" is not supported for field "properties.plan"'
        }
      })
    );
    const notideus = new Notideus('k');
    const err = (await notideus.segments
      .create({ name: 'Bad', conditions: [{ field: 'properties.plan', operator: 'equals', value: 'pro' }] })
      .catch((e: unknown) => e)) as NotideusError;
    expect(err).toBeInstanceOf(NotideusError);
    expect(err.status).toBe(400);
    expect(err.code).toBe('invalid_segment');
    expect(err.fields).toEqual({ 'conditions[0].operator': 'invalid' });
    expect(err.issues).toBeUndefined();
  });

  it('gets a segment with its counts', async () => {
    const { calls } = mockFetch(() =>
      jsonResponse(200, { ...segmentFixture, contact_count: 1, subscribed_count: 1 })
    );
    const notideus = new Notideus('k');
    const segment = await notideus.segments.get(segmentId);
    expect(segment.contact_count).toBe(1);
    expect(segment.subscribed_count).toBe(1);
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).toBe(segmentUrl);
  });

  it('replaces a segment definition', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { ...segmentFixture, match: 'any' }));
    const notideus = new Notideus('k');
    const segment = await notideus.segments.update(segmentId, {
      name: 'Pro or French',
      match: 'any',
      conditions
    });
    expect(segment.match).toBe('any');
    expect(calls[0].init.method).toBe('PATCH');
    expect(calls[0].url).toBe(segmentUrl);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ name: 'Pro or French', match: 'any', conditions });
  });

  it('deletes a segment and resolves undefined on 204', async () => {
    const { calls } = mockFetch(() => new Response(null, { status: 204 }));
    const notideus = new Notideus('k');
    await expect(notideus.segments.delete(segmentId)).resolves.toBeUndefined();
    expect(calls[0].init.method).toBe('DELETE');
    expect(calls[0].url).toBe(segmentUrl);
  });

  it('lists matching contacts and maps the page envelope', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { data: [contactFixture], next_cursor: '20' }));
    const notideus = new Notideus('k');
    const page = await notideus.segments.listContacts(segmentId, { cursor: '0', limit: 20 });
    expect(page.data[0].email).toBe('jane@example.com');
    expect(page.next_cursor).toBe('20');
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).toBe(`${segmentUrl}/contacts?cursor=0&limit=20`);
  });

  it('lists matching contacts without params', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { data: [contactFixture] }));
    const notideus = new Notideus('k');
    const page = await notideus.segments.listContacts(segmentId);
    expect(page.next_cursor).toBeUndefined();
    expect(calls[0].url).toBe(`${segmentUrl}/contacts`);
  });
});
