export type BroadcastStatus = 'draft' | 'scheduled' | 'sending' | 'sent' | 'cancelled' | 'failed';

export interface Broadcast {
  id: string;
  name: string;
  subject: string;
  /** `news@acme.com` or `Acme <news@acme.com>`; null until set. */
  from: string | null;
  reply_to: string | null;
  html: string | null;
  template_id: string | null;
  list_ids: string[];
  segment_ids: string[];
  topic_ids: string[];
  status: BroadcastStatus;
  /** When a scheduled broadcast leaves; null for a draft. */
  scheduled_at: string | null;
  track_opens: boolean;
  track_clicks: boolean;
  recipient_count: number;
  sent_count: number;
  failed_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreateBroadcastParams {
  /** Defaults to the subject. */
  name?: string;
  subject?: string;
  /** `news@acme.com` or `Acme <news@acme.com>`. */
  from?: string;
  reply_to?: string;
  /** The content, or use `template_id` (never both). */
  html?: string;
  template_id?: string;
  list_ids?: string[];
  segment_ids?: string[];
  topic_ids?: string[];
  /** Defaults to true. */
  track_opens?: boolean;
  /** Defaults to true. */
  track_clicks?: boolean;
  /**
   * A future time: the broadcast is created already scheduled (needs
   * `broadcasts:send`). A Date is sent as an RFC 3339 UTC timestamp.
   */
  scheduled_at?: string | Date;
}

/**
 * Only the fields present change. `null` clears `reply_to`, `html` or
 * `template_id`; `list_ids` / `segment_ids` / `topic_ids` replace the current
 * targets. The send time changes through `broadcasts.schedule()`.
 */
export interface UpdateBroadcastParams {
  name?: string;
  subject?: string;
  from?: string;
  reply_to?: string | null;
  html?: string | null;
  template_id?: string | null;
  list_ids?: string[];
  segment_ids?: string[];
  topic_ids?: string[];
  track_opens?: boolean;
  track_clicks?: boolean;
}

export interface ListBroadcastsParams {
  cursor?: string;
  limit?: number;
  status?: BroadcastStatus;
}

export interface ListBroadcastsResponse {
  data: Broadcast[];
  next_cursor?: string;
}

export interface BroadcastLinkStat {
  url: string;
  clicks: number;
}

export interface BroadcastDailyStat {
  /** The UTC day, as an RFC 3339 timestamp at midnight. */
  day: string;
  opens: number;
  clicks: number;
}

export interface BroadcastStats {
  recipient_count: number;
  sent_count: number;
  failed_count: number;
  total: number;
  sent: number;
  delivered: number;
  bounced: number;
  complained: number;
  /** Distinct recipients who opened. */
  opens: number;
  /** Distinct recipients who clicked. */
  clicks: number;
  unsubscribes: number;
  /** opens / delivered, 4 decimals. */
  open_rate: number;
  /** clicks / delivered, 4 decimals. */
  click_rate: number;
  links: BroadcastLinkStat[];
  daily: BroadcastDailyStat[];
}
