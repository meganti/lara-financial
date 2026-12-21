-- Short-lived one-use requests only. Workers never read credentials.
revoke select on lara.web_login from lara_web_auth;
revoke select on lara.ai_access from lara_ai;
revoke select on lara.bank_access from lara_finance;
grant usage on schema lara to lara_login;
create table lara.access_checks(
  ticket_hash text primary key check(ticket_hash ~ '^[0-9a-f]{64}$'),
  service text not null default current_user,
  issued_at timestamptz not null default clock_timestamp()
);
alter table lara.access_checks enable row level security;
revoke all on lara.access_checks from public,anon,authenticated;
grant insert(ticket_hash) on lara.access_checks to lara_login,lara_ai,lara_finance;
create policy self_check on lara.access_checks for insert
 to lara_login,lara_ai,lara_finance with check(service=current_user);
