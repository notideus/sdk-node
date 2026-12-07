import type { ApiClient } from '../client.js';
import type { ListContactsResponse } from '../types/contact.js';
import type {
  CreateSegmentParams,
  ListSegmentContactsParams,
  Segment,
  UpdateSegmentParams
} from '../types/segment.js';

function segmentPath(id: string): string {
  return `/v1/segments/${encodeURIComponent(id)}`;
}

export class SegmentsResource {
  constructor(private readonly client: ApiClient) {}

  // list returns every segment of the team, without counts.
  async list(): Promise<Segment[]> {
    const res = await this.client.request<{ data: Segment[] }>('GET', '/v1/segments');
    return res.data;
  }

  async create(params: CreateSegmentParams): Promise<Segment> {
    return this.client.request<Segment>('POST', '/v1/segments', { body: params });
  }

  // get includes contact_count and subscribed_count, counted now.
  async get(id: string): Promise<Segment> {
    return this.client.request<Segment>('GET', segmentPath(id));
  }

  // update replaces the whole definition: name, match and conditions.
  async update(id: string, params: UpdateSegmentParams): Promise<Segment> {
    return this.client.request<Segment>('PATCH', segmentPath(id), { body: params });
  }

  async delete(id: string): Promise<void> {
    await this.client.request<void>('DELETE', segmentPath(id));
  }

  // listContacts pages through the contacts matching now, in any status.
  async listContacts(id: string, params: ListSegmentContactsParams = {}): Promise<ListContactsResponse> {
    const { cursor, limit } = params;
    return this.client.request<ListContactsResponse>('GET', `${segmentPath(id)}/contacts`, {
      query: { cursor, limit }
    });
  }
}
