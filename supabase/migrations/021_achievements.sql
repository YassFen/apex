-- 021_achievements.sql
-- Liga + Retos unified. Box challenges ("Reto de abril") are now created only by the box staff
-- (coach or administrator, including the owner). Athletes still join, log and see the ranking.
-- Medals ("medallones") are display-only and computed by the app from existing data: no new tables,
-- no XP changes. Squad tables (014) stay untouched; the app just stops showing them.
-- Run by hand in Supabase Dashboard → SQL Editor, after 008 and 013. Idempotent, one transaction.

begin;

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
