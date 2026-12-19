import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const provenance = v.union(
  v.literal("real"),
  v.literal("simulated"),
  v.literal("manual"),
  v.literal("unknown"),
);

export const appRole = v.union(
  v.literal("super_admin"),
  v.literal("dispatcher"),
  v.literal("ambulance_crew"),
  v.literal("hospital_admin"),
  v.literal("hospital_emergency_team"),
  v.literal("family"),
);

const readinessLevel = v.union(
  v.literal("ready"),
  v.literal("limited"),
  v.literal("unavailable"),
  v.literal("unknown"),
  v.literal("stale"),
);

const availabilityStatus = v.union(
  v.literal("available"),
  v.literal("limited"),
  v.literal("unavailable"),
  v.literal("unknown"),
);

const specialistStatus = v.union(
  v.literal("available"),
  v.literal("on_call"),
  v.literal("unavailable"),
  v.literal("unknown"),
);

const equipmentStatus = v.union(
  v.literal("operational"),
  v.literal("limited"),
  v.literal("unavailable"),
  v.literal("unknown"),
);

const receivingStatus = v.union(
  v.literal("accepting"),
  v.literal("restricted"),
  v.literal("diverting"),
  v.literal("closed"),
  v.literal("unknown"),
);

const hospitalType = v.union(
  v.literal("municipal"),
  v.literal("state_government"),
  v.literal("central_government"),
  v.literal("private"),
  v.literal("trust"),
  v.literal("unknown"),
);

const emergencyCategory = v.union(
  v.literal("cardiac"),
  v.literal("stroke"),
  v.literal("trauma"),
  v.literal("road_accident"),
  v.literal("obstetric"),
  v.literal("general_critical"),
);

export const caseStatus = v.union(
  v.literal("NEW"),
  v.literal("TRIAGED"),
  v.literal("MATCHING"),
  v.literal("HOSPITAL_SELECTED"),
  v.literal("AMBULANCE_ASSIGNED"),
  v.literal("EN_ROUTE_TO_SCENE"),
  v.literal("PATIENT_ONBOARD"),
  v.literal("EN_ROUTE_TO_HOSPITAL"),
  v.literal("ARRIVED"),
  v.literal("HANDOFF_COMPLETED"),
  v.literal("CLOSED"),
  v.literal("CANCELLED"),
  v.literal("BLOCKED"),
  v.literal("REROUTING"),
  v.literal("REQUIRES_REVIEW"),
);

const preAlertStatus = v.union(
  v.literal("DRAFT"),
  v.literal("SENT"),
  v.literal("DELIVERED"),
  v.literal("ACKNOWLEDGED"),
  v.literal("ACCEPTED"),
  v.literal("PREPARING"),
  v.literal("READY"),
  v.literal("REJECTED"),
  v.literal("EXPIRED"),
  v.literal("CANCELLED"),
);

const ambulanceStatus = v.union(
  v.literal("available"),
  v.literal("assigned"),
  v.literal("en_route_to_scene"),
  v.literal("at_scene"),
  v.literal("transporting"),
  v.literal("at_hospital"),
  v.literal("returning"),
  v.literal("out_of_service"),
  v.literal("offline"),
);

const vehicleCategory = v.union(
  v.literal("bls"),
  v.literal("als"),
  v.literal("cardiac_als"),
  v.literal("neonatal"),
  v.literal("patient_transport"),
);

const hazardType = v.union(
  v.literal("waterlogging"),
  v.literal("flooding"),
  v.literal("road_closure"),
  v.literal("accident"),
  v.literal("congestion"),
  v.literal("construction"),
  v.literal("other"),
);

const hazardSeverity = v.union(
  v.literal("low"),
  v.literal("moderate"),
  v.literal("high"),
  v.literal("impassable"),
);

const point = v.array(v.number());

export default defineSchema({
  users: defineTable({}),

  organizations: defineTable({
    name: v.string(),
    orgType: v.string(),
    isSimulated: v.boolean(),
    contactPhone: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_name", ["name"]),

  profiles: defineTable({
    userId: v.string(),
    fullName: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    organizationId: v.optional(v.id("organizations")),
    isActive: v.boolean(),
    isDemo: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_email", ["email"]),

  userRoles: defineTable({
    userId: v.string(),
    role: appRole,
    organizationId: v.optional(v.id("organizations")),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_role", ["role"]),

  hospitalUsers: defineTable({
    userId: v.string(),
    hospitalId: v.id("hospitals"),
    title: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_hospital", ["hospitalId"]),

  platformSettings: defineTable({
    key: v.string(),
    value: v.any(),
    description: v.optional(v.string()),
    updatedBy: v.optional(v.string()),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  wards: defineTable({
    code: v.string(),
    name: v.string(),
    zone: v.optional(v.string()),
    // MultiPolygon rings: [polygon][ring][point][lon, lat]
    boundary: v.any(),
    centroidLat: v.optional(v.number()),
    centroidLon: v.optional(v.number()),
    provenance,
    sourceName: v.optional(v.string()),
    sourceRef: v.optional(v.string()),
    retrievedAt: v.optional(v.number()),
  }).index("by_code", ["code"]),

  localities: defineTable({
    name: v.string(),
    placeType: v.optional(v.string()),
    wardCode: v.optional(v.string()),
    lat: v.number(),
    lon: v.number(),
    provenance,
    sourceRef: v.optional(v.string()),
  }).index("by_name", ["name"]),

  roadCorridors: defineTable({
    key: v.string(),
    name: v.string(),
    // MultiLineString: [line][point][lon, lat]
    geometry: v.any(),
    lengthKm: v.optional(v.number()),
    provenance,
    sourceName: v.optional(v.string()),
    retrievedAt: v.optional(v.number()),
  }).index("by_key", ["key"]),

  capabilityCatalog: defineTable({
    key: v.string(),
    label: v.string(),
    kind: v.union(
      v.literal("facility"),
      v.literal("bed"),
      v.literal("specialist"),
      v.literal("equipment"),
    ),
    description: v.optional(v.string()),
    sortOrder: v.number(),
  }).index("by_key", ["key"]),

  hospitals: defineTable({
    name: v.string(),
    shortName: v.optional(v.string()),
    address: v.optional(v.string()),
    wardCode: v.optional(v.string()),
    locality: v.optional(v.string()),
    city: v.optional(v.string()),
    lat: v.number(),
    lon: v.number(),
    locationProvenance: provenance,
    hospitalType,
    hospitalTypeProvenance: provenance,
    phone: v.optional(v.string()),
    organizationId: v.optional(v.id("organizations")),
    sourceName: v.optional(v.string()),
    sourceRef: v.optional(v.string()),
    sourceRetrievedAt: v.optional(v.number()),
    receivingStatus,
    receivingStatusNote: v.optional(v.string()),
    receivingStatusProvenance: provenance,
    receivingStatusUpdatedAt: v.optional(v.number()),
    dataFeedType: v.union(
      v.literal("live_integration"),
      v.literal("manual"),
      v.literal("simulated"),
      v.literal("none"),
    ),
    simFeedState: v.union(
      v.literal("online"),
      v.literal("offline"),
      v.literal("none"),
    ),
    simPinned: v.boolean(),
    verificationStatus: v.union(
      v.literal("verified"),
      v.literal("unverified"),
      v.literal("pending"),
    ),
    freshnessThresholdMinutes: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_name", ["name"])
    .index("by_ward", ["wardCode"])
    .index("by_active", ["isActive"]),

  hospitalCapabilities: defineTable({
    hospitalId: v.id("hospitals"),
    capabilityKey: v.string(),
    status: availabilityStatus,
    note: v.optional(v.string()),
    provenance,
    verified: v.boolean(),
    reportedBy: v.optional(v.string()),
    reportedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_hospital", ["hospitalId"])
    .index("by_hospital_key", ["hospitalId", "capabilityKey"]),

  hospitalResources: defineTable({
    hospitalId: v.id("hospitals"),
    resourceKey: v.string(),
    availableCount: v.optional(v.number()),
    totalCount: v.optional(v.number()),
    provenance,
    verified: v.boolean(),
    note: v.optional(v.string()),
    reportedBy: v.optional(v.string()),
    reportedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_hospital", ["hospitalId"])
    .index("by_hospital_key", ["hospitalId", "resourceKey"])
    .index("by_resource", ["resourceKey"]),

  hospitalSpecialists: defineTable({
    hospitalId: v.id("hospitals"),
    specialtyKey: v.string(),
    status: specialistStatus,
    onDutyCount: v.optional(v.number()),
    provenance,
    verified: v.boolean(),
    note: v.optional(v.string()),
    reportedBy: v.optional(v.string()),
    reportedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_hospital", ["hospitalId"])
    .index("by_hospital_key", ["hospitalId", "specialtyKey"]),

  hospitalEquipment: defineTable({
    hospitalId: v.id("hospitals"),
    equipmentKey: v.string(),
    status: equipmentStatus,
    availableCount: v.optional(v.number()),
    totalCount: v.optional(v.number()),
    provenance,
    verified: v.boolean(),
    note: v.optional(v.string()),
    reportedBy: v.optional(v.string()),
    reportedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_hospital", ["hospitalId"])
    .index("by_hospital_key", ["hospitalId", "equipmentKey"]),

  hospitalUpdateLog: defineTable({
    hospitalId: v.id("hospitals"),
    tableName: v.string(),
    itemKey: v.string(),
    oldValue: v.optional(v.any()),
    newValue: v.optional(v.any()),
    provenance: v.optional(provenance),
    verified: v.optional(v.boolean()),
    changedBy: v.optional(v.string()),
    changedByLabel: v.optional(v.string()),
    reason: v.optional(v.string()),
    changedAt: v.number(),
  }).index("by_hospital", ["hospitalId", "changedAt"]),

  hospitalReadinessSnapshots: defineTable({
    hospitalId: v.id("hospitals"),
    capturedAt: v.number(),
    overallLevel: readinessLevel,
    icuAvailable: v.optional(v.number()),
    icuTotal: v.optional(v.number()),
    specialistsAvailable: v.optional(v.number()),
    summary: v.any(),
    reason: v.string(),
    provenance,
  })
    .index("by_hospital", ["hospitalId", "capturedAt"])
    .index("by_time", ["capturedAt"]),

  requirementTemplates: defineTable({
    category: emergencyCategory,
    capabilityKey: v.string(),
    requirementLevel: v.union(v.literal("essential"), v.literal("desirable")),
    minQuantity: v.number(),
    rationale: v.optional(v.string()),
    validationStatus: v.string(),
    validatedBy: v.optional(v.string()),
    validatedAt: v.optional(v.number()),
    updatedBy: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_category", ["category"])
    .index("by_category_key", ["category", "capabilityKey"]),

  ambulances: defineTable({
    callSign: v.string(),
    registration: v.optional(v.string()),
    operatorId: v.optional(v.id("organizations")),
    vehicleCategory,
    equipment: v.array(v.string()),
    status: ambulanceStatus,
    statusNote: v.optional(v.string()),
    baseName: v.optional(v.string()),
    baseLat: v.optional(v.number()),
    baseLon: v.optional(v.number()),
    lastLat: v.optional(v.number()),
    lastLon: v.optional(v.number()),
    lastLocationAt: v.optional(v.number()),
    lastLocationSource: v.optional(provenance),
    lastLocationAccuracyM: v.optional(v.number()),
    gpsStatus: v.union(
      v.literal("ok"),
      v.literal("degraded"),
      v.literal("lost"),
      v.literal("unknown"),
    ),
    currentCaseId: v.optional(v.id("emergencyCases")),
    isSimulated: v.boolean(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_call_sign", ["callSign"])
    .index("by_status", ["status"])
    .index("by_active", ["isActive"]),

  ambulanceCrews: defineTable({
    ambulanceId: v.id("ambulances"),
    userId: v.optional(v.string()),
    memberName: v.string(),
    crewRole: v.string(),
    phone: v.optional(v.string()),
    isActive: v.boolean(),
    shiftStart: v.optional(v.number()),
    shiftEnd: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_ambulance", ["ambulanceId"])
    .index("by_user", ["userId"]),

  ambulanceLocations: defineTable({
    ambulanceId: v.id("ambulances"),
    lat: v.number(),
    lon: v.number(),
    recordedAt: v.number(),
    receivedAt: v.number(),
    speedKmh: v.optional(v.number()),
    heading: v.optional(v.number()),
    accuracyM: v.optional(v.number()),
    source: provenance,
    caseId: v.optional(v.id("emergencyCases")),
  }).index("by_ambulance", ["ambulanceId", "recordedAt"]),

  ambulanceStatusHistory: defineTable({
    ambulanceId: v.id("ambulances"),
    fromStatus: v.optional(ambulanceStatus),
    toStatus: ambulanceStatus,
    caseId: v.optional(v.id("emergencyCases")),
    changedBy: v.optional(v.string()),
    changedByLabel: v.optional(v.string()),
    note: v.optional(v.string()),
    changedAt: v.number(),
  }).index("by_ambulance", ["ambulanceId", "changedAt"]),

  emergencyCases: defineTable({
    caseNumber: v.string(),
    status: caseStatus,
    previousStatus: v.optional(caseStatus),
    transferPending: v.optional(v.boolean()),
    transferFromHospitalId: v.optional(v.id("hospitals")),
    category: emergencyCategory,
    acuity: v.union(
      v.literal("critical"),
      v.literal("serious"),
      v.literal("stable"),
      v.literal("unknown"),
    ),
    lat: v.number(),
    lon: v.number(),
    incidentAddress: v.optional(v.string()),
    incidentLandmark: v.optional(v.string()),
    wardCode: v.optional(v.string()),
    locality: v.optional(v.string()),
    locationSource: v.string(),
    locationConfirmed: v.boolean(),
    patientAgeYears: v.optional(v.number()),
    patientAgeGroup: v.string(),
    patientSex: v.string(),
    description: v.optional(v.string()),
    reportedSymptoms: v.array(v.string()),
    observations: v.optional(v.string()),
    ambulanceRequirement: v.optional(vehicleCategory),
    requirementsConfirmed: v.boolean(),
    requirementsConfirmedBy: v.optional(v.string()),
    requirementsConfirmedAt: v.optional(v.number()),
    destinationHospitalId: v.optional(v.id("hospitals")),
    destinationApprovedBy: v.optional(v.string()),
    destinationApprovedAt: v.optional(v.number()),
    currentAmbulanceId: v.optional(v.id("ambulances")),
    currentEtaAt: v.optional(v.number()),
    sceneEtaAt: v.optional(v.number()),
    etaUpdatedAt: v.optional(v.number()),
    isSimulated: v.boolean(),
    provenance,
    reviewReason: v.optional(v.string()),
    cancelReason: v.optional(v.string()),
    createdBy: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    triagedAt: v.optional(v.number()),
    matchingStartedAt: v.optional(v.number()),
    hospitalSelectedAt: v.optional(v.number()),
    ambulanceAssignedAt: v.optional(v.number()),
    enRouteSceneAt: v.optional(v.number()),
    atSceneAt: v.optional(v.number()),
    patientOnboardAt: v.optional(v.number()),
    enRouteHospitalAt: v.optional(v.number()),
    arrivedHospitalAt: v.optional(v.number()),
    handoffCompletedAt: v.optional(v.number()),
    closedAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
  })
    .index("by_case_number", ["caseNumber"])
    .index("by_status", ["status"])
    .index("by_created", ["createdAt"])
    .index("by_category", ["category", "createdAt"])
    .index("by_ward", ["wardCode", "createdAt"])
    .index("by_destination", ["destinationHospitalId"])
    .index("by_ambulance", ["currentAmbulanceId"]),

  emergencyPatientIdentity: defineTable({
    caseId: v.id("emergencyCases"),
    patientName: v.optional(v.string()),
    callerName: v.optional(v.string()),
    callerPhone: v.optional(v.string()),
    relationToPatient: v.optional(v.string()),
    notes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_case", ["caseId"]),

  emergencyRequirements: defineTable({
    caseId: v.id("emergencyCases"),
    capabilityKey: v.string(),
    requirementLevel: v.union(v.literal("essential"), v.literal("desirable")),
    minQuantity: v.number(),
    source: v.string(),
    confirmed: v.boolean(),
    confirmedBy: v.optional(v.string()),
    confirmedAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_case", ["caseId"]),

  emergencyVitals: defineTable({
    caseId: v.id("emergencyCases"),
    recordedAt: v.number(),
    recordedBy: v.optional(v.string()),
    recordedByLabel: v.optional(v.string()),
    enteredByQualified: v.boolean(),
    heartRate: v.optional(v.number()),
    systolicBp: v.optional(v.number()),
    diastolicBp: v.optional(v.number()),
    spo2: v.optional(v.number()),
    respiratoryRate: v.optional(v.number()),
    temperatureC: v.optional(v.number()),
    gcs: v.optional(v.number()),
    bloodGlucoseMgdl: v.optional(v.number()),
    notes: v.optional(v.string()),
  }).index("by_case", ["caseId", "recordedAt"]),

  emergencyCaseEvents: defineTable({
    caseId: v.id("emergencyCases"),
    eventType: v.string(),
    fromStatus: v.optional(caseStatus),
    toStatus: v.optional(caseStatus),
    actorId: v.optional(v.string()),
    actorLabel: v.optional(v.string()),
    payload: v.any(),
    clientRecordedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_case", ["caseId", "createdAt"])
    .index("by_created", ["createdAt"]),

  emergencyAssignments: defineTable({
    caseId: v.id("emergencyCases"),
    hospitalId: v.id("hospitals"),
    status: v.union(
      v.literal("approved"),
      v.literal("confirmed"),
      v.literal("rejected"),
      v.literal("superseded"),
      v.literal("completed"),
      v.literal("cancelled"),
    ),
    rank: v.optional(v.number()),
    eligibility: v.optional(v.string()),
    etaMinutes: v.optional(v.number()),
    matchSnapshot: v.any(),
    readinessSnapshot: v.any(),
    overrideReason: v.optional(v.string()),
    matchingRunId: v.optional(v.id("matchingRuns")),
    approvedBy: v.optional(v.string()),
    approvedAt: v.number(),
    confirmedAt: v.optional(v.number()),
    rejectedAt: v.optional(v.number()),
    rejectionReason: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_case", ["caseId", "approvedAt"])
    .index("by_hospital", ["hospitalId", "approvedAt"]),

  matchingRuns: defineTable({
    caseId: v.id("emergencyCases"),
    runBy: v.optional(v.string()),
    runAt: v.number(),
    radiusM: v.number(),
    config: v.any(),
    routingProvider: v.optional(v.string()),
    candidatesCount: v.number(),
    eligibleCount: v.number(),
    recommendedHospitalId: v.optional(v.id("hospitals")),
    result: v.any(),
  }).index("by_case", ["caseId", "runAt"]),

  ambulanceAssignments: defineTable({
    caseId: v.id("emergencyCases"),
    ambulanceId: v.id("ambulances"),
    status: v.union(
      v.literal("pending_acceptance"),
      v.literal("accepted"),
      v.literal("declined"),
      v.literal("cancelled"),
      v.literal("completed"),
    ),
    recommended: v.boolean(),
    recommendation: v.any(),
    etaToSceneMinutes: v.optional(v.number()),
    approvedBy: v.optional(v.string()),
    createdAt: v.number(),
    acceptedAt: v.optional(v.number()),
    declinedAt: v.optional(v.number()),
    declineReason: v.optional(v.string()),
    cancelledAt: v.optional(v.number()),
    cancelReason: v.optional(v.string()),
    completedAt: v.optional(v.number()),
  })
    .index("by_case", ["caseId", "createdAt"])
    .index("by_ambulance", ["ambulanceId", "createdAt"]),

  hospitalIncomingCases: defineTable({
    hospitalId: v.id("hospitals"),
    caseId: v.id("emergencyCases"),
    status: v.union(
      v.literal("expected"),
      v.literal("arrived"),
      v.literal("handed_over"),
      v.literal("redirected"),
      v.literal("cancelled"),
    ),
    etaAt: v.optional(v.number()),
    preAlertId: v.optional(v.id("preAlerts")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_hospital", ["hospitalId", "status"])
    .index("by_case", ["caseId"]),

  routeSnapshots: defineTable({
    caseId: v.id("emergencyCases"),
    leg: v.union(v.literal("to_scene"), v.literal("to_hospital")),
    provider: v.string(),
    profile: v.string(),
    distanceM: v.optional(v.number()),
    durationS: v.optional(v.number()),
    etaAt: v.optional(v.number()),
    geometry: v.optional(point),
    alternatives: v.any(),
    hazardsConsidered: v.any(),
    trafficAware: v.boolean(),
    confidence: v.string(),
    isCurrent: v.boolean(),
    source: provenance,
    computedAt: v.number(),
    requestedBy: v.optional(v.string()),
    note: v.optional(v.string()),
  })
    .index("by_case", ["caseId", "computedAt"])
    .index("by_current", ["caseId", "leg"]),

  roadHazards: defineTable({
    hazardType,
    severity: hazardSeverity,
    title: v.string(),
    description: v.optional(v.string()),
    lat: v.number(),
    lon: v.number(),
    affectedRadiusM: v.number(),
    corridorKey: v.optional(v.string()),
    wardCode: v.optional(v.string()),
    status: v.union(
      v.literal("active"),
      v.literal("cleared"),
      v.literal("unverified"),
      v.literal("expired"),
    ),
    source: provenance,
    sourceName: v.optional(v.string()),
    reportedBy: v.optional(v.string()),
    reportedByLabel: v.optional(v.string()),
    reportedAt: v.number(),
    verifiedBy: v.optional(v.string()),
    verifiedAt: v.optional(v.number()),
    clearedAt: v.optional(v.number()),
    validUntil: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status", ["status", "reportedAt"])
    .index("by_reported", ["reportedAt"]),

  hazardReports: defineTable({
    hazardId: v.id("roadHazards"),
    reportType: v.string(),
    note: v.optional(v.string()),
    reportedBy: v.optional(v.string()),
    reportedByLabel: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_hazard", ["hazardId", "createdAt"]),

  routeChangeEvents: defineTable({
    caseId: v.id("emergencyCases"),
    leg: v.union(v.literal("to_scene"), v.literal("to_hospital")),
    previousRouteId: v.optional(v.id("routeSnapshots")),
    newRouteId: v.optional(v.id("routeSnapshots")),
    reason: v.string(),
    deltaMinutes: v.optional(v.number()),
    requiresConfirmation: v.boolean(),
    confirmedBy: v.optional(v.string()),
    confirmedAt: v.optional(v.number()),
    payload: v.any(),
    createdAt: v.number(),
  }).index("by_case", ["caseId", "createdAt"]),

  preAlerts: defineTable({
    caseId: v.id("emergencyCases"),
    hospitalId: v.id("hospitals"),
    status: preAlertStatus,
    version: v.number(),
    clinicalSummary: v.optional(v.string()),
    requiredFacilities: v.array(v.string()),
    requiredSpecialists: v.array(v.string()),
    ambulanceCallSign: v.optional(v.string()),
    etaAt: v.optional(v.number()),
    previousEtaAt: v.optional(v.number()),
    etaUpdatedAt: v.optional(v.number()),
    createdBy: v.optional(v.string()),
    createdAt: v.number(),
    sentAt: v.optional(v.number()),
    deliveredAt: v.optional(v.number()),
    acknowledgedAt: v.optional(v.number()),
    acceptedAt: v.optional(v.number()),
    preparingAt: v.optional(v.number()),
    readyAt: v.optional(v.number()),
    rejectedAt: v.optional(v.number()),
    expiredAt: v.optional(v.number()),
    rejectionReason: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_case", ["caseId", "createdAt"])
    .index("by_hospital", ["hospitalId", "status", "createdAt"]),

  preAlertEvents: defineTable({
    preAlertId: v.id("preAlerts"),
    fromStatus: v.optional(preAlertStatus),
    toStatus: preAlertStatus,
    actorId: v.optional(v.string()),
    actorLabel: v.optional(v.string()),
    note: v.optional(v.string()),
    payload: v.any(),
    createdAt: v.number(),
  }).index("by_pre_alert", ["preAlertId", "createdAt"]),

  hospitalAcknowledgements: defineTable({
    preAlertId: v.id("preAlerts"),
    hospitalId: v.id("hospitals"),
    response: v.string(),
    note: v.optional(v.string()),
    missingResources: v.array(v.string()),
    acknowledgedBy: v.optional(v.string()),
    acknowledgedByLabel: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_pre_alert", ["preAlertId", "createdAt"]),

  clinicalHandoffs: defineTable({
    caseId: v.id("emergencyCases"),
    hospitalId: v.id("hospitals"),
    arrivedAt: v.optional(v.number()),
    receivingTeamConfirmed: v.boolean(),
    receivingClinician: v.optional(v.string()),
    handoffStatus: v.string(),
    handoffAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    recordedBy: v.optional(v.string()),
    recordedByLabel: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_case", ["caseId"]),

  familyAccessTokens: defineTable({
    caseId: v.id("emergencyCases"),
    tokenHash: v.string(),
    label: v.optional(v.string()),
    createdBy: v.optional(v.string()),
    createdAt: v.number(),
    expiresAt: v.number(),
    revokedAt: v.optional(v.number()),
    lastViewedAt: v.optional(v.number()),
    viewCount: v.number(),
  })
    .index("by_hash", ["tokenHash"])
    .index("by_case", ["caseId"]),

  auditLogs: defineTable({
    actorId: v.optional(v.string()),
    actorLabel: v.optional(v.string()),
    action: v.string(),
    entityType: v.string(),
    entityId: v.optional(v.string()),
    caseId: v.optional(v.id("emergencyCases")),
    before: v.optional(v.any()),
    after: v.optional(v.any()),
    ip: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_created", ["createdAt"])
    .index("by_entity", ["entityType", "entityId"])
    .index("by_actor", ["actorId", "createdAt"]),

  integrations: defineTable({
    key: v.string(),
    name: v.string(),
    category: v.string(),
    provider: v.optional(v.string()),
    status: v.string(),
    config: v.any(),
    lastSuccessAt: v.optional(v.number()),
    lastAttemptAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
    notes: v.optional(v.string()),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  counters: defineTable({
    name: v.string(),
    value: v.number(),
  }).index("by_name", ["name"]),

  // Multi-agency coordination: partner directory and manual requests.
  // External partner systems are not connected; requests are shared records
  // that staff act on outside the system (stated in the UI).
  partnerAgencies: defineTable({
    key: v.string(),
    name: v.string(),
    kind: v.union(
      v.literal("ambulance_108"),
      v.literal("private_operator"),
      v.literal("municipal"),
      v.literal("police"),
    ),
    description: v.string(),
    integrationStatus: v.union(
      v.literal("connected"),
      v.literal("manual_shared"),
      v.literal("not_configured"),
    ),
    notes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  agencyRequests: defineTable({
    agencyKey: v.string(),
    kind: v.union(
      v.literal("traffic_assistance"),
      v.literal("police_escort"),
      v.literal("interfacility_transfer"),
      v.literal("108_handoff"),
      v.literal("information"),
    ),
    status: v.union(
      v.literal("open"),
      v.literal("acknowledged"),
      v.literal("closed"),
    ),
    caseId: v.optional(v.id("emergencyCases")),
    location: v.optional(v.string()),
    note: v.string(),
    createdBy: v.string(),
    createdByName: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_created", ["createdAt"])
    .index("by_case", ["caseId"]),
});
