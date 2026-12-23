-- Run this in the Supabase SQL editor after creating a project. It is safe to run again.
-- The frontend uses only the public anon key; RLS enforces user isolation.
-- People can read their own rows directly. Changes must come through Coupe's
-- endpoint (see worker/), which proves itself with a save key.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Only a hash of each key is stored. Names keep the live site and local
-- development on separate keys.
create table if not exists private.save_keys (
  name text primary key,
  key_hash bytea not null,
  created_at timestamptz not null default now()
);
alter table private.save_keys enable row level security;
revoke all on private.save_keys from public, anon, authenticated;

-- Creates or replaces a key and shows it once. Run it in the SQL editor:
--   select private.new_save_key('cloudflare');
create or replace function private.new_save_key(key_name text)
returns text language plpgsql set search_path = '' as $$
declare
  new_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into private.save_keys (name, key_hash)
  values (key_name, sha256(convert_to(new_key, 'UTF8')))
  on conflict (name) do update set key_hash = excluded.key_hash, created_at = now();
  return new_key;
end;
$$;
revoke all on function private.new_save_key(text) from public, anon, authenticated;

-- Stops a change with an error unless the request carries a valid save key.
create or replace function private.require_save_key()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  sent_key text := nullif(current_setting('request.headers', true), '')::json ->> 'x-coupe-save-key';
begin
  if exists (
    select 1 from private.save_keys where key_hash = sha256(convert_to(sent_key, 'UTF8'))
  ) then
    return true;
  end if;
  raise insufficient_privilege using message = 'Changes must be saved through Coupe.';
end;
$$;
revoke all on function private.require_save_key() from public, anon;
grant execute on function private.require_save_key() to authenticated;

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
  with check (auth.uid() = user_id and (select private.require_save_key()));

drop policy if exists "Users can update their own bar ingredients" on public.bar_ingredients;
create policy "Users can update their own bar ingredients"
  on public.bar_ingredients for update to authenticated
  using (auth.uid() = user_id and (select private.require_save_key()))
  with check (auth.uid() = user_id and (select private.require_save_key()));

drop policy if exists "Users can delete their own bar ingredients" on public.bar_ingredients;
create policy "Users can delete their own bar ingredients"
  on public.bar_ingredients for delete to authenticated
  using (auth.uid() = user_id and (select private.require_save_key()));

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
  with check (auth.uid() = user_id and (select private.require_save_key()));

drop policy if exists "Users can update their own recipe marks" on public.recipe_marks;
create policy "Users can update their own recipe marks"
  on public.recipe_marks for update to authenticated
  using (auth.uid() = user_id and (select private.require_save_key()))
  with check (auth.uid() = user_id and (select private.require_save_key()));

drop policy if exists "Users can delete their own recipe marks" on public.recipe_marks;
create policy "Users can delete their own recipe marks"
  on public.recipe_marks for delete to authenticated
  using (auth.uid() = user_id and (select private.require_save_key()));
