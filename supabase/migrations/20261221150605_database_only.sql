delete from lara.integrations where provider='sheets';
update lara.integrations set status='client_created' where provider='google_login';
create or replace view lara.runtime_secrets with (security_barrier=true) as
select name, decrypted_secret as value from vault.decrypted_secrets
where name in ('LARA_SESSION_SECRET','LARA_GOOGLE_CLIENT_ID','LARA_GOOGLE_CLIENT_SECRET','LARA_GOOGLE_REFRESH_TOKEN','LARA_MCP_AI_ITAU','LARA_MCP_AI_NUBANK','LARA_MCP_AI_WISE','LARA_MCP_AI_XP','LARA_MCP_AI_MERCADOPAGO','LARA_OPENAI_API_KEY','LARA_WHATSAPP_TOKEN');
create table if not exists lara.accounts (
 owner_id text not null, id text not null, currency char(3) not null,
 opening_cents bigint not null, opening_date date not null,
 is_primary boolean not null default false,
 primary key(owner_id,id)
);
create unique index if not exists single_primary on lara.accounts(owner_id) where is_primary;
create table if not exists lara.movements (
 owner_id text not null,account_id text not null,source text not null,external_id text not null,
 posted_on date not null,amount bigint not null,description text not null,
 status text not null check(status in ('pending','posted','reversed')),
 primary key(owner_id,account_id,source,external_id),
 foreign key(owner_id,account_id) references lara.accounts(owner_id,id)
);
create table if not exists lara.occurrences (
 owner_id text not null,account_id text not null,rule_id text not null,cycle text not null,
 due_on date not null, original_amount bigint not null,remaining bigint not null,
 version integer not null default 1,
 primary key(owner_id,account_id,rule_id,cycle),
 foreign key(owner_id,account_id) references lara.accounts(owner_id,id)
);
create table if not exists lara.jobs (
 id bigint generated always as identity primary key,owner_id text not null,
 routine text not null, local_day date not null, slot integer not null,
 created_at timestamptz not null default now(), completed_at timestamptz,
 result jsonb, unique(owner_id,routine,local_day,slot)
);
create table if not exists lara.audit_log (
 id bigint generated always as identity primary key,owner_id text not null,
 actor text not null,created_at timestamptz not null default now(),event text not null,
 before_value jsonb,after_value jsonb
);
alter table lara.accounts enable row level security;
revoke all on lara.accounts from public,anon,authenticated;
alter table lara.movements enable row level security;
revoke all on lara.movements from public,anon,authenticated;
alter table lara.occurrences enable row level security;
revoke all on lara.occurrences from public,anon,authenticated;
alter table lara.jobs enable row level security;
revoke all on lara.jobs from public,anon,authenticated;
alter table lara.audit_log enable row level security;
revoke all on lara.audit_log from public,anon,authenticated;
