-- Run this in the Supabase SQL editor after creating a project. It is safe to run again.
-- The frontend uses only the public anon key; RLS enforces user isolation.

create table if not exists public.bar_ingredients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  normalized_name text not null,
  created_at timestamptz not null default now(),
  unique (user_id, normalized_name)
);

create index if not exists bar_ingredients_user_id_idx
  on public.bar_ingredients (user_id);

alter table public.bar_ingredients enable row level security;

drop policy if exists "Users can view their own bar ingredients" on public.bar_ingredients;
create policy "Users can view their own bar ingredients"
  on public.bar_ingredients for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add their own bar ingredients" on public.bar_ingredients;
create policy "Users can add their own bar ingredients"
  on public.bar_ingredients for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own bar ingredients" on public.bar_ingredients;
create policy "Users can update their own bar ingredients"
  on public.bar_ingredients for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own bar ingredients" on public.bar_ingredients;
create policy "Users can delete their own bar ingredients"
  on public.bar_ingredients for delete to authenticated
  using (auth.uid() = user_id);

-- Which recipes each person has tried or marked as a favorite.
create table if not exists public.recipe_marks (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  recipe_id text not null,
  tried boolean not null default false,
  favorite boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

alter table public.recipe_marks enable row level security;

grant select, insert, update, delete on public.recipe_marks to authenticated;

drop policy if exists "Users can view their own recipe marks" on public.recipe_marks;
create policy "Users can view their own recipe marks"
  on public.recipe_marks for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add their own recipe marks" on public.recipe_marks;
create policy "Users can add their own recipe marks"
  on public.recipe_marks for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own recipe marks" on public.recipe_marks;
create policy "Users can update their own recipe marks"
  on public.recipe_marks for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own recipe marks" on public.recipe_marks;
create policy "Users can delete their own recipe marks"
  on public.recipe_marks for delete to authenticated
  using (auth.uid() = user_id);
