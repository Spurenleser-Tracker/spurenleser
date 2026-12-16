import {checkReply, readImei} from "../src/smsSetup";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parkingRows, stops, duration, smsSettingsCommands, snapshotTiming, sameTiming, timingValid, coordinates, dayRange, historyRange, recentRange, readLocation, type Event } from "../src/types";
import { ApiError, devices, fetchHistory, optionalEvent, request } from "../src/api";
import { demoDevices, demoHistory } from "../src/demo";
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
  const range = historyRange("2026-12-16T00:00Z", "2026-12-17T00:00Z");
  it("loads the whole route in order for the same tracker and range", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(json({ events: [{ seq: 1 }], parking: [], next_cursor: "abc" }))
      .mockResolvedValueOnce(json({ events: [{ seq: 2 }], next_cursor: "def" }))
      .mockResolvedValueOnce(json({ events: [{ seq: 3 }], next_cursor: "" }));
    vi.stubGlobal("fetch", fetch);
    const route = await fetchHistory("car", range, "usr_test", new AbortController().signal);
    expect(route.parking).toEqual([]);
    expect(route.events).toEqual([{ seq: 1 }, { seq: 2 }, { seq: 3 }]);
    const path = "/v1/devices/car/history?" + new URLSearchParams({ ...range, limit: "500" });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      path + "&parking=1", path + "&cursor=abc", path + "&cursor=def",
    ]);
  });
  it("stops paging when the selected range changes", async () => {
    const controller = new AbortController();
    const fetch = vi.fn().mockImplementationOnce(() => {
      controller.abort();
      return json({ events: [], next_cursor: "abc" });
    });
    vi.stubGlobal("fetch", fetch);
    await expect(fetchHistory("car", range, "usr_test", controller.signal))
      .rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("reports a later page error instead of returning a truncated route", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(json({ events: [{ seq: 1 }], next_cursor: "abc" }))
      .mockResolvedValueOnce(json({ error: "request_failed" }, 503)));
    await expect(fetchHistory("car", range, "usr_test", new AbortController().signal))
      .rejects.toMatchObject({ status: 503 });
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
  it("ships the same keys in every supported language", () => {
    for (const locale of ["ru", "uk", "de"] as const)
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
  it("keeps repeat visits selectable in the offline Pages demo", () => {
    const { from, to } = recentRange(7);
    for (const device of demoDevices) {
      const { events, parking } = demoHistory(device.id, from, to);
      const rows = parkingRows(events, parking);
      expect(rows[0].visits.length).toBeGreaterThanOrEqual(4);
      expect(rows[0].total).toBeGreaterThan(0);
      expect(rows.flatMap(row => row.visits)).toHaveLength(stops(events).length);
      expect(new Set(rows.map(row => row.at.join(","))).size).toBe(rows.length);
    }
  });
  const point = (id: string, at: string, stop?: string): Event => ({
    event_id: id,
    device: "d",
    type: "position",
    recorded_at: at,
    received_at: at,
    data: { latitude: 52.3, longitude: 21.1 },
    ...(stop ? { stop: { first: stop, latitude: 52.31, longitude: 21.09 } } : {}),
  });
  it("links server visits to route indices and skips unavailable events", () => {
    const to = "2026-12-16T12:00Z";
    const route = [point("x", to), point("y", to)];
    const visits = ["y", "missing"].map(event_id => ({ event_id, from: null, to, duration_ms: null }));
    const rows = parkingRows(route, [{ latitude: 52, longitude: 21, visits, visit_count: 2, total_ms: null }]);
    expect(rows[0].visits.map(v => v.index)).toEqual([1]);
    expect(parkingRows(route, [])).toEqual([]);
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

describe("manual tracker replies", () => {
  const target = {host:"tracker.example",port:5027};
  it("checks combined and individual Teltonika settings", () => {
    const step = {kind:"VERIFY",command:"  getparam 2004;2005;2006"} as const;
    expect(checkReply(step,"Param ID:2004 Value:tracker.example;2005:5027;2006:0",target)).toBe("ok");
    expect(checkReply(step,"Param ID:2004 Value:tracker.example;2005:5027",target)).toBe("wrongReply");
    expect(checkReply({...step,command:"  getparam 2006"},"Param ID:2006 Value:1",target)).toBe("wrongServer");
    expect(checkReply({kind:"SERVER",command:"  setparam 2004:tracker.example;2005:5027;2006:0"},
      "New value 2004:tracker.example;2005:5027;2006:0",target)).toBe("ok");
  });
  it("checks Ruptela IP, port and mode", () => {
    const step = {kind:"VERIFY",command:" getapn"} as const;
    const body = "APN: internet IP1: 192.0.2.1 Port1: 5027 TCP/UDP: 0";
    expect(checkReply(step,body,{host:"192.0.2.1",port:5027})).toBe("ok");
    expect(checkReply(step,body,target)).toBe("wrongServer");
  });
  it("rejects unrelated numbers, malformed claims and wrong APNs", () => {
    expect(readImei("phone:123456789012345")).toBe("");
    expect(readImei("123456789012345")).toBe("123456789012345");
    expect(checkReply({kind:"CLAIM",command:"GET CLAIM"},"OK id=001122334455 claim=bad",target)).toBe("wrongReply");
    expect(checkReply({kind:"VERIFY",command:"GET NETWORK"},"OK apn=bad server=https://gps.example user=- pass_set=0",
      {host:"https://gps.example",apn:"internet"})).toBe("wrongServer");
  });
});
