/**
 * A file, given by its address or inside the request: set `url` or `content`,
 * not both.
 */
export interface WhatsAppFile {
  /** An `https://` address that opens without signing in and answers within 15 seconds. */
  url?: string;
  /**
   * Standard base64 of the file's bytes, e.g. `readFileSync(path).toString('base64')`.
   * A request weighs 8 MB at most: give a `url` for a file over 5 MB.
   */
  content?: string;
  /** MIME type; worked out from the address, the name or the file when omitted. */
  content_type?: string;
  /** The name shown on a document. */
  filename?: string;
}

/** An image, a video or a document. */
export interface WhatsAppMediaFile extends WhatsAppFile {
  /** 1,024 characters at most. Above `buttons` or a `link`, write `text` instead. */
  caption?: string;
}

export interface WhatsAppAudioFile extends WhatsAppFile {
  /** Plays like a voice message; the file must be an OGG recorded with Opus. */
  voice?: boolean;
}

export interface WhatsAppTemplate {
  /** The technical name of the approved template, e.g. `order_shipped`. */
  name: string;
  /** e.g. `en`; when omitted, an approved version of the template is picked. */
  language?: string;
  /** A value for each blank, by name. */
  variables?: Record<string, string>;
  /** For this message only, replaces the photo, video or document of the template. */
  media?: WhatsAppFile;
}

export interface WhatsAppLocation {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

export interface WhatsAppContactCard {
  name: string;
  /** One to five phone numbers. */
  phones: string[];
  email?: string;
  company?: string;
  url?: string;
}

/**
 * One message, holding one thing to send: a `template`, a `text`, a file, a
 * `location` or `contacts`. Only a template can leave more than 24 hours
 * after the person's last message.
 */
export interface SendWhatsAppMessageParams {
  /** The person's phone number with its country code, e.g. `+33612345678`. */
  to: string;
  /** One of your connected numbers, or its id; your default number when omitted. */
  from?: string;
  /** Kept only when the person is not in your WhatsApp audience yet. */
  name?: string;
  /** The id of a message of the same conversation, which yours will quote. */
  reply_to?: string;
  template?: WhatsAppTemplate;
  /** 4,096 characters at most, or 1,024 with something under it. */
  text?: string;
  /** Under `text`: one to three make buttons, four to ten make a list. */
  buttons?: string[];
  /** Under `text`: one button that opens a page. */
  link?: { text: string; url: string };
  /** Under `text`: one button that opens a form published in the console. */
  form_id?: string;
  /** Under `text`: one button that sends you where the person is. */
  request_location?: boolean;
  /** Alone, or above `buttons` (three at most) or a `link`. */
  image?: WhatsAppMediaFile;
  /** Alone, or above `buttons` (three at most) or a `link`. */
  video?: WhatsAppMediaFile;
  /** Alone, or above `buttons` (three at most) or a `link`. */
  document?: WhatsAppMediaFile;
  audio?: WhatsAppAudioFile;
  sticker?: WhatsAppFile;
  location?: WhatsAppLocation;
  /** One to 20 contact cards. */
  contacts?: WhatsAppContactCard[];
  /**
   * Sent as the `Idempotency-Key` header, 200 characters at most. The same key
   * returns the first message and sends nothing, even if that message failed.
   */
  idempotency_key?: string;
}

export type WhatsAppMessageStatus = 'queued' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface WhatsAppMessage {
  id: string;
  conversation_id: string;
  status: WhatsAppMessageStatus;
  /** `template`, `text`, `image`, `interactive`, `location`, … */
  type: string;
  created_at: string;
  delivered_at: string | null;
  read_at: string | null;
  /** Present only when `status` is `failed`; `code` is a number, e.g. 131026. */
  error?: { code: number; message: string };
}

export interface WhatsAppReaction {
  id: string;
  emoji: string;
}

export interface RecordWhatsAppSaleParams {
  /** The buyer's phone number, with its country code. */
  to: string;
  amount: number;
  /** Three letters, e.g. `EUR` or `XOF`. */
  currency: string;
  /** Your order number: the same reference is recorded only once. */
  reference?: string;
  note?: string;
  /** Within the last 12 months; now when omitted. A Date is sent as RFC 3339 UTC. */
  sold_at?: string | Date;
  /**
   * The campaign behind the sale. When omitted, the last one the person received
   * in the week before gets the credit; `''` credits none.
   */
  campaign_id?: string;
}

export interface WhatsAppSale {
  id: string;
  amount: number;
  currency: string;
  reference: string;
  note: string;
  person_id: string | null;
  campaign_id: string | null;
  sold_at: string;
}

export interface RecordWhatsAppSaleResult {
  /** Null when the buyer is not in your WhatsApp audience: nothing is kept. */
  sale: WhatsAppSale | null;
  /** False when nothing was added: a known `reference`, or an unknown buyer. */
  created: boolean;
}
