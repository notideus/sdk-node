import type { ApiClient } from '../client.js';
import type { BatchItemResult } from '../types/common.js';
import type { ListContactsResponse } from '../types/contact.js';
import type { CreateListParams, List, ListListContactsParams, UpdateListParams } from '../types/list.js';

function listPath(id: string): string {
  return `/v1/lists/${encodeURIComponent(id)}`;
}

export class ListsResource {
  constructor(private readonly client: ApiClient) {}

  // list returns every list of the team: lists are few, so there is no
  // pagination.
  async list(): Promise<List[]> {
    const res = await this.client.request<{ data: List[] }>('GET', '/v1/lists');
    return res.data;
  }

  async create(params: CreateListParams): Promise<List> {
    return this.client.request<List>('POST', '/v1/lists', { body: params });
  }

  async get(id: string): Promise<List> {
    return this.client.request<List>('GET', listPath(id));
  }

  async update(id: string, params: UpdateListParams): Promise<List> {
    return this.client.request<List>('PATCH', listPath(id), { body: params });
  }

  // delete removes the list; its contacts are kept.
  async delete(id: string): Promise<void> {
    await this.client.request<void>('DELETE', listPath(id));
  }

  async listContacts(id: string, params: ListListContactsParams = {}): Promise<ListContactsResponse> {
    const { cursor, limit, status } = params;
    return this.client.request<ListContactsResponse>('GET', `${listPath(id)}/contacts`, {
      query: { cursor, limit, status }
    });
  }

  // addContacts adds existing contacts by address (up to 1000), with one
  // result per address. To create and add in one call, use contacts.create
  // or contacts.bulk with list_ids.
  async addContacts(id: string, emails: string[]): Promise<BatchItemResult[]> {
    const res = await this.client.request<{ data: BatchItemResult[] }>('POST', `${listPath(id)}/contacts`, {
      body: { emails }
    });
    return res.data;
  }

  // removeContact takes one contact out of the list; the contact is kept.
  async removeContact(id: string, email: string): Promise<void> {
    await this.client.request<void>('DELETE', `${listPath(id)}/contacts/${encodeURIComponent(email)}`);
  }
}
