import type { Place, Point } from "./Places";
import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { coordinates, type Device, type Event } from "./types";
import { updateTrail, type Trail } from "./trail";
import { useText } from "./i18n";

export type MapControls = { zoomIn(): void; zoomOut(): void; center(): void };
type MapProps = {
  ref: Ref<MapControls>;
  pins?: Place[];
  focusPlace?: Point;
  draftPoint?: Point;
  editingId?: string;
  openPlace: (place: Place) => void;
  pickPlace?: (lat: number, lon: number) => void;
  devices: Device[];
  positions: Record<string, Event | null | undefined>;
  selected: string;
  onSelect: (id: string) => void;
  route: Event[];
  point: number;
  stops: { at: [number, number]; label: string; index: number }[];
  onStop: (index: number) => void;
  focusKey: number;
  panels: RefObject<HTMLDivElement | null>;
  panelOpen: boolean;
};

export function TrackerMap({ googleMap, ...props }: MapProps & { googleMap: boolean }) {
  const t = useText();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [googleMap]);
  if (googleMap && !failed) return <GoogleMap {...props} fail={() => setFailed(true)} />;
  return <>
    <OsmMap {...props} />
    {googleMap && failed && <p className="map-warning panel" role="status">{t("mapFallback")}</p>}
  </>;
}

function OsmMap({
  pins, focusPlace, draftPoint, editingId, openPlace, pickPlace,
  ref,
  devices,
  positions,
  selected,
  onSelect,
  route,
  point,
  stops,
  onStop,
  focusKey,
  panels,
  panelOpen,
}: MapProps) {
  const t = useText(),
    host = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    markers = useRef<L.LayerGroup | null>(null),
    routeLayer = useRef<L.LayerGroup | null>(null),
    [tileError, setTileError] = useState(false);
  const liveMarkers = useRef(new Map<string, { marker: L.Marker; line: L.Polyline; element: HTMLSpanElement; trail: Trail; frame?: number }>());
  const placeActions = useRef({openPlace, pickPlace});
  placeActions.current = {openPlace, pickPlace};
  const select = useRef(onSelect);
  select.current = onSelect;
  const stopSelect = useRef(onStop);
  stopSelect.current = onStop;
  const fit = () => {
    const { locations, padding } = viewport({route, positions, selected, panels, panelOpen});
    if (locations.length && map.current) {
      map.current.fitBounds(L.latLngBounds(locations), {
        maxZoom: 15,
        paddingTopLeft: [padding.left, padding.top],
        paddingBottomRight: [padding.right, padding.bottom],
        animate: false,
      });
    }
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useImperativeHandle(ref, () => ({
    zoomIn: () => map.current?.zoomIn(),
    zoomOut: () => map.current?.zoomOut(),
    center: () => fitRef.current(),
  }), []);
  useEffect(() => {
    if (!host.current) return;
    const instance = L.map(host.current, {
      zoomControl: false,
      attributionControl: true,
    }).setView([52.237, 21.017], 12);
    map.current = instance;
    instance.on("click", e => {
      const {lat,lng} = e.latlng.wrap();
      placeActions.current.pickPlace?.(lat, lng);
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    })
      .on("tileerror", () => setTileError(true))
      .addTo(instance);
    instance.attributionControl.setPrefix(false);
    markers.current = L.layerGroup().addTo(instance);
    routeLayer.current = L.layerGroup().addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      liveMarkers.current.forEach((entry) => { if (entry.frame) cancelAnimationFrame(entry.frame); });
      liveMarkers.current.clear();
      instance.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    if (!markers.current) return;
    for (const [id, entry] of liveMarkers.current) {
      if (!devices.some((device) => device.id === id) || !coordinates(positions[id])) {
        if (entry.frame) cancelAnimationFrame(entry.frame);
        markers.current.removeLayer(entry.marker);
        markers.current.removeLayer(entry.line);
        liveMarkers.current.delete(id);
      }
    }
    devices.forEach((device) => {
      const event = positions[device.id];
      if (!event || !markers.current) return;
      let entry = liveMarkers.current.get(device.id);
      const trail = updateTrail(entry?.trail, event);
      if (!trail) return;
      if (!entry) {
        const element = document.createElement("span");
        const marker = L.marker(trail.at, {
          title: device.name, alt: device.name,
          icon: L.divIcon({ html: element, className: "marker-host", iconSize: [32, 32], iconAnchor: [16, 16] }),
        }).addTo(markers.current);
        marker.on("click", () => select.current(device.id));
        const line = L.polyline([], { color: "#2f6fd6", weight: 4, opacity: 0.6, interactive: false }).addTo(markers.current);
        entry = { marker, line, element, trail };
        liveMarkers.current.set(device.id, entry);
      }
      entry.element.className = `tracker-pin ${selected === device.id ? "selected" : ""}`;
      const label = document.createElement("span");
      label.textContent = device.name;
      const icon = entry.marker.getElement();
      if (icon) { icon.title = device.name; icon.setAttribute("aria-label", device.name); }
      entry.marker.unbindTooltip().bindTooltip(label, { direction: "top", offset: [0, -16] });
      entry.line.setLatLngs(!route.length && trail.from ? [trail.from, trail.at] : []);
      if (entry.trail.at[0] !== trail.at[0] || entry.trail.at[1] !== trail.at[1]) {
        if (entry.frame) cancelAnimationFrame(entry.frame);
        const origin = entry.marker.getLatLng();
        const started = performance.now();
        const target = entry;
        const animate = (now: number) => {
          const fraction = Math.min(1, (now - started) / 600);
          const longitude = ((trail.at[1] - origin.lng + 540) % 360) - 180;
          target.marker.setLatLng([origin.lat + (trail.at[0] - origin.lat) * fraction, origin.lng + longitude * fraction]);
          if (fraction < 1) target.frame = requestAnimationFrame(animate);
          else { target.marker.setLatLng(trail.at); target.frame = undefined; }
        };
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) entry.marker.setLatLng(trail.at);
        else entry.frame = requestAnimationFrame(animate);
      }
      entry.trail = trail;
    });
  }, [devices, positions, selected, route.length]);
  useEffect(() => {
    routeLayer.current?.clearLayers();
    if (!routeLayer.current) return;
    const points = route
      .map(coordinates)
      .filter((p): p is [number, number] => !!p);
    if (points.length) {
      L.polyline(points, { color: "#2f6fd6", weight: 5, opacity: 0.9 }).addTo(
        routeLayer.current,
      );
      for (const stop of stops)
        L.marker(stop.at, {
          icon: L.divIcon({
            className: "stop-icon",
            html: "P",
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          }),
          title: stop.label,
          zIndexOffset: 1000,
        })
          .bindTooltip(stop.label)
          .on("click", () => stopSelect.current(stop.index))
          .addTo(routeLayer.current);
      const at = coordinates(route[point]);
      if (at)
        L.circleMarker(at, {
          radius: 8,
          color: "#20262f",
          weight: 3,
          fillColor: "#f6c453",
          fillOpacity: 1,
        }).addTo(routeLayer.current);
    }
  }, [route, point, stops]);
  useEffect(() => {
    fitRef.current();
  }, [selected, route, focusKey, panelOpen]);
  const firstPosition = Object.values(positions).find((e) => coordinates(e));
  useEffect(() => {
    fitRef.current();
  }, [!!firstPosition]);
  useEffect(() => {
    if (!map.current) return;
    const layer = L.layerGroup().addTo(map.current);
    for (const p of pins || []) {
      if (p.id === editingId && draftPoint) continue;
      const label = document.createElement("span");
      label.textContent = p.name;
      L.marker([p.latitude, p.longitude], {
        title: p.name, alt: p.name,
        icon: L.divIcon({className: "place-pin", iconSize: [26,32], iconAnchor: [13,32]}),
      }).bindTooltip(label).on("click", () => placeActions.current.openPlace(p)).addTo(layer);
    }
    if (draftPoint) L.marker([draftPoint.latitude,draftPoint.longitude], {
      icon: L.divIcon({className: "place-pin draft", iconSize:[26,32], iconAnchor:[13,32]}),
      interactive:false, keyboard:false,
    }).addTo(layer);
    return () => { layer.remove(); };
  }, [pins, editingId, draftPoint?.latitude, draftPoint?.longitude]);
  useEffect(() => {
    const m = map.current;
    if (!m || !focusPlace) return;
    const {padding} = viewport({route, positions, selected, panels, panelOpen});
    const zoom = Math.max(15, m.getZoom());
    const pixel = m.project([focusPlace.latitude,focusPlace.longitude],zoom);
    const offset = L.point((padding.right-padding.left)/2, (padding.bottom-padding.top)/2);
    m.setView(m.unproject(pixel.add(offset), zoom), zoom, {animate:false});
  }, [focusPlace]);
  return (
    <>
      <div className="map-canvas" ref={host} aria-label={t("map")} />
      {tileError && (
        <p className="map-warning panel" role="status">
          {t("mapError")}
        </p>
      )}
    </>
  );
}


function viewport({route, positions, selected, panels, panelOpen}: Pick<MapProps, "route" | "positions" | "selected" | "panels" | "panelOpen">) {
    const locations = route.length
      ? route.map(coordinates).filter((p): p is [number, number] => !!p)
      : Object.entries(positions)
          .filter(([id]) => !selected || id === selected)
          .map(([, event]) => coordinates(event))
          .filter((p): p is [number, number] => !!p);
  const mobile = window.innerWidth < 640;
  const right = panelOpen && !mobile && panels.current
        ? window.innerWidth - panels.current.getBoundingClientRect().left + 24
        : 40;
  return {locations, padding: {
    left: mobile ? 64 : 96, top: mobile ? 90 : 124, right,
    bottom: mobile ? Math.min(0.58 * window.innerHeight, panelOpen ? 500 : 300) : panelOpen ? 52 : 180,
  }};
}

let loader: Promise<google.maps.MapsLibrary> | undefined;
function loadMaps() {
  return loader ??= import("@googlemaps/js-api-loader").then(({ setOptions, importLibrary }) => {
    setOptions({ key: import.meta.env.VITE_GOOGLE_MAPS_KEY, v: "quarterly" });
    return importLibrary("maps");
  });
}

function latLng([lat, lng]: [number, number]) {
  return { lat, lng };
}

function addPin(map: google.maps.Map, at: [number, number], style: string, title: string, click?: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = style;
  button.title = title;
  button.setAttribute("aria-label", title);
  button.style.cssText = "position:absolute;transform:translate(-50%,-50%);padding:0;cursor:pointer";
  if (style.startsWith("place-pin")) button.style.transform = "translate(-50%,-100%)";
  if (style === "stop-icon") button.textContent = "P";
  if (click) {
    button.onclick = click;
    google.maps.OverlayView.preventMapHitsAndGesturesFrom(button);
  } else {
    button.disabled = true;
    button.style.pointerEvents = "none";
  }
  class Pin extends google.maps.OverlayView {
    onAdd() { this.getPanes()?.overlayMouseTarget.append(button); }
    draw() {
      const px = this.getProjection().fromLatLngToDivPixel(latLng(at));
      if (px) {
        button.style.left = px.x + "px";
        button.style.top = px.y + "px";
      }
    }
    onRemove() { button.remove(); }
  }
  const pin = new Pin();
  pin.setMap(map);
  return pin;
}

function GoogleMap(props: MapProps & {fail: () => void}) {
  const { ref, devices, positions, selected, route, point, stops, focusKey, panelOpen } = props;
  const host = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map>();
  const current = useRef(props);
  current.current = props;
  const trails = useRef(new Map<string, Trail>());
  const t = useText();
  useEffect(() => {
    let active = true;
    const fail = () => { if (active) current.current.fail(); };
    const api = window as Window & {gm_authFailure?: () => void};
    api.gm_authFailure = fail;
    const timeout = window.setTimeout(fail, 15000);
    loadMaps().then(({Map}) => {
      if (!active || !host.current) return;
      clearTimeout(timeout);
      setMap(new Map(host.current, {
        center: {lat: 52.237, lng: 21.017}, zoom: 12, disableDefaultUI: true,
        gestureHandling: "greedy", clickableIcons: false,
      }));
    }).catch(fail);
    return () => {
      active = false;
      clearTimeout(timeout);
      delete api.gm_authFailure;
    };
  }, []);
  function fit() {
    if (!map) return;
    const {locations, padding} = viewport(current.current);
    if (!locations.length) return;
    const bounds = new google.maps.LatLngBounds();
    locations.forEach(at => bounds.extend(latLng(at)));
    google.maps.event.addListenerOnce(map, "idle", () => {
      if ((map.getZoom() ?? 0) > 15) map.setZoom(15);
    });
    map.fitBounds(bounds, padding);
  }
  useImperativeHandle(ref, () => ({
    center: fit,
    zoomIn: () => map?.setZoom((map.getZoom() ?? 12) + 1),
    zoomOut: () => map?.setZoom((map.getZoom() ?? 12) - 1),
  }), [map]);
  const hasPosition = Object.values(positions).some(e => coordinates(e));
  useEffect(fit, [map, selected, route, focusKey, panelOpen, hasPosition]);
  useEffect(() => {
    if (!map) return;
    const layers: (google.maps.OverlayView | google.maps.Polyline)[] = [];
    for (const {id, name} of devices) {
      const event = positions[id];
      if (!event || !coordinates(event)) continue;
      const trail = updateTrail(trails.current.get(id), event);
      if (!trail) continue;
      trails.current.set(id, trail);
      if (trail.from && !route.length) layers.push(new google.maps.Polyline({
        map, path: [trail.from, trail.at].map(latLng), strokeColor: "#2f6fd6", strokeWeight: 4, strokeOpacity: 0.6,
      }));
      layers.push(addPin(map, trail.at, selected === id ? "tracker-pin selected" : "tracker-pin", name, () => current.current.onSelect(id)));
    }
    return () => layers.forEach(layer => layer.setMap(null));
  }, [map, devices, positions, selected, route.length]);
  useEffect(() => {
    if (!map || !route.length) return;
    const path = route.map(coordinates).filter((p): p is [number, number] => !!p).map(latLng);
    const line = new google.maps.Polyline({map, path, strokeColor: "#2f6fd6", strokeWeight: 5});
    const pins = stops.map(({at, label, index}) => addPin(map, at, "stop-icon", label, () => current.current.onStop(index)));
    return () => {
      line.setMap(null);
      pins.forEach(pin => pin.setMap(null));
    };
  }, [map, route, stops]);
  useEffect(() => {
    const at = coordinates(route[point]);
    if (!map || !at) return;
    const marker = addPin(map, at, "route-point", t("point"));
    return () => marker.setMap(null);
  }, [map, route, point]);
  const {pins, draftPoint, editingId, focusPlace} = props;
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener("click", (e: google.maps.MapMouseEvent) => {
      if (e.latLng) current.current.pickPlace?.(e.latLng.lat(),e.latLng.lng());
    });
    return () => listener.remove();
  }, [map]);
  useEffect(() => {
    if (!map) return;
    const markers = (pins || []).filter(p => !draftPoint || p.id !== editingId).map(p =>
      addPin(map, [p.latitude,p.longitude], "place-pin", p.name, () => current.current.openPlace(p)));
    if (draftPoint) markers.push(addPin(map, [draftPoint.latitude,draftPoint.longitude], "place-pin draft", t("places")));
    return () => markers.forEach(marker => marker.setMap(null));
  }, [map, pins, editingId, draftPoint?.latitude, draftPoint?.longitude]);
  useEffect(() => {
    if (!map || !focusPlace) return;
    const {padding} = viewport(current.current);
    map.setZoom(Math.max(15,map.getZoom() || 0));
    map.setCenter({lat:focusPlace.latitude,lng:focusPlace.longitude});
    map.panBy((padding.right-padding.left)/2,(padding.bottom-padding.top)/2);
  }, [map, focusPlace]);
  return <div className="map-canvas" ref={host} aria-label={t("map")} />;
}
