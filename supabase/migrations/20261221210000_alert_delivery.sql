create extension if not exists pg_net with schema extensions;
alter table lara.outbox
 add column dispatch_id uuid default gen_random_uuid() unique,
 add column ticket_hash text unique,
 add column dispatched_at timestamptz,
 add column claimed_at timestamptz,
 add column request_id bigint;
create function lara.dispatch_alerts() returns void language plpgsql security invoker set search_path='' as $$
declare
 row_ lara.outbox%rowtype;
 hook text;
 ticket text;
begin
 if not pg_try_advisory_xact_lock(8246706) then return; end if;
 for row_ in select * from lara.outbox where state='sending' loop
   if row_.kind='probe' and row_.claimed_at is not null then
     update lara.outbox set state='received',receipt='simulation' where dispatch_id=row_.dispatch_id;
   elsif row_.claimed_at is not null then
     begin
       update lara.outbox o set state='received',receipt=(r.content::jsonb->>'receipt')
       from net._http_response r where r.id=row_.request_id and o.dispatch_id=row_.dispatch_id
        and r.status_code=200 and r.content::jsonb->>'pedido'='lara-'||row_.dispatch_id::text
        and (r.content::jsonb->>'receipt') ~ '^[a-zA-Z0-9_.:-]{6,160}$';
     exception when invalid_text_representation then null;
     end;
   end if;
   update lara.outbox set state=case when claimed_at is null then 'failed' else 'unknown' end,ticket_hash=null
    where dispatch_id=row_.dispatch_id and state='sending' and dispatched_at<now()-interval '2 minutes';
 end loop;
 select decrypted_secret into hook from vault.decrypted_secrets where name='LARA_ALERT_HOOK';
 if hook is null or hook !~ '^https://hooks[.]example[.]invalid/webhook/lara-events-[a-f0-9-]{36}$' then return; end if;
 for row_ in select * from lara.outbox o where state='held' and created_at>now()-interval '15 minutes'
 and (kind='probe' or (kind in ('bank_delayed','bank_recovered','negative','difference','manual','tributos','seguros','assinaturas')
 and exists(select 1 from lara.integrations where provider='whatsapp' and enabled)))
 order by created_at limit 5 for update skip locked loop
    ticket:=encode(extensions.gen_random_bytes(32),'hex');
    update lara.outbox set state='sending',dispatched_at=now(),
     ticket_hash=encode(extensions.digest(ticket,'sha256'),'hex'),
     request_id=net.http_post(url:=hook,body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=30000)
     where dispatch_id=row_.dispatch_id;
 end loop;
end $$;
revoke all on function lara.dispatch_alerts() from public,anon,authenticated,lara_runtime;
select cron.schedule('lara-alerts','* * * * *','select lara.dispatch_alerts()');
