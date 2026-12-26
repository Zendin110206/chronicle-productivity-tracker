-- Accounts. The first person who signs up owns this copy of Chronicle, and sign-ups
-- close right after that. The owner can open them again in the settings.

create table private.instance (
  only_row boolean primary key default true check (only_row),
  owner_id uuid references auth.users (id) on delete set null,
  signups_open boolean not null default false
);

alter table private.instance enable row level security;

insert into private.instance default values;

-- Runs before every new account, no matter how the request was made. Hiding the
-- form in the app would not stop anybody who talks to the API directly.
create function private.guard_signups() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select from private.instance i where i.owner_id is not null and not i.signups_open
  ) then
    raise exception 'Sign-ups are closed.' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

create trigger guard_signups before insert on auth.users
  for each row execute function private.guard_signups();

-- Gives a new account its settings and a first set of categories.
create function private.prepare_account() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_zone text := new.raw_user_meta_data ->> 'time_zone';
begin
  if not exists (select from pg_catalog.pg_timezone_names z where z.name = v_zone) then
    v_zone := 'Asia/Jakarta';
  end if;

  insert into public.user_settings (user_id, display_name, time_zone)
  values (new.id, left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60), v_zone);

  insert into public.categories (user_id, name, color, position)
  values
    (new.id, 'General Productivity', 'green', 1),
    (new.id, 'Japanese Language', 'red', 2),
    (new.id, 'University & Academic', 'blue', 3),
    (new.id, 'Capstone & Projects', 'amber', 4),
    (new.id, 'Career Development', 'violet', 5),
    (new.id, 'Personal Learning', 'teal', 6);

  update private.instance set owner_id = new.id where owner_id is null;
  return new;
end;
$$;

create trigger prepare_account after insert on auth.users
  for each row execute function private.prepare_account();

-- The sign-in page asks this to decide whether to offer a new account.
create function public.signups_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select owner_id is null or signups_open from private.instance;
$$;

create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from private.instance where owner_id = (select auth.uid()));
$$;

create function public.set_signups_open(p_open boolean) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  update private.instance set signups_open = p_open where owner_id = (select auth.uid());
  if not found then
    raise exception 'Only the owner can change this.' using errcode = 'insufficient_privilege';
  end if;
  return p_open;
end;
$$;

revoke execute on function
  private.touch_updated_at(),
  private.check_time_zone(),
  private.guard_signups(),
  private.prepare_account(),
  public.signups_open(),
  public.is_owner(),
  public.set_signups_open(boolean)
from public, anon, authenticated;

-- The create-account function asks with the service role.
grant execute on function public.signups_open() to anon, authenticated, service_role;
grant execute on function public.is_owner(), public.set_signups_open(boolean) to authenticated;
