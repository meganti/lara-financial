create view lara.visible_accounts with (security_invoker=true) as
 select s.* from lara.bank_stage s join lara.personal_connections p on p.bank=s.bank
 where (p.allowed_account is null and p.bank<>'XP Banking') or p.allowed_account=s.account;
revoke all on lara.visible_accounts from public, anon, authenticated,lara_runtime;
create or replace function lara.monitor() returns void language plpgsql security invoker set search_path='' as $$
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
 where not exists(select 1 from lara.visible_accounts b where b.bank=c.bank and b.checked_at>=boundary)
 on conflict do nothing returning id
 )
 insert into lara.outbox(owner_id,event_id,kind) select client,'failure-'||id,'bank_delayed' from opened on conflict do nothing;
 with closed as (
 update lara.incidents i set resolved_at=now() where owner_id=client and resolved_at is null and exists
 (select 1 from lara.visible_accounts b where b.bank=i.bank and b.checked_at>=boundary)
 returning id
 )
 insert into lara.outbox(owner_id,event_id,kind) select client,'recovery-'||id,'bank_recovered' from closed on conflict do nothing;
 delete from lara.access_checks where issued_at<now()-interval '5 minutes';
end $$;
