-- Tells the other devices of an account that something changed, so that a timer which
-- was started on the laptop appears on the phone within a second.
--
-- The message is empty. The devices only take it as a sign to load the data again.
-- It goes to a private channel that nobody but the owner of the account can join.

create function private.announce_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  for v_user in select distinct c.user_id from changed c loop
    perform realtime.send('{}'::jsonb, 'changed', 'chronicle:' || v_user, true);
  end loop;
  return null;
exception when others then
  -- The message is a comfort. It must never stop a session from being saved.
  raise warning 'The change was not announced: %', sqlerrm;
  return null;
end;
$$;

revoke execute on function private.announce_change() from public, anon, authenticated;

-- Once per statement, and not once per row. Restoring a backup writes hundreds of rows.
create trigger announce_insert after insert on public.sessions
  referencing new table as changed
  for each statement execute function private.announce_change();
create trigger announce_update after update on public.sessions
  referencing new table as changed
  for each statement execute function private.announce_change();

create trigger announce_insert after insert on public.categories
  referencing new table as changed
  for each statement execute function private.announce_change();
create trigger announce_update after update on public.categories
  referencing new table as changed
  for each statement execute function private.announce_change();
create trigger announce_delete after delete on public.categories
  referencing old table as changed
  for each statement execute function private.announce_change();

create trigger announce_update after update on public.user_settings
  referencing new table as changed
  for each statement execute function private.announce_change();

create policy "Own changes can be heard" on realtime.messages
  for select to authenticated
  using (
    extension = 'broadcast'
    and (select realtime.topic()) = 'chronicle:' || (select auth.uid())
  );
