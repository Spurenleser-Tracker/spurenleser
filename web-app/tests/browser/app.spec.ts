import { test, expect, type Page } from "@playwright/test";
const id = "000000000001";
const session = {
  access_token: "usr_browser_test",
  user_id: "user_test",
  expires_at: "2099-01-01T00:00:00Z",
};
const device = {
  id,
  name: "Field tracker",
  created_at: "2026-12-01T00:00:00Z",
};
const event = {
  event_id: "event-1",
  device: id,
  type: "position",
  recorded_at: new Date().toISOString(),
  received_at: new Date().toISOString(),
  data: {
    latitude: 52.2475,
    longitude: 21.0121,
    speed_kmh: 12,
    battery_percent: 78,
  },
};
async function mock(page: Page, authenticated = true) {
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google={accounts:{id:{initialize(o){window.googleOptions=o},renderButton(el){const b=document.createElement('button');b.textContent='Mock Google sign in';b.onclick=()=>window.googleOptions.callback({credential:'test-id-token'});el.append(b)},cancel(){},disableAutoSelect(){}}}};`,
    }),
  );
  await page.route("**/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname;
    let body: unknown = {};
    if (path.endsWith("/google/challenge"))
      body = {
        nonce: "google_browser_nonce",
        client_id: "test-client",
        expires_at: "2099-01-01T00:00:00Z",
      };
    else if (path.endsWith("/google") || path.endsWith("/login"))
      body = session;
    else if (path === "/v1/operators")
      body = {
        version: "test",
        verified_at: "2026-12-02",
        profiles: [
          { id: "ua-test", country: "UA", name: "Ukraine carrier", apn: "internet", username: "", password: "", source: "", note: "" },
          {
            id: "test",
            country: "PL",
            name: "Test carrier",
            apn: "test.apn",
            username: "",
            password: "",
            source: "",
            note: "",
          },
          {
            id: "auth",
            country: "PL",
            name: "Authenticated carrier",
            apn: "auth.apn",
            username: "carrier",
            password: "secret",
            source: "",
            note: "",
          },
        ],
      };
    else if (path === "/v1/devices")
      body = { devices: [device], next_cursor: "" };
    else if (path.endsWith("/history"))
      body = {
        events: [
          event,
          {
            ...event,
            event_id: "event-2",
            data: { ...event.data, latitude: 52.24 },
          },
          {
            ...event,
            event_id: "event-3",
            recorded_at: new Date(Date.parse(event.recorded_at) + 2400000).toISOString(),
            data: { ...event.data, latitude: 52.2401, speed_kmh: 0 },
            stop: { first: "event-2", latitude: 52.24, longitude: 21.0121 },
          },
        ],
        next_cursor: "",
      };
    else if (path.endsWith("/position") || path.endsWith("/battery"))
      body = event;
    else if (path.endsWith("/commands"))
      body =
        route.request().method() === "POST"
          ? { id: "command-1", state: "queued", text: "STATUS" }
          : {
              commands: [
                {
                  id: "command-1",
                  text: "STATUS",
                  state: "queued",
                  created_at: event.received_at,
                },
              ],
              settings: null,
            };
    else if (path === "/v1/profiles")
      body = {
        profiles: [
          { id: "work", name: "Work", timing: { ext_record: 30, ext_moving_record: 10, ext_send: 600, bat_record: 300, bat_send_every: 4, low_record: 900, low_send_every: 4, low_battery: 50 } },
          { id: "live", name: "Live Tracking", timing: { ext_record: 5, ext_moving_record: 2, ext_send: 30, bat_record: 60, bat_send_every: 2, low_record: 300, low_send_every: 1, low_battery: 50 } },
        ],
      };
    else if (path.endsWith("/profile"))
      body = { id: "command-2", state: "queued", text: "SET EXT_RECORD 30" };
    else if (path.endsWith("/sms"))
      body = { messages: [], next_before: "", next_id: "" };
    else if (path.endsWith("/diagnostics")) body = { events: [] };
    await route.fulfill({ json: body });
  });
  if (authenticated)
    await page.addInitScript(
      (s) => sessionStorage.setItem("spurenleser-session", JSON.stringify(s)),
      session,
    );
}
test("Google exchanges the nonce, opens the map and never exposes the credential in the URL", async ({
  page,
}) => {
  await mock(page, false);
  await page.goto("/");
  const exchange = page.waitForRequest((r) =>
    r.url().endsWith("/v1/auth/google"),
  );
  await page.getByRole("button", { name: "Mock Google sign in" }).click();
  expect((await exchange).postDataJSON()).toEqual({
    id_token: "test-id-token",
    nonce: "google_browser_nonce",
  });
  await expect(
    page.getByRole("region", { name: "Last position" }),
  ).toContainText("Field tracker");
  expect(page.url()).not.toContain("token");
});
test("history, route navigation and pending command feedback", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Last position" }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "History", exact: true })
    .click();
  await expect(
    page.getByRole("slider", { name: "Point" }).last(),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /Stops/ })).toBeVisible();
  await page.locator(".stop-list button").click();
  await expect(page.getByRole("slider", { name: "Point" }).last()).toHaveValue("2");
  await expect(page.locator(".stop-list button")).toContainText("40 min");
  await page.getByRole("slider", { name: "Point" }).last().fill("1");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Tracker", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Request status", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Command queued");
  await expect(page.getByText("Queued", { exact: true })).toBeVisible();
});
test("expired session returns to sign in and clears protected data", async ({
  page,
}) => {
  await mock(page);
  await page.route("**/v1/devices?*", (route) =>
    route.fulfill({ status: 401, json: { error: "authentication_required" } }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Your session expired. Sign in again."),
  ).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("spurenleser-session")),
  ).toBeNull();
});
test("unavailable telemetry is not silently treated as a tracker without a fix", async ({
  page,
}) => {
  await mock(page);
  await page.route("**/position", (route) =>
    route.fulfill({ status: 503, json: { error: "temporarily_unavailable" } }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Last position" }).getByRole("alert"),
  ).toBeVisible();
});
test("rename preserves input after failure and dirty close offers discard", async ({
  page,
}) => {
  await mock(page);
  await page.route("**/name", (route) =>
    route.fulfill({ status: 500, json: { error: "server_error" } }),
  );
  await page.goto(`/#panel=device&device=${id}`);
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("My bicycle");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "My bicycle",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(page.getByText("Discard unsaved changes?")).toBeVisible();
  await page
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
for (const width of [320, 390, 640, 768, 1024, 1440])
  test(`map layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mock(page);
    await page.goto("/");
    const controls = page.locator(".workspace > .map-controls");
    const nav = page.getByRole("navigation");
    await expect(nav).toHaveClass(width >= 640 ? /top-nav/ : /mobile-nav/);
    if (width >= 640) {
      await expect(page.locator(".topbar nav button")).toHaveCount(7);
      await expect(page.locator(".topbar nav button").first()).toHaveAccessibleName("History");
      await expect(page.locator(".topbar nav button").last()).toHaveAccessibleName("Profile");
      const buttons = await nav.locator("button").evaluateAll((buttons) =>
        buttons.map((button) => button.getBoundingClientRect().top));
      expect(new Set(buttons).size).toBe(1);
    }
    await expect(controls.locator("button")).toHaveCount(3);
    expect((await controls.boundingBox())!.x).toBeLessThan(30);
    await expect(page.locator(".view-switch")).toHaveCount(0);
    const header = page.locator(".topbar");
    expect(await header.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await controls.getByRole("button", { name: "Zoom in" }).click();
    await controls.getByRole("button", { name: "Zoom out" }).click();
    await controls.getByRole("button", { name: "Fit to trackers" }).click();
    await expect(
      page.getByRole("region", { name: "Last position" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "History", exact: true })
      .click();
    await expect(
      page.getByRole("slider", { name: "Point" }).filter({ visible: true }),
    ).toBeVisible();
    if (width >= 640) {
      const panel = (await page.locator("aside").boundingBox())!;
      const card = (await page.locator(".tracker-summary").boundingBox())!;
      expect(panel.x).toEqual(card.x);
      expect(panel.width).toEqual(card.width);
      expect(panel.y + panel.height).toBeLessThan(card.y);
      expect(width - panel.x - panel.width).toBeLessThan(30);
    }
    if (width === 1440)
      await page.screenshot({ path: "test-results/map-desktop.png" });
    if (width === 1024) {
      await page.setViewportSize({ width, height: 540 });
      await expect(page.locator(".tracker-summary")).toBeHidden();
      await expect(page.locator("aside .mobile-playback")).toBeVisible();
    }
    if (width === 390)
      await page.screenshot({ path: "test-results/map-mobile.png" });
  });
test("Russian and Ukrainian, light theme and mobile message navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await mock(page);
  await page.goto("/");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Profile", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("ru");
  await page
    .getByRole("combobox", { name: "Оформление", exact: true })
    .selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Трекер", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Сообщения", exact: true })
    .filter({ visible: true })
    .click();
  await expect(page.getByText("Сообщений пока нет")).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Профиль", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Язык", exact: true })
    .selectOption("uk");
  await expect(
    page.getByRole("heading", { name: "Профіль", exact: true }),
  ).toBeVisible();
});

test("SMS setup explains provisioning and submits only the claim fields", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await mock(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Add tracker", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("The website does not send SMS or connect to Bluetooth.", {
      exact: false,
    }),
  ).toBeVisible();
  await dialog.getByText("2. Set the owner", { exact: true }).click();
  await expect(
    dialog.locator("pre").filter({ hasText: "SET OWNER" }),
  ).toHaveText("SET OWNER OWNER_PHONE PIN NEW_PIN");
  await dialog.getByText("3. Configure mobile data", { exact: true }).click();
  await dialog
    .getByRole("combobox", { name: "SIM operator", exact: true })
    .selectOption("test");
  const commands = dialog.locator("details").filter({ hasText: "3. Configure mobile data" });
  await expect(commands.getByText("Each card is a separate SMS.", { exact: false })).toBeVisible();
  await expect(commands.locator("li")).toHaveCount(4);
  await expect(commands.locator("pre")).toHaveText([
    "SET APN test.apn APN_USER - APN_PASS - SERVER https://tracker.pmat.pp.ua ROAMING ON", "GET NETWORK", "GET CONFIG", "UPLOAD NOW",
  ]);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await commands.getByRole("button", { name: "Copy SMS", exact: true }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("SET APN test.apn APN_USER - APN_PASS - SERVER https://tracker.pmat.pp.ua ROAMING ON");
  await dialog.getByRole("checkbox", { name: "Roaming", exact: true }).uncheck();
  await expect(commands.locator("pre").first()).toContainText("ROAMING OFF");
  await dialog.getByRole("combobox", { name: "SIM operator", exact: true }).selectOption("auth");
  await expect(commands.locator("pre").first()).toContainText("SET APN auth.apn APN_USER carrier APN_PASS secret");
  await expect(
    dialog.getByRole("checkbox", { name: "Roaming", exact: true }),
  ).not.toBeChecked();
  await dialog.getByRole("combobox", { name: "Country", exact: true }).selectOption("UA");
  await expect(commands.locator("pre")).toHaveCount(0);
  await dialog.getByRole("combobox", { name: "SIM operator", exact: true }).selectOption("ua-test");
  await expect(commands.locator("pre").first()).toContainText("SET APN internet APN_USER - APN_PASS -");
  await expect(commands.locator("pre").first()).toContainText("ROAMING OFF");
  await dialog
    .getByText("No device ID or claim code?", { exact: true })
    .click();
  await expect(
    dialog.getByText("ERR LEGACY_PROVISIONING:", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(dialog.locator("pre").filter({hasText: /^GET CLAIM$/})).toBeVisible();
  await expect(dialog.getByText("Copy id=…", {exact:false})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await dialog.locator("[name=device_id]").fill("000000000002");
  await dialog.locator("[name=claim_code]").fill("claim_synthetic_test");
  await dialog.locator("[name=name]").fill("New tracker");
  const claim = page.waitForRequest((r) =>
    r.url().endsWith("/v1/devices/claim"),
  );
  await page.route("**/v1/devices/claim", (r) =>
    r.fulfill({
      json: {
        id: "000000000002",
        name: "New tracker",
        created_at: event.received_at,
      },
    }),
  );
  await dialog
    .getByRole("button", { name: "Add tracker", exact: true })
    .click();
  expect((await claim).postDataJSON()).toEqual({
    device_id: "000000000002",
    claim_code: "claim_synthetic_test",
    name: "New tracker",
  });
  await expect(dialog).toHaveCount(0);
});

test("offline state takes precedence over old motion and GPS", async ({
  page,
}) => {
  await mock(page);
  await page.route("**/v1/devices?*", (r) =>
    r.fulfill({
      json: {
        devices: [
          {
            ...device,
            connectivity: "offline",
            tracking_mode: "moving",
            last_seen_at: "2026-12-08T10:00:00Z",
          },
        ],
        next_cursor: "",
      },
    }),
  );
  await page.goto("/");
  const summary = page.getByRole("region", { name: "Last position" });
  await expect(summary.getByText("Offline", { exact: true })).toBeVisible();
  await expect(
    summary.getByText("Online · Moving", { exact: true }),
  ).toHaveCount(0);
  await expect(summary).toContainText("Last contact");
});

test.describe("history date ranges", () => {
  test.use({ timezoneId: "Europe/Warsaw" });
  test("presets, custom range, validation and reload preserve the requested interval", async ({ page }) => {
    await page.setViewportSize({width:390,height:900});
    await mock(page);
    await page.goto("/#panel=history");
    for (const [label, days] of [["Last 24 hours", 1], ["Last 2 days", 2], ["Last week", 7]] as const) {
      const request = page.waitForRequest(r => new URL(r.url()).pathname.endsWith("/history"));
      await page.getByRole("button", {name:label,exact:true}).click();
      const params = new URL((await request).url()).searchParams;
      expect(+new Date(params.get("to")!) - +new Date(params.get("from")!)).toBe(days * 86400000);
    }
    await page.getByLabel("From", {exact:true}).fill("2026-03-28T12:00");
    await page.getByLabel("To", {exact:true}).fill("2026-03-30T12:00");
    const request = page.waitForRequest(r => new URL(r.url()).pathname.endsWith("/history"));
    await page.getByRole("button", {name:"Show history",exact:true}).click();
    const params = new URL((await request).url()).searchParams;
    expect(params.get("from")).toBe("2026-03-28T11:00:00.000Z");
    expect(params.get("to")).toBe("2026-03-30T10:00:00.000Z");
    await page.reload();
    await expect(page.getByLabel("From", {exact:true})).toHaveValue("2026-03-28T12:00");
    await expect(page.getByLabel("To", {exact:true})).toHaveValue("2026-03-30T12:00");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const url = page.url();
    await page.getByLabel("To", {exact:true}).fill("2026-03-27T12:00");
    await page.getByRole("button", {name:"Show history",exact:true}).click();
    await expect(page.getByRole("alert")).toContainText("Choose an end after the start");
    expect(page.url()).toBe(url);
  });
});

test("tracking profiles show the active one and apply another as a queued command", async ({
  page,
}) => {
  await mock(page);
  await page.route("**/v1/devices/*/commands", (route) =>
    route.fulfill({
      json: {
        commands: [],
        settings: {
          result: "OK settings=1 rev=9 record=30 send=600 bt=1 ext_record=30 ext_moving_record=10 ext_send=600 bat_record=300 bat_send_every=4 low_record=900 low_send_every=4 low_battery=50",
          received_at: "2026-12-10T10:00:00Z",
        },
      },
    }),
  );
  const applied = page.waitForRequest((r) => r.url().endsWith(`/v1/devices/${id}/profile`) && r.method() === "POST");
  await page.goto(`/#panel=device&device=${id}`);
  await expect(page.getByText("Active: Work")).toBeVisible();
  await expect(page.getByText("Battery ≥ 50%: point every 5 min, upload after every 4 (20 min)").first()).toBeVisible();
  const selector = page.getByRole("combobox", { name: "Profile name" });
  await expect(selector).toHaveValue("work");
  const section = page.locator(".flat-section").filter({ has: selector });
  await expect(section.getByRole("button")).toHaveCount(1);
  await expect(section.locator("input")).toHaveCount(0);
  await selector.selectOption("live");
  await expect(section.getByText(/sends after 4 points or 30 s/)).toBeVisible();
  await section.getByRole("button", { name: "Apply", exact: true }).click();
  expect((await applied).postDataJSON()).toEqual({ profile_id: "live" });
  await expect(page.getByRole("status")).toContainText("Profile queued");
});


test("WebSocket updates move the marker and replace its two-point trail", async ({ page }) => {
  await mock(page);
  let current = event;
  await page.route("**/v1/devices/*/position", (route) => route.fulfill({ json: current }));
  let notify: (() => void) | undefined;
  let disconnect: (() => void) | undefined;
  let connections = 0;
  await page.routeWebSocket("**/v1/live", (socket) => {
    connections++;
    socket.onMessage((data) => {
      expect(JSON.parse(String(data))).toEqual({ type: "authenticate", token: session.access_token });
      socket.send(JSON.stringify({ type: "ready" }));
    });
    notify = () => socket.send(JSON.stringify({ type: "changed" }));
    disconnect = () => socket.close({ code: 1012, reason: "restart" });
  });
  await page.goto("/?lang=en");
  const marker = page.locator(".leaflet-marker-pane .marker-host");
  await expect(marker).toHaveCount(1);
  const before = await marker.getAttribute("style");
  current = { ...event, event_id: "live-2", recorded_at: new Date(Date.parse(event.recorded_at) + 1000).toISOString(), data: { ...event.data, latitude: 52.248 } };
  notify!();
  await expect(marker).not.toHaveAttribute("style", before!);
  const trail = page.locator(".leaflet-overlay-pane path[stroke-opacity='0.6']");
  await expect(trail).toHaveCount(1);
  const first = await trail.getAttribute("d");
  current = { ...current, event_id: "live-3", recorded_at: new Date(Date.parse(event.recorded_at) + 2000).toISOString(), data: { ...event.data, latitude: 52.249 } };
  notify!();
  await expect(trail).not.toHaveAttribute("d", first!);
  await expect(trail).toHaveCount(1);
  expect((await trail.getAttribute("d"))?.match(/L/g)).toHaveLength(1);
  const second = await trail.getAttribute("d");
  disconnect!();
  current = { ...current, event_id: "live-4", recorded_at: new Date(Date.parse(event.recorded_at) + 3000).toISOString(), data: { ...event.data, latitude: 52.250 } };
  await expect.poll(() => connections).toBe(2);
  await expect(trail).not.toHaveAttribute("d", second!);
  await expect(trail).toHaveCount(1);
});

test("switch trackers from the map card, markers and tracker list", async ({ page }) => {
  await mock(page);
  const second = { ...device, id: "000000000002", name: "T-Call A7670E" };
  await page.route("**/v1/devices?after=*", (route) =>
    route.fulfill({ json: { devices: [device, second], next_cursor: "" } }),
  );
  await page.goto("/");
  const card = page.locator(".tracker-summary");
  const icon = card.getByRole("button", { name: "Choose tracker" });
  const title = card.locator(".summary-title strong");
  const list = card.getByRole("group", { name: "Trackers" });
  await expect(title).toHaveText(device.name);
  const divider = () => card.locator(".metrics").evaluate((el) => el.getBoundingClientRect().top);
  const before = await divider();
  await icon.click();
  await expect(card.locator(".tracker-drawer")).toHaveCSS("height", "113px");
  expect(await divider()).toBeCloseTo(before);
  await expect(list.locator('[aria-current="true"]')).toHaveText(device.name);
  await page.keyboard.press("Escape");
  await expect(icon).toBeFocused();
  await expect(list).toHaveCount(0);
  await icon.click();
  await list.getByText(second.name).click();
  await expect(title).toHaveText(second.name);
  await expect(page).toHaveURL(new RegExp("device=" + second.id));
  await expect(card.locator(".tracker-drawer")).toHaveCSS("height", "0px");
  await icon.click();
  await list.getByText(device.name).click();
  await page.locator('.marker-host[title="T-Call A7670E"]').click();
  await expect(title).toHaveText(second.name);
  await page.getByRole("navigation").getByRole("button", { name: "Trackers" }).click();
  await page.locator(".device-card").filter({ hasText: device.name }).click();
  await expect(title).toHaveText(device.name);
});

test("mobile tracker drawer scrolls after five rows and reveals the active tracker", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await mock(page);
  const devices = Array.from({ length: 7 }, (_, i) => ({
    ...device, id: String(i + 1).padStart(12, "0"), name: `Tracker ${i + 1}`,
  }));
  await page.route("**/v1/devices?after=*", (route) =>
    route.fulfill({ json: { devices, next_cursor: "" } }),
  );
  await page.goto("/");
  const card = page.locator(".tracker-summary");
  const icon = card.getByRole("button", { name: "Choose tracker" });
  const list = card.getByRole("group", { name: "Trackers" });
  await icon.click();
  await expect(card.locator(".tracker-drawer")).toHaveCSS("height", "245px");
  await expect(list).toHaveCSS("height", "220px");
  await list.getByText("Tracker 7").click();
  await expect(card.locator(".summary-title strong")).toHaveText("Tracker 7");
  await icon.click();
  await expect(list.getByText("Tracker 7")).toBeInViewport({ ratio: 0.99 });
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await card.locator(".metrics").click();
  await expect(icon).toHaveAttribute("aria-expanded", "false");
});

test("owner can send, create a link and revoke viewer access", async ({ page }) => {
  await mock(page);
  const email = "guest@example.test";
  const shares = [{ id: "s1", email, status: "active" }];
  await page.route("**/v1/devices/*/shares**", async (route) => {
    const req = route.request();
    if (req.method() === "DELETE") {
      shares.pop();
      return route.fulfill({ status: 204 });
    }
    if (req.method() === "POST") {
      const input = req.postDataJSON();
      expect(input.email).toBe(email);
      const created = { id: "s2", email, status: "pending", expires_at: "2099-01-01" };
      shares.push(created);
      return route.fulfill({ status: 201, json: input.send ? created : { ...created, token: "invite_" + "X".repeat(43) } });
    }
    return route.fulfill({ json: { smtp: true, shares } });
  });
  await page.goto("/#panel=device&device=" + id);
  await page.locator(".device-toolbar").getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Revoke access").click();
  await expect(dialog.getByText(email)).toHaveCount(0);
  await dialog.getByLabel("Email", { exact: true }).fill(email);
  await dialog.getByText("Send invitation").click();
  await expect(dialog.getByRole("status")).toContainText(email);
  await dialog.getByText("Remove invitation", { exact: true }).click();
  await expect(dialog.getByText(email)).toHaveCount(0);
  await dialog.getByLabel("Email", { exact: true }).fill(email);
  await dialog.getByText("Create link").click();
  await expect(dialog.getByLabel(email)).toHaveValue(/#invite=invite_/);
});

test("invited account accepts after login and cannot open owner tools", async ({ page }) => {
  await mock(page, false);
  let accepted = false;
  const token = "invite_" + "A".repeat(43);
  await page.route("**/v1/invitations/accept", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ token });
    accepted = true;
    await route.fulfill({ json: { device: id } });
  });
  await page.route("**/v1/devices?after=*", (route) =>
    route.fulfill({ json: { devices: accepted ? [{ ...device, access: "viewer" }] : [], next_cursor: "" } }),
  );
  const privateRequests: string[] = [];
  page.on("request", (req) => {
    if (/\/(commands|sms|diagnostics|shares)\b/.test(req.url())) privateRequests.push(req.url());
  });
  await page.goto("/#invite=" + token);
  await page.getByRole("button", { name: "Mock Google sign in" }).click();
  await page.getByText("Accept invitation").click();
  await expect(page.locator(".tracker-summary")).toContainText("View only");
  await expect(page).not.toHaveURL(/invite_/);
  await page.goto("/#panel=messages&device=" + id);
  await expect(page).toHaveURL(/panel=map/);
  await expect(page.getByRole("navigation").getByRole("button", { name: "Tracker", exact: true })).toHaveCount(0);
  expect(privateRequests).toEqual([]);
});

test("map shortcuts and compact tracker controls on desktop and mobile", async ({ page }) => {
  await mock(page);
  await page.route("**/v1/devices/*/shares", (route) =>
    route.fulfill({ json: { smtp: true, shares: [] } }),
  );
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#panel=map&device=" + id);
    const shortcuts = page.locator(".summary-actions button");
    await expect(shortcuts).toHaveCount(2);
    const [settings, share] = await shortcuts.evaluateAll((items) =>
      items.map((item) => item.getBoundingClientRect().toJSON()));
    expect(share.x).toEqual(settings.x);
    expect(share.y).toBeGreaterThan(settings.y);
    await shortcuts.last().click();
    await expect(page.getByRole("dialog", { name: "Share" })).toBeVisible();
    await page.keyboard.press("Escape");
    await shortcuts.first().click();
    await expect(page.locator("aside h1")).toHaveText(device.name);
    await expect(page.locator("aside").getByText(device.name, { exact: true })).toHaveCount(1);
    const toolbar = page.locator(".device-toolbar");
    await expect(toolbar.locator("button[title]")).toHaveCount(6);
    await expect(page.locator("aside").getByRole("heading", { name: "History" })).toHaveCount(0);
    const row = await toolbar.locator("button").evaluateAll((buttons) =>
      buttons.map((button) => button.getBoundingClientRect().toJSON()));
    expect(new Set(row.map((rect) => rect.y)).size).toBe(1);
    expect(row[3].x - row[2].right).toBeGreaterThanOrEqual(10);
    expect(row[5].right).toBeLessThan(width);
    await expect(page.locator("aside .flat-section").first().getByRole("combobox")).toBeVisible();
    const body = page.locator("aside .panel-body");
    await body.evaluate((element) => { element.scrollTop = element.scrollHeight; });
    const space = await page.locator("aside").evaluate((panel) =>
      panel.getBoundingClientRect().bottom -
      panel.querySelector(".flat-section:last-child > :last-child")!.getBoundingClientRect().bottom);
    expect(space).toBeGreaterThan(10);
    expect(space).toBeLessThan(27);
    await page.locator("aside").screenshot({ path: "test-results/controls-" + width + ".png" });
  }
});

test("map preference is local to the account and Google failure keeps the map usable", async ({ page }) => {
  await mock(page);
  await page.route("https://maps.googleapis.com/**", route => route.abort());
  await page.goto("/#panel=profile&device=" + id);
  const provider = page.getByRole("combobox", { name: "Map", exact: true });
  await expect(provider).toHaveValue("osm");
  if (await provider.locator('[value="google"]').isDisabled()) return;
  await provider.selectOption("google");
  await expect(page.getByText(/Google Maps unavailable/)).toBeVisible();
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await page.reload();
  await expect(provider).toHaveValue("google");
  await provider.selectOption("osm");
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.getByText(/Google Maps unavailable/)).toHaveCount(0);
});

for (const width of [390, 1440]) test("personal places by click and address " + width, async ({page}) => {
  await page.setViewportSize({width,height:900});
  await mock(page);
  let rows: Record<string, unknown>[] = [];
  let picked: Record<string, number> = {};
  await page.route("**/v1/places**", async route => {
    const req = route.request();
    const data = req.postDataJSON();
    if (req.url().endsWith("/reverse")) {
      picked = data;
      return route.fulfill({json:{address:"Main Road 5"}});
    }
    if (req.url().endsWith("/search")) {
      expect(data.address).toBe("Library");
      return route.fulfill({json:{results:[{address:"Library, Main Road",latitude:52.241,longitude:21.01}]}});
    }
    if (req.method()==="POST") rows.push({...data,id:"one"});
    if (req.method()==="PUT") rows = [{...data,id:"one"}];
    if (req.method()==="DELETE") rows = [];
    await route.fulfill({json:{places:rows}});
  });
  await page.goto("/");
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await expect(page.locator(".tracker-summary")).toBeVisible();
  await page.locator(".map-canvas").click({position:{x:140,y:280}});
  await expect(page.getByLabel("Address",{exact:true})).toHaveValue("Main Road 5");
  await page.getByLabel("Name",{exact:true}).fill("Home");
  await button("Save").click();
  await expect(page.locator(".place-item")).toContainText("Home");
  expect(rows[0]).toMatchObject({...picked,address:"Main Road 5",name:"Home"});
  await button("Close").click();
  await page.reload();
  await expect(page.locator(".place-pin")).toHaveCount(1);
  await button("Places").click();
  await page.locator(".place-item").click();
  await page.getByLabel("Name",{exact:true}).fill("My home");
  await button("Save").click();
  await expect(page.locator(".place-item")).toContainText("My home");
  await page.locator(".place-item").click();
  await button("Remove").click();
  await button("Remove").click();
  await expect(page.locator(".place-item")).toHaveCount(0);
  await button("Add place").click();
  await page.getByLabel("Address",{exact:true}).fill("Library");
  await button("Find address").click();
  await page.getByText("Library, Main Road").click();
  await button("Save").click();
  await expect(page.locator(".place-item")).toContainText("Library");
  expect(rows[0]).toMatchObject({latitude:52.241,longitude:21.01,address:"Library, Main Road"});
});
