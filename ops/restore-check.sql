-- Exercise a logical export/restore inside a single database session.
-- No raw rows leave PostgreSQL and no production row is modified.
create temporary table restore_counts (relation text, rows bigint, exact boolean) on commit drop;
do $$
declare tab text; n bigint; ok boolean;
begin
  foreach tab in array array['book','personal_connections','verified_positions','personal_rules','excluded_accounts','rule_documents','currency_evidence','evidence','incoming_proofs','jobs','outbox','ai_budget','ai_reservations','audit_log'] loop
    execute format('create temporary table backup_%I on commit drop as select to_jsonb(t) as data from lara.%I t',tab,tab);
    execute format('create temporary table copy_%I (like lara.%I including constraints including indexes) on commit drop',tab,tab);
    execute format('insert into copy_%I select (jsonb_populate_record(null::lara.%I,data)).* from backup_%I',tab,tab,tab);
    get diagnostics n = row_count;
    execute format('select not exists ((select to_jsonb(r) from copy_%I r except all select data from backup_%I) union all (select data from backup_%I except all select to_jsonb(r) from copy_%I r))',tab,tab,tab,tab) into ok;
    if not ok then raise exception 'restore mismatch %',tab; end if;
    insert into restore_counts values(tab,n,ok);
  end loop;
end $$;
select count(*) as tables_checked, sum(rows) as rows_checked,bool_and(exact) as identical from restore_counts;
