-- Linden PCOS Companion — Supabase Postgres Schema (Optional Zero-Knowledge Sync)
-- Run this in your Supabase SQL Editor before enabling cloud sync in the app.
-- All tables enforce Row-Level Security (RLS) so each user can only access their own rows.

create extension if not exists pgcrypto;

-- Primary zero-knowledge encrypted backup table used by Linden's sync adapter.
-- When passphrase encryption is enabled, `payload_ciphertext` stores AES-256-GCM ciphertext
-- encrypted strictly on-device before upload.
create table if not exists public.linden_user_backups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  schema_version integer not null default 1,
  encrypted boolean not null default true,
  payload_ciphertext text not null,
  client_updated_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.linden_user_backups enable row level security;

drop policy if exists "Users read own backup" on public.linden_user_backups;
create policy "Users read own backup"
  on public.linden_user_backups
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own backup" on public.linden_user_backups;
create policy "Users insert own backup"
  on public.linden_user_backups
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update own backup" on public.linden_user_backups;
create policy "Users update own backup"
  on public.linden_user_backups
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own backup" on public.linden_user_backups;
create policy "Users delete own backup"
  on public.linden_user_backups
  for delete
  using (auth.uid() = user_id);

-- Optional normalized tables if you later add a clinician read-only portal or analytics jobs.
create table if not exists public.linden_lab_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  panel_date date not null,
  marker text not null,
  value double precision not null,
  unit text not null,
  ref_min double precision,
  ref_max double precision,
  source text,
  note text,
  created_at timestamptz not null default now()
);

alter table public.linden_lab_results enable row level security;

drop policy if exists "Users manage own labs" on public.linden_lab_results;
create policy "Users manage own labs"
  on public.linden_lab_results
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists idx_linden_labs_user_date
  on public.linden_lab_results (user_id, panel_date desc);
