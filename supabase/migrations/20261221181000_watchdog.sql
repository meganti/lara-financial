create extension if not exists pg_cron;
create table lara.incidents(
 id bigint generated always as identity primary key,
 owner_id text not null, bank text not null, started_at timestamptz not null default now(), resolved_at timestamptz
);
create unique index incident_active on lara.incidents(owner_id,bank) where resolved_at is null;
alter table lara.incidents enable row level security;
revoke all on lara.incidents from public,anon,authenticated,lara_runtime;
create function lara.monitor() returns void language plpgsql security invoker set search_path='' as $$
declare
  boundary timestamptz;
  local_now timestamp := now() at time zone 'America/Sao_Paulo';
  client text;
begin
 select owner_id into client from lara.book order by created_at desc limit 1;
 if client is null then return; end if;
 boundary := (local_now::date + case when local_now::time >= time '20:25' then interval '20 hours'
   when local_now::time >= time '09:25' then interval '9 hours'
   when local_now::time >= time '08:25' then interval '8 hours'
   else interval '-4 hours' end) at time zone 'America/Sao_Paulo';
 with opened as (
 insert into lara.incidents(owner_id,bank)
 select client,c.bank from lara.personal_connections c
 where not exists(select 1 from lara.bank_stage b where b.bank=c.bank and b.checked_at>=boundary)
 on conflict do nothing returning id
 )
 insert into lara.outbox(owner_id,event_id,kind) select client,'failure-'||id,'bank_delayed' from opened on conflict do nothing;
 with closed as (
 update lara.incidents i set resolved_at=now() where owner_id=client and resolved_at is null and exists
 (select 1 from lara.bank_stage b where b.bank=i.bank and b.checked_at>=boundary)
 returning id
 )
 insert into lara.outbox(owner_id,event_id,kind) select client,'recovery-'||id,'bank_recovered' from closed on conflict do nothing;
 delete from lara.access_checks where issued_at<now()-interval '5 minutes';
end $$;
revoke all on function lara.monitor() from public,anon,authenticated;
select cron.schedule('lara-watchdog','*/10 * * * *','select lara.monitor()');
