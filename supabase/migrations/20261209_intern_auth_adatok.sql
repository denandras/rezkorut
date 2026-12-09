-- Intern auth users + the Adatok (contract data) subpage.
--
-- Roles live in `intern_users`, keyed by lower-cased email. `person_id` links a
-- user to the Próbarend person row, so "my own data" is a foreign key, never a
-- name match. Contract data lives in a jsonb column so the field list can move
-- without a migration; the app owns the field definitions
-- (lib/contract-fields.ts).
--
-- House rule for band data: RLS on, no anon policies, service-role only, and
-- every read/write goes through a session-checked route.

create table if not exists public.intern_users (
  email        text primary key,
  role         text not null default 'member' check (role in ('admin', 'member')),
  person_id    uuid references public.sched_people(id) on delete set null,
  display_name text,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  last_login_at timestamptz
);

alter table public.intern_users enable row level security;
revoke all on public.intern_users from anon, authenticated;

create table if not exists public.intern_contract_data (
  person_id  uuid primary key references public.sched_people(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.intern_contract_data enable row level security;
revoke all on public.intern_contract_data from anon, authenticated;

-- Per-user "hide this person from my view". The existing sched_people.visible
-- column is a GLOBAL switch and stays admin-only; this table is the personal
-- one, so one member hiding someone never hides them for the band.
create table if not exists public.sched_hidden (
  user_email text not null,
  person_id  uuid not null references public.sched_people(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_email, person_id)
);

alter table public.sched_hidden enable row level security;
revoke all on public.sched_hidden from anon, authenticated;
