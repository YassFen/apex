-- APEX — Actualización de diciembre (2): Tienda y planes + Liga con retos.
-- Supabase → SQL Editor → New query → pega TODO este archivo → Run.
-- Requiere haber corrido antes ACTUALIZAR_1, ACTUALIZAR_2 y ACTUALIZAR_3_bienestar.
-- Si algo falla no se aplica nada; puedes reintentar.

begin;

-- ================================================================
-- 020_store.sql
-- ================================================================
-- ═══════════════════════════════════════════════════════════════════════════════
-- 020 · Plans store: how to pay each plan (link / box transfer details) and purchase
--       requests the athlete sends ("Ya pagué / Avisar al box") that the box
--       administrator approves (creates the membership) or rejects.
-- Safe to run more than once. Run after 001–018. No begin/commit: paste as one block.
-- The app works before this runs: payment settings and requests stay hidden.
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. PLANS: a short description and an optional payment link (https only).
alter table public.membership_plans add column if not exists description text;
alter table public.membership_plans add column if not exists payment_url text;
alter table public.membership_plans drop constraint if exists membership_plans_description_len;
alter table public.membership_plans add constraint membership_plans_description_len
  check (description is null or length(description) <= 300);
alter table public.membership_plans drop constraint if exists membership_plans_payment_url_https;
alter table public.membership_plans add constraint membership_plans_payment_url_https
  check (payment_url is null or (length(payment_url) <= 400 and payment_url ~* '^https://[^[:space:]<>"]+$'));

-- 2. BOX: bank transfer details shown to members in the store.
--    { bank, account_type, account_number, rut, holder, email, notes }
alter table public.boxes add column if not exists payment_info jsonb;
alter table public.boxes drop constraint if exists boxes_payment_info_shape;
alter table public.boxes add constraint boxes_payment_info_shape
  check (payment_info is null or (jsonb_typeof(payment_info) = 'object' and pg_column_size(payment_info) <= 2048));

-- Only the box administrator changes the payment details. The application panel still
-- changes only the plan of a box (same rules as 013, payment_info added).
create or replace function public.guard_box_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if new.owner_id is distinct from old.owner_id then raise exception 'No puedes cambiar el dueño del box'; end if;
    if new.plan is distinct from old.plan and not public.is_platform_admin() then raise exception 'No puedes cambiar el plan'; end if;
    if (to_jsonb(new) -> 'payment_info') is distinct from (to_jsonb(old) -> 'payment_info') and not public.is_box_admin(old.id) then
      raise exception 'Solo el administrador del box cambia los datos de pago';
    end if;
    if public.is_platform_admin() and old.owner_id <> auth.uid()
       and (to_jsonb(new) - 'plan' - 'payment_info') is distinct from (to_jsonb(old) - 'plan' - 'payment_info') then
      raise exception 'Desde el panel solo se cambia el plan';
    end if;
  end if;
  return new;
end;
$$;

-- Saves the transfer details (any box administrator, not only the owner). Keeps only the
-- known keys, trims and caps every value; everything empty clears it.
create or replace function public.set_box_payment_info(p_box uuid, p_info jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_out  jsonb := '{}'::jsonb;
  v_key  text;
  v_max  int;
  v_val  text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_box_admin(p_box) then raise exception 'not_allowed'; end if;
  if p_info is not null and jsonb_typeof(p_info) <> 'object' then raise exception 'bad_info'; end if;
  for v_key, v_max in
    select * from (values ('bank', 60), ('account_type', 40), ('account_number', 40), ('rut', 20),
                          ('holder', 80), ('email', 120), ('notes', 300)) as f(k, m)
  loop
    v_val := left(btrim(coalesce(p_info ->> v_key, '')), v_max);
    if v_val <> '' then v_out := v_out || jsonb_build_object(v_key, v_val); end if;
  end loop;
  update public.boxes set payment_info = case when v_out = '{}'::jsonb then null else v_out end where id = p_box;
  return json_build_object('ok', true);
end;
$$;
revoke all on function public.set_box_payment_info(uuid, jsonb) from public, anon;
grant execute on function public.set_box_payment_info(uuid, jsonb) to authenticated;

-- 3. PURCHASE REQUESTS
create table if not exists public.plan_requests (
  id            uuid primary key default gen_random_uuid(),
  box_id        uuid not null references public.boxes(id) on delete cascade,
  plan_id       uuid not null references public.membership_plans(id) on delete cascade,
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  method        text not null default 'transfer' check (method in ('transfer', 'link')),
  note          text check (note is null or length(note) <= 200),
  reason        text check (reason is null or length(reason) <= 200),
  membership_id uuid references public.memberships(id) on delete set null,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz,
  decided_by    uuid references public.profiles(id) on delete set null
);
create index if not exists plan_requests_box on public.plan_requests (box_id, status, created_at desc);
create index if not exists plan_requests_user on public.plan_requests (user_id, created_at desc);
alter table public.plan_requests enable row level security;

drop policy if exists "Own or admin reads plan requests" on public.plan_requests;
create policy "Own or admin reads plan requests" on public.plan_requests for select to authenticated
  using (user_id = auth.uid() or public.is_box_admin(box_id));

-- An active member asks for an active plan of that same box. Decisions go through the
-- functions below, so there are no update/delete policies.
drop policy if exists "Member requests a plan" on public.plan_requests;
create policy "Member requests a plan" on public.plan_requests for insert to authenticated
  with check (
    user_id = auth.uid() and status = 'pending'
    and reason is null and membership_id is null and decided_at is null and decided_by is null
    and exists (select 1 from public.box_members bm where bm.box_id = plan_requests.box_id and bm.user_id = auth.uid() and bm.is_active)
    and exists (select 1 from public.membership_plans p where p.id = plan_requests.plan_id and p.box_id = plan_requests.box_id and p.is_active)
  );

-- At most 3 pending requests per person (locked, so two taps at once can't pass it).
create or replace function public.limit_plan_requests()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('plan_requests:' || new.user_id::text));
  if (select count(*) from public.plan_requests where user_id = new.user_id and status = 'pending') >= 3 then
    raise exception 'Ya tienes 3 solicitudes pendientes. Espera a que tu box las revise.';
  end if;
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists trg_limit_plan_requests on public.plan_requests;
create trigger trg_limit_plan_requests before insert on public.plan_requests
  for each row execute function public.limit_plan_requests();

-- The athlete withdraws a pending request.
create or replace function public.cancel_plan_request(p_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare v_r public.plan_requests%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_r from public.plan_requests where id = p_id for update;
  if not found or v_r.user_id <> auth.uid() then raise exception 'not_allowed'; end if;
  if v_r.status <> 'pending' then return json_build_object('ok', false, 'reason', 'not_pending'); end if;
  update public.plan_requests set status = 'cancelled', decided_at = now(), decided_by = auth.uid() where id = p_id;
  return json_build_object('ok', true);
end;
$$;
revoke all on function public.cancel_plan_request(uuid) from public, anon;
grant execute on function public.cancel_plan_request(uuid) to authenticated;

-- The administrator approves: same as assigning from the member file. The new plan starts
-- today, or the day after the plan(s) still running end; event 'assigned' or 'renewed'.
create or replace function public.approve_plan_request(p_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_r     public.plan_requests%rowtype;
  v_p     public.membership_plans%rowtype;
  v_today date := public.app_today();
  v_end   date;
  v_start date;
  v_had   boolean;
  v_id    uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_r from public.plan_requests where id = p_id for update;
  if not found or not public.is_box_admin(v_r.box_id) then raise exception 'not_allowed'; end if;
  if v_r.status <> 'pending' then return json_build_object('ok', false, 'reason', 'not_pending'); end if;
  select * into v_p from public.membership_plans where id = v_r.plan_id and box_id = v_r.box_id;
  if not found then return json_build_object('ok', false, 'reason', 'no_plan'); end if;
  if not exists (select 1 from public.box_members where box_id = v_r.box_id and user_id = v_r.user_id and is_active) then
    return json_build_object('ok', false, 'reason', 'not_member');
  end if;

  perform 1 from public.memberships where box_id = v_r.box_id and user_id = v_r.user_id for update;
  v_had := exists (select 1 from public.memberships where box_id = v_r.box_id and user_id = v_r.user_id and status <> 'cancelled');
  select max(ends_on) into v_end from public.memberships
   where box_id = v_r.box_id and user_id = v_r.user_id and status <> 'cancelled' and ends_on >= v_today;
  v_start := coalesce(v_end + 1, v_today);

  insert into public.memberships (box_id, user_id, plan_id, plan_name, kind, starts_on, ends_on, classes_total, classes_used, status, created_by)
  values (v_r.box_id, v_r.user_id, v_p.id, v_p.name, v_p.kind, v_start, v_start + v_p.duration_days - 1,
          case when v_p.kind = 'classes' then v_p.classes_count else null end, 0, 'active', auth.uid())
  returning id into v_id;
  insert into public.membership_events (membership_id, box_id, user_id, type, happened_on, reason, created_by)
  values (v_id, v_r.box_id, v_r.user_id, case when v_had then 'renewed' else 'assigned' end, v_today, v_p.name, auth.uid());
  update public.plan_requests set status = 'approved', decided_at = now(), decided_by = auth.uid(), membership_id = v_id where id = p_id;
  return json_build_object('ok', true, 'membership_id', v_id, 'starts_on', v_start, 'ends_on', v_start + v_p.duration_days - 1);
end;
$$;
revoke all on function public.approve_plan_request(uuid) from public, anon;
grant execute on function public.approve_plan_request(uuid) to authenticated;

create or replace function public.reject_plan_request(p_id uuid, p_reason text default null)
returns json language plpgsql security definer set search_path = public as $$
declare v_r public.plan_requests%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_r from public.plan_requests where id = p_id for update;
  if not found or not public.is_box_admin(v_r.box_id) then raise exception 'not_allowed'; end if;
  if v_r.status <> 'pending' then return json_build_object('ok', false, 'reason', 'not_pending'); end if;
  update public.plan_requests
     set status = 'rejected', decided_at = now(), decided_by = auth.uid(), reason = nullif(left(btrim(coalesce(p_reason, '')), 200), '')
   where id = p_id;
  return json_build_object('ok', true);
end;
$$;
revoke all on function public.reject_plan_request(uuid, text) from public, anon;
grant execute on function public.reject_plan_request(uuid, text) to authenticated;


-- ================================================================
-- 021_achievements.sql
-- ================================================================
-- 021_achievements.sql
-- Liga + Retos unified. Box challenges ("Reto de abril") are now created only by the box staff
-- (coach or administrator, including the owner). Athletes still join, log and see the ranking.
-- Medals ("medallones") are display-only and computed by the app from existing data: no new tables,
-- no XP changes. Squad tables (014) stay untouched; the app just stops showing them.
-- Run by hand in Supabase Dashboard → SQL Editor, after 008 and 013. Idempotent, one transaction.


-- Staff of a box = coach or admin member, or the owner (is_box_coach already covers the three;
-- is_box_admin is added so the rule still holds if the coach helper ever narrows).
create or replace function public.is_box_staff(p_box_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_box_id is not null and (public.is_box_coach(p_box_id) or public.is_box_admin(p_box_id));
$$;
revoke all on function public.is_box_staff(uuid) from public, anon;
grant execute on function public.is_box_staff(uuid) to authenticated;

-- Create: only staff, and always as themselves.
drop policy if exists "Members create challenges" on public.challenges;
drop policy if exists "Staff create challenges" on public.challenges;
create policy "Staff create challenges" on public.challenges for insert to authenticated
  with check (created_by = auth.uid() and public.is_box_staff(box_id));

-- Edit: only staff of the box, and the row stays in a box they run.
drop policy if exists "Creator or coach edits challenge" on public.challenges;
drop policy if exists "Staff edit challenges" on public.challenges;
create policy "Staff edit challenges" on public.challenges for update to authenticated
  using (public.is_box_staff(box_id))
  with check (public.is_box_staff(box_id));

-- Delete: only staff of the box.
drop policy if exists "Creator or coach deletes challenge" on public.challenges;
drop policy if exists "Staff delete challenges" on public.challenges;
create policy "Staff delete challenges" on public.challenges for delete to authenticated
  using (public.is_box_staff(box_id));

-- Entries can only be logged by people who joined the challenge, while it is open.
drop policy if exists "Log own challenge entries" on public.challenge_entries;
create policy "Log own challenge entries" on public.challenge_entries for insert to authenticated with check (
  user_id = auth.uid()
  and public.can_see_challenge(challenge_id)
  and exists (select 1 from public.challenge_participants p where p.challenge_id = challenge_entries.challenge_id and p.user_id = auth.uid())
  and exists (select 1 from public.challenges c where c.id = challenge_entries.challenge_id and public.app_today() between c.starts_on and c.ends_on)
);



commit;
