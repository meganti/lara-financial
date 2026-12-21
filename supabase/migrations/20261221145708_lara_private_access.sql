create schema lara;
revoke all on schema lara from public, anon, authenticated;
create role lara_runtime nologin noinherit;
grant usage on schema lara to lara_runtime;
create table lara.integrations (
  provider text primary key,
  enabled boolean not null default false,
  last_success timestamptz,
  status text not null default 'pending'
);
alter table lara.integrations enable row level security;
grant select on lara.integrations to lara_runtime;
create policy read_status on lara.integrations for select to lara_runtime using(true);
insert into lara.integrations(provider) values
('google_login'),('sheets'),('gmail'),('drive'),('open_finance'),('openai'),('whatsapp'),('chatgpt_mcp');
create table lara.ai_budget (
  scope text primary key check(scope = 'lara'),
  monthly_limit_usd_cents integer not null check(monthly_limit_usd_cents between 0 and 10000)
);
alter table lara.ai_budget enable row level security;
insert into lara.ai_budget values('lara',10000);
grant select on lara.ai_budget to lara_runtime;
create policy read_limit on lara.ai_budget for select to lara_runtime using(true);
create view lara.runtime_secrets with (security_barrier=true) as
select name, decrypted_secret as value from vault.decrypted_secrets
where name in ('LARA_SESSION_SECRET','LARA_GOOGLE_CLIENT_ID','LARA_GOOGLE_CLIENT_SECRET','LARA_GOOGLE_REFRESH_TOKEN','LARA_MCP_AI_TOKEN','LARA_OPENAI_API_KEY','LARA_WHATSAPP_TOKEN');
revoke all on lara.runtime_secrets from public,anon,authenticated;
grant select on lara.runtime_secrets to lara_runtime;
do $$
begin
 perform vault.create_secret(encode(extensions.gen_random_bytes(48),'hex'),'LARA_SESSION_SECRET','Lara web');
end $$;
