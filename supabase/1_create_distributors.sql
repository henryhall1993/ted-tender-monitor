-- Step 1: run BEFORE testing the preview (safe to run on the live database).
-- Creates the distributors table and adds alert columns to manufacturers.
-- Paste into Supabase > SQL Editor > New query, then click Run.

create table if not exists public.distributors (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  company_name       text not null,
  contact_name       text,
  contact_email      text not null,
  countries          text[] not null default '{}',
  brands             text,
  product_description text,
  cpv_codes          text[] not null default '{}',
  keywords           text[] not null default '{}',
  category_summary   text,
  dashboard_token    text not null unique,
  plan               text not null default 'pilot_pro',
  alerts_enabled     boolean not null default true,
  last_alert_at      timestamptz
);

-- Only the website's server (secret key) may read or write distributors.
alter table public.distributors enable row level security;

alter table public.manufacturers add column if not exists alerts_enabled boolean not null default true;
alter table public.manufacturers add column if not exists last_alert_at timestamptz;
