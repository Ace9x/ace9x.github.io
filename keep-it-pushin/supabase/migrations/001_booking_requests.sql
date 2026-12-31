-- Keep It Pushin booking requests and private room photos.
-- Apply this file in the Supabase SQL editor. Do not add secret keys here.
-- Public clients may insert a request and upload photos. They cannot read,
-- update, or delete booking rows or photo files.

create extension if not exists pgcrypto;

create table if not exists public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  phone text not null,
  email text,
  address text not null,
  preferred_time text,
  rooms jsonb not null default '[]'::jsonb,
  estimate text,
  notes text,
  sms_opt_in boolean not null default false,
  status text not null default 'new'
);

comment on table public.booking_requests is
  'Booking requests from the public site. Anonymous clients can insert only.';

alter table public.booking_requests enable row level security;
alter table public.booking_requests force row level security;

revoke all on table public.booking_requests from anon, authenticated, public;
grant insert on table public.booking_requests to anon, authenticated;

drop policy if exists "anon can insert booking requests" on public.booking_requests;
create policy "anon can insert booking requests"
  on public.booking_requests
  for insert
  to anon, authenticated
  with check (
    status = 'new'
    and char_length(name) between 1 and 120
    and char_length(phone) between 7 and 40
    and char_length(address) between 1 and 240
  );

-- No select, update, or delete policy for anon. Inserts do not return rows.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'room-photos',
  'room-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Path must be booking_id/room/filename. No public read.
drop policy if exists "anon can upload room photos" on storage.objects;
create policy "anon can upload room photos"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'room-photos'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    and (storage.foldername(name))[2] ~ '^(bathroom|kitchen|living|hallway|bedroom)(-[1-6])?$'
    and coalesce(array_length(storage.foldername(name), 1), 0) = 2
    and storage.filename(name) ~ '^[A-Za-z0-9._-]+$'
  );

-- Intentionally no select, update, or delete policies for room-photos.
