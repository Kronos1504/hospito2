-- =====================================================================
-- Golden Hour · Seed 06 · SIMULATED historical emergency cases
-- Gives analytics a real dataset. All rows are simulated and labelled.
-- Cases are created directly (bypassing the RPC, which requires a dispatcher
-- session) with a coherent lifecycle and event trail.
-- =====================================================================
set search_path = public, extensions;

do $$
declare
  v_dispatcher uuid;
  v_case uuid;
  v_hospital uuid;
  v_amb uuid;
  v_cat public.emergency_category;
  v_ward record;
  v_i int;
  v_created timestamptz;
  v_status public.case_status;
  v_seed int;
  v_lat double precision;
  v_lon double precision;
  v_number text;
  v_cats public.emergency_category[] := array['cardiac','stroke','trauma','road_accident','obstetric','general_critical'];
begin
  select id into v_dispatcher from auth.users where email = 'dispatcher@goldenhour.demo';

  for v_i in 1..140 loop
    v_seed := abs(('x' || substr(md5('case' || v_i::text), 1, 8))::bit(32)::int);
    v_cat := v_cats[(v_seed % 6) + 1];
    v_created := now() - make_interval(hours => (v_seed % 720), mins => (v_seed % 60));

    -- Random ward centroid with jitter, so cases spread across Mumbai.
    select code, st_y(centroid::geometry) as lat, st_x(centroid::geometry) as lon
      into v_ward
      from public.wards
     where centroid is not null
     order by md5('w' || v_i::text || code)
     limit 1;
    v_lat := v_ward.lat + (((v_seed % 200) - 100) / 20000.0);
    v_lon := v_ward.lon + ((((v_seed / 7) % 200) - 100) / 20000.0);

    -- Status mix: mostly closed, some in flight, a few cancelled.
    v_status := case
      when (v_seed % 100) < 74 then 'CLOSED'
      when (v_seed % 100) < 82 then 'HANDOFF_COMPLETED'
      when (v_seed % 100) < 88 then 'EN_ROUTE_TO_HOSPITAL'
      when (v_seed % 100) < 92 then 'PATIENT_ONBOARD'
      when (v_seed % 100) < 96 then 'EN_ROUTE_TO_SCENE'
      when (v_seed % 100) < 99 then 'AMBULANCE_ASSIGNED'
      else 'CANCELLED'
    end::public.case_status;

    v_number := 'GH-' || to_char(v_created at time zone 'Asia/Kolkata', 'YYMMDD') || '-' ||
                lpad((9000 + v_i)::text, 4, '0');

    -- Pick a hospital within ~9 km of the incident.
    select id into v_hospital from public.hospitals
     where st_dwithin(location, st_setsrid(st_makepoint(v_lon, v_lat), 4326)::geography, 9000)
     order by md5('h' || v_i::text || id::text) limit 1;

    select id into v_amb from public.ambulances
     order by md5('a' || v_i::text || id::text) limit 1;

    insert into public.emergency_cases (
      case_number, status, category, acuity, incident_location, incident_address, ward_code, locality,
      location_source, location_confirmed, patient_age_years, patient_age_group, patient_sex,
      description, provenance, created_by, created_at, updated_at,
      triaged_at, matching_started_at, hospital_selected_at, ambulance_assigned_at,
      en_route_scene_at, at_scene_at, patient_onboard_at, en_route_hospital_at,
      arrived_hospital_at, handoff_completed_at, closed_at, cancelled_at,
      destination_hospital_id, current_ambulance_id, current_eta_at
    ) values (
      v_number, v_status, v_cat,
      case when (v_seed % 10) < 5 then 'critical' when (v_seed % 10) < 8 then 'serious' else 'stable' end,
      st_setsrid(st_makepoint(v_lon, v_lat), 4326)::geography,
      'Simulated incident point, ' || coalesce(v_ward.code, 'Mumbai') || ' Ward',
      v_ward.code, null, 'seed', true,
      20 + (v_seed % 60),
      case when (v_seed % 5) = 0 then 'older_adult' else 'adult' end,
      case when (v_seed % 2) = 0 then 'male' else 'female' end,
      'Simulated ' || replace(v_cat::text, '_', ' ') || ' presentation for analytics.',
      'simulated', v_dispatcher, v_created, v_created + interval '20 minutes',
      v_created + interval '1 minute',
      case when v_status not in ('NEW','TRIAGED','CANCELLED') then v_created + interval '2 minutes' end,
      case when v_status not in ('NEW','TRIAGED','MATCHING','CANCELLED','AMBULANCE_ASSIGNED') then v_created + interval '4 minutes' end,
      case when v_status not in ('NEW','TRIAGED','MATCHING','HOSPITAL_SELECTED','CANCELLED') then v_created + interval '5 minutes' end,
      case when v_status in ('EN_ROUTE_TO_SCENE','PATIENT_ONBOARD','EN_ROUTE_TO_HOSPITAL','ARRIVED','HANDOFF_COMPLETED','CLOSED') then v_created + interval '6 minutes' end,
      case when v_status in ('PATIENT_ONBOARD','EN_ROUTE_TO_HOSPITAL','ARRIVED','HANDOFF_COMPLETED','CLOSED') then v_created + interval '14 minutes' end,
      case when v_status in ('EN_ROUTE_TO_HOSPITAL','ARRIVED','HANDOFF_COMPLETED','CLOSED') then v_created + interval '18 minutes' end,
      case when v_status in ('ARRIVED','HANDOFF_COMPLETED','CLOSED') then v_created + interval '31 minutes' end,
      case when v_status in ('HANDOFF_COMPLETED','CLOSED') then v_created + interval '33 minutes' end,
      case when v_status = 'CLOSED' then v_created + interval '40 minutes' end,
      case when v_status = 'CANCELLED' then v_created + interval '8 minutes' end,
      case when v_status in ('CANCELLED') then null else v_hospital end,
      case when v_status in ('EN_ROUTE_TO_SCENE','PATIENT_ONBOARD','EN_ROUTE_TO_HOSPITAL','ARRIVED') then v_amb end,
      case when v_status in ('EN_ROUTE_TO_HOSPITAL','ARRIVED') then v_created + interval '31 minutes' end
    ) returning id into v_case;

    -- Requirements from the category template.
    insert into public.emergency_requirements (case_id, capability_key, requirement_level, min_quantity, source, confirmed, confirmed_at)
    select v_case, capability_key, requirement_level, min_quantity, 'template', true, v_created + interval '1 minute'
      from public.requirement_templates where category = v_cat
    on conflict do nothing;

    -- Event trail.
    insert into public.emergency_case_events (case_id, event_type, to_status, actor_id, actor_label, created_at)
    values (v_case, 'case_created', 'NEW', v_dispatcher, 'Priya Nair (dispatcher)', v_created),
           (v_case, 'status_change', v_status, v_dispatcher, 'Priya Nair (dispatcher)', v_created + interval '2 minutes');

    if v_status not in ('CANCELLED') and v_hospital is not null then
      insert into public.emergency_assignments (case_id, hospital_id, status, rank, eligibility, eta_minutes,
        match_snapshot, readiness_snapshot, approved_by, approved_at, confirmed_at)
      values (v_case, v_hospital, case when v_status in ('HOSPITAL_SELECTED','AMBULANCE_ASSIGNED','EN_ROUTE_TO_SCENE','PATIENT_ONBOARD','EN_ROUTE_TO_HOSPITAL','ARRIVED') then 'approved' else 'completed' end,
        1, 'eligible', 8 + (v_seed % 20), '{}'::jsonb, '{}'::jsonb, v_dispatcher,
        v_created + interval '4 minutes', v_created + interval '5 minutes');

      insert into public.hospital_incoming_cases (hospital_id, case_id, status, eta_at, created_at)
      values (v_hospital, v_case,
        case when v_status in ('HANDOFF_COMPLETED','CLOSED') then 'handed_over' else 'expected' end,
        v_created + interval '31 minutes', v_created + interval '4 minutes')
      on conflict do nothing;
    end if;

    if v_status not in ('NEW','TRIAGED','MATCHING','HOSPITAL_SELECTED','CANCELLED') and v_amb is not null then
      insert into public.ambulance_assignments (case_id, ambulance_id, status, recommended, eta_to_scene_minutes,
        approved_by, created_at, accepted_at, completed_at)
      values (v_case, v_amb,
        case when v_status in ('HANDOFF_COMPLETED','CLOSED') then 'completed' else 'accepted' end,
        true, 3 + (v_seed % 9), v_dispatcher, v_created + interval '5 minutes',
        v_created + interval '6 minutes',
        case when v_status in ('HANDOFF_COMPLETED','CLOSED') then v_created + interval '33 minutes' end)
      on conflict do nothing;
    end if;

    -- Pre-alert for cases that reached the hospital.
    if v_status in ('EN_ROUTE_TO_HOSPITAL','ARRIVED','HANDOFF_COMPLETED','CLOSED') and v_hospital is not null then
      insert into public.pre_alerts (case_id, hospital_id, status, clinical_summary, required_facilities,
        required_specialists, eta_at, created_by, created_at, sent_at, delivered_at, acknowledged_at, accepted_at)
      values (v_case, v_hospital,
        case when v_status in ('HANDOFF_COMPLETED','CLOSED') then 'ACCEPTED' else 'PREPARING' end,
        'Simulated pre-alert summary.', '{}', '{}', v_created + interval '31 minutes',
        v_dispatcher, v_created + interval '18 minutes', v_created + interval '18 minutes',
        v_created + interval '18 minutes', v_created + interval '20 minutes', v_created + interval '20 minutes');
    end if;

    -- Route snapshot.
    if v_status not in ('NEW','TRIAGED','MATCHING','HOSPITAL_SELECTED','CANCELLED') then
      insert into public.route_snapshots (case_id, leg, provider, distance_m, duration_s, eta_at,
        traffic_aware, confidence, source, computed_at, requested_by)
      values (v_case, 'to_hospital', 'osrm_public', 3000 + (v_seed % 9000), 600 + (v_seed % 1800),
        v_created + interval '31 minutes', false, 'medium', 'simulated',
        v_created + interval '18 minutes', v_dispatcher);
    end if;
  end loop;
end $$;
