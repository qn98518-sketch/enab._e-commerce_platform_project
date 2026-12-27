create table enab.community_interaction(
  account_id uuid not null references enab.account(id) on delete cascade,
  post_id uuid not null references enab.community_record(id) on delete cascade,
  kind text not null check(kind in ('like','save')),
  created_at timestamptz not null default clock_timestamp(),
  primary key(account_id,post_id,kind)
);
create index community_interaction_post on enab.community_interaction(post_id,kind);
alter table enab.community_interaction enable row level security;
revoke all on enab.community_interaction from public,anon,authenticated;
grant select,insert,delete on enab.community_interaction to enab_app;
create policy community_interaction_read on enab.community_interaction for select to enab_app using (
  account_id=enab.api_actor() or (kind='like' and exists(
    select 1 from enab.community_record p where p.id=post_id and p.kind='post' and p.status='published'
  ))
);
create policy community_interaction_add on enab.community_interaction for insert to enab_app with check (
  account_id=enab.api_actor() and exists(
    select 1 from enab.community_record p where p.id=post_id and p.kind='post' and p.status='published'
    and (p.group_id is null or exists(select 1 from enab.community_record g where g.id=p.group_id and g.kind='group' and g.status='published'))
  )
);
create policy community_interaction_remove on enab.community_interaction for delete to enab_app using(account_id=enab.api_actor());
