import { stops, type Parking, type Device, type Event, type Commands, type Sms } from "./types";
export const demoOnly = import.meta.env.VITE_DEMO_ONLY === "true";
export const demoDevices: Device[] = [
  {
    id: "000000000001",
    name: "T-SIM7000G",
    created_at: "2026-12-01T10:00:00Z",
    connectivity: "online",
    last_seen_at: new Date(Date.now() - 45000).toISOString(),
    expected_send_seconds: 1200,
    tracking_mode: "energy_save",
  },
  {
    id: "000000000002",
    name: "T-Call A7670E",
    created_at: "2026-12-02T10:00:00Z",
    connectivity: "offline",
    last_seen_at: new Date(Date.now() - 7200000).toISOString(),
    expected_send_seconds: 600,
    tracking_mode: "stationary",
  },
];
const stopA = [52.2129, 20.9961];
const stopB = [52.2153, 21.0331];
const stopC = [52.2478, 21.0133];
const driveAB = [
  [52.2124, 20.9995], [52.2117, 21.004], [52.2119, 21.0098], [52.2118, 21.0158],
  [52.2118, 21.0213], [52.2155, 21.0222], [52.219, 21.0255], [52.2178, 21.0297],
];
const driveBC = [
  [52.2172, 21.0302], [52.219, 21.0255], [52.2236, 21.0238], [52.2283, 21.0225],
  [52.2331, 21.0195], [52.2368, 21.0176], [52.2405, 21.0155], [52.2448, 21.0141],
];
const praga = [52.2547, 21.0349];
const stadium = [52.2394, 21.0457];
const saskaKepa = [52.233, 21.062];
const drivePragaStadium = [
  [52.2531, 21.0362], [52.251, 21.038], [52.248, 21.04], [52.2455, 21.042], [52.2425, 21.044],
];
const driveStadiumSaska = [
  [52.2375, 21.048], [52.236, 21.052], [52.235, 21.0565], [52.234, 21.06],
];
const second = (id: string) => id.endsWith("2");
type Fix = { at: number; point: number[]; speed: number; first?: number };
const hour = 3600000;
function demoPath(from: number[], to: number[], seed: number): number[][] {
  const known: [number[], number[], number[][]][] = [[stopA, stopB, driveAB], [stopB, stopC, driveBC], [praga, stadium, drivePragaStadium], [stadium, saskaKepa, driveStadiumSaska]];
  for (const [a, b, path] of known) {
    if (a === from && b === to) return path;
    if (a === to && b === from) return [...path].reverse();
  }
  const corner = seed % 2 ? [to[0], from[1]] : [from[0], to[1]];
  const leg = (a: number[], b: number[], n: number) =>
    Array.from({ length: n }, (_, i) => {
      const f = (i + 1) / (n + 1), wobble = Math.sin((i + seed) * 1.7) * 0.0012;
      return [a[0] + (b[0] - a[0]) * f + wobble, a[1] + (b[1] - a[1]) * f - wobble];
    });
  return [...leg(from, corner, 5), corner, ...leg(corner, to, 5)];
}
function demoFixes(id: string, end: number): Fix[] {
  const [home, places]: [number[], number[][]] = second(id)
    ? [praga, [stadium, [52.2392, 21.0905], saskaKepa, [52.2912, 21.0495], [52.2011, 21.1352]]]
    : [stopA, [stopB, [52.1652, 21.0896], stopC, [52.2541, 20.9112], [52.1797, 21.0049]]];
  const midnight = new Date(end);
  midnight.setHours(0, 0, 0, 0);
  const start = midnight.getTime() - 4 * 24 * hour;
  const fixes: Fix[] = [];
  let here = home, from = start - 12 * hour;
  for (let trip = 0; trip < 10; trip++) {
    const day = Math.floor(trip / 2);
    const leave = start + day * 24 * hour + (trip % 2 ? 17.25 : 8.5) * hour + ((trip * 13) % 40) * 60000;
    if (leave >= end) break;
    const next = trip % 2 ? home : places[day];
    const first = fixes.length;
    fixes.push({ at: from, point: here, speed: 0 });
    fixes.push({ at: leave, point: here, speed: 0, first });
    const path = demoPath(here, next, trip);
    const duration = (18 + ((trip * 7) % 15)) * 60000;
    for (const [i, point] of path.entries()) {
      const at = leave + ((i + 1) / (path.length + 1)) * duration;
      if (at >= end) return fixes;
      fixes.push({ at, point, speed: 24 + ((i * 7 + trip) % 19) });
    }
    if (leave + duration >= end) return fixes;
    here = next;
    from = leave + duration;
  }
  const first = fixes.length;
  fixes.push({ at: from, point: here, speed: 0 });
  fixes.push({ at: end, point: here, speed: 0, first });
  return fixes;
}
const lastReport = (id: string) => Date.now() - (second(id) ? 2 * hour : 45000);
export function demoHistory(id: string, from: string, to: string) {
  const events = demoFixes(id, lastReport(id))
    .map(({ at, point: [latitude, longitude], speed, first }, index) => {
      const time = new Date(at).toISOString();
      return {
        event_id: `demo-${index}`,
        device: id,
        type: "position",
        recorded_at: time,
        received_at: time,
        data: { latitude, longitude, speed_kmh: speed, valid: true },
        ...(first !== undefined ? { stop: { first: `demo-${first}`, latitude, longitude } } : {}),
      };
    })
    .filter((event) => event.recorded_at >= new Date(from).toISOString() && event.recorded_at < new Date(to).toISOString());
  // Synthetic visits reuse exact waypoints. Real tracks get their groups from the API.
  const places = new Map<string, Parking>();
  for (const visit of stops(events)) {
    const [latitude, longitude] = visit.at;
    const key = visit.at.join(",");
    const spot: Parking = places.get(key) ?? { latitude, longitude, visits: [], visit_count: 0, total_ms: 0 };
    const duration_ms = visit.from ? Date.parse(visit.to) - Date.parse(visit.from) : null;
    spot.visits.push({ event_id: events[visit.index].event_id, from: visit.from, to: visit.to, duration_ms });
    spot.visit_count++;
    spot.total_ms = spot.total_ms === null || duration_ms === null ? null : spot.total_ms + duration_ms;
    places.set(key, spot);
  }
  return { events, parking: [...places.values()] };
}
export function demoPosition(id: string): Event {
  const end = lastReport(id);
  const fix = demoFixes(id, end).at(-1)!;
  return {
    event_id: id,
    device: id,
    type: "position",
    recorded_at: new Date(fix.at).toISOString(),
    received_at: new Date(end).toISOString(),
    data: {
      latitude: fix.point[0],
      longitude: fix.point[1],
      speed_kmh: fix.speed,
      valid: true,
    },
  };
}
export function demoBattery(id: string): Event {
  return {
    ...demoPosition(id),
    type: "battery",
    data: {
      ...(second(id)
        ? { power_source: "external", tracking_mode: "stationary", cycle_seconds: 30 }
        : { power_source: "battery", tracking_mode: "energy_save", cycle_seconds: 300, battery_percent: 78, battery_mv: 3976 }),
    },
  };
}
export const demoCommands: Commands = {
  commands: [
    {
      id: "demo-command",
      text: "STATUS",
      state: "done",
      created_at: new Date().toISOString(),
      result: "OK registered=1 fix=1 battery=78",
    },
  ],
  settings: {
    result:
      "OK rev=4 bt=1 roaming=0 apn=internet server=https://tracker.example",
    received_at: new Date().toISOString(),
    revision: 4,
  },
};
export const demoMessages: Sms[] = [];
