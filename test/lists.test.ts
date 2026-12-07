import { afterEach, describe, expect, it, vi } from 'vitest';
import { Notideus, NotideusError } from '../src/index.js';
import { jsonResponse, mockFetch } from './helpers/mock-fetch.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const listFixture = {
  id: '01a2516d-046a-7be3-b03b-f6ebbe35abe8',
  name: 'Beta testers',
  contact_count: 2,
  created_at: '2026-12-07T16:53:48.778721Z'
};

const contactFixture = {
  id: '01a2516d-0473-717b-a5f8-e0c60a3b145b',
  email: 'john@example.com',
  status: 'subscribed',
  properties: { country: 'FR', plan: 'free' },
  list_ids: ['01a2516d-046a-7be3-b03b-f6ebbe35abe8'],
  subscribed_topic_ids: [],
  created_at: '2026-12-07T16:53:48.786866Z',
  updated_at: '2026-12-07T16:53:48.786866Z'
};

const listId = listFixture.id;
const listUrl = `https://api.notideus.io/v1/lists/${listId}`;

describe('lists', () => {
  it('lists every list and unwraps data', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { data: [listFixture] }));
    const notideus = new Notideus('k');
    const lists = await notideus.lists.list();
    expect(lists).toEqual([listFixture]);
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).toBe('https://api.notideus.io/v1/lists');
    expect(calls[0].init.body).toBeUndefined();
  });

  it('creates a list', async () => {
    const { calls } = mockFetch(() => jsonResponse(201, { ...listFixture, contact_count: 0 }));
    const notideus = new Notideus('k');
    const list = await notideus.lists.create({ name: 'Beta testers' });
    expect(list.id).toBe(listId);
    expect(list.contact_count).toBe(0);
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toBe('https://api.notideus.io/v1/lists');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ name: 'Beta testers' });
  });

  it('surfaces list_exists on a duplicate name', async () => {
    mockFetch(() =>
      jsonResponse(409, { error: { code: 'list_exists', message: 'a list with this name already exists' } })
    );
    const notideus = new Notideus('k');
    const err = (await notideus.lists.create({ name: 'Beta testers' }).catch((e: unknown) => e)) as NotideusError;
    expect(err).toBeInstanceOf(NotideusError);
    expect(err.status).toBe(409);
    expect(err.code).toBe('list_exists');
  });

  it('gets a list by id, URL-encoding the path segment', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, listFixture));
    const notideus = new Notideus('k');
    const list = await notideus.lists.get(listId);
    expect(list.contact_count).toBe(2);
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).toBe(listUrl);

    await notideus.lists.get('a/b');
    expect(calls[1].url).toBe('https://api.notideus.io/v1/lists/a%2Fb');
  });

  it('renames a list', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { ...listFixture, name: 'Early access' }));
    const notideus = new Notideus('k');
    const list = await notideus.lists.update(listId, { name: 'Early access' });
    expect(list.name).toBe('Early access');
    expect(calls[0].init.method).toBe('PATCH');
    expect(calls[0].url).toBe(listUrl);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ name: 'Early access' });
  });

  it('deletes a list and resolves undefined on 204', async () => {
    const { calls } = mockFetch(() => new Response(null, { status: 204 }));
    const notideus = new Notideus('k');
    await expect(notideus.lists.delete(listId)).resolves.toBeUndefined();
    expect(calls[0].init.method).toBe('DELETE');
    expect(calls[0].url).toBe(listUrl);
    expect(calls[0].init.body).toBeUndefined();
  });

  it('lists a list\'s contacts with filters and maps the page envelope', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { data: [contactFixture], next_cursor: '1' }));
    const notideus = new Notideus('k');
    const page = await notideus.lists.listContacts(listId, { cursor: '0', limit: 1, status: 'subscribed' });
    expect(page.data).toHaveLength(1);
    expect(page.data[0].list_ids).toEqual([listId]);
    expect(page.next_cursor).toBe('1');
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).toBe(`${listUrl}/contacts?cursor=0&limit=1&status=subscribed`);
  });

  it('lists a list\'s contacts without params', async () => {
    const { calls } = mockFetch(() => jsonResponse(200, { data: [] }));
    const notideus = new Notideus('k');
    const page = await notideus.lists.listContacts(listId);
    expect(page.data).toEqual([]);
    expect(page.next_cursor).toBeUndefined();
    expect(calls[0].url).toBe(`${listUrl}/contacts`);
  });

  it('adds contacts by email and returns per-item results', async () => {
    const { calls } = mockFetch(() =>
      jsonResponse(200, {
        data: [
          { index: 0, id: '01a2516d-0473-717b-a5f8-e0c60a3b145b' },
          { index: 1, error: { code: 'contact_not_found', message: 'contact not found' } }
        ]
      })
    );
    const notideus = new Notideus('k');
    const results = await notideus.lists.addContacts(listId, ['john@example.com', 'nobody@example.com']);
    expect(results[0]).toEqual({ index: 0, id: '01a2516d-0473-717b-a5f8-e0c60a3b145b' });
    expect(results[1]).toEqual({ index: 1, error: { code: 'contact_not_found', message: 'contact not found' } });
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toBe(`${listUrl}/contacts`);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      emails: ['john@example.com', 'nobody@example.com']
    });
  });

  it('removes a contact, URL-encoding the email like the contacts resource', async () => {
    const { calls } = mockFetch(() => new Response(null, { status: 204 }));
    const notideus = new Notideus('k');
    await expect(notideus.lists.removeContact(listId, 'jane+news@example.com')).resolves.toBeUndefined();
    expect(calls[0].init.method).toBe('DELETE');
    expect(calls[0].url).toBe(`${listUrl}/contacts/jane%2Bnews%40example.com`);
    expect(calls[0].init.body).toBeUndefined();
  });
});
