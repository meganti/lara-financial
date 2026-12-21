create table lara.portfolio_stage(
 bank text not null references lara.personal_connections(bank),
 source text not null, checked_at timestamptz not null default now(), snapshot jsonb not null,
 primary key(bank,source)
);
alter table lara.portfolio_stage enable row level security;
revoke all on lara.portfolio_stage from public,anon,authenticated,lara_runtime;
