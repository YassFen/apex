-- APEX — Actualización de diciembre (3): pase QR y check-in en recepción, apto médico,
-- aviso cuando se libera un cupo de la lista de espera y cupos en vivo.
-- Supabase → SQL Editor → New query → pega TODO este archivo → Run.
-- Requiere haber corrido antes ACTUALIZAR_4_tienda_liga.sql.
-- Si algo falla no se aplica nada; puedes reintentar.

begin;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 022 · Front desk and waiting list:
--   1. Digital pass with a QR per member and box (member_passes) + check-in at reception
--      (checkins, check_in()): marks today's booking as attended and shows plan + apto médico.
--   2. Apto médico (medical_clearances): valid-until date per member, kept by staff,
--      read by the member (reminders) and staff.
--   3. Waiting list: class_bookings.promoted_at records when someone got a freed spot,
--      so the app can tell them ("Se liberó un cupo"). class_bookings joins Realtime
--      (live spots in /classes and the instant notice).
-- Safe to run more than once. Run after 001–021. The app works before this runs.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── 1. Waiting list: when a spot was given ─────────────────────────────────
alter table public.class_bookings add column if not exists promoted_at timestamptz;

create or replace function public.promote_waitlist(p_slot uuid, p_date date)
returns void language plpgsql security definer set search_path = public as $$
declare
  r       public.class_bookings%rowtype;
  v_slot  public.class_slots%rowtype;
  v_ov    public.class_overrides%rowtype;
  v_cap   int;
  v_taken int;
begin
  select * into v_slot from public.class_slots where id = p_slot;
  if not found or not v_slot.is_active then return; end if;
  if public.class_started(p_date, v_slot.start_time) then return; end if;
  select * into v_ov from public.class_overrides where slot_id = p_slot and box_id = v_slot.box_id and class_date = p_date;
  if coalesce(v_ov.cancelled, false) then return; end if;
  v_cap := coalesce(v_ov.capacity, v_slot.capacity);
  select count(*) into v_taken from public.class_bookings
   where slot_id = p_slot and class_date = p_date and status in ('booked', 'attended', 'no_show');
  for r in select * from public.class_bookings
            where slot_id = p_slot and class_date = p_date and status = 'waitlist' order by created_at loop
    exit when v_taken >= v_cap;
    if exists (select 1 from public.box_members where box_id = r.box_id and user_id = r.user_id and is_active)
       and public.booking_block(r.box_id, r.user_id, p_date) is null then
      update public.class_bookings set status = 'booked', promoted_at = now() where id = r.id;
      perform public.spend_class(r.box_id, r.user_id, p_date, 1);
      v_taken := v_taken + 1;
    end if;
  end loop;
end;
$$;
revoke all on function public.promote_waitlist(uuid, date) from public, anon, authenticated;

-- A fresh booking (or re-booking) is not a promotion.
create or replace function public.clear_promoted_at()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or (new.status <> 'booked') then new.promoted_at := null; end if;
  return new;
end;
$$;
drop trigger if exists trg_clear_promoted_at on public.class_bookings;
create trigger trg_clear_promoted_at before insert or update of status on public.class_bookings
  for each row execute function public.clear_promoted_at();

-- Live spots and the instant "Se liberó un cupo". RLS still decides who receives what.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'class_bookings') then
    alter publication supabase_realtime add table public.class_bookings;
  end if;
exception when undefined_object then null;
end $$;

-- ─── 2. Digital pass (QR) ────────────────────────────────────────────────────
create table if not exists public.member_passes (
  box_id     uuid not null references public.boxes(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  code       text not null unique check (code ~ '^[A-Z0-9]{8}$'),
  created_at timestamptz not null default now(),
  primary key (box_id, user_id)
);
alter table public.member_passes enable row level security;
-- Only the member reads their own code; staff check people in through check_in().
drop policy if exists "Own pass" on public.member_passes;
create policy "Own pass" on public.member_passes for select to authenticated using (user_id = auth.uid());

-- Returns (and creates the first time) the member's pass code for a box.
-- p_renew = true gives a new code (a lost or shared screenshot stops working).
create or replace function public.my_pass(p_box uuid, p_renew boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.box_members where box_id = p_box and user_id = auth.uid() and is_active)
     and not exists (select 1 from public.boxes where id = p_box and owner_id = auth.uid()) then
    raise exception 'not_member';
  end if;
  if not p_renew then
    select code into v_code from public.member_passes where box_id = p_box and user_id = auth.uid();
    if v_code is not null then return v_code; end if;
  end if;
  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(v_alpha, 1 + floor(random() * length(v_alpha))::int, 1);
    end loop;
    exit when not exists (select 1 from public.member_passes where code = v_code);
  end loop;
  insert into public.member_passes (box_id, user_id, code) values (p_box, auth.uid(), v_code)
  on conflict (box_id, user_id) do update set code = excluded.code, created_at = now();
  return v_code;
end;
$$;
revoke all on function public.my_pass(uuid, boolean) from public, anon;
grant execute on function public.my_pass(uuid, boolean) to authenticated;

-- ─── 3. Apto médico ──────────────────────────────────────────────────────────
create table if not exists public.medical_clearances (
  box_id      uuid not null references public.boxes(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  valid_until date not null,
  note        text check (note is null or length(note) <= 300),
  updated_by  uuid references public.profiles(id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (box_id, user_id)
);
alter table public.medical_clearances enable row level security;
drop policy if exists "Own or staff read clearance" on public.medical_clearances;
create policy "Own or staff read clearance" on public.medical_clearances for select to authenticated
  using (user_id = auth.uid() or public.is_box_staff(box_id));
drop policy if exists "Staff write clearance" on public.medical_clearances;
create policy "Staff write clearance" on public.medical_clearances for insert to authenticated
  with check (public.is_box_staff(box_id) and updated_by = auth.uid());
drop policy if exists "Staff update clearance" on public.medical_clearances;
create policy "Staff update clearance" on public.medical_clearances for update to authenticated
  using (public.is_box_staff(box_id)) with check (public.is_box_staff(box_id) and updated_by = auth.uid());
drop policy if exists "Staff delete clearance" on public.medical_clearances;
create policy "Staff delete clearance" on public.medical_clearances for delete to authenticated
  using (public.is_box_staff(box_id));

-- ─── 4. Check-in at reception ────────────────────────────────────────────────
create table if not exists public.checkins (
  id         uuid primary key default gen_random_uuid(),
  box_id     uuid not null references public.boxes(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  booking_id uuid references public.class_bookings(id) on delete set null,
  checked_by uuid references public.profiles(id) on delete set null,
  checked_at timestamptz not null default now()
);
create index if not exists checkins_box_day on public.checkins (box_id, checked_at desc);
alter table public.checkins enable row level security;
drop policy if exists "Own or staff read checkins" on public.checkins;
create policy "Own or staff read checkins" on public.checkins for select to authenticated
  using (user_id = auth.uid() or public.is_box_staff(box_id));
-- Written only by check_in().

-- Staff scan (or type) a pass code. Records the entry, marks the booking of the class that
-- is about to start (or running) as attended, and returns what reception needs to see.
create or replace function public.check_in(p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_pass   public.member_passes%rowtype;
  v_m      public.memberships%rowtype;
  v_today  date := public.app_today();
  v_now    time := (now() at time zone 'America/Santiago')::time;
  v_bk     record;
  v_prev   timestamptz;
  v_name   text;
  v_avatar text;
  v_med    date;
  v_active boolean;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_pass from public.member_passes where code = upper(trim(p_code));
  if not found then return json_build_object('ok', false, 'reason', 'unknown_code'); end if;
  if not public.is_box_staff(v_pass.box_id) then return json_build_object('ok', false, 'reason', 'not_staff'); end if;

  select full_name, avatar_url into v_name, v_avatar from public.profiles where id = v_pass.user_id;
  select is_active into v_active from public.box_members where box_id = v_pass.box_id and user_id = v_pass.user_id;
  select * into v_m from public.membership_on(v_pass.box_id, v_pass.user_id, v_today);
  select valid_until into v_med from public.medical_clearances where box_id = v_pass.box_id and user_id = v_pass.user_id;

  -- Already came in during the last 2 hours: don't count twice.
  select checked_at into v_prev from public.checkins
   where box_id = v_pass.box_id and user_id = v_pass.user_id and checked_at > now() - interval '2 hours'
   order by checked_at desc limit 1;

  -- Today's class closest to now: from 60 minutes before it starts until 90 minutes after.
  select b.id, b.status, s.name, s.start_time into v_bk
    from public.class_bookings b join public.class_slots s on s.id = b.slot_id
   where b.box_id = v_pass.box_id and b.user_id = v_pass.user_id and b.class_date = v_today
     and b.status in ('booked', 'attended')
     and s.start_time between v_now - interval '90 minutes' and v_now + interval '60 minutes'
   order by abs(extract(epoch from (s.start_time - v_now))) limit 1;

  if coalesce(v_active, false) and v_prev is null then
    if v_bk.id is not null and v_bk.status = 'booked' then
      update public.class_bookings set status = 'attended' where id = v_bk.id;
    end if;
    insert into public.checkins (box_id, user_id, booking_id, checked_by)
    values (v_pass.box_id, v_pass.user_id, v_bk.id, auth.uid());
  end if;

  return json_build_object(
    'ok', true,
    'member_active', coalesce(v_active, false),
    'repeated', v_prev is not null,
    'user_id', v_pass.user_id, 'box_id', v_pass.box_id,
    'name', coalesce(v_name, 'Persona'), 'avatar', v_avatar,
    'plan', case when v_m.id is null then null else json_build_object(
      'name', v_m.plan_name, 'kind', v_m.kind, 'status', v_m.status, 'starts_on', v_m.starts_on, 'ends_on', v_m.ends_on,
      'classes_total', v_m.classes_total, 'classes_used', v_m.classes_used) end,
    'had_plans', exists (select 1 from public.memberships where box_id = v_pass.box_id and user_id = v_pass.user_id),
    'medical_until', v_med,
    'class', case when v_bk.id is null then null else json_build_object('name', v_bk.name, 'time', to_char(v_bk.start_time, 'HH24:MI')) end
  );
end;
$$;
revoke all on function public.check_in(text) from public, anon;
grant execute on function public.check_in(text) to authenticated;

commit;
