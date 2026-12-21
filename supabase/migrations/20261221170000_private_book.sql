create table lara.book (
 owner_id text not null, revision integer not null check(revision>0),
 created_at timestamptz not null default now(),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=4000000),
 primary key(owner_id, revision)
);
create table lara.evidence (
 owner_id text not null, source text not null, reference text not null, digest text not null,
 received_at timestamptz not null default now(), body bytea not null,
 primary key(owner_id,source,reference,digest)
);
create table lara.outbox (
 owner_id text not null, event_id text not null, kind text not null,
 state text not null default 'held' check(state in ('held','sending','unknown','received','failed')),
 receipt text, created_at timestamptz not null default now(),primary key(owner_id,event_id)
);
create table lara.ai_reservations (
 id uuid primary key, period date not null, reserved integer not null check(reserved>0),
 spent integer check(spent between 0 and reserved), created_at timestamptz not null default now()
);
create index ai_period on lara.ai_reservations(period);
alter table lara.book enable row level security;
alter table lara.evidence enable row level security;
alter table lara.outbox enable row level security;
alter table lara.ai_reservations enable row level security;
revoke all on lara.book,lara.evidence,lara.outbox,lara.ai_reservations from public,anon,authenticated,lara_runtime;
