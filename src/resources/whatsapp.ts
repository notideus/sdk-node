import type { ApiClient, BinaryResult } from '../client.js';
import type {
  RecordWhatsAppSaleParams,
  RecordWhatsAppSaleResult,
  SendWhatsAppMessageParams,
  WhatsAppMessage,
  WhatsAppReaction
} from '../types/whatsapp.js';

function messagePath(id: string): string {
  return `/v1/whatsapp/messages/${encodeURIComponent(id)}`;
}

export class WhatsAppMessagesResource {
  constructor(private readonly client: ApiClient) {}

  // send queues one message: 202 means accepted, not delivered. Unlike the
  // other endpoints, this one reads the idempotency key from a header.
  async send(params: SendWhatsAppMessageParams): Promise<WhatsAppMessage> {
    const { idempotency_key, ...body } = params;
    return this.client.request<WhatsAppMessage>('POST', '/v1/whatsapp/messages', {
      body,
      idempotencyKey: idempotency_key
    });
  }

  // get returns a message the workspace sent, with its current status.
  async get(id: string): Promise<WhatsAppMessage> {
    return this.client.request<WhatsAppMessage>('GET', messagePath(id));
  }

  // react puts an emoji on a message a customer sent; '' takes it back.
  async react(id: string, emoji: string): Promise<WhatsAppReaction> {
    return this.client.request<WhatsAppReaction>('POST', `${messagePath(id)}/react`, { body: { emoji } });
  }

  // file downloads the photo, video, sound or document of a message (scope
  // whatsapp:read). A file that just arrived may answer 409 wa_media_pending:
  // call again after `retryAfter` seconds.
  async file(id: string, options: { signal?: AbortSignal } = {}): Promise<BinaryResult> {
    return this.client.requestBinary(`${messagePath(id)}/file`, options);
  }
}

export class WhatsAppSalesResource {
  constructor(private readonly client: ApiClient) {}

  // record tells what someone bought. With a reference, a sale is recorded
  // only once, so the request is safe to repeat.
  async record(params: RecordWhatsAppSaleParams): Promise<RecordWhatsAppSaleResult> {
    const { sold_at } = params;
    return this.client.request<RecordWhatsAppSaleResult>('POST', '/v1/whatsapp/sales', {
      body: { ...params, sold_at: sold_at instanceof Date ? sold_at.toISOString() : sold_at },
      idempotent: Boolean(params.reference?.trim())
    });
  }
}

export class WhatsAppResource {
  readonly messages: WhatsAppMessagesResource;
  readonly sales: WhatsAppSalesResource;

  constructor(client: ApiClient) {
    this.messages = new WhatsAppMessagesResource(client);
    this.sales = new WhatsAppSalesResource(client);
  }
}
