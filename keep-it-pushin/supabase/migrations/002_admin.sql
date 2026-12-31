-- Admin access, payments, receipts, and final pricing.
-- Apply after 001_booking_requests.sql.
-- Only the admin email can read or update booking data and room photos.
-- The check lives in the database. The admin page alone is not the lock.

create table if not exists public.admins (
  email text primary key,
  created_at timestamptz not null default now()
);

insert into public.admins (email)
values ('keepitpushincleaningservices@gmail.com')
on conflict (email) do nothing;

alter table public.admins enable row level security;
alter table public.admins force row level security;
revoke all on table public.admins from anon, authenticated, public;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
  and auth.uid() is not null;
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter table public.booking_requests
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists location_fee numeric(10, 2),
  add column if not exists final_total numeric(10, 2),
  add column if not exists room_prices jsonb not null default '{}'::jsonb,
  add column if not exists work_started_at timestamptz,
  add column if not exists evaluated_at timestamptz,
  add column if not exists admin_notes text;

alter table public.booking_requests
  drop constraint if exists booking_requests_status_check;
alter table public.booking_requests
  add constraint booking_requests_status_check
  check (status in ('new', 'deposit_paid', 'evaluated', 'balance_paid', 'completed', 'cancelled', 'no_show'));

create index if not exists booking_requests_created_at_idx
  on public.booking_requests (created_at desc);
create index if not exists booking_requests_preferred_time_idx
  on public.booking_requests (preferred_time);
create index if not exists booking_requests_status_idx
  on public.booking_requests (status);
create index if not exists booking_requests_phone_idx
  on public.booking_requests (phone);
create index if not exists booking_requests_name_idx
  on public.booking_requests (name);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.booking_requests (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_on date not null default (timezone('America/New_York', now()))::date,
  kind text not null check (kind in ('deposit', 'location_fee', 'balance')),
  method text not null check (method in ('stripe', 'venmo', 'cash', 'check', 'ach')),
  amount numeric(10, 2) not null check (amount >= 0),
  notes text
);

create index if not exists payments_booking_id_idx on public.payments (booking_id);
create index if not exists payments_paid_on_idx on public.payments (paid_on desc);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.booking_requests (id),
  payment_id uuid references public.payments (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  issued_on date not null default (timezone('America/New_York', now()))::date,
  receipt_number text not null unique,
  kind text not null check (kind in ('payment', 'invoice')),
  payload jsonb not null default '{}'::jsonb
);

create index if not exists receipts_booking_id_idx on public.receipts (booking_id);
create index if not exists receipts_issued_on_idx on public.receipts (issued_on desc);
create index if not exists receipts_payment_id_idx on public.receipts (payment_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists booking_requests_set_updated_at on public.booking_requests;
create trigger booking_requests_set_updated_at
  before update on public.booking_requests
  for each row execute function public.set_updated_at();

drop trigger if exists payments_set_updated_at on public.payments;
create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

drop trigger if exists receipts_set_updated_at on public.receipts;
create trigger receipts_set_updated_at
  before update on public.receipts
  for each row execute function public.set_updated_at();

alter table public.payments enable row level security;
alter table public.payments force row level security;
alter table public.receipts enable row level security;
alter table public.receipts force row level security;

revoke all on table public.payments from anon, authenticated, public;
revoke all on table public.receipts from anon, authenticated, public;
grant select, update on table public.booking_requests to authenticated;
grant select, insert, update on table public.payments to authenticated;
grant select, insert, update on table public.receipts to authenticated;

drop policy if exists "admin can read booking requests" on public.booking_requests;
create policy "admin can read booking requests"
  on public.booking_requests
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "admin can update booking requests" on public.booking_requests;
create policy "admin can update booking requests"
  on public.booking_requests
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin can read payments" on public.payments;
create policy "admin can read payments"
  on public.payments
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "admin can insert payments" on public.payments;
create policy "admin can insert payments"
  on public.payments
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "admin can update payments" on public.payments;
create policy "admin can update payments"
  on public.payments
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin can read receipts" on public.receipts;
create policy "admin can read receipts"
  on public.receipts
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "admin can insert receipts" on public.receipts;
create policy "admin can insert receipts"
  on public.receipts
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "admin can update receipts" on public.receipts;
create policy "admin can update receipts"
  on public.receipts
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin can read room photos" on storage.objects;
create policy "admin can read room photos"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'room-photos' and public.is_admin());

-- Public insert policies from 001 stay in place.
-- anon still cannot select, update, or delete booking rows or photos.
-- Signed photo URLs require the admin select policy above.
