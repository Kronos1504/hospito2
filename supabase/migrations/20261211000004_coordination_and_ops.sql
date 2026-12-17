-- =====================================================================
-- Golden Hour · Migration 4 · Routing, hazards, pre-alerts, handoff,
-- notifications, family access, integrations, audit.
-- =====================================================================
set search_path = public, extensions;

-- ---------------------------------------------------------------------
-- Routing
-- ---------------------------------------------------------------------
create table public.route_snapshots (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  leg text not null check (leg in ('to_scene', 'to_hospital')),
  provider text not null,
  profile text not null default 'driving',
  distance_m numeric,
  duration_s numeric,
  eta_at timestamptz,
  geometry geography(LineString, 4326),
  alternatives jsonb not null default '[]',
  hazards_considered jsonb not null default '[]',
  traffic_aware boolean not null default false,
  confidence text not null default 'unknown' check (confidence in ('high', 'medium', 'low', 'unknown')),
  is_current boolean not null default true,
  source public.data_provenance not null default 'real',
  computed_at timestamptz not null default now(),
  requested_by uuid references auth.users (id) on delete set null,
  note text
);
create index route_snapshots_case_idx on public.route_snapshots (case_id, computed_at desc);
create index route_snapshots_current_idx on public.route_snapshots (case_id, leg) where is_current;
create index route_snapshots_geom_gix on public.route_snapshots using gist (geometry);

create table public.road_hazards (
  id uuid primary key default gen_random_uuid(),
  hazard_type public.hazard_type not null,
  severity public.hazard_severity not null,
  title text not null,
  description text,
  location geography(Point, 4326) not null,
  affected_radius_m int not null default 250 check (affected_radius_m between 25 and 5000),
  corridor_key text references public.road_corridors (key) on delete set null,
  ward_code text references public.wards (code) on delete set null,
  status text not null default 'active' check (status in ('active', 'cleared', 'unverified', 'expired')),
  source public.data_provenance not null default 'manual',
  source_name text,
  reported_by uuid references auth.users (id) on delete set null,
  reported_by_label text,
  reported_at timestamptz not null default now(),
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  cleared_at timestamptz,
  valid_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index road_hazards_location_gix on public.road_hazards using gist (location);
create index road_hazards_active_idx on public.road_hazards (status, reported_at desc);
create trigger road_hazards_updated_at before update on public.road_hazards
  for each row execute function public.tg_set_updated_at();

create table public.hazard_reports (
  id bigserial primary key,
  hazard_id uuid not null references public.road_hazards (id) on delete cascade,
  report_type text not null check (report_type in ('new', 'confirm', 'update', 'clear', 'dispute')),
  note text,
  reported_by uuid references auth.users (id) on delete set null,
  reported_by_label text,
  created_at timestamptz not null default now()
);
create index hazard_reports_hazard_idx on public.hazard_reports (hazard_id, created_at desc);

create table public.route_change_events (
  id bigserial primary key,
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  leg text not null check (leg in ('to_scene', 'to_hospital')),
  previous_route_id uuid references public.route_snapshots (id) on delete set null,
  new_route_id uuid references public.route_snapshots (id) on delete set null,
  reason text not null,
  delta_minutes numeric,
  requires_confirmation boolean not null default false,
  confirmed_by uuid references auth.users (id) on delete set null,
  confirmed_at timestamptz,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index route_change_events_case_idx on public.route_change_events (case_id, created_at desc);

-- ---------------------------------------------------------------------
-- Hospital pre-alert & clinical handoff
-- ---------------------------------------------------------------------
create table public.pre_alerts (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  status public.pre_alert_status not null default 'DRAFT',
  version int not null default 1,
  clinical_summary text,
  required_facilities text[] not null default '{}',
  required_specialists text[] not null default '{}',
  ambulance_call_sign text,
  eta_at timestamptz,
  previous_eta_at timestamptz,
  eta_updated_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz,
  acknowledged_at timestamptz,
  accepted_at timestamptz,
  preparing_at timestamptz,
  ready_at timestamptz,
  rejected_at timestamptz,
  expired_at timestamptz,
  rejection_reason text,
  updated_at timestamptz not null default now()
);
create index pre_alerts_case_idx on public.pre_alerts (case_id, created_at desc);
create index pre_alerts_hospital_idx on public.pre_alerts (hospital_id, status, created_at desc);
create trigger pre_alerts_updated_at before update on public.pre_alerts
  for each row execute function public.tg_set_updated_at();

create table public.pre_alert_events (
  id bigserial primary key,
  pre_alert_id uuid not null references public.pre_alerts (id) on delete cascade,
  from_status public.pre_alert_status,
  to_status public.pre_alert_status not null,
  actor_id uuid references auth.users (id) on delete set null,
  actor_label text,
  note text,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index pre_alert_events_idx on public.pre_alert_events (pre_alert_id, created_at);

create table public.hospital_acknowledgements (
  id bigserial primary key,
  pre_alert_id uuid not null references public.pre_alerts (id) on delete cascade,
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  response text not null check (response in ('accepted', 'preparing', 'ready', 'rejected', 'clarification_requested')),
  note text,
  missing_resources text[] not null default '{}',
  acknowledged_by uuid references auth.users (id) on delete set null,
  acknowledged_by_label text,
  created_at timestamptz not null default now()
);
create index hospital_ack_pre_alert_idx on public.hospital_acknowledgements (pre_alert_id, created_at);

create table public.clinical_handoffs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  arrived_at timestamptz,
  receiving_team_confirmed boolean not null default false,
  receiving_clinician text,
  handoff_status text not null default 'pending'
    check (handoff_status in ('pending', 'in_progress', 'completed', 'refused')),
  handoff_at timestamptz,
  notes text,
  recorded_by uuid references auth.users (id) on delete set null,
  recorded_by_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (case_id)
);
create trigger clinical_handoffs_updated_at before update on public.clinical_handoffs
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Notifications & family access
-- ---------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references public.emergency_cases (id) on delete cascade,
  recipient_user_id uuid references auth.users (id) on delete cascade,
  recipient_role public.app_role,
  category text not null,
  title text not null,
  body text,
  link text,
  severity text not null default 'info' check (severity in ('info', 'success', 'warning', 'critical')),
  payload jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (recipient_user_id, created_at desc);
create index notifications_role_idx on public.notifications (recipient_role, created_at desc);
create index notifications_case_idx on public.notifications (case_id, created_at desc);

create table public.notification_delivery_logs (
  id bigserial primary key,
  notification_id uuid not null references public.notifications (id) on delete cascade,
  channel text not null check (channel in ('in_app', 'email', 'sms', 'whatsapp')),
  provider text,
  status text not null check (status in ('queued', 'sent', 'delivered', 'failed', 'not_configured')),
  provider_message_id text,
  error text,
  attempted_at timestamptz not null default now(),
  delivered_at timestamptz
);
create index notification_delivery_idx on public.notification_delivery_logs (notification_id);

create table public.family_access_tokens (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.emergency_cases (id) on delete cascade,
  token_hash text not null unique,
  label text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_viewed_at timestamptz,
  view_count int not null default 0
);
create index family_tokens_case_idx on public.family_access_tokens (case_id);

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  in_app boolean not null default true,
  email boolean not null default false,
  sms boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, category)
);

-- ---------------------------------------------------------------------
-- Integrations, health, audit, system events
-- ---------------------------------------------------------------------
create table public.integrations (
  key text primary key,
  name text not null,
  category text not null check (category in ('map', 'routing', 'traffic', 'hospital_feed', 'notification', 'geocoding', 'auth')),
  provider text,
  status text not null default 'not_configured'
    check (status in ('configured', 'not_configured', 'degraded', 'error')),
  config jsonb not null default '{}',
  last_success_at timestamptz,
  last_attempt_at timestamptz,
  last_error text,
  notes text,
  updated_at timestamptz not null default now()
);
create trigger integrations_updated_at before update on public.integrations
  for each row execute function public.tg_set_updated_at();

create table public.data_source_health (
  id bigserial primary key,
  source_key text not null references public.integrations (key) on delete cascade,
  status text not null check (status in ('ok', 'degraded', 'error', 'not_configured')),
  latency_ms int,
  detail jsonb not null default '{}',
  checked_at timestamptz not null default now()
);
create index data_source_health_idx on public.data_source_health (source_key, checked_at desc);

create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid references auth.users (id) on delete set null,
  actor_label text,
  action text not null,
  entity_type text not null,
  entity_id text,
  case_id uuid,
  before jsonb,
  after jsonb,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index audit_logs_time_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

create table public.system_events (
  id bigserial primary key,
  event_type text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  message text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index system_events_time_idx on public.system_events (created_at desc);

-- ---------------------------------------------------------------------
-- Realtime: publish only what the UI subscribes to.
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.emergency_cases;
alter publication supabase_realtime add table public.ambulances;
alter publication supabase_realtime add table public.hospital_resources;
alter publication supabase_realtime add table public.hospital_specialists;
alter publication supabase_realtime add table public.hospital_capabilities;
alter publication supabase_realtime add table public.hospitals;
alter publication supabase_realtime add table public.pre_alerts;
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.emergency_case_events;
alter publication supabase_realtime add table public.road_hazards;
alter publication supabase_realtime add table public.hospital_incoming_cases;
alter publication supabase_realtime add table public.ambulance_locations;
