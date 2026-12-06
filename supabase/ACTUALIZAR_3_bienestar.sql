-- APEX — Actualización de diciembre: "¿Cómo te salió?", "¿Cómo llegas hoy?" y avisos para el coach.
-- Supabase → SQL Editor → New query → pega TODO este archivo → Run.
-- Requiere haber corrido antes ACTUALIZAR_1_de_2 y ACTUALIZAR_2_de_2.
-- Si algo falla no se aplica nada; puedes reintentar.

begin;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 018 · Wellness: how the WOD felt (wod_feedback), "¿Cómo llegas hoy?" (daily_checkins)
--       and the staff summary box_wellness().
-- Safe to run more than once. Run after 001–017. No begin/commit: paste as one block.
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. PROFILES: the athlete can switch the daily check-in off.
--    The owner already updates their own row ("Users can update own profile", 009) and
--    profiles has no column-level update grants, so nothing else is needed.
alter table public.profiles add column if not exists checkin_enabled boolean not null default true;

-- 2. WOD FEEDBACK: private to the athlete and the staff of the box.
create table if not exists public.wod_feedback (
  id            uuid primary key default gen_random_uuid(),
  daily_wod_id  uuid not null references public.daily_wods(id) on delete cascade,
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  box_id        uuid not null references public.boxes(id) on delete cascade,
  effort        smallint not null check (effort between 1 and 5),          -- 1 fácil … 5 al fallo
  feel          smallint check (feel is null or feel between 1 and 3),     -- conexión: 1 baja, 2 buena, 3 excelente
  pain          text not null default 'none' check (pain in ('none', 'tension', 'pain')),
  pain_areas    text[] not null default '{}' check (
                  cardinality(pain_areas) <= 6
                  and array_position(pain_areas, null) is null
                  and pain_areas <@ array['cuello','hombro','codo','muneca','espalda_alta','espalda_baja',
                                          'cadera','rodilla','tobillo','otro']::text[]),
  note          text check (note is null or char_length(note) <= 200),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (daily_wod_id, user_id)
);
create index if not exists wod_feedback_box_idx  on public.wod_feedback (box_id, created_at desc);
create index if not exists wod_feedback_user_idx on public.wod_feedback (user_id, created_at desc);

alter table public.wod_feedback enable row level security;

-- box_id always comes from the WOD (filled in when missing), and a row never changes owner.
create or replace function public.guard_wod_feedback()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_box uuid;
begin
  select box_id into v_box from public.daily_wods where id = new.daily_wod_id;
  if v_box is null then raise exception 'wod_not_found'; end if;
  if new.box_id is null then new.box_id := v_box; end if;
  if new.box_id is distinct from v_box then raise exception 'wrong_box'; end if;
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then raise exception 'No puedes cambiar ese dato'; end if;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists trg_guard_wod_feedback on public.wod_feedback;
create trigger trg_guard_wod_feedback before insert or update on public.wod_feedback
  for each row execute function public.guard_wod_feedback();

drop policy if exists "Own feedback readable"   on public.wod_feedback;
drop policy if exists "Own feedback insertable" on public.wod_feedback;
drop policy if exists "Own feedback updatable"  on public.wod_feedback;
drop policy if exists "Own feedback deletable"  on public.wod_feedback;
drop policy if exists "Staff reads box feedback" on public.wod_feedback;

create policy "Own feedback readable" on public.wod_feedback for select to authenticated
  using (user_id = auth.uid());
create policy "Own feedback insertable" on public.wod_feedback for insert to authenticated
  with check (
    user_id = auth.uid()
    and (public.is_box_member(box_id) or public.is_box_coach(box_id))
    and exists (select 1 from public.daily_wods w where w.id = daily_wod_id and w.box_id = wod_feedback.box_id)
  );
create policy "Own feedback updatable" on public.wod_feedback for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (public.is_box_member(box_id) or public.is_box_coach(box_id))
    and exists (select 1 from public.daily_wods w where w.id = daily_wod_id and w.box_id = wod_feedback.box_id)
  );
create policy "Own feedback deletable" on public.wod_feedback for delete to authenticated
  using (user_id = auth.uid());
create policy "Staff reads box feedback" on public.wod_feedback for select to authenticated
  using (public.is_box_coach(box_id) or public.is_box_admin(box_id));

-- 3. DAILY CHECK-IN: "¿Cómo llegas hoy?" One per person and day.
create table if not exists public.daily_checkins (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  day         date not null default public.app_today(),
  sleep       smallint not null check (sleep between 1 and 3),                 -- 1 mal, 2 normal, 3 bien
  energy      smallint not null check (energy between 1 and 3),                -- 1 baja, 2 normal, 3 alta
  soreness    smallint check (soreness is null or soreness between 1 and 3),
  created_at  timestamptz not null default now(),
  unique (user_id, day)
);
create index if not exists daily_checkins_day_idx on public.daily_checkins (day);

alter table public.daily_checkins enable row level security;

drop policy if exists "Own checkins readable"   on public.daily_checkins;
drop policy if exists "Own checkins insertable" on public.daily_checkins;
drop policy if exists "Own checkins updatable"  on public.daily_checkins;
drop policy if exists "Own checkins deletable"  on public.daily_checkins;
drop policy if exists "Staff reads member checkins" on public.daily_checkins;

create policy "Own checkins readable" on public.daily_checkins for select to authenticated
  using (user_id = auth.uid());
create policy "Own checkins insertable" on public.daily_checkins for insert to authenticated
  with check (user_id = auth.uid() and day between public.app_today() - 1 and public.app_today());
create policy "Own checkins updatable" on public.daily_checkins for update to authenticated
  using (user_id = auth.uid() and day between public.app_today() - 1 and public.app_today())
  with check (user_id = auth.uid() and day between public.app_today() - 1 and public.app_today());
create policy "Own checkins deletable" on public.daily_checkins for delete to authenticated
  using (user_id = auth.uid());
-- Staff of any box where that person is an active member.
create policy "Staff reads member checkins" on public.daily_checkins for select to authenticated
  using (exists (
    select 1 from public.box_members bm
    where bm.user_id = daily_checkins.user_id and bm.is_active
      and (public.is_box_coach(bm.box_id) or public.is_box_admin(bm.box_id))
  ));

-- 4. STAFF SUMMARY. Never returns the athletes' notes.
create or replace function public.box_wellness(p_box uuid, p_days int default 7)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_days   int  := greatest(1, least(coalesce(p_days, 7), 30));
  v_today  date := public.app_today();
  v_from   date;
  v_pain   json;
  v_effort json;
  v_hard   json;
  v_now    json;
begin
  if not (public.is_box_coach(p_box) or public.is_box_admin(p_box)) then
    raise exception 'not_allowed';
  end if;
  v_from := v_today - (v_days - 1);

  -- Pain by area: people per area (worst level in the window, last day reported).
  select coalesce(json_agg(json_build_object('area', a.area, 'count', a.cnt, 'people', a.people)
                           order by a.cnt desc, a.area), '[]'::json)
    into v_pain
    from (
      select pp.area, count(*)::int as cnt,
             json_agg(json_build_object('id', pp.user_id, 'name', coalesce(pr.full_name, 'Atleta'),
                                        'level', pp.level, 'last', pp.last)
                      order by pp.last desc, pr.full_name) as people
        from (
          select x.area, x.user_id,
                 case when bool_or(x.pain = 'pain') then 'pain' else 'tension' end as level,
                 max(x.scheduled_for) as last
            from (
              select f.user_id, f.pain, w.scheduled_for,
                     unnest(case when cardinality(f.pain_areas) = 0 then array['otro']::text[] else f.pain_areas end) as area
                from public.wod_feedback f
                join public.daily_wods w on w.id = f.daily_wod_id
               where f.box_id = p_box and f.pain <> 'none'
                 and w.scheduled_for between v_from and v_today
            ) x
           group by x.area, x.user_id
        ) pp
        left join public.profiles pr on pr.id = pp.user_id
       group by pp.area
    ) a;

  -- Average effort per WOD day (only days with feedback, oldest first).
  select coalesce(json_agg(json_build_object('day', e.day, 'avg', e.avg, 'n', e.n) order by e.day), '[]'::json)
    into v_effort
    from (
      select w.scheduled_for as day, round(avg(f.effort), 1)::numeric(3,1) as avg, count(*)::int as n
        from public.wod_feedback f
        join public.daily_wods w on w.id = f.daily_wod_id
       where f.box_id = p_box and w.scheduled_for between v_from and v_today
       group by w.scheduled_for
    ) e;

  -- Effort 4+ on 3 or more of the last 4 feedbacks (and still active in the window).
  select coalesce(json_agg(json_build_object('id', h.user_id, 'name', h.name, 'n', h.n) order by h.n desc, h.name), '[]'::json)
    into v_hard
    from (
      select r.user_id, coalesce(pr.full_name, 'Atleta') as name,
             (count(*) filter (where r.effort >= 4))::int as n
        from (
          select f.user_id, f.effort, w.scheduled_for,
                 row_number() over (partition by f.user_id order by w.scheduled_for desc, f.created_at desc) as rn
            from public.wod_feedback f
            join public.daily_wods w on w.id = f.daily_wod_id
           where f.box_id = p_box and w.scheduled_for <= v_today
        ) r
        left join public.profiles pr on pr.id = r.user_id
       where r.rn <= 4
       group by r.user_id, pr.full_name
      having count(*) filter (where r.effort >= 4) >= 3 and max(r.scheduled_for) >= v_from
    ) h;

  -- Today's check-ins of active members (worst first).
  select json_build_object(
           'n', count(*)::int,
           'low_energy', (count(*) filter (where c.energy = 1))::int,
           'poor_sleep', (count(*) filter (where c.sleep = 1))::int,
           'people', coalesce(json_agg(json_build_object('id', c.user_id, 'name', coalesce(pr.full_name, 'Atleta'),
                                                         'sleep', c.sleep, 'energy', c.energy, 'soreness', c.soreness)
                                       order by (c.sleep + c.energy), pr.full_name), '[]'::json))
    into v_now
    from public.daily_checkins c
    left join public.profiles pr on pr.id = c.user_id
   where c.day = v_today
     and exists (select 1 from public.box_members bm
                  where bm.box_id = p_box and bm.user_id = c.user_id and bm.is_active);

  return json_build_object('pain', v_pain, 'effort', v_effort, 'hard_streak', v_hard, 'today', v_now);
end;
$$;
revoke all on function public.box_wellness(uuid, int) from public, anon;
grant execute on function public.box_wellness(uuid, int) to authenticated;


commit;
