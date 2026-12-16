export interface Session {
  access_token: string;
  expires_at: string;
  user_id: string;
}
export interface OperatorProfile {
  id: string;
  country: string;
  name: string;
  apn: string;
  username: string;
  password: string;
  source: string;
  note: string;
  notes?: Record<string, string>;
}
export interface OperatorCatalog {
  version: string;
  verified_at: string;
  profiles: OperatorProfile[];
}
export interface SmsStep {
  kind: "READ" | "APN" | "SERVER" | "VERIFY" | "OWNER" | "UPLOAD" | "CLOUD" | "CLAIM";
  command: string;
}
export interface Device {
  access?: "viewer";
  protocol?: "teltonika" | "gt06" | "ruptela";
  model?: string;
  setup_hint?: string;
  manual_url?: string;
  tcp_host?: string;
  tcp_port?: number;
  setup_sms?: string[];
  setup_steps?: SmsStep[];
  id: string;
  name: string;
  created_at: string;
  sim_phone?: string;
  connectivity?: "online" | "offline" | "never_seen";
  last_seen_at?: string | null;
  offline_after?: string | null;
  expected_send_seconds?: number;
  tracking_mode?: string;
}
export interface ExternalModel {
  model: string;
  brand: string;
  protocol: string;
  query_sms: string;
  available: boolean;
  setup_hint?: string;
  manual_url: string;
}
export interface Event {
  event_id: string;
  boot?: string;
  seq?: number;
  device: string;
  type: string;
  recorded_at: string | null;
  received_at: string;
  data: Record<string, unknown>;
  stop?: { first: string; latitude: number; longitude: number };
}
export interface Stop {
  from: string | null;
  to: string;
  at: [number, number];
  index: number;
}
export const STOP_MIN_MS = 180000;
// The server marks the latest point of a stop with the id of its first point; the points between them are gone.
export function stops(route: Event[]): Stop[] {
  const index = new Map(route.map((e, i) => [e.event_id, i]));
  const result: Stop[] = [];
  route.forEach((e, i) => {
    const next = route[i + 1];
    if (!e.stop || !e.recorded_at || next?.stop?.first === e.stop.first) return;
    const start = index.get(e.stop.first);
    const from = start === undefined ? null : route[start].recorded_at;
    if (from && Date.parse(e.recorded_at) - Date.parse(from) < STOP_MIN_MS) return;
    result.push({ from, to: e.recorded_at, at: [e.stop.latitude, e.stop.longitude], index: i });
  });
  return result;
}
export interface Parking {
  latitude: number;
  longitude: number;
  visit_count: number;
  total_ms: number | null;
  visits: { event_id: string; from: string | null; to: string; duration_ms: number | null }[];
}

export function parkingRows(route: Event[], parking?: Parking[]) {
  if (!parking) return stops(route).map(visit => ({ at: visit.at, visits: [visit], total: null }));
  const indices = new Map(route.map((event, index) => [event.event_id, index]));
  return parking.flatMap(spot => {
    const at: Stop["at"] = [spot.latitude, spot.longitude];
    const visits = spot.visits.flatMap(({ event_id, from, to }) => {
      const index = indices.get(event_id);
      return index === undefined ? [] : [{ from, to, at, index }];
    });
    const total = visits.length === spot.visit_count ? spot.total_ms : null;
    return visits.length ? [{ at, visits, total }] : [];
  });
}

export function duration(ms: number, hours: string, minutes: string) {
  const total = Math.round(ms / 60000);
  return total >= 60 ? `${Math.floor(total / 60)} ${hours} ${total % 60} ${minutes}` : `${total} ${minutes}`;
}
export interface Command {
  id: string;
  text: string;
  state: string;
  result?: string;
  created_at: string;
  completed_at?: string;
}
export interface Commands {
  commands: Command[];
  settings: { result: string; received_at: string; revision?: number } | null;
}
export interface Sms {
  id: string;
  sender: string;
  text: string;
  received_at: string;
  complete: boolean;
  part: number;
  total: number;
}
export type Panel =
  | "devices"
  | "history"
  | "device"
  | "messages"
  | "diagnostics"
  | "places"
  | "profile"
  | "map";
export interface Location {
  device: string;
  panel: Panel;
  from: string;
  to: string;
}
export const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
export function coordinates(event?: Event | null): [number, number] | null {
  const lat = number(event?.data.latitude),
    lon = number(event?.data.longitude);
  return lat !== null &&
    lon !== null &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
    ? [lat, lon]
    : null;
}
export function localDay(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function dayRange(day: string) {
  const from = new Date(`${day}T00:00:00`),
    to = new Date(from);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(+from) ||
    localDay(from) !== day
  )
    throw new Error("invalid_date");
  to.setDate(to.getDate() + 1);
  return { from: from.toISOString(), to: to.toISOString() };
}
export function historyRange(from: string, to: string) {
  const start = new Date(from), end = new Date(to);
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || +end <= +start || +end - +start > 31 * 86400000)
    throw new Error("invalid_range_max_31_days");
  return { from: start.toISOString(), to: end.toISOString() };
}
export function recentRange(days: number, now = new Date()) {
  return historyRange(new Date(+now - days * 86400000).toISOString(), now.toISOString());
}
export function localDateTime(value: string) {
  const date = new Date(value);
  return `${localDay(date)}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
export function readLocation(): Location {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const panels: Panel[] = [
    "devices",
    "history",
    "device",
    "messages",
    "diagnostics",
    "places",
    "profile",
    "map",
  ];
  const panel = params.get("panel") as Panel;
  let range = recentRange(1);
  try {
    if (params.has("from") && params.has("to")) range = historyRange(params.get("from")!, params.get("to")!);
    else if (params.has("day")) range = dayRange(params.get("day")!);
  } catch { /* Invalid shared links fall back to the last 24 hours. */ }
  return {
    device: params.get("device") || "",
    panel: panels.includes(panel) ? panel : "map",
    ...range,
  };
}

export function smsSettingsCommands(pairs: [string, string][]): string[] {
  const units = (text: string) => {
    if (!/^[\x20-\x7e]*$/.test(text) || text.includes("`")) throw new Error("invalid_sms");
    return [...text].reduce((sum, char) => sum + ("^{}\\[~]|".includes(char) ? 2 : 1), 0);
  };
  const commands: string[] = [];
  let current = "SET";
  for (const [name, value] of pairs) {
    if (!/^[A-Z_]+$/.test(name) || !/^[!-~]+$/.test(value)) throw new Error("invalid_sms");
    const pair = ` ${name} ${value}`;
    if (units(`SET${pair}`) > 160) throw new Error("invalid_sms");
    if (units(current + pair) > 160) { commands.push(current); current = "SET"; }
    current += pair;
  }
  if (current !== "SET") commands.push(current);
  return commands;
}

export const timingFields = [
  "ext_record",
  "ext_moving_record",
  "ext_send",
  "bat_record",
  "bat_send_every",
  "low_record",
  "low_send_every",
  "low_battery",
] as const;
export type TimingKey = (typeof timingFields)[number];
export type Timing = Record<TimingKey, number>;
export interface TimingProfile {
  id: string;
  name: string;
  timing: Timing;
}
// Same ranges as the firmware and the backend.
export const timingLimits: Record<TimingKey, [number, number]> = {
  ext_record: [5, 3600],
  ext_moving_record: [2, 600],
  ext_send: [30, 86400],
  bat_record: [60, 86400],
  bat_send_every: [1, 96],
  low_record: [60, 86400],
  low_send_every: [1, 96],
  low_battery: [1, 99],
};
export function snapshotTiming(snapshot: string): Timing | null {
  const values = Object.fromEntries(
    [...snapshot.matchAll(/([a-z0-9_]+)=([^\s]+)/g)].map((m) => [m[1], m[2]]),
  );
  const timing = {} as Timing;
  for (const key of timingFields) {
    if (!/^\d+$/.test(values[key] ?? "")) return null;
    timing[key] = Number(values[key]);
  }
  return timing;
}
export function sameTiming(a: Timing | null, b: Timing) {
  return !!a && timingFields.every((key) => a[key] === b[key]);
}
export function timingValid(timing: Timing) {
  return timingFields.every((key) => {
    const value = timing[key];
    return Number.isInteger(value) && value >= timingLimits[key][0] && value <= timingLimits[key][1];
  });
}
