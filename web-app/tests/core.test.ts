import { afterEach, describe, expect, it, vi } from "vitest";
import { stops, duration, smsSettingsCommands, snapshotTiming, sameTiming, timingValid, coordinates, dayRange, historyRange, recentRange, readLocation, type Event } from "../src/types";
import { ApiError, devices, optionalEvent, request } from "../src/api";
import { dictionaries } from "../src/i18n";
afterEach(() => vi.unstubAllGlobals());
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
describe("API contract", () => {
  it("walks every devices cursor without losing rows", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        json({ devices: [{ id: "one" }], next_cursor: "abc" }),
      )
      .mockResolvedValueOnce(
        json({ devices: [{ id: "two" }], next_cursor: "" }),
      );
    vi.stubGlobal("fetch", fetch);
    expect(await devices("usr_test")).toHaveLength(2);
    expect(fetch.mock.calls[1][0]).toBe("/v1/devices?after=abc");
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe(
      "Bearer usr_test",
    );
  });
  it("does not turn denied/missing devices into empty telemetry", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({ error: "device_not_found" }, 404)),
    );
    await expect(
      optionalEvent("/devices/abc/position", "usr_test"),
    ).rejects.toMatchObject({ status: 404 });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({ error: "position_not_found" }, 404)),
    );
    await expect(
      optionalEvent("/devices/abc/position", "usr_test"),
    ).resolves.toBeNull();
  });
  it("marks a lost write response as uncertain without retry", async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError("network"));
    vi.stubGlobal("fetch", fetch);
    await expect(
      request("/devices/claim", "usr_test", { claim_code: "secret" }),
    ).rejects.toEqual(new ApiError(0, "outcome_unknown"));
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("sends the Google token and nonce only in the POST body", async () => {
    const fetch = vi.fn().mockResolvedValue(json({ access_token: "usr_test" }));
    vi.stubGlobal("fetch", fetch);
    await request("/auth/google", "", {
      id_token: "jwt-test",
      nonce: "google_test",
    });
    expect(fetch.mock.calls[0][0]).toBe("/v1/auth/google");
    expect(fetch.mock.calls[0][1].body).toBe(
      '{"id_token":"jwt-test","nonce":"google_test"}',
    );
    expect(fetch.mock.calls[0][1].credentials).toBe("omit");
  });
});
describe("map and localization", () => {
  it("rejects unknown and out-of-range coordinates rather than mapping them to zero", () => {
    expect(coordinates(null)).toBeNull();
    expect(
      coordinates({ data: { latitude: 91, longitude: 10 } } as Event),
    ).toBeNull();
    expect(
      coordinates({ data: { latitude: 0, longitude: 0 } } as Event),
    ).toEqual([0, 0]);
  });
  it("keeps a local calendar day across DST transitions", () => {
    process.env.TZ = "Europe/Warsaw";
    const range = dayRange("2026-03-29");
    expect(+new Date(range.to) - +new Date(range.from)).toBe(23 * 3600000);
    expect(() => dayRange("2026-02-31")).toThrow();
  });
  it("ships the same keys in all three languages", () => {
    for (const locale of ["ru", "uk"] as const)
      expect(Object.keys(dictionaries[locale]).sort()).toEqual(
        Object.keys(dictionaries.en).sort(),
      );
  });
});

describe("history ranges", () => {
  it("uses elapsed hours for presets even across DST", () => {
    const now = new Date("2026-03-30T12:00:00Z");
    for (const days of [1, 2, 7]) {
      const range = recentRange(days, now);
      expect(+new Date(range.to) - +new Date(range.from)).toBe(days * 86400000);
      expect(range.to).toBe(now.toISOString());
    }
  });
  it("converts local times and rejects reversed, empty and oversized ranges", () => {
    process.env.TZ = "Europe/Warsaw";
    expect(historyRange("2026-03-28T12:00", "2026-03-30T12:00")).toEqual({from:"2026-03-28T11:00:00.000Z",to:"2026-03-30T10:00:00.000Z"});
    for (const [from,to] of [["", "2026-03-30"], ["2026-03-30", "2026-03-28"], ["2026-03-30", "2026-03-30"], ["2026-01-01", "2026-03-01"]])
      expect(() => historyRange(from,to)).toThrow("invalid_range_max_31_days");
  });
  it("restores shared ranges and still accepts older day links", () => {
    vi.stubGlobal("window", {location:{hash:"#panel=history&day=2026-03-29"}});
    expect(readLocation()).toMatchObject(dayRange("2026-03-29"));
    const range = recentRange(7, new Date("2026-12-09T12:00:00Z"));
    vi.stubGlobal("window", {location:{hash:"#" + new URLSearchParams({panel:"history",...range})}});
    expect(readLocation()).toMatchObject(range);
  });
});

describe("SMS settings", () => {
  it("combines parameters into one command and preserves credentials", () => {
    expect(smsSettingsCommands([["APN", "internet"], ["APN_USER", "-"], ["APN_PASS", "CaseSensitive"], ["ROAMING", "ON"]]))
      .toEqual(["SET APN internet APN_USER - APN_PASS CaseSensitive ROAMING ON"]);
  });
  it("splits only between pairs and counts GSM extension characters twice", () => {
    const pairs: [string, string][] = [["APN", "a".repeat(63)], ["APN_USER", "^".repeat(31)], ["APN_PASS", "b".repeat(31)], ["SERVER", "https://tracker.pmat.pp.ua"], ["ROAMING", "ON"]];
    const commands = smsSettingsCommands(pairs);
    expect(commands.length).toBeGreaterThan(1);
    expect(commands.map(c => c.slice(4)).join(" ")).toBe(pairs.map(p => p.join(" ")).join(" "));
    for (const command of commands) expect(command.length + (command.match(/\^/g) || []).length).toBeLessThanOrEqual(160);
  });
  it("rejects unsupported characters and settings that cannot fit a single SMS", () => {
    for (const value of ["a b", "a`b", "київ", "^".repeat(80)]) expect(() => smsSettingsCommands([["APN", value]])).toThrow("invalid_sms");
  });
});

describe("timing profiles", () => {
  const work = { ext_record: 30, ext_moving_record: 10, ext_send: 600, bat_record: 300, bat_send_every: 4, low_record: 900, low_send_every: 4, low_battery: 50 };
  it("reads the timing a tracker reports in its settings snapshot", () => {
    const snapshot = "OK settings=1 rev=9 record=30 send=600 bt=1 apn=internet owner=+48123456789 ext_record=30 ext_moving_record=10 ext_send=600 bat_record=300 bat_send_every=4 low_record=900 low_send_every=4 low_battery=50";
    expect(snapshotTiming(snapshot)).toEqual(work);
    expect(sameTiming(snapshotTiming(snapshot), work)).toBe(true);
    expect(sameTiming(snapshotTiming(snapshot), { ...work, ext_send: 120 })).toBe(false);
  });
  it("treats a snapshot from older firmware as unknown", () => {
    expect(snapshotTiming("OK settings=1 rev=3 record=30 send=120 bt=1")).toBeNull();
    expect(sameTiming(null, work)).toBe(false);
  });
  it("validates the firmware ranges", () => {
    expect(timingValid(work)).toBe(true);
    expect(timingValid({ ...work, ext_moving_record: 1 })).toBe(false);
    expect(timingValid({ ...work, bat_send_every: 2.5 })).toBe(false);
    expect(timingValid({ ...work, low_battery: 100 })).toBe(false);
  });
});

describe("stops", () => {
  const point = (id: string, at: string, stop?: string): Event => ({
    event_id: id,
    device: "d",
    type: "position",
    recorded_at: at,
    received_at: at,
    data: { latitude: 52.3, longitude: 21.1 },
    ...(stop ? { stop: { first: stop, latitude: 52.31, longitude: 21.09 } } : {}),
  });
  it("pairs the latest point of a stop with its first point and skips short stops", () => {
    const route = [
      point("a", "2026-12-10T10:00:00Z"),
      point("b", "2026-12-10T11:26:00Z", "a"),
      point("c", "2026-12-10T11:30:00Z"),
      point("d", "2026-12-10T11:32:00Z", "c"),
      point("e", "2026-12-10T12:00:00Z", "outside"),
    ];
    expect(stops(route)).toEqual([
      { from: "2026-12-10T10:00:00Z", to: "2026-12-10T11:26:00Z", at: [52.31, 21.09], index: 1 },
      { from: null, to: "2026-12-10T12:00:00Z", at: [52.31, 21.09], index: 4 },
    ]);
    expect(duration(86 * 60000, "h", "min")).toBe("1 h 26 min");
    expect(duration(4 * 60000, "h", "min")).toBe("4 min");
  });
});
