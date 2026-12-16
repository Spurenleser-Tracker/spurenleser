import { coordinates, type Event } from "./types";

export type Trail = { event: Event; at: [number, number]; from?: [number, number] };
export function updateTrail(previous: Trail | undefined, event: Event): Trail | undefined {
  const at = coordinates(event);
  if (!at) return previous;
  if (!previous) return { event, at };
  const time = Date.parse(event.recorded_at || "") - Date.parse(previous.event.recorded_at || "");
  if (time < 0 || event.event_id === previous.event.event_id) return previous;
  if (time === 0 && event.boot !== undefined && previous.event.boot !== undefined &&
      (event.boot < previous.event.boot || (event.boot === previous.event.boot &&
      (event.seq ?? 0) <= (previous.event.seq ?? 0)))) return previous;
  if (at[0] === previous.at[0] && at[1] === previous.at[1]) return { ...previous, event };
  return { event, at, from: previous.at };
}
