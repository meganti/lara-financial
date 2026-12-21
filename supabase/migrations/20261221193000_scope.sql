alter table lara.personal_connections add column allowed_account text;
alter table lara.personal_rules add column expected_count integer not null default 1 check(expected_count between 1 and 500);
create table lara.verified_positions (
 bank text references lara.personal_connections(bank), asset_id text not null, account text not null,
 primary key(bank,asset_id)
);
alter table lara.verified_positions enable row level security;
revoke all on lara.verified_positions from public,anon,authenticated,lara_runtime;
