import type { ApiClient } from '../client.js';
import type {
  Broadcast,
  BroadcastStats,
  CreateBroadcastParams,
  ListBroadcastsParams,
  ListBroadcastsResponse,
  UpdateBroadcastParams
} from '../types/broadcast.js';

function broadcastPath(id: string): string {
  return `/v1/broadcasts/${encodeURIComponent(id)}`;
}

// toRfc3339 sends a Date as a UTC RFC 3339 timestamp; strings pass through.
function toRfc3339(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : value;
}

export class BroadcastsResource {
  constructor(private readonly client: ApiClient) {}

  async list(params: ListBroadcastsParams = {}): Promise<ListBroadcastsResponse> {
    const { cursor, limit, status } = params;
    return this.client.request<ListBroadcastsResponse>('GET', '/v1/broadcasts', {
      query: { cursor, limit, status }
    });
  }

  // create makes a draft, or a scheduled broadcast when scheduled_at is set
  // (which needs broadcasts:send and passes the launch check).
  async create(params: CreateBroadcastParams): Promise<Broadcast> {
    const { scheduled_at, ...rest } = params;
    const body = scheduled_at === undefined ? rest : { ...rest, scheduled_at: toRfc3339(scheduled_at) };
    return this.client.request<Broadcast>('POST', '/v1/broadcasts', { body });
  }

  async get(id: string): Promise<Broadcast> {
    return this.client.request<Broadcast>('GET', broadcastPath(id));
  }

  // update changes only the fields present; null clears reply_to, html or
  // template_id.
  async update(id: string, params: UpdateBroadcastParams): Promise<Broadcast> {
    return this.client.request<Broadcast>('PATCH', broadcastPath(id), { body: params });
  }

  async delete(id: string): Promise<void> {
    await this.client.request<void>('DELETE', broadcastPath(id));
  }

  // send starts sending now (202); the broadcast comes back `sending`.
  async send(id: string): Promise<Broadcast> {
    return this.client.request<Broadcast>('POST', `${broadcastPath(id)}/send`);
  }

  // schedule schedules a draft, or moves a scheduled broadcast to a new time.
  async schedule(id: string, scheduledAt: string | Date): Promise<Broadcast> {
    return this.client.request<Broadcast>('POST', `${broadcastPath(id)}/schedule`, {
      body: { scheduled_at: toRfc3339(scheduledAt) }
    });
  }

  // unschedule puts a scheduled broadcast back to draft.
  async unschedule(id: string): Promise<Broadcast> {
    return this.client.request<Broadcast>('POST', `${broadcastPath(id)}/unschedule`);
  }

  // cancel cancels a draft or scheduled broadcast for good.
  async cancel(id: string): Promise<Broadcast> {
    return this.client.request<Broadcast>('POST', `${broadcastPath(id)}/cancel`);
  }

  // test sends the broadcast to up to 5 addresses with a [Test] subject.
  async test(id: string, to: string | string[]): Promise<void> {
    await this.client.request<void>('POST', `${broadcastPath(id)}/test`, { body: { to } });
  }

  async stats(id: string): Promise<BroadcastStats> {
    return this.client.request<BroadcastStats>('GET', `${broadcastPath(id)}/stats`);
  }
}
