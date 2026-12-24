import { ApiClient, type ClientOptions } from './client.js';
import { BroadcastsResource } from './resources/broadcasts.js';
import { ContactsResource } from './resources/contacts.js';
import { EmailsResource } from './resources/emails.js';
import { EventsResource } from './resources/events.js';
import { InboundResource } from './resources/inbound.js';
import { ListsResource } from './resources/lists.js';
import { PlansResource } from './resources/plans.js';
import { SegmentsResource } from './resources/segments.js';
import { UnsubscribeResource } from './resources/unsubscribe.js';
import { WebhooksResource } from './resources/webhooks.js';
import { WhatsAppResource } from './resources/whatsapp.js';

export { NotideusError } from './errors.js';
export type { BinaryResult, ClientOptions } from './client.js';
export type {
  Broadcast,
  BroadcastDailyStat,
  BroadcastLinkStat,
  BroadcastStats,
  BroadcastStatus,
  CreateBroadcastParams,
  ListBroadcastsParams,
  ListBroadcastsResponse,
  UpdateBroadcastParams
} from './types/broadcast.js';
export type { BatchItemError, BatchItemResult } from './types/common.js';
export type {
  BulkContactInput,
  Contact,
  ContactStatus,
  CreateContactParams,
  ListContactsParams,
  ListContactsResponse,
  UpdateContactParams
} from './types/contact.js';
export type { Email, EmailAttachment, SendEmailParams } from './types/email.js';
export type { AutomationEvent, SendEventParams, SendEventResult } from './types/event.js';
export type {
  CreateInboundRouteParams,
  InboundAttachment,
  InboundMessage,
  InboundMessageStatus,
  InboundRoute,
  InboundRouteStatus,
  InboxFolder,
  InboxFolderName,
  InboxFolderFilter,
  InboxCounts,
  InboxFolderOverview,
  UpdateInboundMessageParams,
  ListInboundMessagesParams,
  ListInboundMessagesResponse,
  ListInboundRoutesResponse,
  UpdateInboundRouteParams
} from './types/inbound.js';
export type { CreateListParams, List, ListListContactsParams, UpdateListParams } from './types/list.js';
export type {
  ContactsTier,
  FreeAllowances,
  Plan,
  PlanCatalog,
  PlanLocale,
  PlanTier
} from './types/plans.js';
export type {
  CreateSegmentParams,
  ListSegmentContactsParams,
  Segment,
  SegmentCondition,
  SegmentMatch,
  SegmentOperator,
  UpdateSegmentParams
} from './types/segment.js';
export type { UnsubscribeInfo, UnsubscribeTopic } from './types/unsubscribe.js';
export type {
  CreateWebhookParams,
  ListWebhookDeliveriesParams,
  ListWebhookDeliveriesResponse,
  ListWebhooksParams,
  ListWebhooksResponse,
  UpdateWebhookParams,
  WebhookAttempt,
  WebhookCreated,
  WebhookDelivery,
  WebhookDeliveryResult,
  WebhookDeliveryStatus,
  WebhookEndpoint,
  WebhookEndpointStatus,
  WebhookEventDescriptor
} from './types/webhook.js';
export type {
  RecordWhatsAppSaleParams,
  RecordWhatsAppSaleResult,
  SendWhatsAppMessageParams,
  WhatsAppAudioFile,
  WhatsAppContactCard,
  WhatsAppFile,
  WhatsAppLocation,
  WhatsAppMediaFile,
  WhatsAppMessage,
  WhatsAppMessageStatus,
  WhatsAppReaction,
  WhatsAppSale,
  WhatsAppTemplate
} from './types/whatsapp.js';

export class Notideus {
  private readonly client: ApiClient;
  readonly emails: EmailsResource;
  readonly events: EventsResource;
  readonly contacts: ContactsResource;
  readonly lists: ListsResource;
  readonly segments: SegmentsResource;
  readonly broadcasts: BroadcastsResource;
  readonly unsubscribe: UnsubscribeResource;
  readonly plans: PlansResource;
  readonly webhooks: WebhooksResource;
  readonly inbound: InboundResource;
  readonly whatsapp: WhatsAppResource;

  constructor(apiKey?: string, options: Omit<ClientOptions, 'apiKey'> = {}) {
    this.client = new ApiClient({ ...options, apiKey });
    this.emails = new EmailsResource(this.client);
    this.events = new EventsResource(this.client);
    this.contacts = new ContactsResource(this.client);
    this.lists = new ListsResource(this.client);
    this.segments = new SegmentsResource(this.client);
    this.broadcasts = new BroadcastsResource(this.client);
    this.unsubscribe = new UnsubscribeResource(this.client);
    this.plans = new PlansResource(this.client);
    this.webhooks = new WebhooksResource(this.client);
    this.inbound = new InboundResource(this.client);
    this.whatsapp = new WhatsAppResource(this.client);
  }
}
