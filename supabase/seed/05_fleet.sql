-- =====================================================================
-- Golden Hour · Seed 05 · SIMULATED ambulance fleet
-- Positions are SIMULATED (provenance='simulated'), placed at real Mumbai
-- landmarks so the map reads correctly. No live GPS feed exists.
-- =====================================================================
set search_path = public, extensions;

insert into public.ambulances (call_sign, registration, operator_id, vehicle_category, equipment, status,
  base_name, base_location, last_location, last_location_at, last_location_source, last_location_accuracy_m,
  gps_status, is_simulated)
select v.call_sign, v.registration,
  (select id from public.organizations where name = 'Mumbai Ambulance Service (demo)'),
  v.category::public.vehicle_category, v.equipment, 'available'::public.ambulance_status,
  v.base_name,
  st_setsrid(st_makepoint(v.lon::float8, v.lat::float8), 4326)::geography,
  st_setsrid(st_makepoint(v.lon::float8, v.lat::float8), 4326)::geography,
  now() - make_interval(mins => v.age_min), 'simulated'::public.data_provenance, v.accuracy,
  case when v.accuracy > 100 then 'degraded' else 'ok' end, true
from (values
  ('MH-01-AMB-01','MH01AB0001','als','{defibrillator,ventilator_unit,oxygen}','Andheri Fire Station',72.8560,19.1190,2,12),
  ('MH-01-AMB-02','MH01AB0002','cardiac_als','{defibrillator,ecmo,ventilator_unit}','Bandra Station',72.8410,19.0600,3,10),
  ('MH-01-AMB-03','MH01AB0003','bls','{oxygen,stretcher}','Dadar Fire Station',72.8440,19.0190,1,15),
  ('MH-01-AMB-04','MH01AB0004','als','{defibrillator,ventilator_unit}','Kurla Station',72.8790,19.0700,4,18),
  ('MH-01-AMB-05','MH01AB0005','cardiac_als','{defibrillator,ecmo}','Powai',72.9050,19.1200,2,11),
  ('MH-01-AMB-06','MH01AB0006','bls','{oxygen}','Sion Hospital Gate',72.8600,19.0380,6,25),
  ('MH-01-AMB-07','MH01AB0007','als','{defibrillator,ventilator_unit,oxygen}','Andheri East Depot',72.8700,19.1150,1,9),
  ('MH-01-AMB-08','MH01AB0008','bls','{oxygen,stretcher}','Ghatkopar',72.9080,19.0850,5,20),
  ('MH-01-AMB-09','MH01AB0009','als','{defibrillator,ventilator_unit}','Borivali',72.8560,19.2300,3,14),
  ('MH-01-AMB-10','MH01AB0010','cardiac_als','{defibrillator,ecmo,ventilator_unit}','Worli Sea Face',72.8170,19.0100,2,13),
  ('MH-01-AMB-11','MH01AB0011','bls','{oxygen}','Chembur',72.9000,19.0550,7,30),
  ('MH-01-AMB-12','MH01AB0012','als','{defibrillator,ventilator_unit}','Mulund',72.9560,19.1720,4,16),
  ('MH-01-AMB-13','MH01AB0013','bls','{oxygen,stretcher}','Vashi',72.9980,19.0750,2,22),
  ('MH-01-AMB-14','MH01AB0014','als','{defibrillator,ventilator_unit}','Thane Station',72.9700,19.1900,3,17),
  ('MH-01-AMB-15','MH01AB0015','bls','{oxygen}','Colaba',72.8250,18.9150,9,35),
  ('MH-01-AMB-16','MH01AB0016','als','{defibrillator,ventilator_unit}','Malad',72.8460,19.1900,2,12),
  ('MH-01-AMB-17','MH01AB0017','bls','{oxygen}','Kandivali',72.8500,19.2100,5,19),
  ('MH-01-AMB-18','MH01AB0018','als','{defibrillator,ventilator_unit}','Vikhroli',72.9300,19.1100,3,15)
) as v(call_sign, registration, category, equipment, base_name, lon, lat, age_min, accuracy)
on conflict (call_sign) do nothing;

-- Crews (simulated staff; one paramedic is linked to the demo crew account).
insert into public.ambulance_crews (ambulance_id, member_name, crew_role, phone, is_active)
select a.id, v.name, v.role, v.phone, true
from public.ambulances a
join (values
  ('MH-01-AMB-01','Suresh Kadam','paramedic','+91 90000 00001'),
  ('MH-01-AMB-01','Rina Sawant','emt','+91 90000 00002'),
  ('MH-01-AMB-02','Imran Shaikh','paramedic','+91 90000 00003'),
  ('MH-01-AMB-03','Deepak More','emt','+91 90000 00004'),
  ('MH-01-AMB-04','Anil Jadhav','paramedic','+91 90000 00005'),
  ('MH-01-AMB-05','Farah Qureshi','paramedic','+91 90000 00006'),
  ('MH-01-AMB-06','Manoj Pawar','emt','+91 90000 00007'),
  ('MH-01-AMB-07','Vikram Patil','paramedic','+91 90000 00008'),
  ('MH-01-AMB-07','Neha Kulkarni','emt','+91 90000 00009'),
  ('MH-01-AMB-08','Santosh Gaikwad','emt','+91 90000 00010'),
  ('MH-01-AMB-09','Rahul Bhosale','paramedic','+91 90000 00011'),
  ('MH-01-AMB-10','Aarti Salvi','paramedic','+91 90000 00012'),
  ('MH-01-AMB-11','Kiran Shetty','emt','+91 90000 00013'),
  ('MH-01-AMB-12','Prakash Naik','paramedic','+91 90000 00014'),
  ('MH-01-AMB-13','Sneha Patkar','emt','+91 90000 00015'),
  ('MH-01-AMB-14','Yusuf Khan','paramedic','+91 90000 00016'),
  ('MH-01-AMB-15','Ganesh Sawant','emt','+91 90000 00017'),
  ('MH-01-AMB-16','Ritu Verma','paramedic','+91 90000 00018'),
  ('MH-01-AMB-17','Ajay Chavan','emt','+91 90000 00019'),
  ('MH-01-AMB-18','Sana Ansari','paramedic','+91 90000 00020')
) as v(call_sign, name, role, phone) on v.call_sign = a.call_sign
where not exists (
  select 1 from public.ambulance_crews c where c.ambulance_id = a.id and c.member_name = v.name
);

-- Link the demo crew account to its paramedic row.
update public.ambulance_crews c set user_id = u.id
from auth.users u
where u.email = 'crew@goldenhour.demo'
  and c.ambulance_id = (select id from public.ambulances where call_sign = 'MH-01-AMB-07')
  and c.crew_role = 'paramedic'
  and c.user_id is null;

-- Seed location history (a few points per vehicle, simulated).
insert into public.ambulance_locations (ambulance_id, location, recorded_at, source, accuracy_m)
select a.id, a.last_location, now() - make_interval(mins => g), 'simulated', a.last_location_accuracy_m
from public.ambulances a
cross join generate_series(1, 3) as g
where a.last_location is not null;

-- Two vehicles deliberately offline / out of service, to exercise failure states.
update public.ambulances set status = 'offline', gps_status = 'lost', status_note = 'Radio silence since 22:40'
 where call_sign = 'MH-01-AMB-15';
update public.ambulances set status = 'out_of_service', status_note = 'Scheduled maintenance'
 where call_sign = 'MH-01-AMB-17';
