create table if not exists accounts (
 owner_id text not null, id text not null, currency char(3) not null,
 opening_cents bigint not null, opening_date date not null,
 is_primary boolean not null default false,
 primary key(owner_id,id)
);
create unique index if not exists single_primary on accounts(owner_id) where is_primary;
create table if not exists movements (
 owner_id text not null,account_id text not null,source text not null,external_id text not null,
 posted_on date not null,amount bigint not null,description text not null,
 status text not null check(status in ('pending','posted','reversed')),
 primary key(owner_id,account_id,source,external_id),
 foreign key(owner_id,account_id) references accounts(owner_id,id)
);
create table if not exists occurrences (
 owner_id text not null,account_id text not null,rule_id text not null,cycle text not null,
 due_on date not null, original_amount bigint not null,remaining bigint not null,
 version integer not null default 1,
 primary key(owner_id,account_id,rule_id,cycle),
 foreign key(owner_id,account_id) references accounts(owner_id,id)
);
create table if not exists jobs (
 id bigint generated always as identity primary key,owner_id text not null,
 routine text not null, local_day date not null, slot integer not null,
 created_at timestamptz not null default now(), completed_at timestamptz,
 result jsonb, unique(owner_id,routine,local_day,slot)
);
create table if not exists audit_log (
 id bigint generated always as identity primary key,owner_id text not null,
 actor text not null,created_at timestamptz not null default now(),event text not null,
 before_value jsonb,after_value jsonb
);
