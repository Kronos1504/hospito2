-- =====================================================================
-- Golden Hour · Migration 6 · Readiness engine, matching, lifecycle RPCs
-- Every mutating function is SECURITY DEFINER and performs its own
-- authorization check, because definer functions bypass RLS.
-- =====================================================================
set search_path = public, extensions;

-- ---------------------------------------------------------------------
-- Authorization guards
-- ---------------------------------------------------------------------
create or replace function public.assert_dispatch()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_dispatch() then
    raise exception 'Only dispatch staff can perform this action' using errcode = '42501';
  end if;
end $$;

create or replace function public.assert_staff()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Audit helper
-- ---------------------------------------------------------------------
create or replace function public.log_audit(
  p_action text, p_entity_type text, p_entity_id text,
  p_before jsonb default null, p_after jsonb default null, p_case_id uuid default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs (actor_id, actor_label, action, entity_type, entity_id, case_id, before, after)
  values (auth.uid(), public.actor_label(auth.uid()), p_action, p_entity_type, p_entity_id, p_case_id, p_before, p_after);
end $$;

-- ---------------------------------------------------------------------
-- Notification helper (in-app). External channels are logged as
-- 'not_configured' unless a real provider is wired up.
-- ---------------------------------------------------------------------
create or replace function public.notify(
  p_case uuid, p_role public.app_role, p_category text, p_title text,
  p_body text default null, p_link text default null, p_severity text default 'info',
  p_payload jsonb default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.notifications (case_id, recipient_role, category, title, body, link, severity, payload)
  values (p_case, p_role, p_category, p_title, p_body, p_link, p_severity, p_payload)
  returning id into v_id;
  insert into public.notification_delivery_logs (notification_id, channel, provider, status)
  values (v_id, 'in_app', 'perch', 'delivered');
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- READINESS ENGINE
-- Evaluates one hospital against a specific requirement list.
-- Returns per-requirement verdicts, an overall level, freshness, and the
-- data-quality label. UNKNOWN is never treated as available.
-- ---------------------------------------------------------------------
create or replace function public.hospital_readiness(
  p_hospital uuid,
  p_requirements jsonb default '[]'::jsonb
) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_h record;
  v_req jsonb;
  v_key text;
  v_level text;
  v_min int;
  v_kind text;
  v_status text;
  v_prov public.data_provenance;
  v_verified boolean;
  v_reported timestamptz;
  v_available int;
  v_total int;
  v_age_min numeric;
  v_fresh boolean;
  v_verdict text;
  v_reason text;
  v_items jsonb := '[]'::jsonb;
  v_essential_fail int := 0;
  v_essential_unknown int := 0;
  v_desirable_fail int := 0;
  v_any_known boolean := false;
  v_oldest timestamptz;
  v_overall text;
  v_confidence text;
  v_simulated boolean := false;
begin
  select * into v_h from public.hospitals where id = p_hospital;
  if not found then
    return jsonb_build_object('level', 'unknown', 'reason', 'Hospital not found', 'items', '[]'::jsonb);
  end if;

  v_fresh := v_h.receiving_status_updated_at is not null
    and v_h.receiving_status_updated_at > now() - make_interval(mins => v_h.freshness_threshold_minutes);

  for v_req in select * from jsonb_array_elements(coalesce(p_requirements, '[]'::jsonb)) loop
    v_key := v_req ->> 'key';
    v_level := coalesce(v_req ->> 'level', 'essential');
    v_min := coalesce((v_req ->> 'min')::int, 1);
    v_status := null; v_prov := 'unknown'; v_verified := false; v_reported := null;
    v_available := null; v_total := null; v_verdict := 'unknown'; v_reason := null;

    select kind into v_kind from public.capability_catalog where key = v_key;
    v_kind := coalesce(v_kind, 'facility');

    if v_kind = 'bed' then
      select available_count, total_count, provenance, verified, reported_at
        into v_available, v_total, v_prov, v_verified, v_reported
        from public.hospital_resources where hospital_id = p_hospital and resource_key = v_key;
      if v_available is null then
        v_verdict := 'unknown'; v_reason := 'No live count reported';
      elsif v_available >= v_min then
        v_verdict := 'met'; v_reason := format('%s of %s available', v_available, coalesce(v_total, v_available));
      else
        v_verdict := 'not_met'; v_reason := format('Only %s available, %s required', v_available, v_min);
      end if;
    elsif v_kind = 'specialist' then
      select status::text, provenance, verified, reported_at
        into v_status, v_prov, v_verified, v_reported
        from public.hospital_specialists where hospital_id = p_hospital and specialty_key = v_key;
      if v_status is null or v_status = 'unknown' then
        v_verdict := 'unknown'; v_reason := 'Specialist cover not reported';
      elsif v_status in ('available', 'on_call') then
        v_verdict := 'met'; v_reason := case when v_status = 'on_call' then 'On call' else 'On duty' end;
      else
        v_verdict := 'not_met'; v_reason := 'Not available';
      end if;
    elsif v_kind = 'equipment' then
      select status::text, provenance, verified, reported_at, available_count
        into v_status, v_prov, v_verified, v_reported, v_available
        from public.hospital_equipment where hospital_id = p_hospital and equipment_key = v_key;
      if v_status is null or v_status = 'unknown' then
        v_verdict := 'unknown'; v_reason := 'Equipment status not reported';
      elsif v_status in ('operational', 'limited') and coalesce(v_available, 1) >= v_min then
        v_verdict := 'met'; v_reason := case when v_status = 'limited' then 'Limited availability' else 'Operational' end;
      else
        v_verdict := 'not_met'; v_reason := 'Not operational';
      end if;
    else
      select status::text, provenance, verified, reported_at
        into v_status, v_prov, v_verified, v_reported
        from public.hospital_capabilities where hospital_id = p_hospital and capability_key = v_key;
      if v_status is null or v_status = 'unknown' then
        v_verdict := 'unknown'; v_reason := 'Capability not reported';
      elsif v_status in ('available', 'limited') then
        v_verdict := 'met'; v_reason := case when v_status = 'limited' then 'Limited' else 'Available' end;
      else
        v_verdict := 'not_met'; v_reason := 'Unavailable';
      end if;
    end if;

    -- Freshness applies to every reported item.
    if v_reported is not null then
      v_age_min := extract(epoch from (now() - v_reported)) / 60.0;
      if v_age_min > v_h.freshness_threshold_minutes then
        v_verdict := 'stale';
        v_reason := format('Last reported %s min ago', round(v_age_min));
      end if;
      v_oldest := least(coalesce(v_oldest, v_reported), v_reported);
    end if;

    if v_prov = 'simulated' then v_simulated := true; end if;
    if v_verdict in ('met', 'not_met', 'stale') then v_any_known := true; end if;

    if v_verdict = 'not_met' then
      if v_level = 'essential' then v_essential_fail := v_essential_fail + 1; else v_desirable_fail := v_desirable_fail + 1; end if;
    elsif v_verdict in ('unknown', 'stale') then
      if v_level = 'essential' then v_essential_unknown := v_essential_unknown + 1; end if;
    end if;

    v_items := v_items || jsonb_build_object(
      'key', v_key, 'level', v_level, 'min', v_min, 'kind', v_kind,
      'verdict', v_verdict, 'reason', v_reason,
      'provenance', coalesce(v_prov, 'unknown'),
      'verified', coalesce(v_verified, false),
      'reported_at', v_reported,
      'available', v_available, 'total', v_total
    );
  end loop;

  -- Receiving status gate.
  if v_h.receiving_status in ('diverting', 'closed') then
    v_essential_fail := v_essential_fail + 1;
  elsif v_h.receiving_status = 'unknown' or not v_fresh then
    v_essential_unknown := v_essential_unknown + 1;
  end if;

  if not v_h.is_active then
    v_overall := 'unavailable';
  elsif v_essential_fail > 0 then
    v_overall := 'unavailable';
  elsif v_essential_unknown > 0 then
    v_overall := case when v_any_known then 'stale' else 'unknown' end;
  elsif v_desirable_fail > 0 then
    v_overall := 'limited';
  elsif jsonb_array_length(coalesce(p_requirements, '[]'::jsonb)) = 0 then
    v_overall := case when v_h.receiving_status = 'accepting' and v_fresh then 'ready' else 'unknown' end;
  else
    v_overall := 'ready';
  end if;

  -- Data-quality label (not a calibrated probability).
  v_confidence := case
    when not v_any_known then 'unknown'
    when v_simulated then 'simulated'
    when v_essential_unknown > 0 then 'partial'
    when v_h.verification_status = 'verified' then 'verified'
    else 'reported'
  end;

  return jsonb_build_object(
    'hospital_id', p_hospital,
    'level', v_overall,
    'confidence', v_confidence,
    'receiving_status', v_h.receiving_status,
    'receiving_fresh', v_fresh,
    'last_reported_at', v_oldest,
    'freshness_threshold_minutes', v_h.freshness_threshold_minutes,
    'essential_failures', v_essential_fail,
    'essential_unknown', v_essential_unknown,
    'desirable_failures', v_desirable_fail,
    'items', v_items
  );
end $$;

-- ---------------------------------------------------------------------
-- MATCHING: candidate discovery + eligibility. Routing/ETA is computed by
-- the application layer (OSRM) and merged before ranking is persisted.
-- ---------------------------------------------------------------------
create or replace function public.match_hospitals(
  p_case uuid,
  p_radius_m int default 12000,
  p_limit int default 12
) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_case record;
  v_reqs jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_h record;
  v_readiness jsonb;
  v_dist numeric;
  v_eligible boolean;
begin
  if not public.can_view_case(p_case) then
    raise exception 'Not authorized for this case' using errcode = '42501';
  end if;

  select * into v_case from public.emergency_cases where id = p_case;
  if not found then raise exception 'Case not found'; end if;

  select coalesce(jsonb_agg(jsonb_build_object('key', capability_key, 'level', requirement_level, 'min', min_quantity)), '[]'::jsonb)
    into v_reqs
    from public.emergency_requirements where case_id = p_case;

  for v_h in
    select h.id, h.name, h.short_name, h.ward_code, h.locality, h.hospital_type,
           h.receiving_status, h.data_feed_type, h.verification_status,
           st_distance(h.location, v_case.incident_location) as dist_m,
           st_y(h.location::geometry) as lat, st_x(h.location::geometry) as lon
      from public.hospitals h
     where h.is_active
       and st_dwithin(h.location, v_case.incident_location, p_radius_m)
     order by h.location <-> v_case.incident_location
     limit p_limit
  loop
    v_readiness := public.hospital_readiness(v_h.id, v_reqs);
    v_dist := round(v_h.dist_m)::numeric;
    v_eligible := (v_readiness ->> 'level') in ('ready', 'limited');
    v_rows := v_rows || jsonb_build_object(
      'hospital_id', v_h.id,
      'name', v_h.name,
      'short_name', v_h.short_name,
      'ward_code', v_h.ward_code,
      'locality', v_h.locality,
      'hospital_type', v_h.hospital_type,
      'lat', v_h.lat,
      'lon', v_h.lon,
      'straight_line_m', v_dist,
      'receiving_status', v_h.receiving_status,
      'data_feed_type', v_h.data_feed_type,
      'verification_status', v_h.verification_status,
      'readiness', v_readiness,
      'eligible', v_eligible,
      'eligibility', case
        when v_eligible then 'eligible'
        when (v_readiness ->> 'level') = 'unavailable' then 'ineligible'
        else 'requires_confirmation'
      end
    );
  end loop;

  return jsonb_build_object(
    'case_id', p_case,
    'category', v_case.category,
    'requirements', v_reqs,
    'radius_m', p_radius_m,
    'candidates', v_rows
  );
end $$;

-- ---------------------------------------------------------------------
-- CASE NUMBER
-- ---------------------------------------------------------------------
create or replace function public.next_case_number()
returns text language sql volatile security definer set search_path = public as $$
  select 'GH-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' ||
         lpad(nextval('public.case_number_seq')::text, 4, '0');
$$;

-- ---------------------------------------------------------------------
-- CREATE EMERGENCY
-- ---------------------------------------------------------------------
create or replace function public.create_emergency(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_number text;
  v_lat numeric := (p_payload ->> 'lat')::numeric;
  v_lon numeric := (p_payload ->> 'lon')::numeric;
  v_ward text;
  v_req jsonb;
  v_created_by uuid := auth.uid();
begin
  public.assert_dispatch();
  if v_lat is null or v_lon is null then
    raise exception 'Incident coordinates are required';
  end if;
  if (p_payload ->> 'category') is null then
    raise exception 'Emergency category is required';
  end if;

  v_number := public.next_case_number();

  select w.code into v_ward
    from public.wards w
   where st_contains(w.boundary::geometry, st_setsrid(st_makepoint(v_lon, v_lat), 4326))
   limit 1;

  insert into public.emergency_cases (
    case_number, category, acuity, incident_location, incident_address, incident_landmark,
    ward_code, locality, location_source, location_confirmed,
    patient_age_years, patient_age_group, patient_sex,
    description, reported_symptoms, observations, ambulance_requirement,
    provenance, created_by, triaged_at
  ) values (
    v_number,
    (p_payload ->> 'category')::public.emergency_category,
    coalesce(p_payload ->> 'acuity', 'unknown'),
    st_setsrid(st_makepoint(v_lon, v_lat), 4326)::geography,
    p_payload ->> 'address',
    p_payload ->> 'landmark',
    v_ward,
    p_payload ->> 'locality',
    coalesce(p_payload ->> 'location_source', 'map_pick'),
    coalesce((p_payload ->> 'location_confirmed')::boolean, false),
    (p_payload ->> 'patient_age_years')::int,
    coalesce(p_payload ->> 'patient_age_group', 'unknown'),
    coalesce(p_payload ->> 'patient_sex', 'unknown'),
    p_payload ->> 'description',
    coalesce((select array_agg(value) from jsonb_array_elements_text(coalesce(p_payload -> 'symptoms', '[]'::jsonb))), '{}'),
    p_payload ->> 'observations',
    nullif(p_payload ->> 'ambulance_requirement', '')::public.vehicle_category,
    coalesce(p_payload ->> 'provenance', 'manual')::public.data_provenance,
    v_created_by,
    now()
  ) returning id into v_id;

  -- Requirements: clinician-confirmed list if supplied, else the category template.
  if jsonb_array_length(coalesce(p_payload -> 'requirements', '[]'::jsonb)) > 0 then
    for v_req in select * from jsonb_array_elements(p_payload -> 'requirements') loop
      insert into public.emergency_requirements (case_id, capability_key, requirement_level, min_quantity, source, confirmed, confirmed_by, confirmed_at)
      values (v_id, v_req ->> 'key', coalesce(v_req ->> 'level', 'essential'), coalesce((v_req ->> 'min')::int, 1),
              'clinician_modified', true, v_created_by, now())
      on conflict (case_id, capability_key) do nothing;
    end loop;
  else
    insert into public.emergency_requirements (case_id, capability_key, requirement_level, min_quantity, source)
    select v_id, rt.capability_key, rt.requirement_level, rt.min_quantity, 'template'
      from public.requirement_templates rt
     where rt.category = (p_payload ->> 'category')::public.emergency_category
       and rt.validation_status <> 'retired'
    on conflict (case_id, capability_key) do nothing;
  end if;

  if (p_payload ->> 'caller_name') is not null or (p_payload ->> 'patient_name') is not null then
    insert into public.emergency_patient_identity (case_id, patient_name, caller_name, caller_phone, relation_to_patient, notes)
    values (v_id, p_payload ->> 'patient_name', p_payload ->> 'caller_name', p_payload ->> 'caller_phone',
            p_payload ->> 'relation_to_patient', p_payload ->> 'identity_notes');
  end if;

  insert into public.emergency_case_events (case_id, event_type, to_status, actor_id, actor_label, payload)
  values (v_id, 'case_created', 'NEW', v_created_by, public.actor_label(v_created_by),
          jsonb_build_object('category', p_payload ->> 'category', 'ward', v_ward));

  perform public.log_audit('case.create', 'emergency_case', v_id::text, null,
    jsonb_build_object('case_number', v_number, 'category', p_payload ->> 'category'), v_id);

  perform public.notify(v_id, 'dispatcher', 'emergency_created', 'New emergency ' || v_number,
    coalesce(p_payload ->> 'address', 'Location captured') || ' · ' || (p_payload ->> 'category'),
    '/emergencies/' || v_id, 'critical', jsonb_build_object('case_number', v_number));

  return jsonb_build_object('case_id', v_id, 'case_number', v_number, 'ward_code', v_ward);
end $$;

-- ---------------------------------------------------------------------
-- TRANSITION (guarded state machine + side effects)
-- ---------------------------------------------------------------------
create or replace function public.transition_case(
  p_case uuid, p_to public.case_status, p_note text default null, p_payload jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_case record;
  v_roles public.app_role[];
  v_ok boolean;
  v_actor uuid := auth.uid();
  v_now timestamptz := now();
begin
  public.assert_staff();
  select * into v_case from public.emergency_cases where id = p_case for update;
  if not found then raise exception 'Case not found'; end if;
  if not public.can_view_case(p_case) then
    raise exception 'Not authorized for this case' using errcode = '42501';
  end if;
  if v_case.status = p_to then
    return jsonb_build_object('ok', true, 'status', p_to, 'unchanged', true);
  end if;

  select allowed_roles into v_roles from public.case_status_transitions
   where from_status = v_case.status and to_status = p_to;
  if v_roles is null then
    raise exception 'Illegal transition % -> %', v_case.status, p_to using errcode = '22023';
  end if;
  select exists (select 1 from unnest(public.my_roles()) r where r = any (v_roles)) into v_ok;
  if not v_ok then
    raise exception 'Your role cannot move this case from % to %', v_case.status, p_to using errcode = '42501';
  end if;

  update public.emergency_cases set
    previous_status = v_case.status,
    status = p_to,
    review_reason = case when p_to = 'REQUIRES_REVIEW' then coalesce(p_note, review_reason) else review_reason end,
    cancel_reason = case when p_to = 'CANCELLED' then coalesce(p_note, cancel_reason) else cancel_reason end,
    triaged_at = case when p_to = 'TRIAGED' then coalesce(triaged_at, v_now) else triaged_at end,
    matching_started_at = case when p_to = 'MATCHING' then coalesce(matching_started_at, v_now) else matching_started_at end,
    hospital_selected_at = case when p_to = 'HOSPITAL_SELECTED' then coalesce(hospital_selected_at, v_now) else hospital_selected_at end,
    ambulance_assigned_at = case when p_to = 'AMBULANCE_ASSIGNED' then coalesce(ambulance_assigned_at, v_now) else ambulance_assigned_at end,
    en_route_scene_at = case when p_to = 'EN_ROUTE_TO_SCENE' then coalesce(en_route_scene_at, v_now) else en_route_scene_at end,
    at_scene_at = case when p_to = 'PATIENT_ONBOARD' then coalesce(at_scene_at, v_now) else at_scene_at end,
    patient_onboard_at = case when p_to = 'PATIENT_ONBOARD' then coalesce(patient_onboard_at, v_now) else patient_onboard_at end,
    en_route_hospital_at = case when p_to = 'EN_ROUTE_TO_HOSPITAL' then coalesce(en_route_hospital_at, v_now) else en_route_hospital_at end,
    arrived_hospital_at = case when p_to = 'ARRIVED' then coalesce(arrived_hospital_at, v_now) else arrived_hospital_at end,
    handoff_completed_at = case when p_to = 'HANDOFF_COMPLETED' then coalesce(handoff_completed_at, v_now) else handoff_completed_at end,
    closed_at = case when p_to = 'CLOSED' then coalesce(closed_at, v_now) else closed_at end,
    cancelled_at = case when p_to = 'CANCELLED' then coalesce(cancelled_at, v_now) else cancelled_at end
  where id = p_case;

  insert into public.emergency_case_events (case_id, event_type, from_status, to_status, actor_id, actor_label, payload)
  values (p_case, 'status_change', v_case.status, p_to, v_actor, public.actor_label(v_actor),
          coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('note', p_note));

  -- ---- side effects ----
  if p_to = 'EN_ROUTE_TO_SCENE' and v_case.current_ambulance_id is not null then
    update public.ambulances set status = 'en_route_to_scene' where id = v_case.current_ambulance_id;
  elsif p_to = 'PATIENT_ONBOARD' and v_case.current_ambulance_id is not null then
    update public.ambulances set status = 'at_scene' where id = v_case.current_ambulance_id;
  elsif p_to = 'EN_ROUTE_TO_HOSPITAL' and v_case.current_ambulance_id is not null then
    update public.ambulances set status = 'transporting' where id = v_case.current_ambulance_id;
  elsif p_to = 'ARRIVED' then
    if v_case.current_ambulance_id is not null then
      update public.ambulances set status = 'at_hospital' where id = v_case.current_ambulance_id;
    end if;
    update public.hospital_incoming_cases set status = 'arrived'
     where case_id = p_case and status = 'expected';
    if v_case.destination_hospital_id is not null then
      insert into public.clinical_handoffs (case_id, hospital_id, arrived_at, handoff_status, recorded_by, recorded_by_label)
      values (p_case, v_case.destination_hospital_id, v_now, 'in_progress', v_actor, public.actor_label(v_actor))
      on conflict (case_id) do update set arrived_at = coalesce(public.clinical_handoffs.arrived_at, excluded.arrived_at),
        handoff_status = 'in_progress', updated_at = now();
    end if;
    perform public.notify(p_case, 'hospital_emergency_team', 'ambulance_arriving', 'Ambulance arrived',
      'Case ' || v_case.case_number || ' has arrived at your emergency department.', '/pre-alerts', 'warning');
  elsif p_to = 'HANDOFF_COMPLETED' then
    update public.clinical_handoffs set handoff_status = 'completed', handoff_at = v_now, updated_at = now()
     where case_id = p_case;
    update public.hospital_incoming_cases set status = 'handed_over' where case_id = p_case;
    perform public.notify(p_case, 'dispatcher', 'handoff_completed', 'Handoff completed · ' || v_case.case_number,
      'Patient handed over at the receiving hospital.', '/case-tracking/' || p_case, 'success');
  elsif p_to = 'CLOSED' then
    if v_case.current_ambulance_id is not null then
      update public.ambulances set status = 'available', current_case_id = null
       where id = v_case.current_ambulance_id;
    end if;
    update public.ambulance_assignments set status = 'completed', completed_at = v_now
     where case_id = p_case and status in ('pending_acceptance', 'accepted');
    update public.emergency_assignments set status = 'completed', updated_at = now()
     where case_id = p_case and status in ('approved', 'confirmed');
  elsif p_to = 'CANCELLED' then
    if v_case.current_ambulance_id is not null then
      update public.ambulances set status = 'available', current_case_id = null
       where id = v_case.current_ambulance_id;
    end if;
    update public.ambulance_assignments set status = 'cancelled', cancelled_at = v_now,
      cancel_reason = coalesce(p_note, 'Case cancelled')
     where case_id = p_case and status in ('pending_acceptance', 'accepted');
    update public.pre_alerts set status = 'CANCELLED', updated_at = now()
     where case_id = p_case and status not in ('REJECTED', 'EXPIRED', 'CANCELLED');
    update public.hospital_incoming_cases set status = 'cancelled' where case_id = p_case;
  end if;

  return jsonb_build_object('ok', true, 'status', p_to, 'from', v_case.status);
end $$;

-- ---------------------------------------------------------------------
-- DESTINATION: approve / confirm / reject
-- ---------------------------------------------------------------------
create or replace function public.approve_destination(
  p_case uuid, p_hospital uuid, p_snapshot jsonb default '{}', p_override_reason text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_case record;
  v_assign_id uuid;
  v_eta numeric;
begin
  public.assert_dispatch();
  select * into v_case from public.emergency_cases where id = p_case for update;
  if not found then raise exception 'Case not found'; end if;

  v_eta := (p_snapshot ->> 'eta_minutes')::numeric;

  update public.emergency_assignments set status = 'superseded', updated_at = now()
   where case_id = p_case and status in ('approved', 'confirmed');

  insert into public.emergency_assignments (case_id, hospital_id, status, rank, eligibility, eta_minutes,
    match_snapshot, readiness_snapshot, override_reason, approved_by, approved_at)
  values (p_case, p_hospital, 'approved', (p_snapshot ->> 'rank')::int, p_snapshot ->> 'eligibility', v_eta,
    coalesce(p_snapshot, '{}'), coalesce(p_snapshot -> 'readiness', '{}'), p_override_reason, auth.uid(), now())
  returning id into v_assign_id;

  update public.emergency_cases set
    destination_hospital_id = p_hospital,
    destination_approved_by = auth.uid(),
    destination_approved_at = now(),
    current_eta_at = case when v_eta is not null then now() + make_interval(secs => v_eta * 60) else current_eta_at end
  where id = p_case;

  insert into public.hospital_incoming_cases (hospital_id, case_id, status, eta_at)
  values (p_hospital, p_case, 'expected', case when v_eta is not null then now() + make_interval(secs => v_eta * 60) else null end)
  on conflict (hospital_id, case_id) do update set status = 'expected', eta_at = excluded.eta_at, updated_at = now();

  insert into public.emergency_case_events (case_id, event_type, actor_id, actor_label, payload)
  values (p_case, 'destination_approved', auth.uid(), public.actor_label(auth.uid()),
    jsonb_build_object('hospital_id', p_hospital, 'eta_minutes', v_eta, 'override_reason', p_override_reason));

  perform public.log_audit('case.approve_destination', 'emergency_case', p_case::text, null,
    jsonb_build_object('hospital_id', p_hospital, 'eta_minutes', v_eta), p_case);

  if v_case.status in ('NEW', 'TRIAGED', 'MATCHING', 'REQUIRES_REVIEW', 'REROUTING') then
    perform public.transition_case(p_case, 'HOSPITAL_SELECTED', 'Destination approved', jsonb_build_object('hospital_id', p_hospital));
  end if;

  return jsonb_build_object('ok', true, 'assignment_id', v_assign_id);
end $$;

create or replace function public.confirm_hospital(p_case uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_hospital uuid; v_case record;
begin
  public.assert_staff();
  select * into v_case from public.emergency_cases where id = p_case;
  v_hospital := v_case.destination_hospital_id;
  if v_hospital is null then raise exception 'No destination selected'; end if;
  if not public.is_hospital_user_of(v_hospital) and not public.is_dispatch() then
    raise exception 'Not authorized for this hospital' using errcode = '42501';
  end if;

  update public.emergency_assignments set status = 'confirmed', confirmed_at = now(), updated_at = now()
   where case_id = p_case and hospital_id = v_hospital and status = 'approved';

  update public.hospital_incoming_cases set status = 'expected', updated_at = now()
   where case_id = p_case and hospital_id = v_hospital;

  insert into public.emergency_case_events (case_id, event_type, actor_id, actor_label, payload)
  values (p_case, 'hospital_confirmed', auth.uid(), public.actor_label(auth.uid()),
    jsonb_build_object('hospital_id', v_hospital));

  perform public.notify(p_case, 'dispatcher', 'hospital_confirmed', 'Hospital confirmed · ' || v_case.case_number,
    'The receiving hospital confirmed it can accept this patient.', '/emergencies/' || p_case, 'success');

  return jsonb_build_object('ok', true);
end $$;

create or replace function public.reject_hospital(p_case uuid, p_reason text, p_missing text[] default '{}')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_hospital uuid; v_case record; v_pre uuid;
begin
  public.assert_staff();
  select * into v_case from public.emergency_cases where id = p_case for update;
  v_hospital := v_case.destination_hospital_id;
  if v_hospital is null then raise exception 'No destination selected'; end if;
  if not public.is_hospital_user_of(v_hospital) and not public.is_dispatch() then
    raise exception 'Not authorized for this hospital' using errcode = '42501';
  end if;
  if p_reason is null or length(trim(p_reason)) < 4 then
    raise exception 'A rejection reason is required';
  end if;

  update public.emergency_assignments set status = 'rejected', rejected_at = now(),
    rejection_reason = p_reason, updated_at = now()
   where case_id = p_case and hospital_id = v_hospital and status in ('approved', 'confirmed');

  update public.hospital_incoming_cases set status = 'redirected', updated_at = now()
   where case_id = p_case and hospital_id = v_hospital;

  select id into v_pre from public.pre_alerts where case_id = p_case and hospital_id = v_hospital
   and status not in ('REJECTED', 'EXPIRED', 'CANCELLED') order by created_at desc limit 1;
  if v_pre is not null then
    update public.pre_alerts set status = 'REJECTED', rejected_at = now(), rejection_reason = p_reason, updated_at = now()
     where id = v_pre;
    insert into public.pre_alert_events (pre_alert_id, from_status, to_status, actor_id, actor_label, note)
    values (v_pre, 'SENT', 'REJECTED', auth.uid(), public.actor_label(auth.uid()), p_reason);
    insert into public.hospital_acknowledgements (pre_alert_id, hospital_id, response, note, missing_resources, acknowledged_by, acknowledged_by_label)
    values (v_pre, v_hospital, 'rejected', p_reason, coalesce(p_missing, '{}'), auth.uid(), public.actor_label(auth.uid()));
  end if;

  update public.emergency_cases set destination_hospital_id = null, current_eta_at = null where id = p_case;

  insert into public.emergency_case_events (case_id, event_type, actor_id, actor_label, payload)
  values (p_case, 'hospital_rejected', auth.uid(), public.actor_label(auth.uid()),
    jsonb_build_object('hospital_id', v_hospital, 'reason', p_reason, 'missing', p_missing));

  perform public.notify(p_case, 'dispatcher', 'destination_changed', 'Hospital declined · ' || v_case.case_number,
    'Re-run matching and select a new destination. Reason: ' || p_reason, '/emergencies/' || p_case, 'critical');

  perform public.transition_case(p_case, 'REROUTING', 'Hospital rejected: ' || p_reason,
    jsonb_build_object('rejected_hospital_id', v_hospital, 'missing', p_missing));

  return jsonb_build_object('ok', true, 'status', 'REROUTING');
end $$;

-- ---------------------------------------------------------------------
-- AMBULANCE ASSIGNMENT
-- ---------------------------------------------------------------------
create or replace function public.assign_ambulance(
  p_case uuid, p_ambulance uuid, p_recommendation jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_case record; v_amb record; v_id uuid; v_eta numeric;
begin
  public.assert_dispatch();
  select * into v_case from public.emergency_cases where id = p_case for update;
  if not found then raise exception 'Case not found'; end if;
  select * into v_amb from public.ambulances where id = p_ambulance for update;
  if not found then raise exception 'Ambulance not found'; end if;
  if v_amb.status <> 'available' then
    raise exception 'Ambulance % is not available (status: %)', v_amb.call_sign, v_amb.status using errcode = '22023';
  end if;

  v_eta := (p_recommendation ->> 'eta_to_scene_minutes')::numeric;

  update public.ambulance_assignments set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Reassigned'
   where case_id = p_case and status in ('pending_acceptance', 'accepted');

  insert into public.ambulance_assignments (case_id, ambulance_id, status, recommended, recommendation,
    eta_to_scene_minutes, approved_by)
  values (p_case, p_ambulance, 'pending_acceptance', coalesce((p_recommendation ->> 'recommended')::boolean, false),
    coalesce(p_recommendation, '{}'), v_eta, auth.uid())
  returning id into v_id;

  update public.ambulances set status = 'assigned', current_case_id = p_case where id = p_ambulance;
  update public.emergency_cases set
    current_ambulance_id = p_ambulance,
    scene_eta_at = case when v_eta is not null then now() + make_interval(secs => v_eta * 60) else null end
  where id = p_case;

  insert into public.emergency_case_events (case_id, event_type, actor_id, actor_label, payload)
  values (p_case, 'ambulance_assigned', auth.uid(), public.actor_label(auth.uid()),
    jsonb_build_object('ambulance_id', p_ambulance, 'call_sign', v_amb.call_sign, 'eta_to_scene_minutes', v_eta));

  perform public.notify(p_case, 'ambulance_crew', 'ambulance_assigned', 'Assignment · ' || v_amb.call_sign,
    'You are assigned to ' || v_case.case_number || '. Accept to begin routing.', '/crew', 'critical',
    jsonb_build_object('ambulance_id', p_ambulance));

  if v_case.status in ('NEW', 'TRIAGED', 'MATCHING', 'HOSPITAL_SELECTED', 'REQUIRES_REVIEW', 'REROUTING') then
    perform public.transition_case(p_case, 'AMBULANCE_ASSIGNED', 'Ambulance assigned', jsonb_build_object('ambulance_id', p_ambulance));
  end if;

  return jsonb_build_object('ok', true, 'assignment_id', v_id);
end $$;

create or replace function public.respond_assignment(
  p_assignment uuid, p_accept boolean, p_reason text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_a record; v_case record;
begin
  select * into v_a from public.ambulance_assignments where id = p_assignment for update;
  if not found then raise exception 'Assignment not found'; end if;
  if not (v_a.ambulance_id in (select public.my_ambulance_ids())) and not public.is_dispatch() then
    raise exception 'Not authorized for this assignment' using errcode = '42501';
  end if;
  select * into v_case from public.emergency_cases where id = v_a.case_id;

  if p_accept then
    update public.ambulance_assignments set status = 'accepted', accepted_at = now() where id = p_assignment;
    insert into public.emergency_case_events (case_id, event_type, actor_id, actor_label, payload)
    values (v_a.case_id, 'assignment_accepted', auth.uid(), public.actor_label(auth.uid()),
      jsonb_build_object('assignment_id', p_assignment));
    perform public.notify(v_a.case_id, 'dispatcher', 'ambulance_assigned', 'Crew accepted · ' || v_case.case_number,
      'The assigned crew accepted the assignment.', '/emergencies/' || v_a.case_id, 'success');
  else
    update public.ambulance_assignments set status = 'declined', declined_at = now(), decline_reason = p_reason
     where id = p_assignment;
    update public.ambulances set status = 'available', current_case_id = null where id = v_a.ambulance_id;
    update public.emergency_cases set current_ambulance_id = null where id = v_a.case_id;
    insert into public.emergency_case_events (case_id, event_type, actor_id, actor_label, payload)
    values (v_a.case_id, 'assignment_declined', auth.uid(), public.actor_label(auth.uid()),
      jsonb_build_object('assignment_id', p_assignment, 'reason', p_reason));
    perform public.notify(v_a.case_id, 'dispatcher', 'ambulance_declined', 'Assignment declined · ' || v_case.case_number,
      coalesce(p_reason, 'Crew could not accept.') || ' Assign another ambulance.', '/emergencies/' || v_a.case_id, 'critical');
  end if;

  return jsonb_build_object('ok', true, 'accepted', p_accept);
end $$;

-- ---------------------------------------------------------------------
-- PRE-ALERT
-- ---------------------------------------------------------------------
create or replace function public.create_pre_alert(p_case uuid, p_summary text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_case record; v_id uuid; v_amb text; v_fac text[]; v_spec text[]; v_eta timestamptz;
begin
  public.assert_dispatch();
  select * into v_case from public.emergency_cases where id = p_case;
  if not found then raise exception 'Case not found'; end if;
  if v_case.destination_hospital_id is null then raise exception 'Select a destination hospital first'; end if;

  select call_sign into v_amb from public.ambulances where id = v_case.current_ambulance_id;
  select coalesce(array_agg(cc.label order by cc.sort_order), '{}') into v_fac
    from public.emergency_requirements er join public.capability_catalog cc on cc.key = er.capability_key
   where er.case_id = p_case and cc.kind in ('facility', 'bed', 'equipment');
  select coalesce(array_agg(cc.label order by cc.sort_order), '{}') into v_spec
    from public.emergency_requirements er join public.capability_catalog cc on cc.key = er.capability_key
   where er.case_id = p_case and cc.kind = 'specialist';

  v_eta := coalesce(v_case.current_eta_at, now() + interval '15 minutes');

  insert into public.pre_alerts (case_id, hospital_id, status, clinical_summary, required_facilities,
    required_specialists, ambulance_call_sign, eta_at, created_by, sent_at, delivered_at)
  values (p_case, v_case.destination_hospital_id, 'SENT',
    coalesce(p_summary, v_case.description), v_fac, v_spec, v_amb, v_eta, auth.uid(), now(), now())
  returning id into v_id;

  insert into public.pre_alert_events (pre_alert_id, from_status, to_status, actor_id, actor_label, note)
  values (v_id, 'DRAFT', 'SENT', auth.uid(), public.actor_label(auth.uid()), 'Pre-alert transmitted');

  update public.hospital_incoming_cases set pre_alert_id = v_id, eta_at = v_eta, updated_at = now()
   where case_id = p_case and hospital_id = v_case.destination_hospital_id;

  insert into public.emergency_case_events (case_id, event_type, actor_id, actor_label, payload)
  values (p_case, 'pre_alert_sent', auth.uid(), public.actor_label(auth.uid()),
    jsonb_build_object('pre_alert_id', v_id, 'hospital_id', v_case.destination_hospital_id, 'eta_at', v_eta));

  perform public.notify(p_case, 'hospital_emergency_team', 'pre_alert', 'Incoming · ' || v_case.case_number,
    v_case.category || ' arriving ' || to_char(v_eta at time zone 'Asia/Kolkata', 'HH24:MI') ||
    coalesce(' · ' || v_amb, ''), '/pre-alerts', 'critical', jsonb_build_object('pre_alert_id', v_id));

  return jsonb_build_object('ok', true, 'pre_alert_id', v_id, 'eta_at', v_eta);
end $$;

create or replace function public.ack_pre_alert(
  p_pre_alert uuid, p_response text, p_note text default null, p_missing text[] default '{}'
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_pa record; v_next public.pre_alert_status;
begin
  public.assert_staff();
  select * into v_pa from public.pre_alerts where id = p_pre_alert for update;
  if not found then raise exception 'Pre-alert not found'; end if;
  if not public.is_hospital_user_of(v_pa.hospital_id) and not public.is_dispatch() then
    raise exception 'Not authorized for this hospital' using errcode = '42501';
  end if;

  v_next := case p_response
    when 'accepted' then 'ACCEPTED'
    when 'preparing' then 'PREPARING'
    when 'ready' then 'READY'
    when 'rejected' then 'REJECTED'
    when 'clarification_requested' then 'ACKNOWLEDGED'
    else null end;
  if v_next is null then raise exception 'Unknown response %', p_response; end if;

  update public.pre_alerts set
    status = v_next,
    acknowledged_at = coalesce(acknowledged_at, now()),
    accepted_at = case when v_next = 'ACCEPTED' then now() else accepted_at end,
    preparing_at = case when v_next = 'PREPARING' then now() else preparing_at end,
    ready_at = case when v_next = 'READY' then now() else ready_at end,
    rejected_at = case when v_next = 'REJECTED' then now() else rejected_at end,
    rejection_reason = case when v_next = 'REJECTED' then coalesce(p_note, rejection_reason) else rejection_reason end,
    updated_at = now()
  where id = p_pre_alert;

  insert into public.pre_alert_events (pre_alert_id, from_status, to_status, actor_id, actor_label, note, payload)
  values (p_pre_alert, v_pa.status, v_next, auth.uid(), public.actor_label(auth.uid()), p_note,
    jsonb_build_object('missing', p_missing));

  insert into public.hospital_acknowledgements (pre_alert_id, hospital_id, response, note, missing_resources, acknowledged_by, acknowledged_by_label)
  values (p_pre_alert, v_pa.hospital_id, p_response, p_note, coalesce(p_missing, '{}'), auth.uid(), public.actor_label(auth.uid()));

  if v_next = 'ACCEPTED' then
    perform public.confirm_hospital(v_pa.case_id);
  end if;

  if v_next = 'REJECTED' then
    perform public.reject_hospital(v_pa.case_id, coalesce(p_note, 'Rejected by receiving hospital'), p_missing);
  else
    perform public.notify(v_pa.case_id, 'dispatcher', 'pre_alert_response',
      'Hospital ' || lower(v_next::text) || ' · ' || (select case_number from public.emergency_cases where id = v_pa.case_id),
      coalesce(p_note, 'Receiving hospital updated the pre-alert.'), '/emergencies/' || v_pa.case_id,
      case when v_next in ('READY', 'ACCEPTED') then 'success' else 'info' end);
  end if;

  return jsonb_build_object('ok', true, 'status', v_next);
end $$;

create or replace function public.update_case_eta(
  p_case uuid, p_eta_at timestamptz, p_reason text default 'ETA updated'
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_case record; v_old timestamptz; v_pre uuid;
begin
  public.assert_staff();
  select * into v_case from public.emergency_cases where id = p_case for update;
  if not found then raise exception 'Case not found'; end if;
  if not public.can_view_case(p_case) then raise exception 'Not authorized' using errcode = '42501'; end if;
  v_old := v_case.current_eta_at;

  update public.emergency_cases set current_eta_at = p_eta_at, eta_updated_at = now() where id = p_case;

  update public.pre_alerts set previous_eta_at = coalesce(eta_at, previous_eta_at), eta_at = p_eta_at,
    eta_updated_at = now(), updated_at = now()
   where case_id = p_case and status not in ('REJECTED', 'EXPIRED', 'CANCELLED')
  returning id into v_pre;

  update public.hospital_incoming_cases set eta_at = p_eta_at, updated_at = now()
   where case_id = p_case and status = 'expected';

  insert into public.emergency_case_events (case_id, event_type, actor_id, actor_label, payload)
  values (p_case, 'eta_updated', auth.uid(), public.actor_label(auth.uid()),
    jsonb_build_object('previous_eta_at', v_old, 'eta_at', p_eta_at, 'reason', p_reason));

  perform public.notify(p_case, 'hospital_emergency_team', 'eta_changed', 'ETA updated · ' || v_case.case_number,
    'New estimated arrival ' || to_char(p_eta_at at time zone 'Asia/Kolkata', 'HH24:MI') || '. ' || coalesce(p_reason, ''),
    '/pre-alerts', 'warning');

  return jsonb_build_object('ok', true, 'previous_eta_at', v_old, 'eta_at', p_eta_at);
end $$;

-- ---------------------------------------------------------------------
-- CLINICAL HANDOFF
-- ---------------------------------------------------------------------
create or replace function public.record_handoff(
  p_case uuid, p_receiving_clinician text default null, p_notes text default null, p_complete boolean default true
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_case record;
begin
  public.assert_staff();
  select * into v_case from public.emergency_cases where id = p_case for update;
  if not found then raise exception 'Case not found'; end if;
  if v_case.destination_hospital_id is null then raise exception 'No destination hospital'; end if;
  if not public.is_hospital_user_of(v_case.destination_hospital_id) and not public.is_dispatch()
     and not (public.has_role('ambulance_crew') and public.can_view_case(p_case)) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  insert into public.clinical_handoffs (case_id, hospital_id, arrived_at, receiving_team_confirmed,
    receiving_clinician, handoff_status, handoff_at, notes, recorded_by, recorded_by_label)
  values (p_case, v_case.destination_hospital_id, coalesce(v_case.arrived_hospital_at, now()), true,
    p_receiving_clinician, case when p_complete then 'completed' else 'in_progress' end,
    case when p_complete then now() else null end, p_notes, auth.uid(), public.actor_label(auth.uid()))
  on conflict (case_id) do update set
    receiving_team_confirmed = true,
    receiving_clinician = coalesce(excluded.receiving_clinician, public.clinical_handoffs.receiving_clinician),
    handoff_status = excluded.handoff_status,
    handoff_at = excluded.handoff_at,
    notes = coalesce(excluded.notes, public.clinical_handoffs.notes),
    recorded_by = excluded.recorded_by,
    recorded_by_label = excluded.recorded_by_label,
    updated_at = now();

  if p_complete then
    perform public.transition_case(p_case, 'HANDOFF_COMPLETED', 'Handoff recorded', jsonb_build_object('clinician', p_receiving_clinician));
  end if;

  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- FAMILY ACCESS
-- ---------------------------------------------------------------------
create or replace function public.create_family_token(p_case uuid, p_hours int default 72, p_label text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_raw text; v_id uuid;
begin
  public.assert_dispatch();
  v_raw := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.family_access_tokens (case_id, token_hash, label, created_by, expires_at)
  values (p_case, encode(extensions.digest(v_raw, 'sha256'), 'hex'), p_label, auth.uid(),
          now() + make_interval(hours => greatest(1, least(p_hours, 720))))
  returning id into v_id;
  perform public.log_audit('family_token.create', 'emergency_case', p_case::text, null,
    jsonb_build_object('token_id', v_id, 'expires_in_hours', p_hours), p_case);
  return jsonb_build_object('ok', true, 'token', v_raw, 'token_id', v_id,
    'expires_at', now() + make_interval(hours => greatest(1, least(p_hours, 720))));
end $$;

create or replace function public.revoke_family_token(p_token_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  public.assert_dispatch();
  update public.family_access_tokens set revoked_at = now() where id = p_token_id and revoked_at is null;
  return jsonb_build_object('ok', true);
end $$;

-- Restricted, minimum-necessary family view. No clinical detail, no identity.
create or replace function public.family_case_view(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_t record; v_c record; v_h record; v_amb record;
begin
  select * into v_t from public.family_access_tokens
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and revoked_at is null and expires_at > now();
  if not found then return jsonb_build_object('ok', false, 'error', 'This link is invalid or has expired.'); end if;

  update public.family_access_tokens set last_viewed_at = now(), view_count = view_count + 1 where id = v_t.id;

  select * into v_c from public.emergency_cases where id = v_t.case_id;
  select name, short_name, address, locality into v_h from public.hospitals where id = v_c.destination_hospital_id;
  select call_sign into v_amb from public.ambulances where id = v_c.current_ambulance_id;

  return jsonb_build_object(
    'ok', true,
    'case_number', v_c.case_number,
    'category', v_c.category,
    'status', v_c.status,
    'status_label', initcap(replace(v_c.status::text, '_', ' ')),
    'hospital', case when v_h.name is null then null else jsonb_build_object('name', v_h.name, 'address', v_h.address, 'locality', v_h.locality) end,
    'ambulance', v_amb,
    'eta_at', v_c.current_eta_at,
    'eta_updated_at', v_c.eta_updated_at,
    'created_at', v_c.created_at,
    'arrived_at', v_c.arrived_hospital_at,
    'handoff_at', v_c.handoff_completed_at,
    'is_closed', v_c.status in ('CLOSED', 'CANCELLED'),
    'expires_at', v_t.expires_at
  );
end $$;

-- ---------------------------------------------------------------------
-- Readiness snapshot capture (used by the simulated feed + cron)
-- ---------------------------------------------------------------------
create or replace function public.capture_readiness_snapshots(p_reason text default 'scheduled')
returns int language plpgsql security definer set search_path = public as $$
declare v_h record; v_r jsonb; v_n int := 0;
begin
  for v_h in select id from public.hospitals where is_active loop
    v_r := public.hospital_readiness(v_h.id, '[]'::jsonb);
    insert into public.hospital_readiness_snapshots (hospital_id, overall_level, icu_available, icu_total,
      specialists_available, summary, reason, provenance)
    select v_h.id, (v_r ->> 'level')::public.readiness_level,
      (select available_count from public.hospital_resources where hospital_id = v_h.id and resource_key = 'icu_bed'),
      (select total_count from public.hospital_resources where hospital_id = v_h.id and resource_key = 'icu_bed'),
      (select count(*) from public.hospital_specialists where hospital_id = v_h.id and status in ('available', 'on_call')),
      v_r, p_reason,
      (select coalesce(max(provenance), 'unknown') from public.hospital_resources where hospital_id = v_h.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
