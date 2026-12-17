-- =====================================================================
-- Golden Hour · Migration 2 · Reference geography & hospital intelligence
-- =====================================================================
set search_path = public, extensions;

-- ---------------------------------------------------------------------
-- Reference geography (REAL public data: OpenStreetMap, ODbL)
-- ---------------------------------------------------------------------
create table public.wards (
  code text primary key,                       -- 'K/E'
  name text not null,                          -- 'K/E Ward'
  zone text,
  boundary geography(MultiPolygon, 4326),
  centroid geography(Point, 4326),
  provenance public.data_provenance not null default 'real',
  source_name text,
  source_ref text,
  retrieved_at timestamptz
);
create index wards_boundary_gix on public.wards using gist (boundary);

create table public.localities (
  id bigserial primary key,
  name text not null,
  place_type text,
  ward_code text references public.wards (code) on delete set null,
  location geography(Point, 4326) not null,
  provenance public.data_provenance not null default 'real',
  source_ref text
);
create index localities_location_gix on public.localities using gist (location);
create index localities_name_trgm on public.localities using gin (name gin_trgm_ops);

create table public.road_corridors (
  key text primary key,                        -- 'weh', 'eeh', 'lbs', 'jvlr', ...
  name text not null,
  geom geography(MultiLineString, 4326),
  length_km numeric,
  provenance public.data_provenance not null default 'real',
  source_name text,
  retrieved_at timestamptz
);
create index road_corridors_geom_gix on public.road_corridors using gist (geom);

-- ---------------------------------------------------------------------
-- Capability catalog (facilities, beds, specialists, equipment)
-- ---------------------------------------------------------------------
create table public.capability_catalog (
  key text primary key,
  label text not null,
  kind text not null check (kind in ('facility', 'bed', 'specialist', 'equipment')),
  description text,
  sort_order int not null default 100
);

-- ---------------------------------------------------------------------
-- Hospitals
-- ---------------------------------------------------------------------
create table public.hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text,
  address text,
  ward_code text references public.wards (code) on delete set null,
  locality text,
  location geography(Point, 4326) not null,
  location_provenance public.data_provenance not null default 'real',
  hospital_type public.hospital_type not null default 'unknown',
  hospital_type_provenance public.data_provenance not null default 'manual',
  phone text,
  organization_id uuid references public.organizations (id) on delete set null,
  source_name text,
  source_ref text,
  source_retrieved_at timestamptz,
  receiving_status public.receiving_status not null default 'unknown',
  receiving_status_note text,
  receiving_status_provenance public.data_provenance not null default 'unknown',
  receiving_status_updated_at timestamptz,
  data_feed_type text not null default 'none' check (data_feed_type in ('live_integration', 'manual', 'simulated', 'none')),
  sim_feed_state text not null default 'none' check (sim_feed_state in ('online', 'offline', 'none')),
  sim_pinned boolean not null default false,
  verification_status text not null default 'unverified' check (verification_status in ('verified', 'unverified', 'pending')),
  freshness_threshold_minutes int not null default 30 check (freshness_threshold_minutes between 5 and 1440),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index hospitals_location_gix on public.hospitals using gist (location);
create index hospitals_ward_idx on public.hospitals (ward_code);
create index hospitals_name_trgm on public.hospitals using gin (name gin_trgm_ops);
create trigger hospitals_updated_at before update on public.hospitals
  for each row execute function public.tg_set_updated_at();

-- Facility-level capabilities that can change in real time (e.g. cath lab running).
create table public.hospital_capabilities (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  capability_key text not null references public.capability_catalog (key),
  status public.availability_status not null default 'unknown',
  note text,
  provenance public.data_provenance not null default 'unknown',
  verified boolean not null default false,
  reported_by uuid references auth.users (id) on delete set null,
  reported_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (hospital_id, capability_key)
);

-- Countable bed resources.
create table public.hospital_resources (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  resource_key text not null references public.capability_catalog (key),
  available_count int check (available_count >= 0),
  total_count int check (total_count >= 0),
  provenance public.data_provenance not null default 'unknown',
  verified boolean not null default false,
  note text,
  reported_by uuid references auth.users (id) on delete set null,
  reported_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (hospital_id, resource_key),
  check (available_count is null or total_count is null or available_count <= total_count)
);

create table public.hospital_specialists (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  specialty_key text not null references public.capability_catalog (key),
  status public.specialist_status not null default 'unknown',
  on_duty_count int check (on_duty_count >= 0),
  provenance public.data_provenance not null default 'unknown',
  verified boolean not null default false,
  note text,
  reported_by uuid references auth.users (id) on delete set null,
  reported_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (hospital_id, specialty_key)
);

create table public.hospital_equipment (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  equipment_key text not null references public.capability_catalog (key),
  status public.equipment_status not null default 'unknown',
  available_count int check (available_count >= 0),
  total_count int check (total_count >= 0),
  provenance public.data_provenance not null default 'unknown',
  verified boolean not null default false,
  note text,
  reported_by uuid references auth.users (id) on delete set null,
  reported_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (hospital_id, equipment_key)
);

-- Field-level change history (who, what, when, previous, new, verified).
create table public.hospital_update_log (
  id bigserial primary key,
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  table_name text not null,
  item_key text not null,
  old_value jsonb,
  new_value jsonb,
  provenance public.data_provenance,
  verified boolean,
  changed_by uuid references auth.users (id) on delete set null,
  changed_by_label text,
  reason text,
  changed_at timestamptz not null default now()
);
create index hospital_update_log_idx on public.hospital_update_log (hospital_id, changed_at desc);

create table public.hospital_readiness_snapshots (
  id bigserial primary key,
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  captured_at timestamptz not null default now(),
  overall_level public.readiness_level not null,
  icu_available int,
  icu_total int,
  specialists_available int,
  summary jsonb not null default '{}',
  reason text not null default 'scheduled',
  provenance public.data_provenance not null default 'unknown'
);
create index hospital_readiness_snapshots_idx on public.hospital_readiness_snapshots (hospital_id, captured_at desc);
create index hospital_readiness_snapshots_time_idx on public.hospital_readiness_snapshots (captured_at desc);

create table public.hospital_users (
  user_id uuid not null references auth.users (id) on delete cascade,
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  primary key (user_id, hospital_id)
);
create index hospital_users_hospital_idx on public.hospital_users (hospital_id);

create table public.ambulance_operator_users (
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, organization_id)
);

alter table public.user_invitations
  add constraint user_invitations_hospital_fk foreign key (hospital_id) references public.hospitals (id) on delete cascade;

-- ---------------------------------------------------------------------
-- Configurable requirement templates per emergency category.
-- DEFAULT templates are NOT clinically validated. They must be reviewed by
-- medical stakeholders; dispatch staff confirm requirements per case.
-- ---------------------------------------------------------------------
create table public.requirement_templates (
  id uuid primary key default gen_random_uuid(),
  category public.emergency_category not null,
  capability_key text not null references public.capability_catalog (key),
  requirement_level text not null check (requirement_level in ('essential', 'desirable')),
  min_quantity int not null default 1 check (min_quantity >= 1),
  rationale text,
  validation_status text not null default 'default_unvalidated'
    check (validation_status in ('default_unvalidated', 'validated', 'retired')),
  validated_by text,
  validated_at timestamptz,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (category, capability_key)
);
create trigger requirement_templates_updated_at before update on public.requirement_templates
  for each row execute function public.tg_set_updated_at();

-- my_hospital_ids: hospitals the current user is linked to (for RLS).
create or replace function public.my_hospital_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select hu.hospital_id from public.hospital_users hu
  join public.profiles p on p.id = hu.user_id
  where hu.user_id = (select auth.uid()) and p.is_active;
$$;

create or replace function public.is_hospital_user_of(p_hospital uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(array['hospital_admin', 'hospital_emergency_team']::public.app_role[])
     and exists (select 1 from public.my_hospital_ids() h where h = p_hospital);
$$;

-- ---------------------------------------------------------------------
-- Change logging for hospital readiness tables
-- ---------------------------------------------------------------------
create or replace function public.tg_hospital_item_log()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_key text;
  v_old jsonb;
  v_new jsonb;
begin
  v_key := coalesce(
    to_jsonb(new) ->> 'capability_key', to_jsonb(new) ->> 'resource_key',
    to_jsonb(new) ->> 'specialty_key', to_jsonb(new) ->> 'equipment_key');
  v_new := to_jsonb(new) - array['id', 'hospital_id', 'updated_at', 'reported_by'];
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old) - array['id', 'hospital_id', 'updated_at', 'reported_by'];
    -- Ignore pure heartbeat updates (only reported_at changed) to keep history meaningful.
    if (v_old - 'reported_at') = (v_new - 'reported_at') then
      return new;
    end if;
  end if;
  insert into public.hospital_update_log (hospital_id, table_name, item_key, old_value, new_value,
    provenance, verified, changed_by, changed_by_label, reason)
  values (new.hospital_id, tg_table_name, v_key, v_old, v_new,
    new.provenance, new.verified, auth.uid(), public.actor_label(auth.uid()),
    coalesce(current_setting('golden_hour.change_reason', true), case when auth.uid() is null then 'system' else 'user_update' end));
  return new;
end $$;

create trigger hospital_capabilities_log after insert or update on public.hospital_capabilities
  for each row execute function public.tg_hospital_item_log();
create trigger hospital_resources_log after insert or update on public.hospital_resources
  for each row execute function public.tg_hospital_item_log();
create trigger hospital_specialists_log after insert or update on public.hospital_specialists
  for each row execute function public.tg_hospital_item_log();
create trigger hospital_equipment_log after insert or update on public.hospital_equipment
  for each row execute function public.tg_hospital_item_log();

create trigger hospital_capabilities_updated_at before update on public.hospital_capabilities
  for each row execute function public.tg_set_updated_at();
create trigger hospital_resources_updated_at before update on public.hospital_resources
  for each row execute function public.tg_set_updated_at();
create trigger hospital_specialists_updated_at before update on public.hospital_specialists
  for each row execute function public.tg_set_updated_at();
create trigger hospital_equipment_updated_at before update on public.hospital_equipment
  for each row execute function public.tg_set_updated_at();
