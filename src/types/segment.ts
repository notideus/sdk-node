export type SegmentMatch = 'all' | 'any';

export type SegmentOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'exists'
  | 'not_exists'
  | 'greater_than'
  | 'greater_or_equal'
  | 'less_than'
  | 'less_or_equal';

export interface SegmentCondition {
  /** `email`, `properties.<key>`, `status`, `created_at`, `lists` or `topics`. */
  field: string;
  operator: SegmentOperator;
  /** Always a string; omitted for `exists` / `not_exists`. */
  value?: string;
}

export interface Segment {
  id: string;
  name: string;
  match: SegmentMatch;
  conditions: SegmentCondition[];
  /** Every matching contact, counted now. Only returned by `segments.get()`. */
  contact_count?: number;
  /** Matching contacts a broadcast would reach, counted now. Only returned by `segments.get()`. */
  subscribed_count?: number;
  created_at: string;
  updated_at: string;
}

export interface CreateSegmentParams {
  name: string;
  /** Defaults to `all`. */
  match?: SegmentMatch;
  /** 1 to 20 conditions. */
  conditions: SegmentCondition[];
}

/** A segment update replaces the whole definition, so it takes the same fields as a create. */
export type UpdateSegmentParams = CreateSegmentParams;

export interface ListSegmentContactsParams {
  cursor?: string;
  limit?: number;
}
