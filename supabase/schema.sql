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

-- Whether the request carries a valid save key, so it comes from Coupe's Worker.
create or replace function private.has_save_key()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.save_keys
    where key_hash = sha256(convert_to(
      nullif(current_setting('request.headers', true), '')::json ->> 'x-coupe-save-key', 'UTF8'
    ))
  );
$$;
revoke all on function private.has_save_key() from public, anon;
grant execute on function private.has_save_key() to authenticated;

-- Stops a change with an error unless the request carries a valid save key.
create or replace function private.require_save_key()
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if private.has_save_key() then
    return true;
  end if;
  raise insufficient_privilege using message = 'Changes must be saved through Coupe.';
end;
$$;
revoke all on function private.require_save_key() from public, anon;
grant execute on function private.require_save_key() to authenticated;

-- AI agents that a person connects sign in through Supabase's OAuth server.
-- Only their logins carry a client id. Supabase gives them the same access as
-- the person, so every table with personal data needs a restrictive policy that
-- uses one of the two functions below.
create or replace function private.is_agent()
returns boolean language sql stable set search_path = '' as $$
  select (auth.jwt() ->> 'client_id') is not null;
$$;
revoke all on function private.is_agent() from public, anon;
grant execute on function private.is_agent() to authenticated;

-- Lets people through, and agents only when they use Coupe's own tools and are
-- still connected. PT401 makes the API answer 401, so the agent asks the person
-- to connect again.
create or replace function private.allow_connected_agent()
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_agent() then
    return true;
  end if;
  if not private.has_save_key() then
    raise insufficient_privilege using message = 'Agents must use Coupe''s own tools.';
  end if;
  if not exists (
    select 1 from auth.sessions
    where id = (auth.jwt() ->> 'session_id')::uuid
      and user_id = auth.uid()
      and oauth_client_id = (auth.jwt() ->> 'client_id')::uuid
  ) then
    raise sqlstate 'PT401' using message = 'This agent is no longer connected.';
  end if;
  return true;
end;
$$;
revoke all on function private.allow_connected_agent() from public, anon;
grant execute on function private.allow_connected_agent() to authenticated;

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

-- Only signed-in people have rows. Every table here says so.
revoke all on public.bar_ingredients from public, anon;
grant select, insert, update, delete on public.bar_ingredients to authenticated;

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

drop policy if exists "Agents need Coupe's tools and a connection" on public.bar_ingredients;
create policy "Agents need Coupe's tools and a connection"
  on public.bar_ingredients as restrictive for all to authenticated
  using ((select private.allow_connected_agent()))
  with check ((select private.allow_connected_agent()));

-- What each person wants to buy. Moving something to the bar takes it off.
create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  normalized_name text not null,
  created_at timestamptz not null default now(),
  unique (user_id, normalized_name)
);

alter table public.shopping_items enable row level security;

revoke all on public.shopping_items from public, anon;
grant select, insert, delete on public.shopping_items to authenticated;

drop policy if exists "Users can view their own shopping list" on public.shopping_items;
create policy "Users can view their own shopping list"
  on public.shopping_items for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add to their own shopping list" on public.shopping_items;
create policy "Users can add to their own shopping list"
  on public.shopping_items for insert to authenticated
  with check (auth.uid() = user_id and (select private.require_save_key()));

drop policy if exists "Users can remove from their own shopping list" on public.shopping_items;
create policy "Users can remove from their own shopping list"
  on public.shopping_items for delete to authenticated
  using (auth.uid() = user_id and (select private.require_save_key()));

drop policy if exists "Agents can't use shopping lists" on public.shopping_items;
drop policy if exists "Agents need Coupe's tools and a connection" on public.shopping_items;
create policy "Agents need Coupe's tools and a connection"
  on public.shopping_items as restrictive for all to authenticated
  using ((select private.allow_connected_agent()))
  with check ((select private.allow_connected_agent()));

-- Takes an ingredient off the list once it is in the bar, however it got there,
-- in the same transaction. Runs with its own access, so it works for everyone
-- who can add to the bar.
create or replace function private.take_off_shopping_list()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shopping_items
  where user_id = new.user_id and normalized_name = new.normalized_name;
  return null;
end;
$$;
revoke all on function private.take_off_shopping_list() from public, anon, authenticated;

drop trigger if exists take_off_shopping_list on public.bar_ingredients;
create trigger take_off_shopping_list
  after insert on public.bar_ingredients
  for each row execute function private.take_off_shopping_list();

-- Which recipes each person has tried or marked as a favorite, with their own
-- rating and note.
create table if not exists public.recipe_marks (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  recipe_id text not null,
  tried boolean not null default false,
  favorite boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

-- What the person thought of the drink. Added later, so existing projects get
-- them too. The rules below cover every column.
alter table public.recipe_marks
  add column if not exists rating smallint check (rating between 1 and 5),
  add column if not exists note text not null default '' check (char_length(note) <= 500);

alter table public.recipe_marks enable row level security;

revoke all on public.recipe_marks from public, anon;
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

drop policy if exists "Agents can't use recipe marks" on public.recipe_marks;
drop policy if exists "Agents need Coupe's tools and a connection" on public.recipe_marks;
create policy "Agents need Coupe's tools and a connection"
  on public.recipe_marks as restrictive for all to authenticated
  using ((select private.allow_connected_agent()))
  with check ((select private.allow_connected_agent()));

-- Agents change marks, ratings, and notes one by one, so that each change can be
-- undone. Deleting a row would remove them all without a trace.
drop policy if exists "Agents can't delete recipe marks" on public.recipe_marks;
create policy "Agents can't delete recipe marks"
  on public.recipe_marks as restrictive for delete to authenticated
  using (not (select private.is_agent()));

-- Agents could once only read ratings and notes. This stopped them from more.
drop trigger if exists protect_ratings_and_notes on public.recipe_marks;
drop function if exists private.protect_ratings_and_notes();

-- What agents changed for each person, so they can check it and undo it.
create table if not exists public.agent_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_name text not null,
  action text not null check (action in ('added', 'removed')),
  name text not null,
  normalized_name text not null,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);

-- Added later. For a mark, both names hold the recipe's id.
alter table public.agent_changes
  add column if not exists kind text not null default 'bar'
    check (kind in ('bar', 'list', 'tried', 'favorite', 'rating', 'note')),
  -- Whether adding this to the bar took it off the shopping list.
  add column if not exists was_on_list boolean not null default false,
  -- The rating or note before and after the change, or null without one.
  add column if not exists old_value text,
  add column if not exists new_value text;

-- Existing projects have this rule without ratings and notes.
alter table public.agent_changes drop constraint if exists agent_changes_kind_check;
alter table public.agent_changes add constraint agent_changes_kind_check
  check (kind in ('bar', 'list', 'tried', 'favorite', 'rating', 'note'));

create index if not exists agent_changes_user_id_idx
  on public.agent_changes (user_id, created_at desc);
create index if not exists agent_changes_created_at_idx
  on public.agent_changes (created_at);

alter table public.agent_changes enable row level security;

-- Rows are only written by the triggers below.
revoke all on public.agent_changes from public, anon, authenticated;
grant select, update (undone_at) on public.agent_changes to authenticated;

drop policy if exists "Users can view their own agent changes" on public.agent_changes;
create policy "Users can view their own agent changes"
  on public.agent_changes for select to authenticated
  using (auth.uid() = user_id and created_at > now() - interval '30 days');

drop policy if exists "Users can undo their own agent changes" on public.agent_changes;
create policy "Users can undo their own agent changes"
  on public.agent_changes for update to authenticated
  using (auth.uid() = user_id and (select private.require_save_key()))
  with check (auth.uid() = user_id and (select private.require_save_key()));

drop policy if exists "Agents can't use agent changes" on public.agent_changes;
create policy "Agents can't use agent changes"
  on public.agent_changes as restrictive for all to authenticated
  using (not (select private.is_agent()))
  with check (not (select private.is_agent()));

-- The triggers below note every change that comes from an agent, in the same
-- transaction, so none can be saved without a note. Agents can make up to 1,000
-- changes a day to one account. PT429 makes the API answer 429.
drop function if exists private.save_agent_change(uuid, text, boolean, text, text, boolean);
create or replace function private.save_agent_change(
  person uuid, kind text, is_added boolean, name text, normalized_name text, was_on_list boolean,
  old_value text default null, new_value text default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- One at a time for each person, so the count is right.
  perform pg_advisory_xact_lock(hashtextextended('agent_changes ' || person, 0));
  if (
    select count(*) from public.agent_changes
    where user_id = person and created_at >= date_trunc('day', now(), 'UTC')
  ) >= 1000 then
    raise sqlstate 'PT429' using message = 'Agents can make no more changes today.';
  end if;

  insert into public.agent_changes
    (user_id, client_name, kind, action, name, normalized_name, was_on_list, old_value, new_value)
  values (
    person,
    coalesce(
      (select left(client_name, 100) from auth.oauth_clients
       where id = (auth.jwt() ->> 'client_id')::uuid),
      'An agent'
    ),
    kind,
    case when is_added then 'added' else 'removed' end,
    name,
    normalized_name,
    was_on_list,
    old_value,
    new_value
  );
end;
$$;
revoke all on function
  private.save_agent_change(uuid, text, boolean, text, text, boolean, text, text)
  from public, anon, authenticated;

create or replace function private.note_agent_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  changed record := case when tg_op = 'DELETE' then old else new end;
  is_bar boolean := tg_table_name = 'bar_ingredients';
begin
  -- What leaves the list because it got into the bar is part of that change.
  if private.is_agent() and (is_bar or pg_trigger_depth() = 1) then
    perform private.save_agent_change(
      changed.user_id,
      case when is_bar then 'bar' else 'list' end,
      tg_op = 'INSERT',
      changed.name,
      changed.normalized_name,
      is_bar and tg_op = 'INSERT' and exists (
        select 1 from public.shopping_items
        where user_id = changed.user_id and normalized_name = changed.normalized_name
      )
    );
  end if;
  return null;
end;
$$;
revoke all on function private.note_agent_change() from public, anon, authenticated;

-- Runs before take_off_shopping_list, because triggers run in the order of
-- their names. That is how it can tell what was on the list.
drop trigger if exists note_agent_change on public.bar_ingredients;
create trigger note_agent_change
  after insert or delete on public.bar_ingredients
  for each row execute function private.note_agent_change();

drop trigger if exists note_agent_change on public.shopping_items;
create trigger note_agent_change
  after insert or delete on public.shopping_items
  for each row execute function private.note_agent_change();

create or replace function private.note_agent_mark()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_agent() then
    -- For a new row, old is empty.
    if new.tried <> coalesce(old.tried, false) then
      perform private.save_agent_change(
        new.user_id, 'tried', new.tried, new.recipe_id, new.recipe_id, false
      );
    end if;
    if new.favorite <> coalesce(old.favorite, false) then
      perform private.save_agent_change(
        new.user_id, 'favorite', new.favorite, new.recipe_id, new.recipe_id, false
      );
    end if;
    if new.rating is distinct from old.rating then
      perform private.save_agent_change(
        new.user_id, 'rating', new.rating is not null, new.recipe_id, new.recipe_id, false,
        old.rating::text, new.rating::text
      );
    end if;
    if new.note <> coalesce(old.note, '') then
      perform private.save_agent_change(
        new.user_id, 'note', new.note <> '', new.recipe_id, new.recipe_id, false,
        nullif(old.note, ''), nullif(new.note, '')
      );
    end if;
  end if;
  return null;
end;
$$;
revoke all on function private.note_agent_mark() from public, anon, authenticated;

drop trigger if exists note_agent_mark on public.recipe_marks;
create trigger note_agent_mark
  after insert or update on public.recipe_marks
  for each row execute function private.note_agent_mark();

-- Puts one thing back the way it was before an agent changed it. It runs with
-- the person's own access, so the policies above apply.
create or replace function public.undo_agent_change(change_id uuid)
returns void language plpgsql set search_path = '' as $$
declare
  change public.agent_changes;
begin
  -- A rating or note that was changed again since stays, so nothing newer is lost.
  update public.agent_changes as changed set undone_at = now()
  where id = change_id and undone_at is null and (
    kind not in ('rating', 'note') or exists (
      select 1 from public.recipe_marks as marks
      where marks.user_id = auth.uid() and marks.recipe_id = changed.normalized_name
        and changed.new_value is not distinct from
          case changed.kind when 'rating' then marks.rating::text else nullif(marks.note, '') end
    )
  )
  returning * into change;

  if change.kind = 'bar' and change.action = 'added' then
    delete from public.bar_ingredients
    where user_id = auth.uid() and normalized_name = change.normalized_name;
  elsif change.kind = 'bar' then
    insert into public.bar_ingredients (name, normalized_name)
    values (change.name, change.normalized_name)
    on conflict (user_id, normalized_name) do nothing;
  elsif change.kind = 'list' and change.action = 'added' then
    delete from public.shopping_items
    where user_id = auth.uid() and normalized_name = change.normalized_name;
  elsif change.kind = 'tried' then
    insert into public.recipe_marks (recipe_id, tried)
    values (change.normalized_name, change.action = 'removed')
    on conflict (user_id, recipe_id) do update set tried = excluded.tried;
  elsif change.kind = 'favorite' then
    insert into public.recipe_marks (recipe_id, favorite)
    values (change.normalized_name, change.action = 'removed')
    on conflict (user_id, recipe_id) do update set favorite = excluded.favorite;
  elsif change.kind = 'rating' then
    update public.recipe_marks set rating = change.old_value::smallint
    where user_id = auth.uid() and recipe_id = change.normalized_name;
  elsif change.kind = 'note' then
    update public.recipe_marks set note = coalesce(change.old_value, '')
    where user_id = auth.uid() and recipe_id = change.normalized_name;
  end if;

  if change.was_on_list or (change.kind = 'list' and change.action = 'removed') then
    insert into public.shopping_items (name, normalized_name)
    values (change.name, change.normalized_name)
    on conflict (user_id, normalized_name) do nothing;
  end if;
end;
$$;
revoke all on function public.undo_agent_change(uuid) from public, anon;
grant execute on function public.undo_agent_change(uuid) to authenticated;

-- Supabase adds this function to some projects, to switch on row level security for
-- new tables. An event trigger runs it, so nobody has to call it.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;

-- Deletes what agents changed from the record after 30 days, every night.
create extension if not exists pg_cron;
select cron.schedule(
  'delete-old-agent-changes',
  '15 4 * * *',
  $$delete from public.agent_changes where created_at < now() - interval '30 days'$$
);
