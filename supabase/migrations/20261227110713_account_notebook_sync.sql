-- Private notebook rows are keyed by the Supabase Auth subject, not the email text.
create table public.shootnote_account_notebooks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  notebook_id text not null check (char_length(notebook_id) between 1 and 128),
  payload jsonb,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, notebook_id),
  constraint shootnote_valid_notebook check (
    payload is null or (
      jsonb_typeof(payload) = 'object'
      and coalesce(payload->>'id', '') = notebook_id
      and coalesce(jsonb_typeof(payload->'pages'), 'array') = 'array'
      and coalesce(jsonb_typeof(payload->'items'), '') = 'array'
      and coalesce(jsonb_typeof(payload->'strokes'), '') = 'array'
      and octet_length(payload::text) <= 2097152
    )
  )
);

alter table public.shootnote_account_notebooks enable row level security;
revoke all on public.shootnote_account_notebooks from public, anon, authenticated;
grant select on public.shootnote_account_notebooks to authenticated;
grant insert (notebook_id, payload) on public.shootnote_account_notebooks to authenticated;
grant update (payload) on public.shootnote_account_notebooks to authenticated;

create policy "Read own ShootNote notebooks" on public.shootnote_account_notebooks
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Add own ShootNote notebooks" on public.shootnote_account_notebooks
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Update own ShootNote notebooks" on public.shootnote_account_notebooks
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.shootnote_increment_notebook_revision()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

revoke all on function public.shootnote_increment_notebook_revision() from public, anon, authenticated;

create trigger shootnote_notebook_revision
  before update on public.shootnote_account_notebooks
  for each row execute function public.shootnote_increment_notebook_revision();

comment on column public.shootnote_account_notebooks.payload is
  'SQL NULL is a deletion tombstone. Include the previous revision in the update filter; a zero-row update is a conflict.';
