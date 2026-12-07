export type ContactStatus = 'subscribed' | 'unsubscribed' | 'bounced' | 'complained';

export interface Contact {
  id: string;
  email: string;
  status: ContactStatus;
  properties: Record<string, string>;
  list_ids: string[];
  subscribed_topic_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface ListContactsParams {
  cursor?: string;
  limit?: number;
  email?: string;
  status?: ContactStatus;
}

export interface ListContactsResponse {
  data: Contact[];
  next_cursor?: string;
}

export interface CreateContactParams {
  email: string;
  properties?: Record<string, string>;
  /** Lists to add the new contact to. */
  list_ids?: string[];
  topic_ids?: string[];
}

export interface UpdateContactParams {
  properties?: Record<string, string>;
  /** Replaces the contact's list memberships; `[]` removes it from every list. */
  list_ids?: string[];
  topic_ids?: string[];
}

export interface BulkContactInput {
  email: string;
  properties?: Record<string, string>;
  /** Lists to add the contact to; a bulk upsert only adds, never removes. */
  list_ids?: string[];
}
