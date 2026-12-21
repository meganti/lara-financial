create table lara.personal_rules (
 code text primary key,
 pattern text not null check(length(pattern) between 1 and 180),
 direction smallint not null check(direction in (-1,1)),
 category text not null,
 amount bigint,
 on_day date,
 bank text,
 evidence text,
 review boolean not null default false,
 priority smallint not null default 10
);
create table lara.currency_evidence(
 account text not null, reference text not null, day date not null, original_amount bigint not null, original_currency text not null, settled_amount bigint not null, settled_currency text not null,
 primary key(account,reference)
);
create table lara.excluded_accounts(
 bank text not null, number_digits text not null, primary key(bank,number_digits)
);
alter table lara.personal_rules enable row level security;
alter table lara.currency_evidence enable row level security;
alter table lara.excluded_accounts enable row level security;
revoke all on lara.personal_rules,lara.currency_evidence,lara.excluded_accounts from public,anon,authenticated,lara_runtime;
