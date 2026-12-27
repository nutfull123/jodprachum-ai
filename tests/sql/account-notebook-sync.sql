begin;

set local role anon;
do $$
begin
  begin
    perform 1 from public.shootnote_account_notebooks;
    raise exception 'anonymous read was unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into public.shootnote_account_notebooks (notebook_id, payload)
values ('n1', '{"id":"n1","title":"สมุดของฉัน","pages":[],"items":[],"strokes":[]}');

do $$
declare affected integer;
begin
  if (select count(*) from public.shootnote_account_notebooks where revision = 1) <> 1 then
    raise exception 'first account could not read its notebook';
  end if;
  begin
    insert into public.shootnote_account_notebooks (notebook_id, payload)
      values ('invalid', '{"id":"wrong","items":[],"strokes":[]}');
    raise exception 'invalid notebook was unexpectedly allowed';
  exception when check_violation then null;
  end;
  begin
    insert into public.shootnote_account_notebooks (user_id, notebook_id, payload)
      values ('00000000-0000-0000-0000-000000000002', 'impersonated', null);
    raise exception 'spoofed owner was unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;

  update public.shootnote_account_notebooks
    set payload = '{"id":"n1","title":"เครื่องที่สอง","items":[],"strokes":[]}'
    where notebook_id = 'n1' and revision = 1;
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'second device write failed'; end if;

  update public.shootnote_account_notebooks
    set payload = null where notebook_id = 'n1' and revision = 1;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'stale revision overwrote newer notebook'; end if;
end;
$$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
declare affected integer;
begin
  if (select count(*) from public.shootnote_account_notebooks) <> 0 then
    raise exception 'second account can read first account';
  end if;
  update public.shootnote_account_notebooks set payload = null where notebook_id = 'n1' and revision = 2;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'second account changed first account'; end if;
end;
$$;
insert into public.shootnote_account_notebooks (notebook_id, payload)
values ('n1', '{"id":"n1","title":"บัญชีอื่น","items":[],"strokes":[]}');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
update public.shootnote_account_notebooks set payload = null where notebook_id = 'n1' and revision = 2;
do $$
begin
  if (select count(*) from public.shootnote_account_notebooks where payload is null and revision = 3) <> 1 then
    raise exception 'deletion tombstone was lost or other account became visible';
  end if;
end;
$$;
rollback;
