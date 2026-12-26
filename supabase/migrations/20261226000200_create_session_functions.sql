-- Reading and writing sessions. The functions run with the rights of the caller,
-- so row level security still applies to everything they touch.

grant usage on schema private to authenticated;

-- The productive time of every finished session, split at midnight in the time
-- zone of the account. Everything that is counted anywhere is counted here.
--
-- is_first marks the day a session started on, and session_seconds is the time of
-- the whole session.
create view public.session_days with (security_invoker = true) as
with parts as (
  select
    s.user_id,
    s.id as session_id,
    s.category_id,
    s.fixed_seconds,
    d.day,
    (
      extract(epoch from least(s.ended_at, d.ends_at) - greatest(s.started_at, d.starts_at))
      - coalesce(b.seconds, 0)
    )::integer as measured
  from public.sessions s
  join public.user_settings u on u.user_id = s.user_id
  cross join lateral (
    -- One day more on both sides, for zones that change their clocks at midnight.
    select
      g.midnight::date as day,
      g.midnight at time zone u.time_zone as starts_at,
      (g.midnight + interval '1 day') at time zone u.time_zone as ends_at
    from generate_series(
      date_trunc('day', s.started_at at time zone u.time_zone) - interval '1 day',
      date_trunc('day', s.ended_at at time zone u.time_zone) + interval '1 day',
      interval '1 day'
    ) as g (midnight)
  ) d
  left join lateral (
    select
      sum(extract(epoch from least(p.ended_at, d.ends_at) - greatest(p.started_at, d.starts_at)))
        as seconds
    from public.session_pauses p
    where p.user_id = s.user_id
      and p.session_id = s.id
      and p.started_at < d.ends_at
      and p.ended_at > d.starts_at
  ) b on true
  where s.deleted_at is null
    and s.ended_at is not null
    and s.started_at < d.ends_at
    and (s.started_at >= d.starts_at or s.ended_at > d.starts_at)
),
running_sums as (
  select
    parts.*,
    sum(measured) over by_day as passed,
    sum(measured) over (partition by user_id, session_id) as total,
    row_number() over by_day = 1 as is_first
  from parts
  window by_day as (partition by user_id, session_id order by day)
),
shares as (
  select
    user_id,
    session_id,
    category_id,
    day,
    -- A corrected duration is shared in proportion to the measured time. Rounding
    -- the running sums, and not each part, keeps the total exact.
    case
      when fixed_seconds is null then measured
      when total = 0 then case when is_first then fixed_seconds else 0 end
      else round(fixed_seconds * passed::numeric / total)
        - round(fixed_seconds * (passed - measured)::numeric / total)
    end::integer as seconds,
    is_first,
    coalesce(fixed_seconds, total)::integer as session_seconds
  from running_sums
)
select user_id, session_id, category_id, day, seconds, is_first, session_seconds
from shares
where is_first or seconds > 0
union all
select user_id, id, category_id, entry_date, fixed_seconds, true, fixed_seconds
from public.sessions
where entry_date is not null and deleted_at is null;

revoke all on public.session_days from anon, authenticated;
grant select on public.session_days to authenticated;

create function private.session_json(s public.sessions) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id,
    'source', s.source,
    'category_id', s.category_id,
    'note', s.note,
    'started_at', s.started_at,
    'ended_at', s.ended_at,
    'entry_date', s.entry_date,
    'fixed_seconds', s.fixed_seconds,
    'adjusted', s.adjusted,
    'deleted_at', s.deleted_at,
    'version', s.version,
    'pauses', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', p.id, 'started_at', p.started_at, 'ended_at', p.ended_at)
        order by p.started_at
      )
      from public.session_pauses p
      where p.user_id = s.user_id and p.session_id = s.id
    ), '[]'::jsonb)
  );
$$;

-- The versions of everything that was saved in the last fifteen minutes. A device
-- compares them with its own changes, and knows exactly which ones are already part
-- of the figures it just got.
create function private.recent_versions() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(s.id, s.version), '{}'::jsonb)
  from public.sessions s
  where s.user_id = (select auth.uid()) and s.updated_at > now() - interval '15 minutes';
$$;

-- Saves a complete session with its pauses, new or changed.
--
-- The device sends the version it saw last. There are three outcomes:
--   saved            the session is stored, and the stored version comes back
--   conflict         another device was faster, and its version comes back
--   already_running  there is another running timer, and that one comes back
--
-- Sending the same session again is always safe.
create function public.save_session(p_session jsonb) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_session public.sessions;
  v_stored public.sessions;
  v_today date;
begin
  if v_user is null then
    raise exception 'Nobody is signed in.' using errcode = 'insufficient_privilege';
  end if;

  -- The device says whose session it is. After signing out and in as somebody else,
  -- a late request must not end up in the wrong account.
  if p_session ->> 'user_id' <> v_user::text then
    raise exception 'This session belongs to another account.' using errcode = 'insufficient_privilege';
  end if;

  -- Two devices can save at the same moment. One of them has to wait.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  v_session := jsonb_populate_record(null::public.sessions, p_session);
  v_session.started_at := date_trunc('second', v_session.started_at);
  v_session.ended_at := date_trunc('second', v_session.ended_at);

  select (now() at time zone u.time_zone)::date into v_today
  from public.user_settings u where u.user_id = v_user;

  if greatest(v_session.started_at, v_session.ended_at) > now() + interval '1 minute'
    or v_session.entry_date > v_today
  then
    raise exception 'A session cannot be in the future.' using errcode = 'check_violation';
  end if;

  select * into v_stored from public.sessions s
  where s.user_id = v_user and s.id = v_session.id
  for update;

  if found and v_stored.version is distinct from v_session.version then
    return jsonb_build_object(
      'outcome', 'conflict',
      'session', private.session_json(v_stored),
      'server_now', clock_timestamp()
    );
  end if;

  if v_session.ended_at is null and v_session.entry_date is null and v_session.deleted_at is null then
    select * into v_stored from public.sessions s
    where s.user_id = v_user
      and s.id <> v_session.id
      and s.ended_at is null and s.entry_date is null and s.deleted_at is null;
    if found then
      return jsonb_build_object(
        'outcome', 'already_running',
        'session', private.session_json(v_stored),
        'server_now', clock_timestamp()
      );
    end if;
  end if;

  -- The category may have been removed on another device in the meantime.
  if not exists (
    select from public.categories c where c.user_id = v_user and c.id = v_session.category_id
  ) then
    v_session.category_id := null;
  end if;

  insert into public.sessions as s (
    user_id, id, source, category_id, note, started_at, ended_at,
    entry_date, fixed_seconds, adjusted, deleted_at
  )
  values (
    v_user, v_session.id, v_session.source, v_session.category_id, coalesce(v_session.note, ''),
    v_session.started_at, v_session.ended_at, v_session.entry_date, v_session.fixed_seconds,
    coalesce(v_session.adjusted, false), v_session.deleted_at
  )
  on conflict (user_id, id) do update set
    source = excluded.source,
    category_id = excluded.category_id,
    note = excluded.note,
    started_at = excluded.started_at,
    ended_at = excluded.ended_at,
    entry_date = excluded.entry_date,
    fixed_seconds = excluded.fixed_seconds,
    adjusted = excluded.adjusted,
    deleted_at = excluded.deleted_at,
    version = s.version + 1,
    updated_at = now()
  returning * into v_stored;

  delete from public.session_pauses p where p.user_id = v_user and p.session_id = v_stored.id;

  insert into public.session_pauses (user_id, session_id, id, started_at, ended_at)
  select v_user, v_stored.id, c.id, c.started_at, c.ended_at
  from (
    select
      p.id,
      greatest(date_trunc('second', p.started_at), v_stored.started_at) as started_at,
      -- least() skips nulls: an open pause ends together with a finished session.
      least(date_trunc('second', p.ended_at), v_stored.ended_at) as ended_at
    from jsonb_to_recordset(coalesce(p_session -> 'pauses', '[]'::jsonb))
      as p (id uuid, started_at timestamptz, ended_at timestamptz)
  ) c
  where v_stored.started_at is not null
    and (c.ended_at is null or c.ended_at > c.started_at);

  -- Overlapping pauses would be subtracted twice.
  if exists (
    select
    from public.session_pauses a
    join public.session_pauses b
      on b.user_id = a.user_id and b.session_id = a.session_id and b.id <> a.id
    where a.user_id = v_user
      and a.session_id = v_stored.id
      and a.started_at <= b.started_at
      and coalesce(a.ended_at, 'infinity') > b.started_at
  ) then
    raise exception 'The pauses of a session cannot overlap.' using errcode = 'check_violation';
  end if;

  -- Deleted sessions can be brought back for 30 days.
  delete from public.sessions s
  where s.user_id = v_user and s.deleted_at < now() - interval '30 days';

  return jsonb_build_object(
    'outcome', 'saved',
    'session', private.session_json(v_stored),
    'server_now', clock_timestamp()
  );
end;
$$;

-- Everything the app needs to start: settings, categories, the running timer, and
-- one row per day and category. All charts and figures are made from those rows.
create function public.get_overview() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'server_now', clock_timestamp(),
    'versions', private.recent_versions(),
    'settings', (
      select to_jsonb(u) - 'user_id' - 'updated_at'
      from public.user_settings u
      where u.user_id = (select auth.uid())
    ),
    'categories', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', c.id, 'name', c.name, 'color', c.color, 'archived', c.archived_at is not null
        )
        order by c.position, c.created_at, c.id
      )
      from public.categories c
      where c.user_id = (select auth.uid())
    ), '[]'::jsonb),
    'running', (
      select private.session_json(s)
      from public.sessions s
      where s.user_id = (select auth.uid())
        and s.ended_at is null and s.entry_date is null and s.deleted_at is null
    ),
    'days', coalesce((
      select jsonb_agg(
        jsonb_build_array(d.day, d.category_id, d.seconds, d.sessions, d.longest) order by d.day
      )
      from (
        select
          day,
          category_id,
          sum(seconds) as seconds,
          count(*) filter (where is_first) as sessions,
          coalesce(max(session_seconds) filter (where is_first), 0) as longest
        from public.session_days
        where user_id = (select auth.uid())
        group by day, category_id
      ) d
    ), '[]'::jsonb)
  );
$$;

-- The history, a number of days at a time and newest first. A session that went
-- on after midnight appears on both days, each time with the part of that day.
create function public.get_history(
  p_before date default null,
  p_from date default null,
  p_to date default null,
  p_category uuid default null,
  p_without_category boolean default false,
  p_kind text default null,
  p_search text default null,
  p_days integer default 14
) returns jsonb
language sql stable set search_path = '' as $$
  -- The view is computed once and then joined. Without "materialized", PostgreSQL may
  -- decide to compute it again for every single session, which takes seconds.
  with own_days as materialized (
    select session_id, day, seconds
    from public.session_days
    where user_id = (select auth.uid())
  ),
  matches as (
    select d.day, d.seconds, s.started_at, s.created_at, private.session_json(s) as session
    from own_days d
    join public.sessions s on s.user_id = (select auth.uid()) and s.id = d.session_id
    left join public.categories c on c.user_id = s.user_id and c.id = s.category_id
    where (p_before is null or d.day < p_before)
      and (p_from is null or d.day >= p_from)
      and (p_to is null or d.day <= p_to)
      and (p_category is null or s.category_id = p_category)
      and (not p_without_category or s.category_id is null)
      and case p_kind
        when 'tracked' then s.source = 'timer' and not s.adjusted
        when 'adjusted' then s.source = 'timer' and s.adjusted
        when 'manual' then s.source = 'manual'
        else true
      end
      and (
        coalesce(btrim(p_search), '') = ''
        or position(lower(btrim(p_search)) in lower(s.note)) > 0
        or position(lower(btrim(p_search)) in lower(coalesce(c.name, ''))) > 0
      )
  ),
  days as (
    select day, sum(seconds) as seconds
    from matches
    group by day
    order by day desc
    limit greatest(1, least(p_days, 100)) + 1
  )
  select jsonb_build_object(
    'server_now', clock_timestamp(),
    'versions', private.recent_versions(),
    'more', (select count(*) from days) > greatest(1, least(p_days, 100)),
    'days', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'day', d.day,
          'seconds', d.seconds,
          'entries', (
            select jsonb_agg(
              jsonb_build_object('seconds', m.seconds, 'session', m.session)
              order by m.started_at desc nulls last, m.created_at desc
            )
            from matches m
            where m.day = d.day
          )
        )
        order by d.day desc
      )
      from (select * from days order by day desc limit greatest(1, least(p_days, 100))) d
    ), '[]'::jsonb)
  );
$$;

-- Sessions that share time with a range. The app warns with them before the same
-- hour is counted twice.
create function public.find_overlaps(p_id uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(o.session), '[]'::jsonb)
  from (
    select private.session_json(s) as session
    from public.sessions s
    where s.user_id = (select auth.uid())
      and s.id is distinct from p_id
      and s.deleted_at is null
      and s.started_at < p_to
      and coalesce(s.ended_at, now()) > p_from
    order by s.started_at
    limit 10
  ) o;
$$;

-- What was deleted in the last 30 days, newest first.
create function public.get_deleted_sessions() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(d.session), '[]'::jsonb)
  from (
    select private.session_json(s) as session
    from public.sessions s
    where s.user_id = (select auth.uid()) and s.deleted_at > now() - interval '30 days'
    order by s.deleted_at desc
    limit 100
  ) d;
$$;

-- All finished sessions for a backup, some hundred at a time.
create function public.get_backup_page(p_after uuid default null, p_limit integer default 500)
returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(b.session), '[]'::jsonb)
  from (
    select private.session_json(s) as session
    from public.sessions s
    where s.user_id = (select auth.uid())
      and s.deleted_at is null
      and (s.ended_at is not null or s.entry_date is not null)
      and (p_after is null or s.id > p_after)
    order by s.id
    limit greatest(1, least(p_limit, 1000))
  ) b;
$$;

create function public.sort_categories(p_ids uuid[]) returns void
language sql volatile set search_path = '' as $$
  update public.categories c
  set position = o.place
  from unnest(p_ids) with ordinality as o (id, place)
  where c.user_id = (select auth.uid()) and c.id = o.id;
$$;

-- Brings sessions back from a backup file. Whatever is already there stays as it
-- is, so the same file can be restored twice without a single duplicate.
create function public.restore_backup(p_categories jsonb, p_sessions jsonb) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_item record;
  v_id uuid;
  v_ids jsonb := '{}'::jsonb;
  v_new_categories integer := 0;
  v_restored uuid[];
begin
  if v_user is null then
    raise exception 'Nobody is signed in.' using errcode = 'insufficient_privilege';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  -- A category is the same one when the id or the name is the same.
  for v_item in
    select c.id, c.name, c.color, c.archived, e.place
    from jsonb_array_elements(p_categories) with ordinality as e (value, place)
    cross join lateral jsonb_to_record(e.value) as c (id uuid, name text, color text, archived boolean)
    order by e.place
  loop
    select c.id into v_id from public.categories c
    where c.user_id = v_user
      and (c.id = v_item.id or lower(btrim(c.name)) = lower(btrim(v_item.name)))
    order by c.id = v_item.id desc
    limit 1;

    if not found then
      insert into public.categories (user_id, id, name, color, position, archived_at)
      values (
        v_user, v_item.id, v_item.name, v_item.color, v_item.place,
        case when v_item.archived then now() end
      )
      returning id into v_id;
      v_new_categories := v_new_categories + 1;
    elsif not exists (
      select from public.sessions s where s.user_id = v_user and s.category_id = v_id
    ) then
      -- Nobody has used it here yet, for example in a new account. Then it gets the
      -- look that it had in the backup.
      update public.categories c
      set
        color = v_item.color,
        position = v_item.place,
        archived_at = case when v_item.archived then now() end
      where c.user_id = v_user and c.id = v_id;
    end if;
    v_ids := v_ids || jsonb_build_object(v_item.id::text, v_id);
  end loop;

  with stored as (
    insert into public.sessions as s (
      user_id, id, source, category_id, note, started_at, ended_at,
      entry_date, fixed_seconds, adjusted
    )
    select
      v_user, r.id, r.source,
      coalesce(
        (v_ids ->> r.category_id::text)::uuid,
        -- Not in the file, but still in the account.
        (select c.id from public.categories c where c.user_id = v_user and c.id = r.category_id)
      ),
      coalesce(r.note, ''),
      date_trunc('second', r.started_at), date_trunc('second', r.ended_at),
      r.entry_date, r.fixed_seconds, coalesce(r.adjusted, false)
    from jsonb_to_recordset(p_sessions) as r (
      id uuid, source text, category_id uuid, note text, started_at timestamptz,
      ended_at timestamptz, entry_date date, fixed_seconds integer, adjusted boolean
    )
    where r.ended_at is not null or r.entry_date is not null
    on conflict (user_id, id) do update
      set deleted_at = null, version = s.version + 1, updated_at = now()
      where s.deleted_at is not null
    returning s.id
  )
  select coalesce(array_agg(id), '{}') into v_restored from stored;

  insert into public.session_pauses (user_id, session_id, id, started_at, ended_at)
  select v_user, r.id, gen_random_uuid(), date_trunc('second', p.started_at), date_trunc('second', p.ended_at)
  from jsonb_to_recordset(p_sessions) as r (id uuid, pauses jsonb)
  cross join lateral jsonb_to_recordset(coalesce(r.pauses, '[]'::jsonb))
    as p (started_at timestamptz, ended_at timestamptz)
  where r.id = any (v_restored)
    and p.ended_at is not null
    and not exists (
      select from public.session_pauses e where e.user_id = v_user and e.session_id = r.id
    );

  return jsonb_build_object(
    'categories', v_new_categories,
    'sessions', cardinality(v_restored),
    'skipped', jsonb_array_length(p_sessions) - cardinality(v_restored)
  );
end;
$$;

revoke execute on function
  private.session_json(public.sessions),
  private.recent_versions(),
  public.save_session(jsonb),
  public.get_overview(),
  public.get_history(date, date, date, uuid, boolean, text, text, integer),
  public.find_overlaps(uuid, timestamptz, timestamptz),
  public.get_deleted_sessions(),
  public.get_backup_page(uuid, integer),
  public.sort_categories(uuid[]),
  public.restore_backup(jsonb, jsonb)
from public, anon;

grant execute on function
  private.session_json(public.sessions),
  private.recent_versions(),
  public.save_session(jsonb),
  public.get_overview(),
  public.get_history(date, date, date, uuid, boolean, text, text, integer),
  public.find_overlaps(uuid, timestamptz, timestamptz),
  public.get_deleted_sessions(),
  public.get_backup_page(uuid, integer),
  public.sort_categories(uuid[]),
  public.restore_backup(jsonb, jsonb)
to authenticated;
