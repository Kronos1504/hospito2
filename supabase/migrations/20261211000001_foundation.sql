-- =====================================================================
-- Golden Hour · Migration 1 · Foundation
-- Extensions, enums, identity, roles, invitations, platform settings,
-- role helper functions (database-side authorization primitives).
-- =====================================================================
set search_path = public, extensions;

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.app_role as enum (
  'super_admin', 'dispatcher', 'ambulance_crew',
  'hospital_admin', 'hospital_emergency_team', 'family'
);

-- Where a value came from. Shown in the UI on every affected field.
create type public.data_provenance as enum ('real', 'simulated', 'manual', 'unknown');

create type public.readiness_level as enum ('ready', 'limited', 'unavailable', 'unknown', 'stale');
create type public.availability_status as enum ('available', 'limited', 'unavailable', 'unknown');
create type public.specialist_status as enum ('available', 'on_call', 'unavailable', 'unknown');
create type public.equipment_status as enum ('operational', 'limited', 'unavailable', 'unknown');
create type public.receiving_status as enum ('accepting', 'restricted', 'diverting', 'closed', 'unknown');
create type public.hospital_type as enum ('municipal', 'state_government', 'central_government', 'private', 'trust', 'unknown');

create type public.emergency_category as enum (
  'cardiac', 'stroke', 'trauma', 'road_accident', 'obstetric', 'general_critical'
);

create type public.case_status as enum (
  'NEW', 'TRIAGED', 'MATCHING', 'HOSPITAL_SELECTED', 'AMBULANCE_ASSIGNED',
  'EN_ROUTE_TO_SCENE', 'PATIENT_ONBOARD', 'EN_ROUTE_TO_HOSPITAL', 'ARRIVED',
  'HANDOFF_COMPLETED', 'CLOSED',
  'CANCELLED', 'BLOCKED', 'REROUTING', 'REQUIRES_REVIEW'
);

create type public.pre_alert_status as enum (
  'DRAFT', 'SENT', 'DELIVERED', 'ACKNOWLEDGED', 'ACCEPTED', 'PREPARING', 'READY',
  'REJECTED', 'EXPIRED', 'CANCELLED'
);

create type public.ambulance_status as enum (
  'available', 'assigned', 'en_route_to_scene', 'at_scene', 'transporting',
  'at_hospital', 'returning', 'out_of_service', 'offline'
);

create type public.vehicle_category as enum ('bls', 'als', 'cardiac_als', 'neonatal', 'patient_transport');

create type public.hazard_type as enum (
  'waterlogging', 'flooding', 'road_closure', 'accident', 'congestion', 'construction', 'other'
);
create type public.hazard_severity as enum ('low', 'moderate', 'high', 'impassable');

-- ---------------------------------------------------------------------
-- Utility triggers
-- ---------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Organizations & identity
-- ---------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  org_type text not null check (org_type in ('platform', 'dispatch_center', 'hospital', 'ambulance_operator', 'family')),
  is_simulated boolean not null default false,
  contact_phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger organizations_updated_at before update on public.organizations
  for each row execute function public.tg_set_updated_at();

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  phone text,
  organization_id uuid references public.organizations (id) on delete set null,
  is_active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_org_idx on public.profiles (organization_id);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.tg_set_updated_at();

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  organization_id uuid references public.organizations (id) on delete cascade,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
create index user_roles_user_idx on public.user_roles (user_id);

-- Accounts are provisioned by administrators. A person signs up with the invited
-- email and receives the role from the invitation (never from a frontend selection).
create table public.user_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  role public.app_role not null,
  organization_id uuid references public.organizations (id) on delete cascade,
  hospital_id uuid,
  ambulance_id uuid,
  full_name text,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  revoked_at timestamptz
);
create unique index user_invitations_open_email_idx on public.user_invitations (lower(email))
  where accepted_at is null and revoked_at is null;

-- ---------------------------------------------------------------------
-- Platform settings (non-secret configuration)
-- ---------------------------------------------------------------------
create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create trigger platform_settings_updated_at before update on public.platform_settings
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Role helper functions. SECURITY DEFINER so they can be used inside RLS
-- policies without recursive policy evaluation. Inactive profiles have no roles.
-- ---------------------------------------------------------------------
create or replace function public.has_role(p_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid()) and ur.role = p_role and p.is_active
  );
$$;

create or replace function public.has_any_role(p_roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid()) and ur.role = any (p_roles) and p.is_active
  );
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('super_admin');
$$;

create or replace function public.is_dispatch()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(array['super_admin', 'dispatcher']::public.app_role[]);
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(array['super_admin', 'dispatcher', 'ambulance_crew', 'hospital_admin', 'hospital_emergency_team']::public.app_role[]);
$$;

create or replace function public.my_roles()
returns public.app_role[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(ur.role order by ur.role), '{}')
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  where ur.user_id = (select auth.uid()) and p.is_active;
$$;

-- Primary role of a user (first by enum order) for labels.
create or replace function public.primary_role(p_user uuid default auth.uid())
returns public.app_role language sql stable security definer set search_path = public as $$
  select ur.role from public.user_roles ur where ur.user_id = p_user order by ur.role limit 1;
$$;

-- Human-readable actor label for event logs: "Name (role)".
create or replace function public.actor_label(p_user uuid default auth.uid())
returns text language sql stable security definer set search_path = public as $$
  select case
    when p_user is null then 'System'
    else coalesce(
      (select coalesce(p.full_name, p.email) from public.profiles p where p.id = p_user),
      'Unknown user'
    ) || coalesce(' (' || replace(public.primary_role(p_user)::text, '_', ' ') || ')', '')
  end;
$$;

-- Prevent non-admins from editing privileged profile columns on their own row.
create or replace function public.tg_profiles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if new.is_active is distinct from old.is_active
       or new.organization_id is distinct from old.organization_id
       or new.is_demo is distinct from old.is_demo
       or new.email is distinct from old.email then
      raise exception 'Only a super administrator can change account status, organization or email'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.tg_profiles_guard();
