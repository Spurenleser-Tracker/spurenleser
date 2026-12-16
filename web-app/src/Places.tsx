import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "./api";
import { useText } from "./i18n";
import { Button, Icon, IconButton, Problem } from "./ui";

export type Point = { latitude: number; longitude: number };
type Result = Point & { address: string };
export type Place = Result & { id: string; name: string };
type Draft = Omit<Place, keyof Point> & { latitude: string; longitude: string };
const blank = { id: "", name: "", address: "", latitude: "", longitude: "" };

function point(draft: Draft): Point | undefined {
  const latitude = Number(draft.latitude), longitude = Number(draft.longitude);
  if (draft.latitude && draft.longitude && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)
    return { latitude, longitude };
}

export function usePlaces(token: string, user: string, open: boolean, show: () => void) {
  const client = useQueryClient();
  const key = ["places", user];
  const list = useQuery({
    queryKey: key, enabled: !!token,
    queryFn: ({signal}) => request<{places: Place[]}>("/places", token, undefined, signal),
  });
  const [draft, setDraft] = useState<Draft>();
  const [focus, setFocus] = useState<Point>();
  const [reverse, setReverse] = useState<Point>();
  const [confirm, setConfirm] = useState(false);
  const search = useMutation({
    mutationFn: (address: string) => request<{results: Result[]}>("/places/search", token, {address}),
  });
  const address = useQuery({
    queryKey: ["place-address", user, reverse], enabled: !!reverse && open,
    queryFn: ({signal}) => request<{address: string}>("/places/reverse", token, reverse, signal),
    retry: false, staleTime: Infinity, refetchOnWindowFocus: false,
  });
  useEffect(() => {
    const value = address.data?.address;
    if (value && reverse) setDraft(d => d && !d.address ? {...d, address: value} : d);
  }, [address.data, reverse]);

  function reset(next?: Draft) {
    setDraft(next);
    setReverse(undefined);
    setConfirm(false);
    search.reset();
    save.reset();
  }
  useEffect(() => {
    if (!open) {
      reset();
      setFocus(undefined);
    }
  }, [open]);
  function select(place: Place) {
    show();
    reset({...place, latitude: String(place.latitude), longitude: String(place.longitude)});
    setFocus({...place});
  }
  function pick(lat: number, lon: number) {
    if (save.isPending) return;
    show();
    const at = {latitude: +lat.toFixed(7), longitude: +lon.toFixed(7)};
    reset({...blank, id: draft?.id || "", name: draft?.name || "",
      latitude: String(at.latitude), longitude: String(at.longitude)});
    setFocus(at);
    setReverse(at);
  }
  const save = useMutation({
    mutationFn: async (remove: boolean) => {
      const {id, name, address} = draft!;
      const path = id ? "/places/" + id : "/places";
      if (remove) return request<void>(path, token, undefined, undefined, "DELETE");
      const at = point(draft!)!;
      await request(path, token, {name: name.trim() || address.trim().slice(0,120) ||
        [at.latitude, at.longitude].join(", "), address: address.trim(), ...at}, undefined, id ? "PUT" : "POST");
      setFocus(at);
    },
    onSuccess: async () => {
      await client.invalidateQueries({queryKey: key});
      reset();
    },
  });
  return {list, draft, setDraft, reset, select, pick, search, address, reverse, setReverse,
    confirm, setConfirm, save, focus, setFocus, at: draft && point(draft)};
}

export function Places({state}: {state: ReturnType<typeof usePlaces>}) {
  const t = useText();
  const {list, draft, setDraft, reset, select, search, address, reverse, setReverse,
    confirm, setConfirm, save, setFocus, at} = state;
  const credit = <small className="muted">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · Nominatim</small>;
  if (!draft) return <>
    <div className="place-row">
      <span className="muted">{t("placeHint")}</span>
      <IconButton icon="plus" label={t("addPlace")} title={t("addPlace")} onClick={() => reset(blank)} />
    </div>
    {list.isPending && <p>{t("loading")}</p>}
    {list.error && <Problem error={list.error} retry={() => void list.refetch()} />}
    {list.data?.places.map(p => <button key={p.id} className="place-item" onClick={() => select(p)}>
      <Icon name="pin" /><span><strong>{p.name}</strong><small>{p.address || [p.latitude,p.longitude].join(", ")}</small></span>
      <Icon name="chevron" />
    </button>)}
    {credit}
  </>;
  function choose(result: Result) {
    setReverse(undefined);
    setDraft({...draft!, address: result.address, latitude: String(result.latitude), longitude: String(result.longitude)});
    setFocus(result);
    search.reset();
  }
  function find() {
    setReverse(undefined);
    search.mutate(draft!.address.trim());
  }
  return <form onSubmit={e => {
    e.preventDefault();
    if (at) save.mutate(false);
    else if (draft.address.trim()) find();
  }}>
    <fieldset disabled={save.isPending}>
      <div className="place-row">
        <label>{t("address")}
          <input value={draft.address} maxLength={1000} placeholder={reverse && address.isFetching ? t("loading") : ""}
            onKeyDown={e => {if (e.key === "Enter") { e.preventDefault(); if (draft.address.trim()) find(); }}}
            onChange={e => {setReverse(undefined); search.reset(); setDraft({...draft, address: e.target.value});}} />
        </label>
        <IconButton icon="search" label={t("findPlace")} title={t("findPlace")}
          disabled={!draft.address.trim() || search.isPending} onClick={find} />
      </div>
      {(search.isPending || (reverse && address.isFetching)) && <p role="status">{t("loading")}</p>}
      {search.error && <Problem error={search.error} />}
      {(search.data?.results.length === 0 || (reverse && (address.error || address.data?.address === ""))) &&
        <p role="status">{t("placeMissing")}</p>}
      {search.data?.results.map((r,i) => <button type="button" className="place-item" key={i} onClick={() => choose(r)}>
        <Icon name="pin" />{r.address}
      </button>)}
      <label>{t("name")}<input value={draft.name} maxLength={120} placeholder={draft.address || t("coordinates")}
        onChange={e => setDraft({...draft, name: e.target.value})} /></label>
      <div className="place-row">
        {(["latitude","longitude"] as const).map(field => <label key={field}>{t(field)}
          <input type="number" step="any" min={field==="latitude"?-90:-180} max={field==="latitude"?90:180}
            value={draft[field]} onChange={e => {
              setReverse(undefined);
              setDraft({...draft, [field]: e.target.value});
            }} />
        </label>)}
      </div>
      {save.error && <Problem error={save.error} />}
      <div className="place-row">
        {confirm ? <>
          <span>{t("removePlace")}</span>
          <IconButton icon="delete" label={t("remove")} onClick={() => save.mutate(true)} />
          <IconButton icon="close" label={t("cancel")} onClick={() => setConfirm(false)} />
        </> : <>
          <Button type="submit" className="primary" icon="check" disabled={!at || !!reverse && address.isFetching}>{t("save")}</Button>
          <Button onClick={() => reset()}>{t("cancel")}</Button>
          {draft.id && <IconButton icon="delete" label={t("remove")} onClick={() => setConfirm(true)} />}
        </>}
      </div>
      {credit}
    </fieldset>
  </form>;
}
