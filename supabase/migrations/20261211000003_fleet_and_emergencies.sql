-- =====================================================================
-- Golden Hour · Migration 3 · Ambulance fleet & emergency lifecycle
-- =====================================================================
set search_path = public, extensions;

-- ---------------------------------------------------------------------
-- Ambulances
-- ---------------------------------------------------------------------
create table public.ambulances (
  id uuid primary key default gen_random_uuid(),
  call_sign text not null unique,
  registration text,
  operator_id uuid references public.organizations (id) on delete set null,
  vehicle_category public.vehicle_category not null,
  equipment text[] not null default '{}',
  status public.ambulance_status not null default 'available',
  status_note text,
  base_name text,
  base_location geography(Point, 4326),
  last_location geography(Point, 4326),
  last_location_at timestamptz,
  last_location_source public.data_provenance,
  last_location_accuracy_m numeric,
  gps_status text not null default 'unknown' check (gps_status in ('ok', 'degraded', 'lost', 'unknown')),
  current_case_id uuid,
  is_simulated boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ambulances_status_idx on public.ambulances (status);
create index ambulances_location_gix on public.ambulances using gist (last_location);
create trigger ambulances_updated_at before update on public.ambulances
  for each row execute function public.tg_set_updated_at();

create table public.ambulance_crews (
  id uuid primary key default gen_random_uuid(),
  ambulance_id uuid not null references public.ambulances (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  member_name text not null,
  crew_role text not null check (crew_role in ('paramedic', 'emt', 'driver', 'doctor', 'nurse')),
  phone text,
  is_active boolean not null default true,
  shift_start timestamptz,
  shift_end timestamptz,
  created_at timestamptz not null default now()
);
create index ambulance_crews_ambulance_idx on public.ambulance_crews (ambulance_id);
create index ambulance_crews_user_idx on public.ambulance_crews (user_id);

alter table public.user_invitations
  add constraint user_invitations_ambulance_fk foreign key (ambulance_id) references public.ambulances (id) on delete cascade;

create table public.ambulance_locations (
  id bigserial primary key,
  ambulance_id uuid not null references public.ambulances (id) on delete cascade,
  location geography(Point, 4326) not null,
  recorded_at timestamptz not null default now(),
  received_at timestamptz not null default now(),
  speed_kmh numeric,
  heading numeric,
  accuracy_m numeric,
  source public.data_provenance not null,
  case_id uuid
);
create index ambulance_locations_idx on public.ambulance_locations (ambulance_id, recorded_at desc);

create table public.ambulance_status_history (
  id bigserial primary key,
  ambulance_id uuid not null references public.ambulances (id) on delete cascade,
  from_status public.ambulance_status,
  to_status public.ambulance_status not null,
  case_id uuid,
  changed_by uuid references auth.users (id) on delete set null,
  changed_by_label text,
  note text,
  changed_at timestamptz not null default now()
);
create index ambulance_status_history_idx on public.ambulance_status_history (ambulance_id, changed_at desc);

create or replace function public.my_ambulance_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select ac.ambulance_id from public.ambulance_crews ac
  join public.profiles p on p.id = ac.user_id
  where ac.user_id = (select auth.uid()) and ac.is_active and p.is_active;
$$;

-- ---------------------------------------------------------------------
-- Emergency cases
-- ---------------------------------------------------------------------
create sequence public.case_number_seq;

create table public.emergency_cases (
  id uuid primary key default gen_random_uuid(),
  case_number text not null unique,
  status public.case_status not null default 'NEW',
  previous_status public.case_status,
  category public.emergency_category not null,
  acuity text not null default 'unknown' check (acuity in ('critical', 'serious', 'stable', 'unknown')),
  incident_location geography(Point, 4326) not null,
  incident_address text,
  incident_landmark text,
  ward_code text references public.wards (code) on delete set null,
  locality text,
  location_source text not null default 'map_pick'
    check (location_source in ('map_pick', 'address_search', 'coordinates', 'device_gps', 'seed')),
  location_confirmed boolean not null default false,
  patient_age_years int check (patient_age_years between 0 and 125),
  patient_age_group text not null default 'unknown'
    check (patient_age_group in ('neonate', 'infant', 'child', 'adolescent', 'adult', 'older_adult', 'unknown')),
  patient_sex text not null default 'unknown' check (patient_sex in ('female', 'male', 'other', 'unknown')),
  description text,
  reported_symptoms text[] not null default '{}',
  observations text,
  ambulance_requirement public.vehicle_category,
  requirements_confirmed boolean not null default false,
  requirements_confirmed_by uuid references auth.users (id) on delete set null,
  requirements_confirmed_at timestamptz,
  destination_hospital_id uuid references public.hospitals (id) on delete set null,
  destination_approved_by uuid references auth.users (id) on delete set null,
  destination_approved_at timestamptz,
  current_ambulance_id uuid references public.ambulances (id) on delete set null,
  current_eta_at timestamptz,
  scene_eta_at timestamptz,
  eta_updated_at timestamptz,
  is_simulated boolean not null default false,
  provenance public.data_provenance not null default 'manual',
  review_reason text,
  cancel_reason text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- lifecycle milestones (denormalised for analytics; maintained by transition functions)
  triaged_at timestamptz,
  matching_started_at timestamptz,
  hospital_selected_at timestamptz,
  ambulance_assigned_at timestamptz,
  en_route_scene_at timestamptz,
  at_scene_at timestamptz,
  patient_onboard_at timestamptz,
  en_route_hospital_at timestamptz,
  arrived_hospital_at timestamptz,
  handoff_completed_at timestamptz,
  closed_at timestamptz,
  cancelled_at timestamptz
);
create index emergency_cases_status_idx on public.emergency_cases (status);
create index emergency_cases_created_idx on public.emergency_cases (created_at desc);
create index emergency_cases_category_idx on public.emergency_cases (category, created_at desc);
create index emergency_cases_ward_idx on public.emergency_cases (ward_code, created_at desc);
create index emergency_cases_dest_idx on public.emergency_cases (destination_hospital_id);
create index emergency_cases_amb_idx on public.emergency_cases (current_ambulance_id);
create index emergency_cases_location_gix on public.emergency_cases using gist (incident_location);
create index emergency_cases_number_trgm on public.emergency_cases using gin (case_number gin_trgm_ops);
create trigger emergency_cases_updated_at before update on public.emergency_cases
  for each row execute function public.tg_set_updated_at();

alter table public.ambulances
  add constraint ambulances_current_case_fk foreign key (current_case_id) references public.emergency_cases (id) on delete set null;

-- Identifying patient/caller details are kept apart from the operational record
-- and are visible to fewer roles (minimum necessary access).
create table public.emergency_patient_identity (
  case_id uuid primary key references public.emergency_cases (id) on delete cascade,
  patient_name text,
  caller_name text,
  caller_phone text,
  relation_to_patient text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger emergency_patient_identity_updated_at before update on public.emergency_patient_identity
  for each row execute function public.tg_set_updated_at();

create table public.emergency_requirements (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  capability_key text not null references public.capability_catalog (key),
  requirement_level text not null check (requirement_level in ('essential', 'desirable')),
  min_quantity int not null default 1 check (min_quantity >= 1),
  source text not null default 'template' check (source in ('template', 'clinician_added', 'clinician_modified')),
  confirmed boolean not null default false,
  confirmed_by uuid references auth.users (id) on delete set null,
  confirmed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  unique (case_id, capability_key)
);
create index emergency_requirements_case_idx on public.emergency_requirements (case_id);

create table public.emergency_vitals (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  recorded_at timestamptz not null default now(),
  recorded_by uuid references auth.users (id) on delete set null,
  recorded_by_label text,
  entered_by_qualified boolean not null default false,
  heart_rate int check (heart_rate between 0 and 300),
  systolic_bp int check (systolic_bp between 0 and 300),
  diastolic_bp int check (diastolic_bp between 0 and 250),
  spo2 int check (spo2 between 0 and 100),
  respiratory_rate int check (respiratory_rate between 0 and 80),
  temperature_c numeric(4, 1) check (temperature_c between 25 and 45),
  gcs int check (gcs between 3 and 15),
  blood_glucose_mgdl int check (blood_glucose_mgdl between 0 and 1500),
  notes text
);
create index emergency_vitals_case_idx on public.emergency_vitals (case_id, recorded_at desc);

create table public.emergency_case_events (
  id bigserial primary key,
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  event_type text not null,
  from_status public.case_status,
  to_status public.case_status,
  actor_id uuid references auth.users (id) on delete set null,
  actor_label text,
  payload jsonb not null default '{}',
  client_recorded_at timestamptz,
  created_at timestamptz not null default now()
);
create index emergency_case_events_case_idx on public.emergency_case_events (case_id, created_at);
create index emergency_case_events_time_idx on public.emergency_case_events (created_at desc);

-- Hospital destination decisions (recommendation → approval → confirmation / rejection).
create table public.emergency_assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  hospital_id uuid not null references public.hospitals (id),
  status text not null check (status in ('approved', 'confirmed', 'rejected', 'superseded', 'completed', 'cancelled')),
  rank int,
  eligibility text,
  eta_minutes numeric,
  match_snapshot jsonb not null default '{}',
  readiness_snapshot jsonb not null default '{}',
  override_reason text,
  matching_run_id uuid,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz not null default now(),
  confirmed_at timestamptz,
  rejected_at timestamptz,
  rejection_reason text,
  updated_at timestamptz not null default now()
);
create index emergency_assignments_case_idx on public.emergency_assignments (case_id, approved_at desc);
create index emergency_assignments_hospital_idx on public.emergency_assignments (hospital_id, approved_at desc);
create unique index emergency_assignments_one_active on public.emergency_assignments (case_id)
  where status in ('approved', 'confirmed');
create trigger emergency_assignments_updated_at before update on public.emergency_assignments
  for each row execute function public.tg_set_updated_at();

create table public.matching_runs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  run_by uuid references auth.users (id) on delete set null,
  run_at timestamptz not null default now(),
  radius_m int not null,
  config jsonb not null default '{}',
  routing_provider text,
  candidates_count int not null default 0,
  eligible_count int not null default 0,
  recommended_hospital_id uuid references public.hospitals (id) on delete set null,
  result jsonb not null default '{}'
);
create index matching_runs_case_idx on public.matching_runs (case_id, run_at desc);

-- Ambulance assignments.
create table public.ambulance_assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  ambulance_id uuid not null references public.ambulances (id),
  status text not null default 'pending_acceptance'
    check (status in ('pending_acceptance', 'accepted', 'declined', 'cancelled', 'completed')),
  recommended boolean not null default false,
  recommendation jsonb not null default '{}',
  eta_to_scene_minutes numeric,
  approved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  declined_at timestamptz,
  decline_reason text,
  cancelled_at timestamptz,
  cancel_reason text,
  completed_at timestamptz
);
create index ambulance_assignments_case_idx on public.ambulance_assignments (case_id, created_at desc);
create index ambulance_assignments_amb_idx on public.ambulance_assignments (ambulance_id, created_at desc);
create unique index ambulance_assignments_one_active_case on public.ambulance_assignments (case_id)
  where status in ('pending_acceptance', 'accepted');
create unique index ambulance_assignments_one_active_amb on public.ambulance_assignments (ambulance_id)
  where status in ('pending_acceptance', 'accepted');

create table public.hospital_incoming_cases (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  status text not null default 'expected' check (status in ('expected', 'arrived', 'handed_over', 'redirected', 'cancelled')),
  eta_at timestamptz,
  pre_alert_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, case_id)
);
create index hospital_incoming_cases_idx on public.hospital_incoming_cases (hospital_id, status);
create trigger hospital_incoming_cases_updated_at before update on public.hospital_incoming_cases
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Explicit case state-transition model (authoritative; mirrored in TS).
-- ---------------------------------------------------------------------
create table public.case_status_transitions (
  from_status public.case_status not null,
  to_status public.case_status not null,
  allowed_roles public.app_role[] not null,
  primary key (from_status, to_status)
);

insert into public.case_status_transitions (from_status, to_status, allowed_roles)
select f::public.case_status, t::public.case_status, r::public.app_role[]
from (values
  ('NEW', 'TRIAGED', '{super_admin,dispatcher,ambulance_crew}'),
  ('NEW', 'CANCELLED', '{super_admin,dispatcher}'),
  ('NEW', 'REQUIRES_REVIEW', '{super_admin,dispatcher}'),
  ('TRIAGED', 'MATCHING', '{super_admin,dispatcher}'),
  ('TRIAGED', 'HOSPITAL_SELECTED', '{super_admin,dispatcher}'),
  ('TRIAGED', 'AMBULANCE_ASSIGNED', '{super_admin,dispatcher}'),
  ('TRIAGED', 'CANCELLED', '{super_admin,dispatcher}'),
  ('TRIAGED', 'REQUIRES_REVIEW', '{super_admin,dispatcher}'),
  ('MATCHING', 'HOSPITAL_SELECTED', '{super_admin,dispatcher}'),
  ('MATCHING', 'AMBULANCE_ASSIGNED', '{super_admin,dispatcher}'),
  ('MATCHING', 'CANCELLED', '{super_admin,dispatcher}'),
  ('MATCHING', 'REQUIRES_REVIEW', '{super_admin,dispatcher}'),
  ('HOSPITAL_SELECTED', 'AMBULANCE_ASSIGNED', '{super_admin,dispatcher}'),
  ('HOSPITAL_SELECTED', 'REROUTING', '{super_admin,dispatcher,hospital_admin,hospital_emergency_team}'),
  ('HOSPITAL_SELECTED', 'CANCELLED', '{super_admin,dispatcher}'),
  ('HOSPITAL_SELECTED', 'REQUIRES_REVIEW', '{super_admin,dispatcher}'),
  ('AMBULANCE_ASSIGNED', 'EN_ROUTE_TO_SCENE', '{super_admin,dispatcher,ambulance_crew}'),
  ('AMBULANCE_ASSIGNED', 'REROUTING', '{super_admin,dispatcher,hospital_admin,hospital_emergency_team}'),
  ('AMBULANCE_ASSIGNED', 'CANCELLED', '{super_admin,dispatcher}'),
  ('AMBULANCE_ASSIGNED', 'REQUIRES_REVIEW', '{super_admin,dispatcher,ambulance_crew}'),
  ('EN_ROUTE_TO_SCENE', 'PATIENT_ONBOARD', '{super_admin,dispatcher,ambulance_crew}'),
  ('EN_ROUTE_TO_SCENE', 'BLOCKED', '{super_admin,dispatcher,ambulance_crew}'),
  ('EN_ROUTE_TO_SCENE', 'REROUTING', '{super_admin,dispatcher,hospital_admin,hospital_emergency_team}'),
  ('EN_ROUTE_TO_SCENE', 'CANCELLED', '{super_admin,dispatcher}'),
  ('EN_ROUTE_TO_SCENE', 'REQUIRES_REVIEW', '{super_admin,dispatcher,ambulance_crew}'),
  ('PATIENT_ONBOARD', 'EN_ROUTE_TO_HOSPITAL', '{super_admin,dispatcher,ambulance_crew}'),
  ('PATIENT_ONBOARD', 'BLOCKED', '{super_admin,dispatcher,ambulance_crew}'),
  ('PATIENT_ONBOARD', 'REROUTING', '{super_admin,dispatcher,hospital_admin,hospital_emergency_team}'),
  ('PATIENT_ONBOARD', 'CANCELLED', '{super_admin,dispatcher}'),
  ('PATIENT_ONBOARD', 'REQUIRES_REVIEW', '{super_admin,dispatcher,ambulance_crew}'),
  ('EN_ROUTE_TO_HOSPITAL', 'ARRIVED', '{super_admin,dispatcher,ambulance_crew}'),
  ('EN_ROUTE_TO_HOSPITAL', 'BLOCKED', '{super_admin,dispatcher,ambulance_crew}'),
  ('EN_ROUTE_TO_HOSPITAL', 'REROUTING', '{super_admin,dispatcher,hospital_admin,hospital_emergency_team}'),
  ('EN_ROUTE_TO_HOSPITAL', 'REQUIRES_REVIEW', '{super_admin,dispatcher,ambulance_crew}'),
  ('ARRIVED', 'HANDOFF_COMPLETED', '{super_admin,dispatcher,ambulance_crew,hospital_admin,hospital_emergency_team}'),
  ('ARRIVED', 'REQUIRES_REVIEW', '{super_admin,dispatcher,hospital_admin,hospital_emergency_team}'),
  ('HANDOFF_COMPLETED', 'CLOSED', '{super_admin,dispatcher,hospital_admin,hospital_emergency_team}'),
  ('BLOCKED', 'REROUTING', '{super_admin,dispatcher,ambulance_crew}'),
  ('BLOCKED', 'EN_ROUTE_TO_SCENE', '{super_admin,dispatcher,ambulance_crew}'),
  ('BLOCKED', 'PATIENT_ONBOARD', '{super_admin,dispatcher,ambulance_crew}'),
  ('BLOCKED', 'EN_ROUTE_TO_HOSPITAL', '{super_admin,dispatcher,ambulance_crew}'),
  ('BLOCKED', 'CANCELLED', '{super_admin,dispatcher}'),
  ('BLOCKED', 'REQUIRES_REVIEW', '{super_admin,dispatcher}'),
  ('REROUTING', 'HOSPITAL_SELECTED', '{super_admin,dispatcher}'),
  ('REROUTING', 'AMBULANCE_ASSIGNED', '{super_admin,dispatcher}'),
  ('REROUTING', 'EN_ROUTE_TO_SCENE', '{super_admin,dispatcher,ambulance_crew}'),
  ('REROUTING', 'PATIENT_ONBOARD', '{super_admin,dispatcher,ambulance_crew}'),
  ('REROUTING', 'EN_ROUTE_TO_HOSPITAL', '{super_admin,dispatcher,ambulance_crew}'),
  ('REROUTING', 'CANCELLED', '{super_admin,dispatcher}'),
  ('REROUTING', 'REQUIRES_REVIEW', '{super_admin,dispatcher}'),
  ('REQUIRES_REVIEW', 'TRIAGED', '{super_admin,dispatcher}'),
  ('REQUIRES_REVIEW', 'MATCHING', '{super_admin,dispatcher}'),
  ('REQUIRES_REVIEW', 'HOSPITAL_SELECTED', '{super_admin,dispatcher}'),
  ('REQUIRES_REVIEW', 'AMBULANCE_ASSIGNED', '{super_admin,dispatcher}'),
  ('REQUIRES_REVIEW', 'EN_ROUTE_TO_SCENE', '{super_admin,dispatcher}'),
  ('REQUIRES_REVIEW', 'PATIENT_ONBOARD', '{super_admin,dispatcher}'),
  ('REQUIRES_REVIEW', 'EN_ROUTE_TO_HOSPITAL', '{super_admin,dispatcher}'),
  ('REQUIRES_REVIEW', 'ARRIVED', '{super_admin,dispatcher}'),
  ('REQUIRES_REVIEW', 'CANCELLED', '{super_admin,dispatcher}')
) as v(f, t, r);

-- ---------------------------------------------------------------------
-- Case visibility (operational reason). Used by RLS on every case-linked table.
-- ---------------------------------------------------------------------
create or replace function public.can_view_case(p_case uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_dispatch()
    or exists (
      select 1 from public.emergency_cases c
      where c.id = p_case
        and c.destination_hospital_id in (select public.my_hospital_ids())
        and public.has_any_role(array['hospital_admin', 'hospital_emergency_team']::public.app_role[]))
    or exists (
      select 1 from public.hospital_incoming_cases hic
      where hic.case_id = p_case
        and hic.hospital_id in (select public.my_hospital_ids())
        and public.has_any_role(array['hospital_admin', 'hospital_emergency_team']::public.app_role[]))
    or exists (
      select 1 from public.ambulance_assignments aa
      where aa.case_id = p_case
        and aa.ambulance_id in (select public.my_ambulance_ids())
        and aa.status in ('pending_acceptance', 'accepted', 'completed')
        and public.has_role('ambulance_crew'));
$$;

-- Identifying details: dispatch, the assigned crew, and the receiving hospital
-- only after it has accepted the patient.
create or replace function public.can_view_patient_identity(p_case uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_dispatch()
    or exists (
      select 1 from public.ambulance_assignments aa
      where aa.case_id = p_case and aa.ambulance_id in (select public.my_ambulance_ids())
        and aa.status in ('pending_acceptance', 'accepted')
        and public.has_role('ambulance_crew'))
    or exists (
      select 1 from public.emergency_assignments ea
      where ea.case_id = p_case and ea.status in ('confirmed', 'completed')
        and ea.hospital_id in (select public.my_hospital_ids())
        and public.has_any_role(array['hospital_admin', 'hospital_emergency_team']::public.app_role[]));
$$;

-- Ambulance status history trigger.
create or replace function public.tg_ambulance_status_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.ambulance_status_history (ambulance_id, from_status, to_status, case_id, changed_by, changed_by_label, note)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, new.current_case_id,
            auth.uid(), public.actor_label(auth.uid()), new.status_note);
  end if;
  return new;
end $$;
create trigger ambulances_status_history after insert or update of status on public.ambulances
  for each row execute function public.tg_ambulance_status_history();

-- Location inserts update the ambulance's last known position.
create or replace function public.tg_ambulance_location_latest()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.ambulances a
     set last_location = new.location,
         last_location_at = new.recorded_at,
         last_location_source = new.source,
         last_location_accuracy_m = new.accuracy_m,
         gps_status = case when new.accuracy_m is not null and new.accuracy_m > 100 then 'degraded' else 'ok' end
   where a.id = new.ambulance_id
     and (a.last_location_at is null or a.last_location_at <= new.recorded_at);
  return new;
end $$;
create trigger ambulance_locations_latest after insert on public.ambulance_locations
  for each row execute function public.tg_ambulance_location_latest();
