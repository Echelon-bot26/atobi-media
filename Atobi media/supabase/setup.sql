-- ============================================================
-- ATOBI MEDIA — one-time Supabase setup
-- Run this ONCE in the Supabase SQL Editor of the NEW project.
-- It creates: portfolio table, storage bucket, and security policies.
-- The admin user is created in the Supabase dashboard — never put a
-- password in this file (Vercel serves every file in the project root).
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- table ----------
create table if not exists public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'event'
    check (category in ('wedding', 'event', 'portrait', 'corporate')),
  media_type text not null default 'image'
    check (media_type in ('image', 'video')),
  media_url text not null,
  poster_url text,
  storage_path text,
  caption text,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists portfolio_items_published_idx
  on public.portfolio_items (is_published, sort_order, created_at desc);

create or replace function public.portfolio_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists portfolio_items_touch on public.portfolio_items;
create trigger portfolio_items_touch
  before update on public.portfolio_items
  for each row execute function public.portfolio_touch_updated_at();

-- ---------- admin check ----------
-- Only the service role can set app_metadata, so nobody can self-promote.
-- A dedicated claim keeps this separate from any other admin on the project.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'portfolio_admin') = 'true', false);
$$;

alter table public.portfolio_items enable row level security;

drop policy if exists "portfolio public read" on public.portfolio_items;
create policy "portfolio public read" on public.portfolio_items
  for select to anon, authenticated
  using (is_published or public.is_admin());

drop policy if exists "portfolio admin insert" on public.portfolio_items;
create policy "portfolio admin insert" on public.portfolio_items
  for insert to authenticated with check (public.is_admin());

drop policy if exists "portfolio admin update" on public.portfolio_items;
create policy "portfolio admin update" on public.portfolio_items
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "portfolio admin delete" on public.portfolio_items;
create policy "portfolio admin delete" on public.portfolio_items
  for delete to authenticated using (public.is_admin());

-- ---------- storage bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio', 'portfolio', true, 52428800,
  array['image/jpeg','image/png','image/webp','image/avif','image/gif',
        'video/mp4','video/quicktime','video/webm'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "portfolio media public read" on storage.objects;
create policy "portfolio media public read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'portfolio');

drop policy if exists "portfolio media admin insert" on storage.objects;
create policy "portfolio media admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio' and public.is_admin());

drop policy if exists "portfolio media admin update" on storage.objects;
create policy "portfolio media admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'portfolio' and public.is_admin());

drop policy if exists "portfolio media admin delete" on storage.objects;
create policy "portfolio media admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio' and public.is_admin());

-- ---------- admin user ----------
-- The panel asks for a 6-digit code only. The email is hidden and hard-coded
-- in js/supabase-config.js; the account password IS that code.
-- Create the account in the Supabase dashboard:
--   Authentication → Users → Add user → atobimedia@gmail.com
--   Set its password to the chosen 6-digit code.
-- Then grant the portfolio-admin claim (skip if already set):
--
-- update auth.users
--    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
--                            || '{"portfolio_admin": true}'::jsonb
--  where email = 'atobimedia@gmail.com';
--
-- The admin must sign out and back in once for the claim to reach the JWT.
-- Keep the code safe in a password manager, never in this repository.

-- ---------- verify ----------
-- select count(*) as items from public.portfolio_items;
-- select id, name, public from storage.buckets where name = 'portfolio';
-- select email, raw_app_meta_data from auth.users where email = 'atobimedia@gmail.com';
