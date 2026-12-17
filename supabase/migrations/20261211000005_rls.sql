-- =====================================================================
-- Golden Hour · Migration 5 · Row Level Security
-- Database-side authorization. The frontend is never the authority.
-- =====================================================================
set search_path = public, extensions;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.user_invitations enable row level security;
alter table public.platform_settings enable row level security;
alter table public.wards enable row level security;
alter table public.localities enable row level security;
alter table public.road_corridors enable row level security;
alter table public.capability_catalog enable row level security;
alter table public.hospitals enable row level security;
alter table public.hospital_capabilities enable row level security;
alter table public.hospital_resources enable row level security;
alter table public.hospital_specialists enable row level security;
alter table public.hospital_equipment enable row level security;
alter table public.hospital_update_log enable row level security;
alter table public.hospital_readiness_snapshots enable row level security;
alter table public.hospital_users enable row level security;
alter table public.ambulance_operator_users enable row level security;
alter table public.requirement_templates enable row level security;
alter table public.ambulances enable row level security;
alter table public.ambulance_crews enable row level security;
alter table public.ambulance_locations enable row level security;
alter table public.ambulance_status_history enable row level security;
alter table public.emergency_cases enable row level security;
alter table public.emergency_patient_identity enable row level security;
alter table public.emergency_requirements enable row level security;
alter table public.emergency_vitals enable row level security;
alter table public.emergency_case_events enable row level security;
alter table public.emergency_assignments enable row level security;
alter table public.matching_runs enable row level security;
alter table public.ambulance_assignments enable row level security;
alter table public.hospital_incoming_cases enable row level security;
alter table public.case_status_transitions enable row level security;
alter table public.route_snapshots enable row level security;
alter table public.road_hazards enable row level security;
alter table public.hazard_reports enable row level security;
alter table public.route_change_events enable row level security;
alter table public.pre_alerts enable row level security;
alter table public.pre_alert_events enable row level security;
alter table public.hospital_acknowledgements enable row level security;
alter table public.clinical_handoffs enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_delivery_logs enable row level security;
alter table public.family_access_tokens enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.integrations enable row level security;
alter table public.data_source_health enable row level security;
alter table public.audit_logs enable row level security;
alter table public.system_events enable row level security;

-- ---------------------------------------------------------------------
-- Reference data: readable by any signed-in user, writable by admins only.
-- ---------------------------------------------------------------------
create policy wards_read on public.wards for select to authenticated using (true);
create policy wards_admin on public.wards for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy localities_read on public.localities for select to authenticated using (true);
create policy localities_admin on public.localities for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy corridors_read on public.road_corridors for select to authenticated using (true);
create policy corridors_admin on public.road_corridors for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy catalog_read on public.capability_catalog for select to authenticated using (true);
create policy catalog_admin on public.capability_catalog for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy transitions_read on public.case_status_transitions for select to authenticated using (true);

-- ---------------------------------------------------------------------
-- Organizations / profiles / roles
-- ---------------------------------------------------------------------
create policy org_read on public.organizations for select to authenticated using (true);
create policy org_admin on public.organizations for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy profiles_self_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_dispatch());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_admin_all on public.profiles for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy roles_self_read on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_super_admin());
create policy roles_admin_write on public.user_roles for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy invitations_admin on public.user_invitations for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy settings_read on public.platform_settings for select to authenticated using (true);
create policy settings_admin on public.platform_settings for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- ---------------------------------------------------------------------
-- Hospitals: network visibility for all staff; writes restricted by role.
-- ---------------------------------------------------------------------
create policy hospitals_read on public.hospitals for select to authenticated using (public.is_staff());
create policy hospitals_admin_write on public.hospitals for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
-- A hospital's own administrators may edit its operational profile fields.
create policy hospitals_own_update on public.hospitals for update to authenticated
  using (public.is_hospital_user_of(id) and public.has_role('hospital_admin'))
  with check (public.is_hospital_user_of(id) and public.has_role('hospital_admin'));

create policy hosp_cap_read on public.hospital_capabilities for select to authenticated using (public.is_staff());
create policy hosp_cap_write on public.hospital_capabilities for all to authenticated
  using (public.is_super_admin() or (public.is_hospital_user_of(hospital_id) and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])))
  with check (public.is_super_admin() or (public.is_hospital_user_of(hospital_id) and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])));

create policy hosp_res_read on public.hospital_resources for select to authenticated using (public.is_staff());
create policy hosp_res_write on public.hospital_resources for all to authenticated
  using (public.is_super_admin() or (public.is_hospital_user_of(hospital_id) and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])))
  with check (public.is_super_admin() or (public.is_hospital_user_of(hospital_id) and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])));

create policy hosp_spec_read on public.hospital_specialists for select to authenticated using (public.is_staff());
create policy hosp_spec_write on public.hospital_specialists for all to authenticated
  using (public.is_super_admin() or (public.is_hospital_user_of(hospital_id) and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])))
  with check (public.is_super_admin() or (public.is_hospital_user_of(hospital_id) and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])));

create policy hosp_equip_read on public.hospital_equipment for select to authenticated using (public.is_staff());
create policy hosp_equip_write on public.hospital_equipment for all to authenticated
  using (public.is_super_admin() or (public.is_hospital_user_of(hospital_id) and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])))
  with check (public.is_super_admin() or (public.is_hospital_user_of(hospital_id) and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])));

create policy hosp_log_read on public.hospital_update_log for select to authenticated
  using (public.is_dispatch() or public.is_hospital_user_of(hospital_id));
create policy hosp_log_insert on public.hospital_update_log for insert to authenticated
  with check (public.is_dispatch() or public.is_hospital_user_of(hospital_id));

create policy hosp_snap_read on public.hospital_readiness_snapshots for select to authenticated using (public.is_staff());
create policy hosp_snap_write on public.hospital_readiness_snapshots for insert to authenticated
  with check (public.is_staff());

create policy hospital_users_read on public.hospital_users for select to authenticated
  using (user_id = (select auth.uid()) or public.is_super_admin());
create policy hospital_users_admin on public.hospital_users for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy operator_users_admin on public.ambulance_operator_users for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy req_templates_read on public.requirement_templates for select to authenticated using (public.is_staff());
create policy req_templates_admin on public.requirement_templates for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- ---------------------------------------------------------------------
-- Ambulances
-- ---------------------------------------------------------------------
create policy amb_read on public.ambulances for select to authenticated using (public.is_staff());
create policy amb_admin_write on public.ambulances for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
-- Crews may update the operational status of their own vehicle.
create policy amb_crew_update on public.ambulances for update to authenticated
  using (id in (select public.my_ambulance_ids()) and public.has_role('ambulance_crew'))
  with check (id in (select public.my_ambulance_ids()) and public.has_role('ambulance_crew'));

create policy crew_read on public.ambulance_crews for select to authenticated
  using (public.is_dispatch() or ambulance_id in (select public.my_ambulance_ids()));
create policy crew_admin on public.ambulance_crews for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy amb_loc_read on public.ambulance_locations for select to authenticated
  using (public.is_dispatch() or ambulance_id in (select public.my_ambulance_ids()));
create policy amb_loc_insert on public.ambulance_locations for insert to authenticated
  with check (public.is_dispatch() or (ambulance_id in (select public.my_ambulance_ids()) and public.has_role('ambulance_crew')));

create policy amb_hist_read on public.ambulance_status_history for select to authenticated
  using (public.is_dispatch() or ambulance_id in (select public.my_ambulance_ids()));

-- ---------------------------------------------------------------------
-- Emergency cases
-- ---------------------------------------------------------------------
create policy cases_read on public.emergency_cases for select to authenticated
  using (public.can_view_case(id));
create policy cases_dispatch_write on public.emergency_cases for all to authenticated
  using (public.is_dispatch()) with check (public.is_dispatch());
-- Crew may update the case they are assigned to (status transitions are
-- additionally validated by the transition RPC / trigger).
create policy cases_crew_update on public.emergency_cases for update to authenticated
  using (exists (select 1 from public.ambulance_assignments aa
                 where aa.case_id = id and aa.ambulance_id in (select public.my_ambulance_ids())
                   and aa.status in ('pending_acceptance','accepted'))
         and public.has_role('ambulance_crew'))
  with check (public.has_role('ambulance_crew'));
create policy cases_hospital_update on public.emergency_cases for update to authenticated
  using (destination_hospital_id in (select public.my_hospital_ids())
         and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[]))
  with check (destination_hospital_id in (select public.my_hospital_ids()));

create policy identity_read on public.emergency_patient_identity for select to authenticated
  using (public.can_view_patient_identity(case_id));
create policy identity_dispatch_write on public.emergency_patient_identity for all to authenticated
  using (public.is_dispatch()) with check (public.is_dispatch());

create policy req_read on public.emergency_requirements for select to authenticated
  using (public.can_view_case(case_id));
create policy req_dispatch_write on public.emergency_requirements for all to authenticated
  using (public.is_dispatch()) with check (public.is_dispatch());

create policy vitals_read on public.emergency_vitals for select to authenticated
  using (public.can_view_case(case_id));
create policy vitals_write on public.emergency_vitals for insert to authenticated
  with check (public.is_dispatch() or (public.has_role('ambulance_crew')
    and exists (select 1 from public.ambulance_assignments aa
                where aa.case_id = case_id and aa.ambulance_id in (select public.my_ambulance_ids())
                  and aa.status in ('pending_acceptance','accepted'))));

create policy events_read on public.emergency_case_events for select to authenticated
  using (public.can_view_case(case_id));
create policy events_insert on public.emergency_case_events for insert to authenticated
  with check (public.can_view_case(case_id));

create policy emerg_assign_read on public.emergency_assignments for select to authenticated
  using (public.can_view_case(case_id));
create policy emerg_assign_dispatch on public.emergency_assignments for all to authenticated
  using (public.is_dispatch()) with check (public.is_dispatch());
create policy emerg_assign_hospital on public.emergency_assignments for update to authenticated
  using (hospital_id in (select public.my_hospital_ids())
         and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[]))
  with check (hospital_id in (select public.my_hospital_ids()));

create policy matching_read on public.matching_runs for select to authenticated
  using (public.can_view_case(case_id));
create policy matching_dispatch on public.matching_runs for all to authenticated
  using (public.is_dispatch()) with check (public.is_dispatch());

create policy amb_assign_read on public.ambulance_assignments for select to authenticated
  using (public.is_dispatch() or ambulance_id in (select public.my_ambulance_ids())
         or public.can_view_case(case_id));
create policy amb_assign_dispatch on public.ambulance_assignments for all to authenticated
  using (public.is_dispatch()) with check (public.is_dispatch());
create policy amb_assign_crew on public.ambulance_assignments for update to authenticated
  using (ambulance_id in (select public.my_ambulance_ids()) and public.has_role('ambulance_crew'))
  with check (ambulance_id in (select public.my_ambulance_ids()));

create policy incoming_read on public.hospital_incoming_cases for select to authenticated
  using (public.is_dispatch() or hospital_id in (select public.my_hospital_ids()));
create policy incoming_write on public.hospital_incoming_cases for all to authenticated
  using (public.is_dispatch() or (hospital_id in (select public.my_hospital_ids())
         and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])))
  with check (public.is_dispatch() or (hospital_id in (select public.my_hospital_ids())
         and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])));

-- ---------------------------------------------------------------------
-- Routing & hazards
-- ---------------------------------------------------------------------
create policy routes_read on public.route_snapshots for select to authenticated
  using (public.can_view_case(case_id));
create policy routes_write on public.route_snapshots for insert to authenticated
  with check (public.is_dispatch() or (public.has_role('ambulance_crew')
    and exists (select 1 from public.ambulance_assignments aa
                where aa.case_id = case_id and aa.ambulance_id in (select public.my_ambulance_ids())
                  and aa.status in ('pending_acceptance','accepted'))));

create policy hazards_read on public.road_hazards for select to authenticated using (public.is_staff());
create policy hazards_write on public.road_hazards for all to authenticated
  using (public.is_dispatch() or public.has_role('ambulance_crew'))
  with check (public.is_dispatch() or public.has_role('ambulance_crew'));

create policy hazard_reports_read on public.hazard_reports for select to authenticated using (public.is_staff());
create policy hazard_reports_write on public.hazard_reports for insert to authenticated
  with check (public.is_staff());

create policy route_changes_read on public.route_change_events for select to authenticated
  using (public.can_view_case(case_id));
create policy route_changes_write on public.route_change_events for insert to authenticated
  with check (public.can_view_case(case_id));

-- ---------------------------------------------------------------------
-- Pre-alerts & handoff
-- ---------------------------------------------------------------------
create policy pre_alerts_read on public.pre_alerts for select to authenticated
  using (public.is_dispatch() or hospital_id in (select public.my_hospital_ids()));
create policy pre_alerts_dispatch on public.pre_alerts for all to authenticated
  using (public.is_dispatch()) with check (public.is_dispatch());
create policy pre_alerts_hospital on public.pre_alerts for update to authenticated
  using (hospital_id in (select public.my_hospital_ids())
         and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[]))
  with check (hospital_id in (select public.my_hospital_ids()));

create policy pre_alert_events_read on public.pre_alert_events for select to authenticated
  using (exists (select 1 from public.pre_alerts pa where pa.id = pre_alert_id
                 and (public.is_dispatch() or pa.hospital_id in (select public.my_hospital_ids()))));
create policy pre_alert_events_write on public.pre_alert_events for insert to authenticated
  with check (exists (select 1 from public.pre_alerts pa where pa.id = pre_alert_id
                 and (public.is_dispatch() or pa.hospital_id in (select public.my_hospital_ids()))));

create policy ack_read on public.hospital_acknowledgements for select to authenticated
  using (public.is_dispatch() or hospital_id in (select public.my_hospital_ids()));
create policy ack_write on public.hospital_acknowledgements for insert to authenticated
  with check (public.is_dispatch() or (hospital_id in (select public.my_hospital_ids())
         and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[])));

create policy handoff_read on public.clinical_handoffs for select to authenticated
  using (public.is_dispatch() or hospital_id in (select public.my_hospital_ids())
         or public.can_view_case(case_id));
create policy handoff_write on public.clinical_handoffs for all to authenticated
  using (public.is_dispatch() or (hospital_id in (select public.my_hospital_ids())
         and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[]))
         or (public.has_role('ambulance_crew') and public.can_view_case(case_id)))
  with check (public.is_dispatch() or (hospital_id in (select public.my_hospital_ids())
         and public.has_any_role(array['hospital_admin','hospital_emergency_team']::public.app_role[]))
         or (public.has_role('ambulance_crew') and public.can_view_case(case_id)));

-- ---------------------------------------------------------------------
-- Notifications: a user sees their own, plus role broadcasts.
-- ---------------------------------------------------------------------
create policy notif_read on public.notifications for select to authenticated
  using (recipient_user_id = (select auth.uid())
         or (recipient_user_id is null and recipient_role = any (public.my_roles())));
create policy notif_update on public.notifications for update to authenticated
  using (recipient_user_id = (select auth.uid())) with check (recipient_user_id = (select auth.uid()));
create policy notif_insert on public.notifications for insert to authenticated
  with check (public.is_staff());

create policy delivery_read on public.notification_delivery_logs for select to authenticated
  using (exists (select 1 from public.notifications n where n.id = notification_id
                 and (n.recipient_user_id = (select auth.uid()) or public.is_dispatch())));
create policy delivery_insert on public.notification_delivery_logs for insert to authenticated
  with check (public.is_staff());

-- Family tokens: dispatch creates and revokes. Never readable as a list by
-- family users (they present the raw token to a server route instead).
create policy family_tokens_dispatch on public.family_access_tokens for all to authenticated
  using (public.is_dispatch()) with check (public.is_dispatch());

create policy notif_prefs_own on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Integrations / health / audit
-- ---------------------------------------------------------------------
create policy integrations_read on public.integrations for select to authenticated using (public.is_staff());
create policy integrations_admin on public.integrations for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy health_read on public.data_source_health for select to authenticated using (public.is_staff());
create policy health_write on public.data_source_health for insert to authenticated with check (public.is_staff());

create policy audit_read on public.audit_logs for select to authenticated using (public.is_super_admin());
create policy audit_insert on public.audit_logs for insert to authenticated with check (public.is_staff());

create policy sys_events_read on public.system_events for select to authenticated using (public.is_super_admin());
create policy sys_events_write on public.system_events for insert to authenticated with check (public.is_staff());
