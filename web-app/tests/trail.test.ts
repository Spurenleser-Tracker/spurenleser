import { describe, expect, it } from "vitest";
import { updateTrail } from "../src/trail";
import type { Event } from "../src/types";

const point = (index: number, latitude = index): Event => ({
  event_id: `point-${index}`, device: "test", type: "position",
  recorded_at: new Date(index * 1000).toISOString(), received_at: new Date(index * 1000).toISOString(),
  data: { latitude, longitude: 20 },
});

describe("live trail", () => {
  it("keeps just the last movement and ignores replay and stale positions", () => {
    let trail = updateTrail(undefined, point(1));
    expect(trail?.from).toBeUndefined();
    trail = updateTrail(trail, point(2));
    expect(trail?.from).toEqual([1, 20]);
    trail = updateTrail(trail, point(3));
    expect(trail?.from).toEqual([2, 20]);
    expect(trail?.at).toEqual([3, 20]);
    expect(updateTrail(trail, point(3))).toBe(trail);
    expect(updateTrail(trail, point(1))).toBe(trail);
    trail = updateTrail(trail, point(4, 3));
    expect(trail?.from).toEqual([2, 20]);
    expect(trail?.at).toEqual([3, 20]);
  });
});
