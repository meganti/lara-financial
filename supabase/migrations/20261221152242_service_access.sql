-- Service users have no administrative privileges and cannot read the full Vault.
create role lara_login login inherit connection limit 4;
grant lara_web_auth to lara_login;
create role lara_finance login noinherit connection limit 3;
create role lara_ai login noinherit connection limit 2;
grant usage on schema lara to lara_ai, lara_finance;
create view lara.bank_access with (security_barrier=true) as
 select name,value from lara.runtime_secrets where name in
 ('LARA_MCP_AI_ITAU','LARA_MCP_AI_NUBANK','LARA_MCP_AI_MERCADOPAGO','LARA_MCP_AI_XP','LARA_MCP_AI_WISE');
create view lara.ai_access with (security_barrier=true) as
 select name,value from lara.runtime_secrets where name='LARA_OPENAI_API_KEY';
revoke all on lara.bank_access, lara.ai_access from public,anon,authenticated;
grant select on lara.bank_access to lara_finance;
grant select on lara.ai_access, lara.ai_budget to lara_ai;
create policy ai_read_limit on lara.ai_budget for select to lara_ai using (scope='lara');
do $$
declare
  principal text;
  credential text;
begin
  foreach principal in array array['lara_login','lara_finance','lara_ai'] loop
    credential := encode(extensions.gen_random_bytes(36),'hex');
    perform vault.create_secret(credential,upper(principal)||'_DB_PASSWORD','Server bootstrap');
    execute format('alter role %I password %L',principal,credential);
  end loop;
end $$;
