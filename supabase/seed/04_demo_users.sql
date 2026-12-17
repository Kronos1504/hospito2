-- =====================================================================
-- Golden Hour · Seed 04 · Demo accounts & role wiring
--
-- Creates the demo auth users (email/password), their profiles, roles and
-- hospital/ambulance links. Demo passwords are NOT stored in this file;
-- scripts/seed-demo-users.mjs sets them from DEMO_PASSWORD and can rotate them.
-- Every demo account is flagged is_demo = true.
-- =====================================================================
set search_path = public, extensions;

-- Helper: create an auth user if absent, returning its id.
create or replace function public.ensure_demo_user(p_email text, p_name text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(p_email) limit 1;
  if v_id is null then
    v_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
      lower(p_email), extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', p_name), now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text,
      jsonb_build_object('sub', v_id::text, 'email', lower(p_email), 'email_verified', true),
      'email', now(), now(), now());
  end if;
  return v_id;
end $$;

-- Organizations
insert into public.organizations (name, org_type, is_simulated, contact_phone) values
  ('Golden Hour Control', 'platform', true, null),
  ('Mumbai Emergency Dispatch (demo)', 'dispatch_center', true, '+91 22 0000 1000'),
  ('Mumbai Ambulance Service (demo)', 'ambulance_operator', true, '+91 22 0000 2000')
on conflict do nothing;

do $$
declare
  v_platform uuid;
  v_dispatch uuid;
  v_operator uuid;
  v_hospital uuid;
  v_amb uuid;
  v_id uuid;
begin
  select id into v_platform from public.organizations where name = 'Golden Hour Control';
  select id into v_dispatch from public.organizations where name = 'Mumbai Emergency Dispatch (demo)';
  select id into v_operator from public.organizations where name = 'Mumbai Ambulance Service (demo)';

  -- Super admin
  v_id := public.ensure_demo_user('admin@goldenhour.demo', 'Aarav Mehta');
  insert into public.profiles (id, full_name, email, organization_id, is_demo)
    values (v_id, 'Aarav Mehta', 'admin@goldenhour.demo', v_platform, true)
    on conflict (id) do update set full_name = excluded.full_name, is_demo = true;
  insert into public.user_roles (user_id, role, organization_id) values (v_id, 'super_admin', v_platform)
    on conflict (user_id, role) do nothing;

  -- Dispatcher
  v_id := public.ensure_demo_user('dispatcher@goldenhour.demo', 'Priya Nair');
  insert into public.profiles (id, full_name, email, organization_id, is_demo)
    values (v_id, 'Priya Nair', 'dispatcher@goldenhour.demo', v_dispatch, true)
    on conflict (id) do update set full_name = excluded.full_name, is_demo = true;
  insert into public.user_roles (user_id, role, organization_id) values (v_id, 'dispatcher', v_dispatch)
    on conflict (user_id, role) do nothing;

  -- Hospital admin (Kokilaben)
  select id into v_hospital from public.hospitals where name = 'Kokilaben Dhirubhai Ambani Hospital' limit 1;
  v_id := public.ensure_demo_user('hospital.admin@goldenhour.demo', 'Dr. Rohan Deshpande');
  insert into public.profiles (id, full_name, email, organization_id, is_demo)
    values (v_id, 'Dr. Rohan Deshpande', 'hospital.admin@goldenhour.demo', null, true)
    on conflict (id) do update set full_name = excluded.full_name, is_demo = true;
  insert into public.user_roles (user_id, role) values (v_id, 'hospital_admin')
    on conflict (user_id, role) do nothing;
  if v_hospital is not null then
    insert into public.hospital_users (user_id, hospital_id, title)
      values (v_id, v_hospital, 'Emergency Department Head') on conflict do nothing;
  end if;

  -- Hospital emergency team (Kokilaben)
  v_id := public.ensure_demo_user('hospital.team@goldenhour.demo', 'Dr. Ananya Iyer');
  insert into public.profiles (id, full_name, email, organization_id, is_demo)
    values (v_id, 'Dr. Ananya Iyer', 'hospital.team@goldenhour.demo', null, true)
    on conflict (id) do update set full_name = excluded.full_name, is_demo = true;
  insert into public.user_roles (user_id, role) values (v_id, 'hospital_emergency_team')
    on conflict (user_id, role) do nothing;
  if v_hospital is not null then
    insert into public.hospital_users (user_id, hospital_id, title)
      values (v_id, v_hospital, 'Emergency Physician') on conflict do nothing;
  end if;

  -- Ambulance crew
  select id into v_amb from public.ambulances where call_sign = 'MH-01-AMB-07' limit 1;
  v_id := public.ensure_demo_user('crew@goldenhour.demo', 'Vikram Patil');
  insert into public.profiles (id, full_name, email, organization_id, is_demo)
    values (v_id, 'Vikram Patil', 'crew@goldenhour.demo', v_operator, true)
    on conflict (id) do update set full_name = excluded.full_name, is_demo = true;
  insert into public.user_roles (user_id, role, organization_id) values (v_id, 'ambulance_crew', v_operator)
    on conflict (user_id, role) do nothing;
  if v_amb is not null then
    update public.ambulance_crews set user_id = v_id
     where ambulance_id = v_amb and crew_role = 'paramedic';
  end if;
end $$;
