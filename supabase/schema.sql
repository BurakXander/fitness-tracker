create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'user' check (role in ('user', 'coach', 'admin')),
  height_cm numeric,
  weight_kg numeric,
  birth_year integer,
  gender text check (gender in ('male', 'female')),
  activity_level text default 'moderate',
  goal_type text default 'maintain',
  target_weight_kg numeric,
  weekly_rate_kg numeric default 0,
  diet_style text default 'balanced',
  program_started_at date,
  calorie_adjustment integer default 0,
  last_checkin_at date,
  created_at timestamptz not null default now()
);

create table if not exists public.meals (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  meal_date date not null,
  meal_type text,
  meal_time integer,
  food_name text not null,
  calories integer not null,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.foods (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  serving text not null default '1 porsiyon',
  calories integer not null,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  favorite boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.activities (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  duration_min integer not null,
  calories_burned integer not null,
  activity_date date not null,
  notes text,
  source text not null default 'manual',
  details jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.goals (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  goal_type text not null,
  target_value numeric not null,
  current_value numeric not null default 0,
  deadline date,
  status text not null default 'active' check (status in ('active', 'completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.advice (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  admin_id uuid references auth.users(id) on delete set null,
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.devices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_type text not null,
  name text not null,
  connected boolean not null default true,
  last_sync timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.weight_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  weight_kg numeric not null,
  logged_at date not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_meals_user_date on public.meals (user_id, meal_date);
create index if not exists idx_activities_user_date on public.activities (user_id, activity_date);
create index if not exists idx_weight_logs_user_date on public.weight_logs (user_id, logged_at);
create index if not exists idx_goals_user_status on public.goals (user_id, status);
create index if not exists idx_advice_user on public.advice (user_id, created_at desc);

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.admin_delete_user(target uuid)
returns void
language plpgsql
security definer
as $$
begin
  if not public.is_admin() then
    raise exception 'Yetkisiz işlem';
  end if;
  if target = auth.uid() then
    raise exception 'Kendi hesabınızı silemezsiniz';
  end if;
  delete from auth.users where id = target;
end;
$$;

alter table public.profiles enable row level security;
alter table public.meals enable row level security;
alter table public.foods enable row level security;
alter table public.activities enable row level security;
alter table public.goals enable row level security;
alter table public.advice enable row level security;
alter table public.devices enable row level security;
alter table public.weight_logs enable row level security;

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles
  for update using (id = auth.uid() or public.is_admin());

drop policy if exists "meals_own" on public.meals;
create policy "meals_own" on public.meals
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "foods_own" on public.foods;
create policy "foods_own" on public.foods
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "activities_select" on public.activities;
create policy "activities_select" on public.activities
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "activities_insert" on public.activities;
create policy "activities_insert" on public.activities
  for insert with check (user_id = auth.uid());
drop policy if exists "activities_update" on public.activities;
create policy "activities_update" on public.activities
  for update using (user_id = auth.uid());
drop policy if exists "activities_delete" on public.activities;
create policy "activities_delete" on public.activities
  for delete using (user_id = auth.uid() or public.is_admin());

drop policy if exists "goals_own" on public.goals;
create policy "goals_own" on public.goals
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "advice_select" on public.advice;
create policy "advice_select" on public.advice
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "advice_admin_write" on public.advice;
create policy "advice_admin_write" on public.advice
  for insert with check (public.is_admin());
drop policy if exists "advice_admin_delete" on public.advice;
create policy "advice_admin_delete" on public.advice
  for delete using (public.is_admin());

drop policy if exists "devices_own" on public.devices;
create policy "devices_own" on public.devices
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "weight_logs_own" on public.weight_logs;
create policy "weight_logs_own" on public.weight_logs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Rolü yalnızca adminler değiştirebilir (kullanıcı kendini admin yapamaz)
create or replace function public.protect_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null and not public.is_admin() then
    raise exception 'Rol değiştirme yetkiniz yok';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_role_trigger on public.profiles;
create trigger protect_role_trigger before update on public.profiles
  for each row execute function public.protect_role();

-- Koç mu?
create or replace function public.is_coach()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'coach');
$$;

-- Koç: kullanıcıları ve aktiviteleri görür, sadece kendi tavsiyelerini yönetir
drop policy if exists "profiles_coach_select" on public.profiles;
create policy "profiles_coach_select" on public.profiles
  for select using (role = 'user' and public.is_coach());

drop policy if exists "activities_coach_select" on public.activities;
create policy "activities_coach_select" on public.activities
  for select using (public.is_coach());

drop policy if exists "advice_coach_select" on public.advice;
create policy "advice_coach_select" on public.advice
  for select using (admin_id = auth.uid() and public.is_coach());

drop policy if exists "advice_coach_insert" on public.advice;
create policy "advice_coach_insert" on public.advice
  for insert with check (admin_id = auth.uid() and public.is_coach());

drop policy if exists "advice_coach_delete" on public.advice;
create policy "advice_coach_delete" on public.advice
  for delete using (admin_id = auth.uid() and public.is_coach());
