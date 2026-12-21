create table lara.mcp_grants (
 code_hash text primary key, owner_id text not null, challenge text not null,
 client_id text not null, redirect_uri text not null, scope text not null,
 code_until timestamptz not null default now()+interval '1 minute',
 token_hash text unique, token_until timestamptz, revoked_at timestamptz
);
alter table lara.mcp_grants enable row level security;
revoke all on lara.mcp_grants from public,anon,authenticated,lara_runtime;
