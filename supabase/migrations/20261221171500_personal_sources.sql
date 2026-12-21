create table lara.personal_connections(bank text primary key, item uuid unique not null);
create table lara.bank_stage(
 bank text not null references lara.personal_connections(bank), account text not null,
 checked_at timestamptz not null default now(), snapshot jsonb not null,
 primary key(bank,account)
);
alter table lara.personal_connections enable row level security;
alter table lara.bank_stage enable row level security;
revoke all on lara.personal_connections,lara.bank_stage from public,anon,authenticated,lara_runtime;
