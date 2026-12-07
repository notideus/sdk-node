import type { ContactStatus } from './contact.js';

export interface List {
  id: string;
  name: string;
  /** Members, in any status. */
  contact_count: number;
  created_at: string;
}

export interface CreateListParams {
  name: string;
}

export interface UpdateListParams {
  name: string;
}

export interface ListListContactsParams {
  cursor?: string;
  limit?: number;
  status?: ContactStatus;
}
