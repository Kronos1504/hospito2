-- =====================================================================
-- Golden Hour · Seed 03 · SIMULATED capacity layer + demo scenario
--
-- EVERY row written here carries provenance='simulated'.
-- These are not real hospital capacities and must never be presented as such.
-- The UI badges them; the matching engine treats them as low-confidence.
--
-- Deterministic: profiles are derived from a hash of the hospital id, so the
-- demo is reproducible. A few hospitals are pinned to create the teaching
-- scenario (a closer hospital that cannot accept a cardiac case).
-- =====================================================================
set search_path = public, extensions;

-- ---------------------------------------------------------------------
-- 1. Baseline simulated profile for every hospital
-- ---------------------------------------------------------------------
with h as (
  select id, name, hospital_type,
         ('x' || substr(md5(id::text), 1, 8))::bit(32)::int as seed
  from public.hospitals
),
prof as (
  select h.*,
    -- 0..99 pseudo-random values from the hash
    (abs(seed) % 100) as p1,
    (abs(seed / 7) % 100) as p2,
    (abs(seed / 13) % 100) as p3,
    (abs(seed / 29) % 100) as p4,
    (abs(seed / 41) % 100) as p5,
    (abs(seed / 53) % 100) as p6,
    (abs(seed / 67) % 100) as p7
  from h
),
caps as (
  select id, hospital_type, p1, p2, p3, p4, p5, p6, p7,
    case hospital_type when 'municipal' then 1.0 when 'state_government' then 1.0
                       when 'central_government' then 0.9 when 'trust' then 0.85 else 0.7 end as tier
  from prof
)
insert into public.hospital_capabilities (hospital_id, capability_key, status, provenance, verified, reported_at)
select c.id, k.key,
  case
    when k.key = 'emergency_dept' then 'available'::public.availability_status
    when k.key = 'resuscitation_bay' then (case when c.p1 < 70 then 'available' else 'limited' end)::public.availability_status
    when k.key = 'cath_lab' then (case when c.p2 < 35 * c.tier then 'available' when c.p2 < 55 then 'limited' else 'unavailable' end)::public.availability_status
    when k.key = 'thrombolysis' then (case when c.p3 < 60 * c.tier then 'available' else 'unavailable' end)::public.availability_status
    when k.key = 'ct_scanner' then (case when c.p4 < 85 * c.tier then 'available' when c.p4 < 95 then 'limited' else 'unavailable' end)::public.availability_status
    when k.key = 'mri' then (case when c.p5 < 45 * c.tier then 'available' else 'unavailable' end)::public.availability_status
    when k.key = 'blood_bank' then (case when c.p6 < 80 * c.tier then 'available' else 'limited' end)::public.availability_status
    when k.key = 'operating_theatre' then (case when c.p7 < 75 * c.tier then 'available' when c.p7 < 90 then 'limited' else 'unavailable' end)::public.availability_status
    when k.key = 'trauma_team' then (case when c.p1 < 55 * c.tier then 'available' else 'unavailable' end)::public.availability_status
    when k.key = 'obstetric_theatre' then (case when c.p2 < 70 * c.tier then 'available' else 'limited' end)::public.availability_status
    when k.key = 'nicu' then (case when c.p3 < 50 * c.tier then 'available' else 'unavailable' end)::public.availability_status
    when k.key = 'dialysis' then (case when c.p4 < 60 * c.tier then 'available' else 'unavailable' end)::public.availability_status
    when k.key = 'burn_unit' then (case when c.p5 < 15 then 'available' else 'unavailable' end)::public.availability_status
    else 'unknown'::public.availability_status
  end,
  'simulated', false, now() - make_interval(mins => (abs(c.p1) % 12))
from caps c
join public.capability_catalog k on k.kind = 'facility'
on conflict (hospital_id, capability_key) do nothing;

-- Beds
with h as (
  select id, hospital_type, ('x' || substr(md5(id::text), 1, 8))::bit(32)::int as seed from public.hospitals
),
prof as (
  select h.*, (abs(seed) % 100) as p1, (abs(seed / 11) % 100) as p2, (abs(seed / 23) % 100) as p3
  from h
)
insert into public.hospital_resources (hospital_id, resource_key, available_count, total_count, provenance, verified, reported_at)
select p.id, k.key,
  case k.key
    when 'icu_bed' then greatest(0, round(((p.p1 % 18) * (case hospital_type when 'municipal' then 1.4 when 'trust' then 1.1 else 0.8 end))::numeric)::int)
    when 'hdu_bed' then (p.p2 % 10)
    when 'general_bed' then (p.p3 % 40)
    when 'ventilator' then (p.p1 % 8)
    when 'isolation_bed' then (p.p2 % 5)
  end,
  case k.key
    when 'icu_bed' then 24 when 'hdu_bed' then 12 when 'general_bed' then 60
    when 'ventilator' then 10 when 'isolation_bed' then 6
  end,
  'simulated', false, now() - make_interval(mins => (abs(p.p2) % 15))
from prof p
join public.capability_catalog k on k.kind = 'bed'
on conflict (hospital_id, resource_key) do nothing;

-- Specialists
with h as (
  select id, hospital_type, ('x' || substr(md5(id::text), 1, 8))::bit(32)::int as seed from public.hospitals
),
prof as (
  select h.*, (abs(seed / 3) % 100) as p1, (abs(seed / 17) % 100) as p2, (abs(seed / 31) % 100) as p3
  from h
)
insert into public.hospital_specialists (hospital_id, specialty_key, status, on_duty_count, provenance, verified, reported_at)
select p.id, k.key,
  case
    when k.key in ('cardiologist','neurologist','trauma_surgeon','obstetrician') then
      case when p.p1 < (case hospital_type when 'municipal' then 62 when 'trust' then 55 else 45 end) then 'available'
           when p.p1 < 80 then 'on_call' else 'unavailable' end
    when k.key in ('neurosurgeon','neuro_interventionist') then
      case when p.p2 < 25 then 'available' when p.p2 < 45 then 'on_call' else 'unavailable' end
    when k.key = 'intensivist' then
      case when p.p3 < 70 then 'available' when p.p3 < 88 then 'on_call' else 'unavailable' end
    else
      case when p.p2 < 65 then 'available' when p.p2 < 85 then 'on_call' else 'unavailable' end
  end::public.specialist_status,
  case when p.p1 < 60 then 1 else 0 end,
  'simulated', false, now() - make_interval(mins => (abs(p.p3) % 20))
from prof p
join public.capability_catalog k on k.kind = 'specialist'
on conflict (hospital_id, specialty_key) do nothing;

-- Equipment
with h as (
  select id, ('x' || substr(md5(id::text), 1, 8))::bit(32)::int as seed from public.hospitals
)
insert into public.hospital_equipment (hospital_id, equipment_key, status, available_count, total_count, provenance, verified, reported_at)
select h.id, k.key,
  case when (abs(h.seed / 19) % 100) < 85 then 'operational' else 'limited' end::public.equipment_status,
  (abs(h.seed / 37) % 6) + 1, 6, 'simulated', false, now() - make_interval(mins => (abs(h.seed / 43) % 18))
from h
join public.capability_catalog k on k.kind = 'equipment'
on conflict (hospital_id, equipment_key) do nothing;

-- Receiving status for every hospital (simulated, fresh).
update public.hospitals set
  receiving_status = case when (abs(('x' || substr(md5(id::text), 1, 8))::bit(32)::int / 5) % 100) < 88
                          then 'accepting'::public.receiving_status else 'restricted'::public.receiving_status end,
  receiving_status_provenance = 'simulated',
  receiving_status_updated_at = now() - make_interval(mins => (abs(('x' || substr(md5(id::text), 1, 8))::bit(32)::int / 61) % 10)),
  data_feed_type = 'simulated',
  sim_feed_state = 'online';

-- ---------------------------------------------------------------------
-- 2. Pinned teaching scenario (Andheri / cardiac)
--    Closer hospital cannot take a cardiac case; a slightly farther one can.
-- ---------------------------------------------------------------------
do $$
declare
  v_close uuid;
  v_ready uuid;
  v_unknown uuid;
begin
  select id into v_close from public.hospitals
   where name = 'Criticare Multispeciality Hospital, Andheri' limit 1;
  select id into v_ready from public.hospitals
   where name = 'Kokilaben Dhirubhai Ambani Hospital' limit 1;
  select id into v_unknown from public.hospitals
   where name = 'Holy Spirit Hospital' limit 1;

  if v_close is not null then
    update public.hospitals set receiving_status = 'accepting', receiving_status_provenance = 'simulated',
      receiving_status_updated_at = now() - interval '4 minutes', sim_pinned = true where id = v_close;
    update public.hospital_resources set available_count = 0, total_count = 12, provenance = 'simulated',
      reported_at = now() - interval '6 minutes' where hospital_id = v_close and resource_key = 'icu_bed';
    update public.hospital_specialists set status = 'unavailable', provenance = 'simulated',
      reported_at = now() - interval '6 minutes' where hospital_id = v_close and specialty_key = 'cardiologist';
    update public.hospital_capabilities set status = 'unavailable', provenance = 'simulated',
      reported_at = now() - interval '6 minutes' where hospital_id = v_close and capability_key = 'cath_lab';
  end if;

  if v_ready is not null then
    update public.hospitals set receiving_status = 'accepting', receiving_status_provenance = 'simulated',
      receiving_status_updated_at = now() - interval '3 minutes', sim_pinned = true where id = v_ready;
    update public.hospital_resources set available_count = 6, total_count = 24, provenance = 'simulated',
      reported_at = now() - interval '5 minutes' where hospital_id = v_ready and resource_key = 'icu_bed';
    update public.hospital_specialists set status = 'available', provenance = 'simulated',
      reported_at = now() - interval '5 minutes' where hospital_id = v_ready and specialty_key = 'cardiologist';
    update public.hospital_capabilities set status = 'available', provenance = 'simulated',
      reported_at = now() - interval '5 minutes' where hospital_id = v_ready and capability_key in ('cath_lab','ct_scanner','blood_bank');
  end if;

  -- A third hospital whose essential capacity is simply not reported.
  if v_unknown is not null then
    update public.hospitals set receiving_status = 'accepting', receiving_status_provenance = 'simulated',
      receiving_status_updated_at = now() - interval '2 minutes', sim_pinned = true where id = v_unknown;
    update public.hospital_resources set available_count = null, provenance = 'unknown', verified = false,
      reported_at = null where hospital_id = v_unknown and resource_key = 'icu_bed';
    update public.hospital_specialists set status = 'unknown', provenance = 'unknown', verified = false,
      reported_at = null where hospital_id = v_unknown and specialty_key = 'cardiologist';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Readiness snapshots (last 24h, hourly) for analytics history
-- ---------------------------------------------------------------------
do $$
declare
  v_h record;
  v_step int;
begin
  for v_h in select id from public.hospitals loop
    for v_step in 0..23 loop
      insert into public.hospital_readiness_snapshots
        (hospital_id, captured_at, overall_level, icu_available, icu_total, specialists_available, summary, reason, provenance)
      select v_h.id,
             now() - make_interval(hours => v_step),
             (case when (abs(('x' || substr(md5(v_h.id::text || v_step::text), 1, 8))::bit(32)::int) % 100) < 12
                   then 'limited' else 'ready' end)::public.readiness_level,
             (abs(('x' || substr(md5(v_h.id::text || v_step::text), 1, 8))::bit(32)::int / 7) % 15),
             24,
             (abs(('x' || substr(md5(v_h.id::text || v_step::text), 1, 8))::bit(32)::int / 11) % 6),
             '{}'::jsonb, 'hourly_simulated', 'simulated';
    end loop;
  end loop;
end $$;
