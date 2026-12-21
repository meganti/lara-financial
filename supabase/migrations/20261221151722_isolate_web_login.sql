create role lara_web_auth nologin noinherit;
grant usage on schema lara to lara_web_auth;
create view lara.web_login with (security_barrier=true) as
select name,value from lara.runtime_secrets where name in ('LARA_GOOGLE_CLIENT_ID','LARA_GOOGLE_CLIENT_SECRET','LARA_SESSION_SECRET');
revoke all on lara.web_login from public,anon,authenticated;
grant select on lara.web_login to lara_web_auth;
revoke select on lara.runtime_secrets from lara_runtime;
