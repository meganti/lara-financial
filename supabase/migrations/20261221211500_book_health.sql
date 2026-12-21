alter table lara.book add constraint valid_book_history check (
 jsonb_typeof(payload->'log') is not distinct from 'array' and
 jsonb_typeof(payload->'entries') is not distinct from 'array' and
 jsonb_typeof(payload->'accounts') is not distinct from 'array'
) not valid;
alter table lara.book validate constraint valid_book_history;
create or replace function lara.monitor() returns void language plpgsql security invoker set search_path='' as $$
declare
 boundary timestamptz;
 local_now timestamp := now() at time zone 'America/Sao_Paulo';
 client text;
 accounts jsonb;
 stale text[];
begin
 select owner_id,payload->'accounts' into client,accounts from lara.book order by created_at desc limit 1;
 if client is null then return; end if;
 boundary := (local_now::date + case when local_now::time >= time '20:25' then interval '20 hours'
   when local_now::time >= time '09:25' then interval '9 hours'
   when local_now::time >= time '08:25' then interval '8 hours'
   else interval '-4 hours' end) at time zone 'America/Sao_Paulo';
 select array(select c.bank from lara.personal_connections c
   where not exists(select 1 from lara.visible_accounts v where v.bank=c.bank)
   or exists(select 1 from lara.visible_accounts v where v.bank=c.bank and
    (v.checked_at<boundary or not exists(
     select 1 from jsonb_array_elements(accounts) a where a->>'external'=v.account and (a->>'checked')::timestamptz>=boundary)))
 ) into stale;
 with opened as (
 insert into lara.incidents(owner_id,bank)
 select client,unnest(stale) on conflict do nothing returning id
 )
 insert into lara.outbox(owner_id,event_id,kind) select client,'failure-'||id,'bank_delayed' from opened on conflict do nothing;
 with closed as (
 update lara.incidents i set resolved_at=now() where owner_id=client and resolved_at is null and not (i.bank=any(stale)) returning id
 )
 insert into lara.outbox(owner_id,event_id,kind) select client,'recovery-'||id,'bank_recovered' from closed on conflict do nothing;
 delete from lara.access_checks where issued_at<now()-interval '5 minutes';
end $$;
