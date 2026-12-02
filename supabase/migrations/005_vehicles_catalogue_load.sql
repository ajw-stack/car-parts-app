-- ============================================================
-- Stage 5: make public.vehicles fit the master catalogue CSV (706) before its first load.
--   * year_from may be blank: build dates with no source are left blank, never guessed.
--   * engine_kw / motor kW hold half-kilowatt figures (e.g. 97.5).
--   * seats holds ranges such as "5 to 8".
--   * The old unique index covered only 9 of the 12 row-rule dimensions (it ignored
--     kW, drive, transmission, seats, dates by month...), so real rows collided. Dropped;
--     duplicate checking is done in the CSV pipeline against the full row rule.
--   * size_class added (Patch 705 Q3).
-- ============================================================

alter table public.vehicles alter column year_from drop not null;

alter table public.vehicles alter column engine_kw      type numeric using engine_kw::numeric;
alter table public.vehicles alter column front_motor_kw type numeric using front_motor_kw::numeric;
alter table public.vehicles alter column rear_motor_kw  type numeric using rear_motor_kw::numeric;

alter table public.vehicles alter column seats type text using seats::text;

drop index if exists public.unique_vehicle;

alter table public.vehicles add column if not exists size_class text;

create index if not exists vehicles_make_model_idx on public.vehicles (make, model);
create index if not exists vehicles_years_idx      on public.vehicles (year_from, year_to);
