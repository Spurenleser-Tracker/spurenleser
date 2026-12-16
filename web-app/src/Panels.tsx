import { Close as DialogClose } from "@radix-ui/react-dialog";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request, devicePath } from "./api";
import { Button, Modal, Problem, IconButton } from "./ui";
import { ProfilesSection } from "./Profiles";
import { demoOnly } from "./demo";
import { useText, type Language } from "./i18n";
import { historyRange, recentRange, localDateTime, smsSettingsCommands } from "./types";
import type { Commands, Device, Session, OperatorCatalog } from "./types";

export function HistoryFilters({ range, apply, devices, device, choose }: {
  range: { from: string; to: string };
  apply: (range: { from: string; to: string }) => void;
  devices: Device[];
  device: string;
  choose: (id: string) => void;
}) {
  const t = useText();
  const [from, setFrom] = useState(localDateTime(range.from));
  const [to, setTo] = useState(localDateTime(range.to));
  const [error, setError] = useState(false);
  return <form className="history-filters" onSubmit={(event) => {
    event.preventDefault();
    try { apply(historyRange(from, to)); setError(false); }
    catch { setError(true); }
  }}>
    {devices.length > 1 && <label>{t("device")}<select value={device} onChange={(e) => choose(e.target.value)}>
      {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
    </select></label>}
    <div className="history-presets">
      {([1, 2, 7] as const).map((days) => <Button key={days} type="button" className="secondary" onClick={() => apply(recentRange(days))}>
        {t(days === 1 ? "last24Hours" : days === 2 ? "last2Days" : "lastWeek")}
      </Button>)}
    </div>
    <label>{t("rangeFrom")}<input type="datetime-local" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>
    <label>{t("rangeTo")}<input type="datetime-local" required value={to} onChange={(e) => setTo(e.target.value)} /></label>
    <p className="muted">{t("historyRangeHint")}</p>
    {error && <p role="alert">{t("invalid_range_max_31_days")}</p>}
    <Button type="submit" className="primary">{t("showHistory")}</Button>
  </form>;
}

function SmsCommands({ commands }: { commands: string[] }) {
  const t = useText();
  const [copied, setCopied] = useState(""), [failed, setFailed] = useState(false);
  return (
    <div className="sms-commands">
      <p><strong>{t("smsSeparate")}</strong></p>
      <ol>
        {commands.map((command, index) => (
          <li key={command}>
            <div className="sms-command-heading">
              <strong>SMS {index + 1}</strong>
              <Button type="button" className="secondary" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(command);
                  setCopied(command);
                  setFailed(false);
                } catch {
                  setFailed(true);
                }
              }}>{copied === command ? t("copied") : t("copySms")}</Button>
            </div>
            <pre>{command}</pre>
          </li>
        ))}
      </ol>
      <p role="status">{failed ? t("copySmsFailed") : copied ? t("copied") : ""}</p>
    </div>
  );
}

function SmsSetupGuide() {
  const t = useText();
  const [country, setCountry] = useState("PL"),
    [operator, setOperator] = useState(""),
    [apn, setApn] = useState(""),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [roaming, setRoaming] = useState(true);
  const catalog = useQuery({
    queryKey: ["operators"],
    queryFn: ({ signal }) =>
      demoOnly
        ? Promise.resolve<OperatorCatalog>({ version: "", verified_at: "", profiles: [] })
        : request<OperatorCatalog>("/operators", "", undefined, signal),
    staleTime: 3600000,
  });
  const profiles = catalog.data?.profiles || [];
  const countries = [...new Set(profiles.map((p) => p.country))];
  const profile = profiles.find((p) => p.id === operator);
  const valid =
    /^[!-~]{1,63}$/.test(apn) &&
    /^[!-~]{0,31}$/.test(username) &&
    /^[!-~]{0,31}$/.test(password);
  const server =
    window.location.protocol === "https:"
      ? window.location.origin
      : "https://tracker.pmat.pp.ua";
  let networkCommands: string[] = [];
  if (valid) {
    try {
      networkCommands = smsSettingsCommands([["APN", apn], ["APN_USER", username || "-"], ["APN_PASS", password || "-"], ["SERVER", server], ["ROAMING", roaming ? "ON" : "OFF"]]);
    } catch { /* Invalid GSM characters or an oversized setting cannot be sent as one SMS. */ }
  }
  return (
    <section className="sms-guide" aria-label={t("smsGuide")}>
      <p>{t("smsIntro")}</p>
      <details>
        <summary>{t("smsPrepare")}</summary>
        <p>{t("smsPrepareText")}</p>
        <p>{t("smsFirmware")}</p>
        <p><a href={import.meta.env.VITE_USB_INSTALLER_URL || "https://spurenleser-tracker.github.io/spurenleser/install/"} target="_blank" rel="noreferrer">{t("usbInstaller")}</a></p>
      </details>
      <details>
        <summary>{t("smsOwner")}</summary>
        <p>{t("smsOwnerText")}</p>
        <SmsCommands commands={["SET OWNER OWNER_PHONE PIN NEW_PIN"]} />
        <p>{t("smsOwnerReply")}</p>
      </details>
      <details>
        <summary>{t("smsNetwork")}</summary>
        <p>{t("smsNetworkText")}</p>
        <div className="operator-fields">
          {catalog.isPending && <p>{t("loading")}</p>}
          {catalog.error && (
            <Problem
              error={catalog.error}
              retry={() => void catalog.refetch()}
            />
          )}
          <label>
            {t("country")}
            <select
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setOperator("");
                setApn("");
                setUsername("");
                setPassword("");
              }}
            >
              {[...new Set([country, ...countries])].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("operator")}
            <select
              value={operator}
              onChange={(e) => {
                setOperator(e.target.value);
                const p = profiles.find((p) => p.id === e.target.value);
                if (p) {
                  setApn(p.apn);
                  setUsername(p.username);
                  setPassword(p.password);
                }
              }}
            >
              <option value="">{t("manualOperator")}</option>
              {profiles
                .filter((p) => p.country === country)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          {profile && (
            <p className="muted">
              {profile.note} {catalog.data?.verified_at}
            </p>
          )}
          <label>
            {t("apn")}
            <input
              value={apn}
              maxLength={63}
              placeholder="CARRIER_APN"
              onChange={(e) => {
                setApn(e.target.value);
                setOperator("");
              }}
            />
          </label>
          <label>
            {t("apnUser")}
            <input
              value={username}
              maxLength={31}
              onChange={(e) => {
                setUsername(e.target.value);
                setOperator("");
              }}
            />
          </label>
          <label>
            {t("apnPassword")}
            <input
              value={password}
              maxLength={31}
              autoComplete="off"
              onChange={(e) => {
                setPassword(e.target.value);
                setOperator("");
              }}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={roaming}
              onChange={(e) => setRoaming(e.target.checked)}
            />
            {t("roaming")}
          </label>
          <p className="muted">{t("roamingDefault")}</p>
        </div>
        {networkCommands.length ? (
          <SmsCommands commands={[...networkCommands, "GET NETWORK", "GET CONFIG", "UPLOAD NOW"]} />
        ) : (
          <p role="status">{t("operatorRequired")}</p>
        )}
        <p>{t("smsNetworkReply")}</p>
      </details>
      <h3>{t("smsClaim")}</h3>
      <p>{t("smsClaimText")}</p>
      <SmsCommands commands={["GET CLOUD", "GET CLAIM"]} />
      <p>{t("smsClaimReply")}</p>
      <details>
        <summary>{t("smsNoCode")}</summary>
        <p>{t("smsNoCodeText")}</p>
      </details>
      <details>
        <summary>{t("smsTrouble")}</summary>
        <p>{t("smsTroubleText")}</p>
        <SmsCommands commands={["STATUS", "LOC"]} />
      </details>
    </section>
  );
}

export function DeviceAction({
  kind,
  device,
  token,
  onClose,
  onDone,
}: {
  kind: "claim" | "rename" | "delete";
  device?: Device;
  token: string;
  onClose: () => void;
  onDone: (id?: string) => void;
}) {
  const t = useText(),
    [dirty, setDirty] = useState(false),
    client = useQueryClient();
  const action = useMutation({
    mutationFn: async (form: FormData) => {
      if (kind === "delete")
        return request<void>(
          devicePath(device!.id),
          token,
          undefined,
          undefined,
          "DELETE",
        );
      const name = String(form.get("name")).trim();
      const bytes = new TextEncoder().encode(name).length;
      if (!bytes || bytes > 100) throw new Error("invalid_device_name");
      return request<Device>(
        kind === "claim" ? "/devices/claim" : devicePath(device!.id, "/name"),
        token,
        kind === "claim"
          ? {
              device_id: String(form.get("device_id")).trim(),
              claim_code: String(form.get("claim_code")).trim(),
              name,
            }
          : { name },
      );
    },
    onSuccess: async (result) => {
      await client.invalidateQueries({ queryKey: ["devices"] });
      if (kind === "delete")
        client.removeQueries({
          predicate: (q) => q.queryKey.includes(device!.id),
        });
      onDone(result?.id);
      onClose();
    },
  });
  return (
    <Modal
      title={t(
        kind === "claim" ? "add" : kind === "rename" ? "rename" : "delete",
      )}
      description={
        kind === "delete"
          ? `${device?.name}: ${t("deleteHint")}`
          : kind === "claim"
            ? t("addHint")
            : device!.name
      }
      onClose={onClose}
      dirty={dirty}
      busy={action.isPending}
    >
      {kind === "claim" && <SmsSetupGuide />}
      <form
        onChange={() => setDirty(true)}
        onSubmit={(e) => {
          e.preventDefault();
          action.mutate(new FormData(e.currentTarget));
        }}
      >
        <fieldset disabled={action.isPending}>
          {kind === "claim" && (
            <>
              <label>
                {t("id")}
                <input
                  name="device_id"
                  required
                  pattern="[0-9a-f]{12}"
                  maxLength={12}
                  autoComplete="off"
                />
              </label>
              <label>
                {t("claimCode")}
                <input
                  name="claim_code"
                  required
                  maxLength={128}
                  autoComplete="off"
                />
              </label>
            </>
          )}
          {kind !== "delete" && (
            <label>
              {t("name")}
              <input
                name="name"
                defaultValue={kind === "rename" ? device?.name || "" : ""}
                required
                maxLength={100}
                autoFocus={kind !== "claim"}
              />
            </label>
          )}
          {kind === "claim" && <p className="muted">{t("smsAfterClaim")}</p>}
          {action.error && <Problem error={action.error} />}
          <footer className="actions">
            <DialogClose asChild>
              <Button>{t("cancel")}</Button>
            </DialogClose>
            <Button
              type="submit"
              className={kind === "delete" ? "danger" : "primary"}
            >
              {action.isPending
                ? t("loading")
                : t(
                    kind === "claim"
                      ? "claim"
                      : kind === "rename"
                        ? "save"
                        : "delete",
                  )}
            </Button>
          </footer>
        </fieldset>
      </form>
    </Modal>
  );
}
function SettingsForm({
  snapshot,
  onSave,
  busy,
  onDirty,
}: {
  snapshot: string;
  onSave: (text: string) => void;
  busy: boolean;
  onDirty: () => void;
}) {
  const t = useText();
  const values = Object.fromEntries(
    [...snapshot.matchAll(/([a-z0-9_]+)=([^\s]+)/g)].map((m) => [m[1], m[2]]),
  );
  const [apn, setApn] = useState(values.apn === "-" ? "" : values.apn || ""),
    [bt, setBt] = useState(values.bt === "1"),
    [roaming, setRoaming] = useState(values.roaming === "1");
  const [dirty, setDirty] = useState(false);
  return (
    <form
      onChange={() => {
        setDirty(true);
        onDirty();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        onSave(
          `SET APN ${apn.trim() || "-"} BT ${bt ? "ON" : "OFF"} ROAMING ${roaming ? "ON" : "OFF"}`,
        );
      }}
    >
      <fieldset disabled={busy}>
        <label>
          {t("apn")}
          <input
            value={apn}
            onChange={(e) => setApn(e.target.value)}
            maxLength={63}
            pattern="[^\s]+"
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={bt}
            onChange={(e) => setBt(e.target.checked)}
          />
          {t("bluetooth")}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={roaming}
            onChange={(e) => setRoaming(e.target.checked)}
          />
          {t("roaming")}
        </label>
        <p className="muted">{t("pending")}</p>
        <Button
          type="submit"
          className="primary"
          disabled={
            !dirty || !("bt" in values) || !("roaming" in values) || busy
          }
        >
          {busy ? t("loading") : t("apply")}
        </Button>
      </fieldset>
    </form>
  );
}
export function DevicePanel({
  device,
  commands,
  token,
  demo,
  onAction,
  onShare,
  notify,
}: {
  device: Device;
  commands?: Commands;
  token: string;
  demo: boolean;
  onShare: () => void;
  onAction: (kind: "rename" | "delete") => void;
  notify: (text: string) => void;
}) {
  const t = useText(),
    client = useQueryClient();
  const command = useMutation({
    mutationFn: (text: string) =>
      request<{ id: string }>(devicePath(device.id, "/commands"), token, { text }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["commands", device.id] });
      notify(t("commandQueued"));
    },
  });
  const response = command.data && commands?.commands.find((item) => item.id === command.data.id);
  const [editing, setEditing] = useState(false),
    [pendingText, setPendingText] = useState(""),
    [settingsDirty, setSettingsDirty] = useState(false);
  return (
    <>
      <div className="device-toolbar">
        <div role="group" aria-label={t("device")}>
          <IconButton icon="share" label={t("shareTracker")} title={t("shareTracker")} disabled={demo} onClick={onShare} />
          <IconButton icon="edit" label={t("rename")} title={t("rename")} disabled={demo} onClick={() => onAction("rename")} />
          <IconButton icon="delete" label={t("delete")} title={t("delete")} disabled={demo} onClick={() => onAction("delete")} />
        </div>
        <div role="group" aria-label={t("commands")}>
          {([
            ["STATUS", "status", "requestStatus"],
            ["LOC", "center", "requestLocation"],
            ["GET SETTINGS", "refresh", "readSettings"],
          ] as const).map(([text, icon, key]) => (
            <IconButton
              key={text}
              icon={icon}
              label={t(key)}
              title={t(key)}
              disabled={demo || command.isPending}
              onClick={() => command.mutate(text)}
            />
          ))}
        </div>
      </div>
      {command.error && <Problem error={command.error} />}
      {response && (
        <div className="command-feedback" aria-live="polite">
          <span className={response.state === "failed" ? "badge bad" : "badge"}>
            {t(response.state === "queued" ? "queued" : response.state === "completed" ? "done" : "failed")}
          </span>
          {response.result && !response.result.startsWith("OK settings=1 ") && (
            <pre className="data-text">{response.result}</pre>
          )}
        </div>
      )}
      <ProfilesSection
        deviceId={device.id}
        snapshot={commands?.settings?.result ?? null}
        token={token}
        demo={demo}
        notify={notify}
      />
      <section className="flat-section">
        <h3>{t("confirmed")}</h3>
        {commands?.settings ? (
          <>
            <small>
              {new Date(commands.settings.received_at).toLocaleString()}
            </small>
            <pre className="data-text">{commands.settings.result}</pre>
            <Button
              disabled={demo}
              icon="device"
              onClick={() => {
                setSettingsDirty(false);
                setPendingText("");
                setEditing(true);
              }}
            >
              {t("settings")}
            </Button>
          </>
        ) : (
          <p className="muted">{t("noSettings")}</p>
        )}
      </section>
      {editing && commands?.settings && (
        <Modal
          title={t("settings")}
          description={`${device.name}. ${t("waiting")}`}
          onClose={() => setEditing(false)}
          dirty={settingsDirty}
          busy={command.isPending}
        >
          <SettingsForm
            onDirty={() => setSettingsDirty(true)}
            snapshot={commands.settings.result}
            busy={command.isPending}
            onSave={setPendingText}
          />
          {pendingText && (
            <div className="problem">
              <p>
                {device.name}: {pendingText}
              </p>
              <p>{t("pending")}</p>
              <div className="actions">
                <Button onClick={() => setPendingText("")}>
                  {t("cancel")}
                </Button>
                <Button
                  className="primary"
                  disabled={command.isPending}
                  onClick={() =>
                    command.mutate(pendingText, {
                      onSuccess: () => {
                        setPendingText("");
                        setEditing(false);
                      },
                    })
                  }
                >
                  {t("apply")}
                </Button>
              </div>
            </div>
          )}
          {command.error && <Problem error={command.error} />}
        </Modal>
      )}
    </>
  );
}
export function Profile({
  googleMap,
  googleAvailable,
  chooseGoogle,
  language,
  setLanguage,
  theme,
  setTheme,
  glass,
  setGlass,
  session,
  demo,
  onSession,
  onLogout,
}: {
  language: Language;
  setLanguage: (l: Language) => void;
  googleMap: boolean;
  googleAvailable: boolean;
  chooseGoogle: (enabled: boolean) => void;
  theme: string;
  setTheme: (s: string) => void;
  glass: boolean;
  setGlass: (v: boolean) => void;
  session: Session | null;
  demo: boolean;
  onSession: (s: Session) => void;
  onLogout: () => void;
}) {
  const t = useText();
  const change = useMutation({
    mutationFn: (body: unknown) =>
      request<Session>("/auth/password", session!.access_token, body),
    onSuccess: onSession,
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    change.mutate({
      current_password: String(data.get("current_password")),
      new_password: String(data.get("new_password")),
    });
  }
  return (
    <>
      <section className="flat-section">
        <h3>{t("preferences")}</h3>
        <label>
          {t("language")}
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as Language)}
          >
            <option value="en">English</option>
            <option value="ru">Русский</option>
            <option value="uk">Українська</option>
          </select>
        </label>
        <label>
          {t("appearance")}
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="dark">{t("dark")}</option>
            <option value="light">{t("light")}</option>
          </select>
        </label>
        <label>
          {t("map")}
          <select value={googleMap ? "google" : "osm"} onChange={(e) => chooseGoogle(e.target.value === "google")}>
            <option value="osm">OpenStreetMap</option>
            <option value="google" disabled={!googleAvailable}>Google Maps</option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={glass}
            onChange={(e) => setGlass(e.target.checked)}
          />
          {t("glass")}
        </label>
      </section>
      {!demo && (
        <section className="flat-section">
          <h3>{t("security")}</h3>
          <form onSubmit={submit}>
            <fieldset disabled={change.isPending}>
              <label>
                {t("currentPassword")}
                <input
                  name="current_password"
                  type="password"
                  autoComplete="current-password"
                />
              </label>
              <label>
                {t("newPassword")}
                <input
                  name="new_password"
                  type="password"
                  required
                  minLength={12}
                  maxLength={72}
                  autoComplete="new-password"
                />
                <small>{t("passwordHint")}</small>
              </label>
              {change.error && <Problem error={change.error} />}
              <Button type="submit" className="primary">
                {change.isPending ? t("loading") : t("changePassword")}
              </Button>
            </fieldset>
          </form>
        </section>
      )}
      <Button icon="logout" onClick={onLogout}>
        {t(demo ? "exitDemo" : "logout")}
      </Button>
    </>
  );
}
