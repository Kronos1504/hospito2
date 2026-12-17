-- =====================================================================
-- Golden Hour · Seed 02 · Capability catalog & requirement templates
--
-- IMPORTANT: the requirement templates below are DEFAULTS for a prototype.
-- They are marked validation_status='default_unvalidated' and must be
-- reviewed by medical stakeholders before clinical use. Dispatch staff
-- confirm requirements per case; the system never diagnoses.
-- =====================================================================
set search_path = public, extensions;

insert into public.capability_catalog (key, label, kind, description, sort_order) values
  ('emergency_dept',        'Emergency department',            'facility',  'Staffed emergency receiving capability', 10),
  ('resuscitation_bay',     'Resuscitation bay',               'facility',  'Resuscitation / trauma bay available', 20),
  ('cath_lab',              'Cardiac catheterisation lab',     'facility',  'Cath lab ready to accept an emergency', 30),
  ('thrombolysis',          'Thrombolysis capability',         'facility',  'Stroke thrombolysis pathway available', 40),
  ('ct_scanner',            'CT scanner',                      'facility',  'CT available for emergency imaging', 50),
  ('mri',                   'MRI',                             'facility',  'MRI available', 60),
  ('blood_bank',            'Blood bank',                      'facility',  'On-site blood bank with emergency stock', 70),
  ('operating_theatre',     'Operating theatre',               'facility',  'Emergency OT available', 80),
  ('trauma_team',           'Trauma team',                     'facility',  'Activated trauma team', 90),
  ('obstetric_theatre',     'Obstetric theatre',               'facility',  'Emergency caesarean capability', 100),
  ('nicu',                  'Neonatal ICU',                    'facility',  'NICU cots available', 110),
  ('dialysis',              'Dialysis',                        'facility',  'Emergency dialysis available', 120),
  ('burn_unit',             'Burns unit',                      'facility',  'Burns treatment capability', 130),

  ('icu_bed',               'ICU bed',                         'bed',       'Adult intensive care bed', 200),
  ('hdu_bed',               'HDU bed',                         'bed',       'High dependency bed', 210),
  ('general_bed',           'General bed',                     'bed',       'Inpatient bed', 220),
  ('ventilator',            'Ventilator',                      'bed',       'Available ventilator', 230),
  ('isolation_bed',         'Isolation bed',                   'bed',       'Isolation-capable bed', 240),

  ('cardiologist',          'Cardiologist',                    'specialist','Interventional cardiologist on duty', 300),
  ('neurologist',           'Neurologist',                     'specialist','Neurologist on duty', 310),
  ('neurosurgeon',          'Neurosurgeon',                    'specialist','Neurosurgeon available', 320),
  ('trauma_surgeon',        'Trauma surgeon',                  'specialist','General/trauma surgeon on duty', 330),
  ('orthopaedic_surgeon',   'Orthopaedic surgeon',             'specialist','Orthopaedic surgeon on duty', 340),
  ('obstetrician',          'Obstetrician',                    'specialist','Obstetrician on duty', 350),
  ('paediatrician',         'Paediatrician',                   'specialist','Paediatrician on duty', 360),
  ('anaesthetist',          'Anaesthetist',                    'specialist','Anaesthetist available', 370),
  ('intensivist',           'Intensivist',                     'specialist','ICU intensivist on duty', 380),
  ('neuro_interventionist', 'Neuro-interventionist',           'specialist','Thrombectomy-capable interventionist', 390),

  ('defibrillator',         'Defibrillator',                   'equipment', 'Operational defibrillator', 400),
  ('ecmo',                  'ECMO',                            'equipment', 'ECMO circuit available', 410),
  ('ventilator_unit',       'Transport ventilator',            'equipment', 'Ventilator unit available', 420)
on conflict (key) do update set label = excluded.label, kind = excluded.kind,
  description = excluded.description, sort_order = excluded.sort_order;

-- Category templates (defaults, unvalidated).
insert into public.requirement_templates (category, capability_key, requirement_level, min_quantity, rationale, validation_status) values
  -- Cardiac
  ('cardiac', 'emergency_dept',   'essential', 1, 'Receiving emergency department', 'default_unvalidated'),
  ('cardiac', 'icu_bed',          'essential', 1, 'Post-intervention intensive care', 'default_unvalidated'),
  ('cardiac', 'cardiologist',     'essential', 1, 'Cardiac specialist assessment', 'default_unvalidated'),
  ('cardiac', 'cath_lab',         'desirable', 1, 'Primary PCI if STEMI confirmed', 'default_unvalidated'),
  ('cardiac', 'ventilator',       'desirable', 1, 'Respiratory support', 'default_unvalidated'),
  ('cardiac', 'defibrillator',    'desirable', 1, 'Rhythm management', 'default_unvalidated'),

  -- Stroke
  ('stroke', 'emergency_dept',    'essential', 1, 'Receiving emergency department', 'default_unvalidated'),
  ('stroke', 'ct_scanner',        'essential', 1, 'Imaging before thrombolysis', 'default_unvalidated'),
  ('stroke', 'neurologist',       'essential', 1, 'Stroke assessment', 'default_unvalidated'),
  ('stroke', 'icu_bed',           'essential', 1, 'Post-thrombolysis monitoring', 'default_unvalidated'),
  ('stroke', 'thrombolysis',      'desirable', 1, 'Thrombolysis pathway', 'default_unvalidated'),
  ('stroke', 'neuro_interventionist', 'desirable', 1, 'Thrombectomy capability', 'default_unvalidated'),

  -- Trauma
  ('trauma', 'emergency_dept',    'essential', 1, 'Receiving emergency department', 'default_unvalidated'),
  ('trauma', 'trauma_team',       'essential', 1, 'Activated trauma team', 'default_unvalidated'),
  ('trauma', 'operating_theatre', 'essential', 1, 'Emergency surgery', 'default_unvalidated'),
  ('trauma', 'blood_bank',        'essential', 1, 'Haemorrhage control', 'default_unvalidated'),
  ('trauma', 'icu_bed',           'essential', 1, 'Critical care', 'default_unvalidated'),
  ('trauma', 'trauma_surgeon',    'desirable', 1, 'Surgical lead', 'default_unvalidated'),
  ('trauma', 'ct_scanner',        'desirable', 1, 'Trauma imaging', 'default_unvalidated'),

  -- Road accident
  ('road_accident', 'emergency_dept',    'essential', 1, 'Receiving emergency department', 'default_unvalidated'),
  ('road_accident', 'trauma_team',       'essential', 1, 'Activated trauma team', 'default_unvalidated'),
  ('road_accident', 'operating_theatre', 'essential', 1, 'Emergency surgery', 'default_unvalidated'),
  ('road_accident', 'blood_bank',        'essential', 1, 'Haemorrhage control', 'default_unvalidated'),
  ('road_accident', 'icu_bed',           'essential', 1, 'Critical care', 'default_unvalidated'),
  ('road_accident', 'orthopaedic_surgeon','desirable', 1, 'Fracture management', 'default_unvalidated'),

  -- Obstetric
  ('obstetric', 'emergency_dept',      'essential', 1, 'Receiving emergency department', 'default_unvalidated'),
  ('obstetric', 'obstetrician',        'essential', 1, 'Obstetric assessment', 'default_unvalidated'),
  ('obstetric', 'obstetric_theatre',   'essential', 1, 'Emergency caesarean', 'default_unvalidated'),
  ('obstetric', 'blood_bank',          'essential', 1, 'Postpartum haemorrhage', 'default_unvalidated'),
  ('obstetric', 'nicu',                'desirable', 1, 'Neonatal support', 'default_unvalidated'),
  ('obstetric', 'anaesthetist',        'desirable', 1, 'Anaesthesia', 'default_unvalidated'),

  -- General critical
  ('general_critical', 'emergency_dept', 'essential', 1, 'Receiving emergency department', 'default_unvalidated'),
  ('general_critical', 'icu_bed',        'essential', 1, 'Critical care', 'default_unvalidated'),
  ('general_critical', 'ventilator',     'desirable', 1, 'Respiratory support', 'default_unvalidated'),
  ('general_critical', 'intensivist',    'desirable', 1, 'ICU specialist', 'default_unvalidated')
on conflict (category, capability_key) do update set
  requirement_level = excluded.requirement_level,
  min_quantity = excluded.min_quantity,
  rationale = excluded.rationale;

-- Platform settings (non-secret configuration).
insert into public.platform_settings (key, value, description) values
  ('matching.default_radius_m', '12000'::jsonb, 'Default hospital search radius in metres'),
  ('matching.max_candidates', '12'::jsonb, 'Maximum candidate hospitals returned by the matcher'),
  ('readiness.freshness_minutes', '30'::jsonb, 'Default minutes before hospital readiness is considered stale'),
  ('routing.provider', '"osrm_public"'::jsonb, 'Routing provider identifier'),
  ('routing.traffic_aware', 'false'::jsonb, 'True only when a real traffic provider is configured'),
  ('eta.material_change_minutes', '5'::jsonb, 'ETA change that requires notifying the receiving hospital'),
  ('family.link_default_hours', '72'::jsonb, 'Default family tracking link lifetime')
on conflict (key) do update set value = excluded.value, description = excluded.description;

-- Integration registry: honest current state.
insert into public.integrations (key, name, category, provider, status, config, notes) values
  ('osm_tiles',      'OpenStreetMap basemap',        'map',           'OpenFreeMap (OpenStreetMap data)', 'configured',
    '{"style":"https://tiles.openfreemap.org/styles/positron"}'::jsonb, 'Real public basemap tiles.'),
  ('osrm_routing',   'OSRM road routing',            'routing',       'router.project-osrm.org', 'configured',
    '{"profile":"driving","alternatives":true}'::jsonb, 'Real road-network routing. Not traffic-aware.'),
  ('osm_geocoding',  'Nominatim geocoding',          'geocoding',     'nominatim.openstreetmap.org', 'configured',
    '{}'::jsonb, 'Real address search, rate limited to 1 request/second.'),
  ('traffic_provider','Real-time traffic',           'traffic',       null, 'not_configured',
    '{}'::jsonb, 'No traffic provider configured. ETAs are road-network estimates, not live traffic.'),
  ('hospital_feed',  'Hospital capacity feed',       'hospital_feed', 'Simulated feed', 'degraded',
    '{"provenance":"simulated"}'::jsonb, 'Capacity data is SIMULATED for demonstration. Not a real hospital integration.'),
  ('sms_provider',   'SMS notifications',            'notification',  null, 'not_configured',
    '{}'::jsonb, 'No SMS provider configured. In-app notifications only.'),
  ('email_provider', 'Email notifications',          'notification',  null, 'not_configured',
    '{}'::jsonb, 'No email provider configured. In-app notifications only.'),
  ('supabase_auth',  'Supabase authentication',      'auth',          'Supabase', 'configured',
    '{}'::jsonb, 'Email/password authentication with database-side role enforcement.')
on conflict (key) do update set name = excluded.name, category = excluded.category, provider = excluded.provider,
  status = excluded.status, config = excluded.config, notes = excluded.notes;
