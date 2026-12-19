/** Local approximation for active circular hazards along a routed polyline. */
export type Point = { lat: number; lon: number };
export type HazardCircle = {
  id: string; title: string; severity: string;
  lat: number; lon: number; affected_radius_m: number;
};
export type HazardImpact = { id: string; title: string; severity: string; delay_minutes: number };

function distanceToSegmentM(p: Point, a: Point, b: Point): number {
  const xScale = 111320 * Math.cos(p.lat * Math.PI / 180);
  const yScale = 110570;
  const ax = (a.lon - p.lon) * xScale, ay = (a.lat - p.lat) * yScale;
  const bx = (b.lon - p.lon) * xScale, by = (b.lat - p.lat) * yScale;
  const dx = bx - ax, dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

export function isValidRouteGeometry(geometry: [number, number][] | undefined): boolean {
  return Boolean(geometry && geometry.length >= 2 &&
    geometry.every(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat)));
}

export function evaluateRouteHazards(geometry: [number, number][] | undefined, hazards: HazardCircle[]) {
  const valid = isValidRouteGeometry(geometry);
  if (!valid) {
    return { blocked: hazards.some(h => h.severity === "impassable"), impacts: [] as HazardImpact[] };
  }
  const impacts: HazardImpact[] = [];
  for (const h of hazards) {
    const intersects = geometry!.slice(1).some(([lon, lat], i) =>
      distanceToSegmentM(h, { lon: geometry![i][0], lat: geometry![i][1] }, { lon, lat }) <= h.affected_radius_m
    );
    if (!intersects) continue;
    const delay = h.severity === "moderate" ? 2 : h.severity === "high" ? 5 : 0;
    impacts.push({ id: h.id, title: h.title, severity: h.severity, delay_minutes: delay });
  }
  return { blocked: impacts.some(h => h.severity === "impassable"), impacts };
}
