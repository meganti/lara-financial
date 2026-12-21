create table lara.rule_documents (
 code text references lara.personal_rules(code), provider text check(provider in ('gmail','drive')), reference text check(reference ~ '^[a-zA-Z0-9_-]{6,160}$'), label text not null,
 primary key (code,provider,reference)
);
alter table lara.rule_documents enable row level security;
revoke all on lara.rule_documents from public, anon, authenticated,lara_runtime;
