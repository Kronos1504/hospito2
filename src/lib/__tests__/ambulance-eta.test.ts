import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { matrixMock, conditionsMock } = vi.hoisted(() => ({
  matrixMock: vi.fn(),
  conditionsMock: vi.fn(),
}));

vi.mock("@/lib/matrix", () => ({ matrix: matrixMock }));
vi.mock("@/lib/conditions", () => ({
  getEtaConditions: conditionsMock,
  conditionMultiplier: (c: {
    applied: boolean;
    peak: { factor: number };
    weather: { factor: number };
  }) => (c.applied ? 1 + Math.min(0.9, c.peak.factor + c.weather.factor) : 1),
}));

import { ambulanceSceneEtas, sceneEta } from "@/lib/ambulance-eta";

const SCENE = { lat: 19.076, lon: 72.8777 };

beforeEach(() => {
  matrixMock.mockReset();
  conditionsMock.mockReset();
  conditionsMock.mockResolvedValue({
    applied: true,
    trafficAware: false,
    peak: { label: "Morning peak", factor: 0.3, window: "08:00–11:00 IST" },
    weather: {
      label: "No significant rain",
      factor: 0,
      source: "Open-Meteo current rainfall",
      rainfallMm: 0,
      monsoonMode: false,
    },
    notes: [],
  });
});

describe("sceneEta", () => {
  const cell = { distanceM: 5627, durationS: 629 };

  it("uses the live-traffic duration as-is and ignores the conditions multiplier", () => {
    expect(sceneEta(cell, true, 1.5)).toEqual({ etaMinutes: 10, distanceKm: 5.6 });
  });

  it("applies the peak/weather multiplier to non-traffic-aware durations", () => {
    expect(sceneEta(cell, false, 1.3)).toEqual({ etaMinutes: 13, distanceKm: 5.6 });
  });

  it("rounds to at least one minute and returns null for missing cells", () => {
    expect(sceneEta({ distanceM: 200, durationS: 10 }, false, 1)).toEqual({
      etaMinutes: 1,
      distanceKm: 0.2,
    });
    expect(sceneEta(null, true, 1)).toBeNull();
  });
});

describe("ambulanceSceneEtas", () => {
  const ambulances = [
    { id: "amb-1", lat: 19.1197, lon: 72.8466 },
    { id: "amb-2", lat: 19.0176, lon: 72.8562 },
    { id: "amb-noloc", lat: null, lon: null },
  ];

  it("asks the matrix for ambulance origins to the scene and skips unlocated units", async () => {
    matrixMock.mockResolvedValue({
      provider: "tomtom_matrix",
      trafficAware: true,
      cells: [[{ distanceM: 4200, durationS: 780 }], [null]],
    });

    const result = await ambulanceSceneEtas(SCENE, ambulances);

    expect(matrixMock).toHaveBeenCalledWith(
      [
        { lat: 19.1197, lon: 72.8466 },
        { lat: 19.0176, lon: 72.8562 },
      ],
      [SCENE],
    );
    expect(result.provider).toBe("tomtom_matrix");
    expect(result.trafficAware).toBe(true);
    expect(result.conditionsApplied).toEqual([]);
    expect(result.byId["amb-1"]).toEqual({ etaMinutes: 13, distanceKm: 4.2 });
    expect(result.byId["amb-2"]).toBeUndefined();
    expect(result.byId["amb-noloc"]).toBeUndefined();
    expect(conditionsMock).not.toHaveBeenCalled();
  });

  it("adds the peak/weather allowance when the matrix is not traffic-aware", async () => {
    matrixMock.mockResolvedValue({
      provider: "osrm_table",
      trafficAware: false,
      cells: [[{ distanceM: 5627, durationS: 629 }]],
    });

    const result = await ambulanceSceneEtas(SCENE, [ambulances[0]]);

    expect(result.provider).toBe("osrm_table");
    expect(result.trafficAware).toBe(false);
    expect(result.conditionsApplied).toEqual(["Morning peak +30%"]);
    expect(result.byId["amb-1"]).toEqual({ etaMinutes: 13, distanceKm: 5.6 });
  });

  it("returns no ETAs when every provider fails or nothing is located", async () => {
    matrixMock.mockResolvedValue(null);
    const failed = await ambulanceSceneEtas(SCENE, [ambulances[0]]);
    expect(failed.byId).toEqual({});
    expect(failed.provider).toBeNull();

    matrixMock.mockClear();
    const none = await ambulanceSceneEtas(SCENE, [ambulances[2]]);
    expect(none.byId).toEqual({});
    expect(matrixMock).not.toHaveBeenCalled();
  });
});
