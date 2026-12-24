# notideus

Official Node.js SDK for the [Notideus](https://notideus.io) email and WhatsApp
API.

Zero runtime dependencies. Requires Node.js 18+ (global `fetch`). Ships ESM
and CommonJS builds with TypeScript declarations.

## Install

```bash
npm install notideus
```

## Quickstart

```ts
import { Notideus } from 'notideus';

const notideus = new Notideus(process.env.NOTIDEUS_API_KEY);

const email = await notideus.emails.send({
  from: 'Acme Inc <noreply@acme.com>',
  to: ['jane@example.com'],
  subject: 'Welcome',
  html: '<p>Hi {{name}}</p>',
  variables: { name: 'Jane' },
  tags: ['welcome'],
  idempotency_key: 'req-123'
});
```

## Configuration

```ts
new Notideus(apiKey?, {
  baseURL?,   // default https://api.notideus.io — override for self-hosting
  timeout?,   // request timeout ms, default 30000
  maxRetries? // default 2 — see Retry below
});
```

The key is optional: `plans` and `unsubscribe` work without one. Calling an
authenticated resource without a key surfaces the API's 401 as a
`NotideusError`.

## Resources

Params and responses use snake_case exactly like the API. Payloads from the
[API reference](https://notideus.io/docs) work verbatim.

### Emails

```ts
await notideus.emails.send({ from, to, subject, html?, text?, template_id?, variables?, tags?, headers?, reply_to?, attachments?, idempotency_key? });
await notideus.emails.sendBatch([{ /* same shape */ }, …]); // up to 100
```

Attach files with `attachments` — at most 10 per email, 10 MiB in total.
`content` is the file's standard base64; omit `content_type` to let the API
derive it from the filename extension:

```ts
import { readFileSync } from 'node:fs';

await notideus.emails.send({
  from: 'Acme Inc <noreply@acme.com>',
  to: ['jane@example.com'],
  subject: 'Your invoice',
  html: '<p>Your invoice is attached.</p>',
  attachments: [
    { filename: 'facture.pdf', content: readFileSync('facture.pdf').toString('base64'), content_type: 'application/pdf' }
  ]
});
```

A rejected attachment throws a 400 `NotideusError` whose `code` (also in
`err.fields.attachments`) is `too_many`, `too_large`, `empty`,
`invalid_filename`, `blocked_type` or `invalid_content`. When the error is about
one file, `err.filename` names it and `err.index` is its position in
`attachments`.

### Automation events

Send a custom event to start every active automation that matches its name. Provide exactly one recipient: an `email` address or an existing `contact_id`. The `202 Accepted` response confirms asynchronous dispatch, not email delivery.

```ts
const result = await notideus.events.send({
  event: 'user.created',
  email: 'ada@example.com', // or: contact_id: 'contact-uuid'
  payload: { first_name: 'Ada', plan: 'Pro' },
  idempotency_key: 'signup-42'
});
console.log(result.created, result.event.id);
```

Top-level payload fields fill matching template variables (for example `{{first_name}}`); `{{email}}` and `{{event_name}}` are built in. Replaying an `idempotency_key` returns the same event with `created: false` and never creates a duplicate run.

### Contacts

```ts
await notideus.contacts.create({ email, properties?, list_ids?, topic_ids? });
await notideus.contacts.get('jane@example.com');
await notideus.contacts.update('jane@example.com', { properties: { plan: 'pro' } });
await notideus.contacts.update('jane@example.com', { list_ids: [listId] }); // replaces memberships
await notideus.contacts.update('jane@example.com', { list_ids: [] });       // removes from every list
await notideus.contacts.delete('jane@example.com');
await notideus.contacts.unsubscribe('jane@example.com');
await notideus.contacts.resubscribe('jane@example.com');
await notideus.contacts.bulk([{ email, properties?, list_ids? }, …]); // up to 1000

const page = await notideus.contacts.list({ limit: 100, status: 'subscribed' });
if (page.next_cursor) {
  const next = await notideus.contacts.list({ cursor: page.next_cursor });
}
```

Every contact carries `list_ids`, the [lists](#lists) it belongs to. On
`create` it adds the new contact to those lists; on `update` it **replaces**
the memberships (`[]` clears them); on `bulk` it only **adds** memberships, so
an upsert never takes a contact out of a list. A `list_ids` entry that is not
one of your lists fails with 400 `list_not_found` (per item on `bulk`).

### Lists

A list is a set of contacts you pick one by one. Reads need `contacts:read`,
changes need `contacts:write`.

```ts
const lists = await notideus.lists.list(); // every list, no pagination
const list = await notideus.lists.create({ name: 'Beta testers' }); // 409 list_exists on a duplicate name
await notideus.lists.get(list.id);         // { id, name, contact_count, created_at }
await notideus.lists.update(list.id, { name: 'Early access' });
await notideus.lists.delete(list.id);      // contacts are kept

const members = await notideus.lists.listContacts(list.id, { limit: 100, status: 'subscribed' }); // { data, next_cursor? }

// Adds existing contacts (up to 1000), one result per address — same shape as contacts.bulk.
const results = await notideus.lists.addContacts(list.id, ['ada@example.com', 'nobody@example.com']);
// [{ index: 0, id: '…' }, { index: 1, error: { code: 'contact_not_found', … } }]

await notideus.lists.removeContact(list.id, 'ada@example.com'); // the contact is kept
```

To create contacts and add them to a list in one call, use
`contacts.create` or `contacts.bulk` with `list_ids`.

### Segments

A segment is an audience defined by rules, evaluated live each time it is
read or a broadcast goes out. Reads need `contacts:read`, changes need
`contacts:write`.

```ts
const segment = await notideus.segments.create({
  name: 'Pro customers in France',
  match: 'all', // or 'any'; default 'all'
  conditions: [
    { field: 'properties.plan', operator: 'equals', value: 'pro' },
    { field: 'properties.country', operator: 'equals', value: 'FR' }
  ]
});

const segments = await notideus.segments.list();      // every segment, without counts
const current = await notideus.segments.get(segment.id);
console.log(current.contact_count, current.subscribed_count); // counted now, only on get()

await notideus.segments.update(segment.id, { name, match?, conditions }); // replaces the whole definition
await notideus.segments.delete(segment.id); // also removed from draft/scheduled broadcasts
const matching = await notideus.segments.listContacts(segment.id, { limit: 100 }); // { data, next_cursor? }
```

A segment has 1 to 20 conditions `{ field, operator, value? }`; `value` is
always a string and is omitted for `exists` / `not_exists`.

| `field` | Operators |
|---|---|
| `email` | `equals`, `not_equals`, `contains`, `not_contains`, `exists`, `not_exists` |
| `properties.<key>` | the six above, plus `greater_than`, `greater_or_equal`, `less_than`, `less_or_equal` (numeric) |
| `status` | `equals`, `not_equals` |
| `created_at` | `greater_than`, `greater_or_equal`, `less_than`, `less_or_equal` (RFC 3339 value) |
| `lists` | `contains`, `not_contains` (a list id) |
| `topics` | `contains`, `not_contains` (a topic id) |

An invalid definition throws 400 `invalid_segment`, with `err.fields` naming
the faulty part (`{ 'conditions[0].operator': 'invalid' }`).

### Broadcasts

A broadcast is a marketing email sent to any mix of lists, segments and
topics. Each contact gets it once, and only while `subscribed`. Three scopes
split the lifecycle:

| Scope | Allows |
|---|---|
| `broadcasts:read` | `list`, `get`, `stats` |
| `broadcasts:write` | `create`, `update` and `delete` drafts |
| `broadcasts:send` | `send`, `schedule` (including `create` with `scheduled_at`), `unschedule`, `cancel`, `test`; `update` or `delete` a scheduled broadcast |

```ts
const broadcast = await notideus.broadcasts.create({
  name?, subject?, from?, reply_to?, html? /* or template_id? */,
  list_ids?, segment_ids?, topic_ids?, track_opens?, track_clicks?,
  scheduled_at? // string or Date: created already scheduled
});
const page = await notideus.broadcasts.list({ status: 'draft', limit: 50 }); // { data, next_cursor? }
await notideus.broadcasts.get(broadcast.id);
await notideus.broadcasts.update(broadcast.id, { subject: 'New subject', segment_ids: [] }); // only the fields given
await notideus.broadcasts.update(broadcast.id, { reply_to: null });  // null clears reply_to, html or template_id
await notideus.broadcasts.delete(broadcast.id);                      // drafts and scheduled broadcasts only

await notideus.broadcasts.test(broadcast.id, ['you@acme.com']);      // up to 5 addresses, [Test] subject
await notideus.broadcasts.send(broadcast.id);                        // 202, status 'sending'
await notideus.broadcasts.schedule(broadcast.id, new Date('2030-01-15T09:00:00Z')); // or an RFC 3339 string
await notideus.broadcasts.unschedule(broadcast.id);                  // back to draft
await notideus.broadcasts.cancel(broadcast.id);

const stats = await notideus.broadcasts.stats(broadcast.id);
console.log(stats.delivered, stats.open_rate, stats.links, stats.daily);
```

`send`, `schedule` and a `create` with `scheduled_at` run a launch check
first. Without a `subject` or `from` they throw 422 `broadcast_incomplete`
(`err.fields` names them); otherwise any failing check throws 422
`broadcast_not_ready` with `err.issues`: `no_audience` (no list, segment or
topic), `sender_domain_unverified` (`from` is not on a verified domain),
`content_empty`, `missing_unsubscribe_link` (the content must contain
`{{unsubscribe_url}}`) or `template_deleted`. Dates are sent as RFC 3339 UTC
timestamps.

#### Example: from contacts to a sent campaign

```ts
import { Notideus, NotideusError } from 'notideus';

const notideus = new Notideus(process.env.NOTIDEUS_API_KEY);

// 1. A list for the people who joined the beta.
const beta = await notideus.lists.create({ name: 'Beta testers' });

// 2. Upsert contacts straight into it (list_ids only adds memberships).
const results = await notideus.contacts.bulk([
  { email: 'ada@example.com', properties: { first_name: 'Ada', plan: 'pro', country: 'FR' }, list_ids: [beta.id] },
  { email: 'grace@example.com', properties: { first_name: 'Grace', plan: 'free', country: 'US' }, list_ids: [beta.id] }
]);
for (const item of results) {
  if ('error' in item) console.error(item.index, item.error.code);
}

// 3. A rule-based audience on top.
const proFrance = await notideus.segments.create({
  name: 'Pro customers in France',
  conditions: [
    { field: 'properties.plan', operator: 'equals', value: 'pro' },
    { field: 'properties.country', operator: 'equals', value: 'FR' }
  ]
});

// 4. A broadcast targeting both — each contact still receives it once.
const broadcast = await notideus.broadcasts.create({
  name: 'December newsletter',
  subject: "What's new in December",
  from: 'Acme <news@acme.com>',
  html: '<p>Hello {{first_name}}</p><p><a href="{{unsubscribe_url}}">Unsubscribe</a></p>',
  list_ids: [beta.id],
  segment_ids: [proFrance.id]
});

// 5. Send it now.
try {
  const sending = await notideus.broadcasts.send(broadcast.id);
  console.log(sending.status); // 'sending'
} catch (err) {
  if (err instanceof NotideusError && err.code === 'broadcast_not_ready') {
    console.error('not ready:', err.issues); // e.g. ['sender_domain_unverified']
  } else {
    throw err;
  }
}
```

This needs a key with `contacts:write`, `broadcasts:write` and
`broadcasts:send` (or `full`).

### Webhooks

```ts
const created = await notideus.webhooks.create({ name: 'Production API', url: 'https://example.com/hook', events: ['email.delivered'] });
console.log(created.secret); // whsec_… — shown once
await notideus.webhooks.update(created.endpoint.id, { name: 'Production API', url: 'https://example.com/hook', events: ['email.delivered'], status: 'disabled' });
const log = await notideus.webhooks.deliveries.list({ endpoint_id: created.endpoint.id });
await notideus.webhooks.deliveries.redeliver(log.data[0].id);
const events = await notideus.webhooks.events();
```

### Inbound email

```ts
const routes = await notideus.inbound.routes.list(); // { data, meta }
await notideus.inbound.routes.create({ domain_id, recipient: 'support', store: true });
const inbox = await notideus.inbound.messages.list({ q: 'billing' });
const raw = await notideus.inbound.messages.raw(inbox.data[0].id); // { data, contentType, filename }
```

### WhatsApp

Messages go one at a time from a WhatsApp number connected to your workspace.
The key needs `whatsapp:send`, and `whatsapp:read` to open files.

```ts
const { messages, sales } = notideus.whatsapp;

const message = await messages.send({
  to: '+33612345678',
  template: { name: 'order_shipped', language: 'en', variables: { order_number: '1042' } },
  idempotency_key: 'order-1042-shipped' // sent as the Idempotency-Key header
});
(await messages.get(message.id)).status; // 'queued', 'sent', 'delivered', 'read', 'failed'…

// Within 24 hours of the person's last message:
await messages.send({ to, text: 'Your parcel arrives tomorrow.' });
await messages.send({ to, document: { url: 'https://acme.com/1042.pdf', filename: 'Invoice 1042.pdf', caption: 'Your invoice' } });
await messages.send({ to, image: { content: readFileSync('shoe.png').toString('base64') } });
await messages.send({ to, audio: { url: 'https://acme.com/hello.ogg', voice: true } });
await messages.send({ to, text: 'When do you want it?', buttons: ['Today', 'Tomorrow'] });
await messages.send({ to, text: 'Follow your parcel', link: { text: 'Open', url: 'https://acme.com/track/1042' } });
await messages.send({ to, location: { latitude: 4.05, longitude: 9.7, name: 'Our shop' } });
await messages.send({ to, contacts: [{ name: 'Ada Lovelace', phones: ['+33611111111'] }] });
```

A message holds one thing to send: a `template`, a `text`, a file, a `location`
or `contacts`. Only a template can leave more than 24 hours after the person's
last message; anything else then fails with 409 `wa_window_closed`. The
[API reference](https://notideus.io/docs/api-reference/whatsapp-messages) lists
the fields, the files WhatsApp accepts and the error codes.

`id` in the `whatsapp.message.received` webhook lets you react to what a
customer sent, or open its file:

```ts
await messages.react(id, '👍'); // '' takes the reaction back

try {
  const { data, contentType, filename } = await messages.file(id);
} catch (err) {
  if (err instanceof NotideusError && err.code === 'wa_media_pending') {
    // still on its way from WhatsApp: try again in err.retryAfter seconds
  }
}
```

Send your orders to see what each campaign brings in. `sale` is null when the
buyer is not in your WhatsApp audience, and a `reference` is recorded only once:

```ts
const { sale, created } = await sales.record({ to: '+33612345678', amount: 89.9, currency: 'EUR', reference: '1042' });
```

### Hosted unsubscribe (token-based, unauthenticated)

```ts
const info = await notideus.unsubscribe.info(token);
await notideus.unsubscribe.unsubscribe(token);            // whole contact
await notideus.unsubscribe.unsubscribe(token, [topicId]); // specific topics
await notideus.unsubscribe.preferences(token, [topicId]); // desired subscribed set
```

### Plans (unauthenticated)

```ts
const catalog = await notideus.plans.list({ locale: 'fr' });
```

## Error handling

Request-level failures throw `NotideusError`:

```ts
import { NotideusError } from 'notideus';

try {
  await notideus.emails.send({…});
} catch (err) {
  if (err instanceof NotideusError && err.code === 'from_domain_not_verified') { … }
  if (err instanceof NotideusError && err.code === 'rate_limited') {
    // err.retryAfter = seconds to wait
  }
  if (err instanceof NotideusError && err.code === 'account_suspended') {
    // err.reason = optional admin note explaining the suspension
  }
}
```

Validation errors may carry `err.fields` (request field → error code, e.g.
`{ 'conditions[0].operator': 'invalid' }` on `invalid_segment`), and
`broadcast_not_ready` carries `err.issues` (the failing launch checks).
`err.details` holds anything else the API says about the error, by name, e.g.
`left`, `included` and `resets_at` on `wa_allowance_reached`. All three are
`undefined` when the API does not send them.

Batch sends never throw per item — inspect the results instead:

```ts
const results = await notideus.emails.sendBatch([…]);
for (const item of results) {
  if ('error' in item) console.error(item.index, item.error.code, item.error.message);
  else console.log(item.index, item.id);
}
```

A whole-batch failure (401, 402 `quota_exceeded`, 400 `batch_too_large`)
still throws.

## Retry behavior

The SDK retries network errors, 5xx and 429 (honoring `Retry-After`) with
exponential backoff — but only idempotent requests: reads/writes other than
POST, sends that include an `idempotency_key` (matching the API's replay
semantics, so a retried send never double-sends), and WhatsApp sales that have a
`reference`. Set `maxRetries: 0` to disable. Downloads are never retried.

## Self-hosting / local development

```ts
const notideus = new Notideus(process.env.NOTIDEUS_API_KEY, {
  baseURL: 'http://localhost:8080'
});
```

## Development

```bash
npm install
npm run build      # dual ESM/CJS + d.ts to dist/
npm test           # vitest, mocked fetch — no infra needed
npm run typecheck
npm run lint
```

## Releasing

1. Update `version` in `package.json` and merge to `main`.
2. Create a GitHub Release with tag `v<version>` — it must match `package.json`, the workflow verifies this and fails otherwise.
3. The `publish` workflow runs the full gate (`npm ci`, typecheck, lint, test, build) and then **publishes directly to npm via OIDC trusted publishing** — no tokens or secrets. npm exchanges a short-lived OIDC token minted by GitHub Actions, bound to this repo's `publish.yml`.
4. Publishes carry `--provenance`, which gives the package npm's **Verified Source** checkmark.

**One-time setup** (after the first manual publish, since the package must
exist on the registry): run locally, logged into npm:

```bash
npm trust github notideus --repo notideus/sdk-node --file publish.yml --allow-publish
```

The very first release (`0.1.0`) is published manually once (`npm publish`,
with your 2FA), then the trust binding is created, then all subsequent
releases are fully automatic.
