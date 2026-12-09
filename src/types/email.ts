/**
 * A file attached to a send. At most 10 per email and 10 MiB of decoded bytes
 * in total; each file must be non-empty.
 */
export interface EmailAttachment {
  /** Base name of the file (1-255 chars, no path separators), e.g. `facture.pdf`. */
  filename: string;
  /** Standard base64 of the file's bytes, e.g. `readFileSync(path).toString('base64')`. */
  content: string;
  /** MIME type; derived from the filename extension when omitted. */
  content_type?: string;
}

export interface SendEmailParams {
  from: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  html?: string;
  text?: string;
  headers?: Record<string, string>;
  reply_to?: string;
  attachments?: EmailAttachment[];
  template_id?: string | null;
  variables?: Record<string, string>;
  tags?: string[];
  idempotency_key?: string;
  /** Opt into open tracking (1px pixel injected at send time). Default false. */
  track_opens?: boolean;
  /** Opt into click tracking (links rewritten through the redirect). Default false. */
  track_clicks?: boolean;
}

export interface Email {
  id: string;
  team_id: string;
  domain_id: string;
  template_id: string | null;
  from_address: string;
  to_emails: string[];
  cc_emails: string[];
  bcc_emails: string[];
  subject: string;
  html: string;
  size_kb: number;
  tags: string[] | null;
  status: string;
  idempotency_key: string | null;
  created_at: string;
  requeued_at: string | null;
  ses_message_id: string | null;
  broadcast_id: string | null;
  contact_id: string | null;
  unsubscribe_token: string | null;
  body_text: string;
  headers: Record<string, string> | null;
  reply_to: string;
}
