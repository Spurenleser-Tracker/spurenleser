import { Places, usePlaces } from "./Places";
import { ShareTracker } from "./Sharing";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useInfiniteQuery,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  devices as fetchDevices,
  devicePath,
  optionalEvent,
  request,
  fetchHistory,
  type SmsPage,
} from "./api";
import {
  demoBattery,
  demoCommands,
  demoDevices,
  demoHistory,
  demoPosition,
} from "./demo";
import {
  coordinates,
  duration,
  parkingRows,
  historyRange,
  number,
  readLocation,
  type Stop,
  type Commands,
  type Device,
  type Event,
  type Location,
  type Panel,
  type Session,
} from "./types";
import { LocaleContext, useText, type Language } from "./i18n";
import { Button, Empty, Icon, IconButton, Problem } from "./ui";
import { connectLive } from "./live";
import { TrackerMap, type MapControls } from "./Map";
import { DeviceAction, DevicePanel, Profile, HistoryFilters } from "./Panels";

export function Dashboard({
  session,
  demo,
  onSession,
  onLogout,
  theme,
  setTheme,
  glass,
  setGlass,
  setLanguage,
}: {
  session: Session | null;
  demo: boolean;
  onSession: (s: Session) => void;
  onLogout: () => void;
  theme: string;
  setTheme: (s: string) => void;
  glass: boolean;
  setGlass: (v: boolean) => void;
  setLanguage: (l: Language) => void;
}) {
  const t = useText(),
    language = useContext(LocaleContext),
    client = useQueryClient(),
    token = session?.access_token || "";
  const mapKey = "spurenleser.map." + (session?.user_id ?? "demo");
  const googleAvailable = !demo && !!import.meta.env.VITE_GOOGLE_MAPS_KEY;
  const [googleMap, setGoogleMap] = useState(() => googleAvailable && localStorage.getItem(mapKey) === "google");
  function chooseGoogle(enabled: boolean) {
    localStorage.setItem(mapKey, enabled ? "google" : "osm");
    setGoogleMap(enabled);
  }
  const panels = useRef<HTMLDivElement>(null);
  const mapControls = useRef<MapControls>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    setLive(false);
    if (demo || !token) return;
    return connectLive(token, () => { void client.invalidateQueries(); }, setLive);
  }, [demo, token, client]);
  const connectionText = (device: Device) => {
    if (deviceQuery.isError) return t("connectionUnknown");
    const state = device.connectivity;
    if (state !== "online")
      return t(
        state === "offline"
          ? "offline"
          : state === "never_seen"
            ? "never_seen"
            : "connectionUnknown",
      );
    const mode = device.tracking_mode;
    return (
      t("online") +
      (["moving", "stationary", "energy_save"].includes(mode || "")
        ? ` · ${t(mode as "moving" | "stationary" | "energy_save")}`
        : "")
    );
  };
  const [location, setLocation] = useState(readLocation),
    [search, setSearch] = useState(""),
    [point, setPoint] = useState(0),
    [playing, setPlaying] = useState(false),
    [focusKey, setFocusKey] = useState(0),
    [action, setAction] = useState<"claim" | "rename" | "delete" | null>(null),
    [toast, setToast] = useState("");
  useEffect(() => {
    const update = () => setLocation(readLocation());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const navigate = useCallback((patch: Partial<Location>) => {
    setPlaying(false);
    setLocation((previous) => {
      const next = { ...previous, ...patch };
      window.location.hash = new URLSearchParams(next).toString();
      return next;
    });
  }, []);
  const placesOpen = location.panel === "places";
  const places = usePlaces(token, session?.user_id || "", placesOpen, () => navigate({panel:"places"}));
  const deviceQuery = useQuery({
    queryKey: ["devices"],
    queryFn: ({ signal }) =>
      demo ? Promise.resolve(demoDevices) : fetchDevices(token, signal),
    refetchInterval: demo ? false : 30000,
  });
  const deviceList = deviceQuery.data || [];
  const selectedIndex = deviceList.findIndex((d) => d.id === location.device);
  const selected = deviceList[selectedIndex];
  const viewer = selected?.access === "viewer";
  const external = !!selected?.protocol;
  const [shareId, setShareId] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerToggle = useRef<HTMLButtonElement>(null);
  const pickerList = useRef<HTMLDivElement>(null);
  const canChoose = !!selected && (!demo || deviceList.length > 1);

  useEffect(() => {
    setPickerOpen(false);
    setShareId("");
  }, [location.device, location.panel, canChoose]);

  useEffect(() => {
    if (!pickerOpen) return;
    const list = pickerList.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list && current)
      list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;

    function dismiss(event: PointerEvent) {
      const target = event.target as Node;
      if (!pickerToggle.current?.contains(target) && !list?.contains(target))
        setPickerOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPickerOpen(false);
        pickerToggle.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape);
    };
  }, [pickerOpen]);

  function chooseDevice(device: string) {
    navigate({ device });
    setFocusKey((k) => k + 1);
  }
  useEffect(() => {
    if (!location.device && deviceList[0])
      navigate({ device: deviceList[0].id });
  }, [deviceList, location.device, navigate]);
  const positionQueries = useQueries({
    queries: deviceList.map((d) => ({
      queryKey: ["position", d.id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        demo
          ? Promise.resolve(demoPosition(d.id))
          : optionalEvent(devicePath(d.id, "/position"), token, signal),
      refetchInterval: demo || live ? false : 30000,
    })),
  });
  const batteryQuery = useQuery({
    queryKey: ["battery", selected?.id],
    enabled: !!selected,
    queryFn: ({ signal }) =>
      demo
        ? Promise.resolve(demoBattery(selected!.id))
        : optionalEvent(devicePath(selected!.id, "/battery"), token, signal),
    refetchInterval: demo || live ? false : 30000,
  });
  const positions: Record<string, Event | null | undefined> = {};
  deviceList.forEach((d, i) => (positions[d.id] = positionQueries[i]?.data));
  const positionQuery =
      positionQueries[selectedIndex],
    position = selected ? positions[selected.id] : null,
    battery = batteryQuery.data;
  const range = useMemo(() => historyRange(location.from, location.to), [location.from, location.to]);
  const history = useQuery({
    queryKey: ["history", selected?.id, range.from, range.to],
    enabled: !!selected && location.panel === "history",
    queryFn: ({ signal }) =>
      demo
        ? demoHistory(selected!.id, range.from, range.to)
        : fetchHistory(selected!.id, range, token, signal),
  });
  const route = useMemo(
    () =>
      location.panel === "history"
        ? history.data?.events.filter((e) => coordinates(e)) || []
        : [],
    [history.data, location.panel],
  );
  const selectedPoint = Math.min(point, Math.max(0, route.length - 1));
  useEffect(() => {
    setPoint(0);
    setPlaying(false);
  }, [location.device, location.from, location.to, location.panel]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () =>
        setPoint((index) => {
          if (index >= route.length - 1) {
            setPlaying(false);
            return index;
          }
          return index + 1;
        }),
      800,
    );
    return () => clearInterval(timer);
  }, [playing, route.length]);
  const commands = useQuery({
    queryKey: ["commands", selected?.id],
    enabled: !!selected && !viewer && !external && location.panel === "device",
    queryFn: ({ signal }) =>
      demo
        ? Promise.resolve(demoCommands)
        : request<Commands>(
            devicePath(selected!.id, "/commands"),
            token,
            undefined,
            signal,
          ),
    refetchInterval: demo || live ? false : 10000,
  });
  const sms = useInfiniteQuery({
    queryKey: ["sms", selected?.id],
    enabled: !!selected && !viewer && !external && location.panel === "messages",
    initialPageParam: { before: "", id: "" },
    queryFn: ({ pageParam, signal }): Promise<SmsPage> =>
      demo
        ? Promise.resolve({ messages: [], next_before: "", next_id: "" })
        : request(
            devicePath(selected!.id, "/sms?" + new URLSearchParams(pageParam)),
            token,
            undefined,
            signal,
          ),
    getNextPageParam: (page) =>
      page.next_before
        ? { before: page.next_before, id: page.next_id }
        : undefined,
  });
  const diagnostics = useQuery({
    queryKey: ["diagnostics", selected?.id],
    enabled: !!selected && !viewer && !external && location.panel === "diagnostics",
    queryFn: ({ signal }) =>
      demo
        ? Promise.resolve({
            events: [
              {
                ...demoBattery(selected!.id),
                type: "boot",
                data: {
                  firmware: "0.13.7",
                  board_id: selected!.id.endsWith("2") ? "lilygo_t_call_a7670_v1_0" : "lilygo_t_sim7000g_20200415",
                },
              },
            ],
          })
        : request<{ events: Event[] }>(
            devicePath(selected!.id, "/diagnostics"),
            token,
            undefined,
            signal,
          ),
  });
  const visibleDevices = deviceList.filter((d) =>
    `${d.name} ${d.id}`.toLowerCase().includes(search.toLowerCase()),
  );
  useEffect(() => {
    if (demo && placesOpen) navigate({ panel: "map" });
    if ((viewer && location.panel === "device") || ((viewer || external) && ["messages", "diagnostics"].includes(location.panel)))
      navigate({ panel: "map" });
  }, [viewer, external, location.panel, navigate, demo, placesOpen]);
  const panelOpen = location.panel !== "map";
  const at = route.length ? route[selectedPoint] : position;
  const date = (value: string | null | undefined) =>
    value
      ? new Date(value).toLocaleString(language, {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "—";
  const stopList = useMemo(() => parkingRows(route, history.data?.parking), [route, history.data?.parking]);
  const stopRows = useRef(new Map<number, HTMLLIElement>());
  const stopText = (s: Stop) =>
    `${s.from ? date(s.from) : t("beforePeriod")} – ${date(s.to)}` +
    (s.from ? ` (${duration(Date.parse(s.to) - Date.parse(s.from), t("hoursShort"), t("minutesShort"))})` : "");
  const stopMarkers = useMemo(
    () => stopList.map(({ at, visits }) => ({
      at,
      index: visits[0].index,
      label: visits.length === 1 ? `${t("stop")}: ${stopText(visits[0])}` : `${t("visits")} · ${visits.length}`,
    })),
    [stopList, language],
  );
  const batteryPercent = number(battery?.data.battery_percent);
  const speed = number(at?.data.speed_kmh);
  const selectedCoordinates = coordinates(at);
  const navigation: Panel[] = [
    "devices",
    "history",
    "device",
    "messages",
    "diagnostics",
    "places",
    "profile",
  ];
  const navButtons = (items: Panel[]) => items.filter((panel) => !(demo && panel === "places") && (!viewer || panel !== "device") && (!(viewer || external) || !["messages", "diagnostics"].includes(panel)))
    .map((panel) => (
      <button
        key={panel}
        data-section={panel}
        type="button"
        className={location.panel === panel ? "active" : ""}
        title={t(panel)}
        aria-label={t(panel)}
        aria-current={location.panel === panel ? "page" : undefined}
        disabled={!selected && !["devices", "profile", "places"].includes(panel)}
        onClick={() =>
          navigate({ panel: location.panel === panel ? "map" : panel })
        }
      >
        <Icon name={panel} />
        <span>{t(panel)}</span>
      </button>
    ));
  const notify = (message: string) => setToast(message);
  return (
    <div className="workspace">
      <TrackerMap
        pins={places.list.data?.places}
        focusPlace={placesOpen ? places.focus : undefined}
        draftPoint={placesOpen ? places.at : undefined}
        editingId={placesOpen ? places.draft?.id : undefined}
        openPlace={places.select}
        pickPlace={!demo && (placesOpen || location.panel === "map") ? places.pick : undefined}
        googleMap={googleMap}
        ref={mapControls}
        devices={deviceList}
        positions={positions}
        selected={location.device}
        onSelect={(device) => navigate({ device })}
        route={route}
        point={selectedPoint}
        stops={stopMarkers}
        onStop={(index) => {
          setPlaying(false);
          setPoint(index);
          const row = stopRows.current.get(index);
          row?.scrollIntoView({ block: "nearest" });
          row?.querySelector("button")?.focus({ preventScroll: true });
        }}
        focusKey={focusKey}
        panels={panels}
        panelOpen={panelOpen}
      />
      <header className="topbar panel">
        <a
          className="brand"
          aria-label="Spurenleser"
          href="#panel=map"
          onClick={(e) => {
            e.preventDefault();
            navigate({ panel: "map" });
          }}
        >
          <span className="brand-symbol">
            <Icon name="navigation" />
          </span>
          <span>Spurenleser</span>
          {demo && (
            <small className="demo-label" title={t("demoNotice")}>
              DEMO
            </small>
          )}
        </a>
        <span className="header-divider" />
        <span className="header-context">{t("map")}</span>
        <div className="top-actions">
          {demo && <span className="demo-badge">{t("demoNotice")}</span>}
          <IconButton
            icon="refresh"
            label={t("refresh")}
            onClick={() => {
              void client.invalidateQueries();
              setFocusKey((k) => k + 1);
            }}
          />
          <nav className="nav-rail top-nav" aria-label={t("map")}>
            {navButtons(["history", "devices", ...navigation.slice(2)])}
          </nav>
        </div>
      </header>
      <nav className="nav-rail mobile-nav panel" aria-label={t("map")}>
        {navButtons(navigation)}
      </nav>
      <div className="map-controls panel" role="group" aria-label={t("map")}>
        {(["zoomIn", "zoomOut", "center"] as const).map((action) => (
          <IconButton
            key={action}
            icon={action === "zoomIn" ? "plus" : action === "zoomOut" ? "minus" : "center"}
            label={t(action)}
            title={t(action)}
            onClick={() => mapControls.current?.[action]()}
          />
        ))}
      </div>
      {demo && <div className="demo-mobile panel">{t("demoNotice")}</div>}
      {!deviceQuery.isPending && !selected && location.panel === "map" && (
        <div className="map-empty panel">
          {deviceQuery.error ? (
            <Problem
              error={deviceQuery.error}
              retry={() => void deviceQuery.refetch()}
            />
          ) : (
            <>
              <h2>{t(deviceList.length ? "missingDevice" : "empty")}</h2>
              <p>{t(deviceList.length ? "noLocation" : "emptyHint")}</p>
              <Button
                className="primary"
                icon={deviceList.length ? "devices" : "plus"}
                onClick={() =>
                  deviceList.length
                    ? navigate({ panel: "devices" })
                    : setAction("claim")
                }
                disabled={demo && !deviceList.length}
              >
                {t(deviceList.length ? "devices" : "add")}
              </Button>
            </>
          )}
        </div>
      )}
      <div className="map-panels" ref={panels}>
        {panelOpen && (
          <aside className="side-panel panel" data-panel={location.panel} aria-label={t(location.panel)}>
            <header className="panel-heading">
              {location.panel === "device" && selected ? (
                <>
                  <div className="identity">
                    <h1>{selected.name}</h1>
                    <code>{selected.id}</code>
                    {selected.sim_phone && <span>{selected.sim_phone}</span>}
                  </div>
                  {!external && <div className="mobile-device-actions">
                    {(["messages", "diagnostics"] as const).map((panel) => (
                      <IconButton key={panel} icon={panel} label={t(panel)} title={t(panel)} onClick={() => navigate({ panel })} />
                    ))}
                  </div>}
                </>
              ) : (
                <div>
                  <span className="eyebrow">
                    {location.panel === "devices" || placesOpen
                      ? "Spurenleser"
                      : selected?.name || "Spurenleser"}
                  </span>
                  <h1>{t(location.panel)}</h1>
                </div>
              )}
              <IconButton
                icon="close"
                label={t("close")}
                onClick={() => navigate({ panel: "map" })}
              />
            </header>
            <div className="panel-body">
              {location.panel === "devices" && (
                <>
                  <label className="search-field">
                    <Icon name="search" />
                    <input
                      aria-label={t("search")}
                      placeholder={t("search")}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  {deviceQuery.isPending ? (
                    <Empty>{t("loading")}</Empty>
                  ) : deviceQuery.error ? (
                    <Problem
                      error={deviceQuery.error}
                      retry={() => void deviceQuery.refetch()}
                    />
                  ) : !deviceList.length ? (
                    <>
                      <Empty icon="devices">{t("empty")}</Empty>
                      <p className="muted">{t("emptyHint")}</p>
                      <Button
                        className="primary"
                        icon="plus"
                        onClick={() => setAction("claim")}
                        disabled={demo}
                      >
                        {t("add")}
                      </Button>
                    </>
                  ) : !visibleDevices.length ? (
                    <Empty>{t("noResults")}</Empty>
                  ) : (
                    <div className="device-list">
                      {visibleDevices.map((d) => {
                        const p = positions[d.id],
                          failed =
                            positionQueries[deviceList.indexOf(d)]?.isError;
                        return (
                          <button
                            type="button"
                            className={`device-card ${selected?.id === d.id ? "selected" : ""}`}
                            key={d.id}
                            onClick={() => chooseDevice(d.id)}
                          >
                            <span className="device-icon">
                              <Icon name="navigation" />
                            </span>
                            <span className="device-copy">
                              <strong>{d.name}</strong>
                              <span>{d.access === "viewer" && t("viewer") + " · "}{d.protocol && d.protocol.toUpperCase() + " · "}{connectionText(d)}</span>
                              <span>
                                {failed
                                  ? t("error")
                                  : p
                                    ? date(p.recorded_at)
                                    : t("noPosition")}
                              </span>
                              <small>{d.id}</small>
                            </span>
                            <Icon name="chevron" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <p className="muted sync-note">
                    {deviceQuery.isFetching
                      ? t("fetching")
                      : `${t("updated")} · ${date(new Date(deviceQuery.dataUpdatedAt).toISOString())}`}
                  </p>
                </>
              )}
              {placesOpen && !demo && <Places state={places} />}
              {location.panel === "profile" && (
                <Profile
                  {...{
                    language,
                    setLanguage,
                    googleMap,
                    googleAvailable,
                    chooseGoogle,
                    theme,
                    setTheme,
                    glass,
                    setGlass,
                    session,
                    demo,
                    onSession,
                    onLogout,
                  }}
                />
              )}
              {!["profile", "devices", "places"].includes(location.panel) && !selected && (
                <Empty>{t("missingDevice")}</Empty>
              )}
              {selected && location.panel === "history" && (
                <>
                  <HistoryFilters
                    key={`${range.from}/${range.to}`}
                    range={range}
                    apply={navigate}
                    devices={deviceList}
                    device={selected.id}
                    choose={chooseDevice}
                  />
                  <p className="muted">{t("localTime")}</p>
                  {history.isPending ? (
                    <Empty icon="history">{t("loading")}</Empty>
                  ) : history.error ? (
                    <Problem
                      error={history.error}
                      retry={() => void history.refetch()}
                    />
                  ) : !route.length ? (
                    <Empty icon="history">{t("noHistory")}</Empty>
                  ) : (
                    <>
                      <div className="mobile-playback">
                        <div className="playback">
                          <IconButton
                            icon={playing ? "pause" : "play"}
                            label={t(playing ? "pause" : "play")}
                            onClick={() => {
                              if (selectedPoint === route.length - 1) setPoint(0);
                              setPlaying(!playing);
                            }}
                          />
                          <label className="timeline">
                            <span>
                              {date(route[selectedPoint]?.recorded_at)}
                            </span>
                            <input
                              aria-label={t("point")}
                              type="range"
                              min={0}
                              max={route.length - 1}
                              value={selectedPoint}
                              onChange={(e) => {
                                setPlaying(false);
                                setPoint(+e.target.value);
                              }}
                            />
                          </label>
                        </div>
                      </div>
                      <ol className="journey-list">
                        {[route[0], route[route.length - 1]].map((e, i) => (
                          <li key={i}>
                            <span className="route-dot" />
                            <div>
                              <strong>{date(e.recorded_at)}</strong>
                              <small>
                                {coordinates(e)
                                  ?.map((n) => n.toFixed(5))
                                  .join(", ")}
                              </small>
                            </div>
                          </li>
                        ))}
                      </ol>
                      {stopList.length > 0 && (
                        <section className="stop-section">
                          <h3>
                            {t("stops")} <span className="muted">{stopList.length}</span>
                          </h3>
                          <ol className="stop-list">
                            {stopList.map(({ visits, total }) => (
                              <li key={visits[0].index} ref={(row) => {
                                const index = visits[0].index;
                                if (row) stopRows.current.set(index, row);
                                else stopRows.current.delete(index);
                              }}>
                                <span className="stop-icon">P</span>
                                <div>
                                  {visits.length > 1 && <strong>{t("visits")} · {visits.length}
                                    {total != null && ` · ${duration(total, t("hoursShort"), t("minutesShort"))}`}
                                  </strong>}
                                  {visits.map((s) => (
                                    <button
                                      key={s.index}
                                      type="button"
                                      className={s.index === selectedPoint ? "active" : ""}
                                      onClick={() => {
                                        setPlaying(false);
                                        setPoint(s.index);
                                      }}
                                    >
                                      {stopText(s)}
                                    </button>
                                  ))}
                                </div>
                              </li>
                            ))}
                          </ol>
                        </section>
                      )}
                    </>
                  )}
                </>
              )}
              {selected && !viewer && location.panel === "device" && (
                <>
                  {commands.error && (
                    <Problem
                      error={commands.error}
                      retry={() => void commands.refetch()}
                    />
                  )}
                  <DevicePanel
                    key={selected.id}
                    device={selected}
                    commands={commands.data}
                    token={token}
                    demo={demo}
                    onShare={() => setShareId(selected.id)}
                    onAction={setAction}
                    notify={notify}
                  />
                </>
              )}
              {selected && !viewer && location.panel === "messages" && (
                <>
                  {sms.isPending ? (
                    <Empty icon="messages">{t("loading")}</Empty>
                  ) : sms.error ? (
                    <Problem error={sms.error} retry={() => void sms.refetch()} />
                  ) : !sms.data?.pages[0]?.messages.length ? (
                    <Empty icon="messages">{t("noMessages")}</Empty>
                  ) : (
                    <ol className="event-list">
                      {sms.data.pages
                        .flatMap((p) => p.messages)
                        .map((message) => (
                          <li key={message.id}>
                            <strong>{message.sender || t("unknown")}</strong>
                            <small>
                              {date(message.received_at)} · {message.part}/
                              {message.total}
                            </small>
                            <p className="message-text">
                              {message.complete ? message.text : t("loading")}
                            </p>
                          </li>
                        ))}
                    </ol>
                  )}
                  {sms.hasNextPage && (
                    <Button
                      disabled={sms.isFetchingNextPage}
                      onClick={() => void sms.fetchNextPage()}
                    >
                      {t("loadMore")}
                    </Button>
                  )}
                </>
              )}
              {selected && !viewer && location.panel === "diagnostics" && (
                <>
                  {diagnostics.isPending ? (
                    <Empty icon="diagnostics">{t("loading")}</Empty>
                  ) : diagnostics.error ? (
                    <Problem
                      error={diagnostics.error}
                      retry={() => void diagnostics.refetch()}
                    />
                  ) : !diagnostics.data?.events.length ? (
                    <Empty icon="diagnostics">{t("noDiagnostics")}</Empty>
                  ) : (
                    <ol className="event-list">
                      {diagnostics.data.events.map((e) => (
                        <li key={e.event_id}>
                          <strong>{e.type}</strong>
                          <small>{date(e.received_at)}</small>
                          <pre className="data-text">
                            {JSON.stringify(e.data, null, 2)}
                          </pre>
                        </li>
                      ))}
                    </ol>
                  )}
                </>
              )}
            </div>
          </aside>
        )}
        {selected && (
          <section
            className={`tracker-summary panel ${panelOpen ? "with-panel" : ""}`}
            aria-label={t("lastPosition")}
          >
            <header>
              {canChoose ? (
                <button
                  type="button"
                  ref={pickerToggle}
                  className="device-icon"
                  aria-label={t("chooseTracker")}
                  title={t("chooseTracker")}
                  aria-expanded={pickerOpen}
                  aria-controls="summary-trackers"
                  onClick={() => setPickerOpen((open) => !open)}
                >
                  <Icon name="navigation" />
                </button>
              ) : (
                <span className="device-icon">
                  <Icon name="navigation" />
                </span>
              )}
              <div className="summary-title">
                <strong>{selected.name}</strong>
                <span>{viewer && t("viewer") + " · "}{connectionText(selected)}</span>
                <span>
                  {t("lastSeen")} ·{" "}
                  {selected.last_seen_at ? date(selected.last_seen_at) : "—"}
                </span>
                {location.panel === "history" && (
                  <span>{t("route")} · {date(at?.recorded_at)}</span>
                )}
              </div>
              {!viewer && (
                <div className="summary-actions">
                  <IconButton
                    icon="device"
                    label={t("details")}
                    title={t("details")}
                    onClick={() => navigate({ panel: "device" })}
                  />
                  {!demo && (
                    <IconButton
                      icon="share"
                      label={t("shareTracker")}
                      title={t("shareTracker")}
                      onClick={() => setShareId(selected.id)}
                    />
                  )}
                </div>
              )}
            </header>
            {canChoose && (
              <div className="tracker-drawer" inert={!pickerOpen} aria-hidden={!pickerOpen}>
                <div className="tracker-clip">
                  <div
                    id="summary-trackers"
                    ref={pickerList}
                    className="tracker-options"
                    role="group"
                    aria-label={t("devices")}
                  >
                    {!demo && <button type="button" className="add-tracker" onClick={() => {
                      setPickerOpen(false);
                      pickerToggle.current?.focus({ preventScroll: true });
                      setAction("claim");
                    }}>
                      <span>{t("add")}</span><Icon name="plus" />
                    </button>}
                    {deviceList.map((device) => (
                      <button
                        type="button"
                        key={device.id}
                        aria-current={device.id === selected.id}
                        title={device.name}
                        onClick={() => {
                          setPickerOpen(false);
                          pickerToggle.current?.focus({ preventScroll: true });
                          chooseDevice(device.id);
                        }}
                      >
                        <span>{device.name}</span>
                        {device.id === selected.id && <Icon name="check" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {(positionQuery?.error || batteryQuery.error) && (
              <Problem
                error={positionQuery?.error || batteryQuery.error}
                retry={() => {
                  void positionQuery?.refetch();
                  void batteryQuery.refetch();
                }}
              />
            )}
            <div className="metrics">
              <div>
                <span>{t("battery")}</span>
                <strong>
                  {battery?.data.power_source === "external"
                    ? t("external")
                    : batteryPercent !== null && batteryPercent >= 0
                      ? `${batteryPercent}%`
                      : "—"}
                </strong>
              </div>
              <div>
                <span>{t("speed")}</span>
                <strong>
                  {speed === null ? "—" : `${Math.round(speed)} ${t("kmh")}`}
                </strong>
              </div>
              <div>
                <span>{t("coordinates")}</span>
                <strong className="coordinate-value">
                  {selectedCoordinates
                    ? selectedCoordinates.map((n) => n.toFixed(5)).join(", ")
                    : t("noPosition")}
                </strong>
              </div>
            </div>
            {route.length > 0 && (
              <div className="playback">
                <IconButton
                  icon={playing ? "pause" : "play"}
                  label={t(playing ? "pause" : "play")}
                  onClick={() => {
                    if (selectedPoint === route.length - 1) setPoint(0);
                    setPlaying(!playing);
                  }}
                />
                <label className="timeline">
                  <span>
                    {date(route[selectedPoint]?.recorded_at)}
                  </span>
                  <input
                    aria-label={t("point")}
                    type="range"
                    min={0}
                    max={route.length - 1}
                    value={selectedPoint}
                    onChange={(e) => {
                      setPlaying(false);
                      setPoint(+e.target.value);
                    }}
                  />
                </label>
              </div>
            )}
          </section>
        )}
      </div>
      {selected && !viewer && !demo && shareId === selected.id && (
        <ShareTracker device={selected} token={token} close={() => setShareId("")} />
      )}
      {action && (action === "claim" || (selected && !viewer)) && (
        <DeviceAction
          kind={action}
          device={selected}
          token={token}
          onClose={() => setAction(null)}
          onDone={(id) => {
            if (action === "delete") navigate({ device: "", panel: "devices" });
            else if (id) navigate({ device: id, panel: "devices" });
            notify(
              t(
                action === "delete"
                  ? "delete"
                  : action === "rename"
                    ? "renamed"
                    : "claim",
              ),
            );
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <IconButton
            icon="close"
            label={t("close")}
            onClick={() => setToast("")}
          />
        </div>
      )}
    </div>
  );
}
