create table lara.incoming_proofs (
 owner_id text not null, reference text not null, kind text not null check(kind in ('refund','condo')),
 day date, amount bigint check(amount>0), received_at timestamptz not null default now(),
 primary key(owner_id,reference),check ((day is null)=(amount is null))
);
alter table lara.incoming_proofs enable row level security;
revoke all on lara.incoming_proofs from public,anon,authenticated,lara_runtime;
