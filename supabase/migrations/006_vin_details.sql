-- ============================================================
-- Stage 6: vin_details — "Additional VIN details".
-- Precise facts saved for ONE exact VIN (e.g. from a build/warranty record):
-- the maker's description, model code, colour, dates, engine number.
-- Every field except the VIN is optional — a record may hold only a colour.
-- When that exact VIN is decoded, /api/vin/decode returns these alongside
-- the decoder's own result. Vehicle facts only — never owner details.
-- Reads for customers happen only through the gated decode API (service role);
-- only admins can read or write the table directly.
-- ============================================================

create table if not exists public.vin_details (
  vin              text        primary key check (vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  description      text,          -- maker's own wording, e.g. 'JAECOO J5 EV Summit FWD'
  model_code       text,          -- e.g. 'J5BEVEX+0C'
  colour           text,          -- e.g. 'Stormy Blue'
  paint_code       text,
  build_date       text check (build_date ~ '^\d{4}-\d{2}(-\d{2})?$'),       -- 'YYYY-MM' (build plate month) or 'YYYY-MM-DD'; never a made-up day
  compliance_date  text check (compliance_date ~ '^\d{4}-\d{2}(-\d{2})?$'),  -- same
  warranty_start   date,
  engine_number    text,
  extra            jsonb       not null default '[]'::jsonb,  -- any other precise detail: [{"label": "...", "value": "..."}]
  source           text,          -- where it came from (admin only, not shown to customers)
  notes            text,          -- admin only
  created_by       uuid        references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint vin_details_extra_is_array check (jsonb_typeof(extra) = 'array')
);

alter table public.vin_details enable row level security;

drop policy if exists "vin_details_admin_all" on public.vin_details;
create policy "vin_details_admin_all" on public.vin_details for all
  using (public.user_has_role('admin')) with check (public.user_has_role('admin'));
