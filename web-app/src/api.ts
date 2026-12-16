import type { Device, Event, Parking, Session, Commands, Sms } from "./types";
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
export async function request<T>(
  path: string,
  token = "",
  body?: unknown,
  signal?: AbortSignal,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/v1${path}`, {
      method,
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
        : AbortSignal.timeout(20000),
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      credentials: "omit",
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(
      0,
      method === "GET" ? "network_error" : "outcome_unknown",
    );
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const error = new ApiError(response.status, data.error || "request_failed");
    if (response.status === 401 && token && path !== "/auth/password")
      window.dispatchEvent(new CustomEvent("session-expired"));
    throw error;
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
export async function optionalEvent(
  path: string,
  token: string,
  signal?: AbortSignal,
) {
  try {
    return await request<Event>(path, token, undefined, signal);
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 404 &&
      ["position_not_found", "battery_not_found"].includes(error.code)
    )
      return null;
    throw error;
  }
}
export async function devices(token: string, signal?: AbortSignal) {
  const rows: Device[] = [];
  let after = "";
  do {
    const page = await request<{ devices: Device[]; next_cursor: string }>(
      `/devices?after=${encodeURIComponent(after)}`,
      token,
      undefined,
      signal,
    );
    rows.push(...page.devices);
    after = page.next_cursor;
  } while (after);
  return rows;
}
export function readSession(): Session | null {
  try {
    const s = JSON.parse(
      sessionStorage.getItem("spurenleser-session") || "null",
    );
    return s?.access_token?.startsWith("usr_") &&
      Date.parse(s.expires_at) > Date.now()
      ? s
      : null;
  } catch {
    return null;
  }
}
export const devicePath = (id: string, suffix = "") =>
  `/devices/${encodeURIComponent(id)}${suffix}`;
export type SmsPage = { messages: Sms[]; next_before: string; next_id: string };
type HistoryPage = { parking?: Parking[]; events: Event[]; next_cursor: string };
export async function fetchHistory(
  id: string,
  range: { from: string; to: string },
  token: string,
  signal: AbortSignal,
) {
  const events: Event[] = [];
  let parking: Parking[] | undefined;
  const params = new URLSearchParams({ ...range, limit: "500", parking: "1" });
  while (true) {
    signal.throwIfAborted();
    const page = await request<HistoryPage>(
      devicePath(id, "/history?" + params),
      token,
      undefined,
      signal,
    );
    events.push(...page.events);
    if (params.has("parking")) parking = page.parking;
    if (!page.next_cursor) return { events, parking };
    params.delete("parking");
    params.set("cursor", page.next_cursor);
  }
}
export type { Commands };
