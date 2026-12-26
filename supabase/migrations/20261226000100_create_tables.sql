-- The four tables of Chronicle. Every row belongs to one account, and row level
-- security makes sure that nobody else can read or change it.

create schema if not exists private;
comment on schema private is 'Helpers for the database itself. The API cannot reach them.';

create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name text not null default '',
  time_zone text not null default 'Asia/Jakarta',
  week_starts_on smallint not null default 1,
  theme text not null default 'system',
  daily_goal_minutes integer,
  weekly_goal_minutes integer,
  streak_enabled boolean not null default true,
  streak_minimum_minutes integer not null default 15,
  heatmap_thresholds integer[] not null default '{60,120,240}',
  long_session_hours integer default 6,
  shortcuts_enabled boolean not null default true,
  last_backup_at timestamptz,
  updated_at timestamptz not null default now(),

  constraint user_settings_display_name check (char_length(display_name) <= 60),
  constraint user_settings_week_starts_on check (week_starts_on between 0 and 6),
  constraint user_settings_theme check (theme in ('system', 'light', 'dark')),
  constraint user_settings_daily_goal check (daily_goal_minutes between 1 and 1440),
  constraint user_settings_weekly_goal check (weekly_goal_minutes between 1 and 10080),
  constraint user_settings_streak_minimum check (streak_minimum_minutes between 0 and 1440),
  constraint user_settings_long_session check (long_session_hours between 1 and 24),
  constraint user_settings_heatmap check (
    cardinality(heatmap_thresholds) = 3
    and heatmap_thresholds[1] between 1 and heatmap_thresholds[2] - 1
    and heatmap_thresholds[3] between heatmap_thresholds[2] + 1 and 1440
  )
);

create table public.categories (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null,
  color text not null,
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (user_id, id),
  constraint categories_name check (char_length(btrim(name)) between 1 and 40),
  constraint categories_color check (color ~ '^[a-z]{2,20}$')
);

create unique index categories_name_key on public.categories (user_id, lower(btrim(name)));

-- A session either has times, or it is a plain "2 hours on Friday". For the
-- second kind only entry_date and fixed_seconds are filled in, because a start
-- time that nobody entered would be made up.
create table public.sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Made by the device that creates the session. When a request is sent twice
  -- because of a bad connection, the second one finds the same id.
  id uuid not null,
  source text not null,
  category_id uuid,
  note text not null default '',
  started_at timestamptz,
  ended_at timestamptz,
  entry_date date,
  -- A duration typed by hand. It replaces the one that follows from the times.
  fixed_seconds integer,
  adjusted boolean not null default false,
  deleted_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (user_id, id),
  foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete set null (category_id),

  constraint sessions_source check (source in ('timer', 'manual')),
  constraint sessions_note check (char_length(note) <= 2000),
  constraint sessions_kind check (
    case
      when entry_date is null then started_at is not null
      else started_at is null and ended_at is null and fixed_seconds is not null and source = 'manual'
    end
  ),
  constraint sessions_order check (ended_at >= started_at),
  -- A timer that was forgotten for longer can still be thrown away.
  constraint sessions_length check (
    deleted_at is not null or ended_at - started_at <= interval '31 days'
  ),
  constraint sessions_after_2000 check (started_at >= '2000-01-01' or entry_date >= '2000-01-01'),
  constraint sessions_fixed_seconds check (fixed_seconds between 1 and 86400),
  constraint sessions_only_timers_run check (
    source = 'timer' or entry_date is not null or ended_at is not null
  ),
  constraint sessions_running_is_not_fixed check (
    entry_date is not null or ended_at is not null or fixed_seconds is null
  )
);

-- One running timer per account, whatever happens in the app.
create unique index sessions_one_running on public.sessions (user_id)
  where ended_at is null and entry_date is null and deleted_at is null;

create index sessions_started_at_idx on public.sessions (user_id, started_at);
create index sessions_category_idx on public.sessions (user_id, category_id);
create index sessions_updated_at_idx on public.sessions (user_id, updated_at);

create table public.session_pauses (
  user_id uuid not null default auth.uid(),
  session_id uuid not null,
  id uuid not null,
  started_at timestamptz not null,
  ended_at timestamptz,

  primary key (user_id, session_id, id),
  foreign key (user_id, session_id)
    references public.sessions (user_id, id) on delete cascade,
  constraint session_pauses_order check (ended_at > started_at)
);

create unique index session_pauses_one_open on public.session_pauses (user_id, session_id)
  where ended_at is null;

-- Row level security -----------------------------------------------------------

alter table public.user_settings enable row level security;
alter table public.categories enable row level security;
alter table public.sessions enable row level security;
alter table public.session_pauses enable row level security;

create policy "Own settings can be read" on public.user_settings
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Own settings can be changed" on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own categories only" on public.categories
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own sessions only" on public.sessions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own pauses only" on public.session_pauses
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Visitors who are not signed in get nothing at all.
revoke all on public.user_settings, public.categories, public.sessions, public.session_pauses
  from anon, authenticated;

grant select, update on public.user_settings to authenticated;
grant select, insert, update, delete
  on public.categories, public.sessions, public.session_pauses to authenticated;

-- Small guards -----------------------------------------------------------------

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger touch_updated_at before update on public.user_settings
  for each row execute function private.touch_updated_at();
create trigger touch_updated_at before update on public.categories
  for each row execute function private.touch_updated_at();

-- An unknown time zone would break every query that splits sessions into days.
create function private.check_time_zone() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform now() at time zone new.time_zone;
  return new;
end;
$$;

create trigger check_time_zone before insert or update of time_zone on public.user_settings
  for each row execute function private.check_time_zone();
