-- Regulatory register: run BEFORE testing the preview (safe on the live database).
-- Creates the products and documents tables used by the readiness checklists.
-- Paste into Supabase > SQL Editor > New query, then click Run.

create table if not exists public.products (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  manufacturer_id   text not null,
  name              text not null,
  model             text,
  category          text,
  intended_use      text not null default 'research',
  has_batteries     boolean not null default false,
  has_radio         boolean not null default false,
  eccn              text,
  manual_languages  text[] not null default '{}',
  standards         text,
  notes             text
);
create index if not exists products_manufacturer_idx on public.products (manufacturer_id);

create table if not exists public.documents (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  owner_type        text not null check (owner_type in ('manufacturer', 'distributor')),
  owner_id          text not null,
  product_id        uuid references public.products (id) on delete cascade,
  doc_type          text not null,
  market            text,
  number            text,
  issuer            text,
  issued_on         date,
  expires_on        date,
  notes             text,
  reminder_sent_at  timestamptz
);
create index if not exists documents_owner_idx on public.documents (owner_type, owner_id);

-- Only the website's server (secret key) may read or write these tables.
alter table public.products enable row level security;
alter table public.documents enable row level security;
