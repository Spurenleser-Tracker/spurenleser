import { checkReply, externalSteps, readImei, type Target, type ClaimFields } from "./smsSetup";
import { Close as DialogClose } from "@radix-ui/react-dialog";
import { useContext, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request, devicePath, optionalEvent } from "./api";
import { Button, Modal, Problem, IconButton } from "./ui";
import { ProfilesSection } from "./Profiles";
import { demoOnly } from "./demo";
import { languageNames, LocaleContext, useText, type TextKey, type Language } from "./i18n";
import { historyRange, recentRange, localDateTime, smsSettingsCommands } from "./types";
import type { Commands, Device, Session, OperatorCatalog, ExternalModel, SmsStep } from "./types";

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

function SmsCommand({ command }: { command: string }) {
  const t = useText();
  const [status, setStatus] = useState<"copied" | "copySmsFailed">();
  return <div className="sms-command">
    <pre>{command}</pre>
    <Button className="secondary" onClick={async () => {
      try {
        await navigator.clipboard.writeText(command);
        setStatus("copied");
      } catch { setStatus("copySmsFailed"); }
    }}>{t("copySms")}</Button>
    <span role="status">{status && t(status)}</span>
  </div>;
}

function SmsSequence({ steps, target, back, done }: {
  steps: SmsStep[]; target: Target; back?: () => void; done: (claim?: ClaimFields) => void;
}) {
  const t = useText();
  const [index, setIndex] = useState(0);
  const [reply, setReply] = useState("");
  const [error, setError] = useState<TextKey>();
  const step = steps[index];
  const hints = { READ: "readServer", OWNER: "smsOwnerReply", APN: "apnSmsHint",
    SERVER: "writeServer", VERIFY: "verifyServer", CLOUD: "smsClaimText", CLAIM: "smsClaimText",
    UPLOAD: "smsAfterClaim" } as const;
  function move(to: number) {
    setReply("");
    setError(undefined);
    setIndex(to);
  }
  return <form className="sms-sequence" onSubmit={(event) => {
    event.preventDefault();
    const result = checkReply(step,reply,target);
    if (typeof result === "object") done(result);
    else if (result !== "ok") setError(result);
    else if (index + 1 === steps.length) done();
    else move(index + 1);
  }}>
    <div className="sms-progress" aria-live="polite">
      <strong>SMS {index + 1} / {steps.length}</strong>
      <progress value={index + 1} max={steps.length} />
    </div>
    <p>{t("sendManual")}</p>
    <SmsCommand key={index} command={step.command} />
    {step.kind !== "UPLOAD" && <p className="muted">{t(step.kind === "VERIFY" && !target.port
      ? "verifyNetwork" : hints[step.kind])}</p>}
    <label>{t("replyLabel")}
      <textarea key={index} required rows={3} value={reply} autoComplete="off" spellCheck={false}
        maxLength={4096} onChange={(e) => { setReply(e.target.value); setError(undefined); }} />
    </label>
    {error && <p role="alert">{t(error)}</p>}
    <footer className="actions">
      {back && <Button onClick={() => index ? move(index - 1) : back()}>{t("back")}</Button>}
      <Button type="submit" className="primary" disabled={!reply.trim()}>{t("nextSms")}</Button>
    </footer>
  </form>;
}

function CheckGps({ device, token }: { device: Device; token: string }) {
  const language = useContext(LocaleContext);
  const t = useText();
  const fix = useQuery({
    queryKey: ["setup-fix", device.id],
    queryFn: ({signal}) => optionalEvent(devicePath(device.id, "/position"), token, signal),
    enabled: false,
    retry: false,
  });
  return <>
    <p>{t("tcpWaiting")}</p>
    <Button disabled={fix.isFetching} onClick={() => void fix.refetch()}>{t("checkGps")}</Button>
    {fix.error ? <Problem error={fix.error} /> : fix.isSuccess && <p role="status">{fix.data
      ? t("gpsReceived") + " " + new Date(fix.data.received_at).toLocaleString(language) : t("gpsWaiting")}</p>}
  </>;
}

function ExternalSetup({ device, token }: { device: Device; token: string }) {
  const t = useText();
  const [apn, setApn] = useState("");
  const [phase,setPhase] = useState<"prepare" | "sms" | "done">("prepare");
  const steps = externalSteps(device);
  if (!device.tcp_host || !device.tcp_port) return <p>{t("modelUnavailable")}</p>;
  return <section className="external-setup sms-guide">
    <h3>{device.model} · {t("tcpSetup")}</h3>
    <pre>{device.tcp_host}:{device.tcp_port}</pre>
    {device.protocol === "teltonika" && <p>{t("smsPrefixGuide")}</p>}
    {device.protocol === "ruptela" && <p>{t("ecoSetup")}</p>}
    {!steps.length ? <><p>{t("configuratorGuide")}</p><p>{t("tcpInstructions")}</p></>
      : phase === "prepare" ? <>
        <ModelTips hint={device.setup_hint} />
        <p>{t("tcpSmsHint")}</p>
        {steps.some(s => s.kind === "APN") && <>
          <label>{t("optionalApn")}<input value={apn} onChange={e => setApn(e.target.value)}
            maxLength={63} autoComplete="off" /></label>
          <p className="muted">{t("apnSmsHint")}</p>
        </>}
        <Button className="primary" disabled={!/^[A-Za-z0-9._-]{0,63}$/.test(apn)}
          onClick={() => setPhase("sms")}>{t("startSetup")}</Button>
      </> : phase === "sms" ? <SmsSequence
        target={{host:device.tcp_host,port:device.tcp_port}}
        steps={steps.filter(s => s.kind !== "APN" || apn).map(s => ({...s,command:s.command.replace("{apn}",apn)}))}
        back={() => setPhase("prepare")} done={() => setPhase("done")} />
      : <p role="status">{t("setupVerified")}</p>}
    {phase !== "sms" && <CheckGps device={device} token={token} />}
    <ManualLink url={device.manual_url} />
  </section>;
}

function ModelTips({ hint }: { hint?: string }) {
  const t = useText();
  return <>
    {hint === "wake_window" && <p>{t("tat240Tip")}</p>}
    {hint === "2g" && <p>{t("fmbTip")}</p>}
    {hint === "authorized_utc" && <p>{t("gtPhoneTip")}</p>}
  </>;
}

function ManualLink({ url }: { url?: string }) {
  const t = useText();
  return url && /^https:\/\//i.test(url)
    ? <a href={url} target="_blank" rel="noreferrer">{t("manual")}</a> : null;
}

function ExternalIdentity({ model }: { model: ExternalModel }) {
  const [input, setInput] = useState("");
  const imei = readImei(input);
  const t = useText();
  return <section className="sms-guide">
    {model.available && model.query_sms ? <>
      <p>{t("queryGuide")}</p>
      {model.protocol === "teltonika" && <p>{t("smsPrefixGuide")}</p>}
      {model.protocol === "ruptela" && <p>{t("ecoSetup")}</p>}
      <SmsCommand command={model.query_sms} />
    </> : <p>{t("configuratorGuide")}</p>}
    <ModelTips hint={model.setup_hint} />
    {!model.available && <p role="status">{t("modelUnavailable")}</p>}
    <ManualLink url={model.manual_url} />
    {model.available && <>
      <label>{t("imei")}<textarea value={input} rows={2} maxLength={4096} autoComplete="off" required
        onChange={event => setInput(event.target.value)} /></label>
      <p className="muted">{t("imeiReply")}</p>
      <input type="hidden" name="imei" value={imei} />
      {input && (imei ? <output>IMEI · {imei}</output> : <p role="alert">{t("invalid_external_device")}</p>)}
    </>}
  </section>;
}

function NativeSetup({ link }: { link: (fields: ClaimFields) => void }) {
  const [first, setFirst] = useState(false);
  const [owner, setOwner] = useState("");
  const [pin, setPin] = useState("");
  const [steps,setSteps] = useState<SmsStep[]>([]);
  const language = useContext(LocaleContext);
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
  const installer = import.meta.env.VITE_USB_INSTALLER_URL || "https://spurenleser-tracker.github.io/spurenleser/install/";
  const installerUrl = language === "en" ? installer : installer.replace(/\/install\/$/, `/${language}/install/`);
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
  if (!apn && !username && !password) networkCommands = ["SET SERVER " + server];
  else if (valid) {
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
        <p><a href={installerUrl} target="_blank" rel="noreferrer">{t("usbInstaller")}</a></p>
      </details>
      {steps.length ? <SmsSequence steps={steps} target={{host:server,apn}}
        back={() => setSteps([])} done={fields => { if (fields) link(fields); }} />
      : <form onSubmit={event => {
        event.preventDefault();
        const plan: SmsStep[] = [];
        if (first) plan.push({kind:"OWNER",command:`SET OWNER ${owner} PIN ${pin}`});
        plan.push({kind:"READ",command:"GET NETWORK"});
        networkCommands.forEach(command => plan.push({kind:"SERVER",command}));
        plan.push({kind:"VERIFY",command:"GET NETWORK"}, {kind:"UPLOAD",command:"UPLOAD NOW"},
          {kind:"CLOUD",command:"GET CLOUD"}, {kind:"CLAIM",command:"GET CLAIM"});
        setSteps(plan);
      }}>
        <label className="check"><input type="checkbox" checked={first}
          onChange={e => setFirst(e.target.checked)} />{t("firstOwner")}</label>
        {first && <>
          <p className="muted">{t("secretNote")}</p>
          <label>{t("ownerNumber")}<input type="tel" required pattern="[+][1-9][0-9]{6,14}" placeholder="+48123456789"
            value={owner} onChange={e => setOwner(e.target.value)} /></label>
          <label>{t("newPin")}<input type="password" autoComplete="new-password" required pattern="[0-9]{6,8}"
            inputMode="numeric" maxLength={8} value={pin} onChange={e => setPin(e.target.value)} /></label>
        </>}
        <p>{t("networkOptional")}</p>
        <details>
          <summary>{t("smsNetwork")}</summary>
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
              {profile.notes?.[language] || profile.notes?.en || profile.note} {catalog.data?.verified_at}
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
            <input type="password"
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
              type="checkbox" disabled={!apn}
              checked={roaming}
              onChange={(e) => setRoaming(e.target.checked)}
            />
            {t("roaming")}
          </label>
          <p className="muted">{t("roamingDefault")}</p>
        </div>
        </details>
        {!networkCommands.length && <p role="status">{t("operatorRequired")}</p>}
        <Button type="submit" className="primary" disabled={!networkCommands.length}>{t("startSetup")}</Button>
        <Button onClick={() => link({device_id:"", claim_code:""})}>{t("manualClaim")}</Button>
      </form>}
      <details>
        <summary>{t("smsNoCode")}</summary>
        <p>{t("smsNoCodeText")}</p>
      </details>
      <details>
        <summary>{t("smsTrouble")}</summary>
        <p>{t("smsTroubleText")}</p>
        <code>STATUS · LOC</code>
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
    [claim, setClaim] = useState<ClaimFields>(),
    [claimReply,setClaimReply] = useState(""),
    [uploaded,setUploaded] = useState(false),
    [external, setExternal] = useState(false),
    [modelId, setModelId] = useState(""),
    [created, setCreated] = useState<Device>(),
    client = useQueryClient();
  const catalog = useQuery({
    queryKey: ["external-models"],
    queryFn: ({ signal }) => request<{ models: ExternalModel[] }>("/devices/external/models", token, undefined, signal),
    enabled: kind === "claim" && external,
  });
  const models = catalog.data?.models || [];
  const model = models.find((item) => item.model === modelId) || models.find((item) => item.available);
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
      if (kind === "claim" && external) {
        const imei = String(form.get("imei")).trim();
        if (!model?.available || !/^\d{15}$/.test(imei)) throw new Error("invalid_external_device");
        return request<Device>("/devices/external", token, { model: model.model, imei, name });
      }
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
      if (kind === "claim" && result) {
        setCreated(result);
        setDirty(false);
        return;
      }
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
        created ? created.name : kind === "delete"
          ? `${device?.name}: ${t("deleteHint")}`
          : kind === "claim"
            ? external ? t("thirdPartyTracker") : t("addHint")
            : device!.name
      }
      onClose={() => {
        if (created) onDone(created.id);
        onClose();
      }}
      dirty={dirty}
      busy={action.isPending}
    >
      {created ? <>
        <h3>{t("linkedSms")}</h3>
        {external ? <ExternalSetup device={created} token={token} /> : <section className="sms-guide">
          <p>{t("smsAfterClaim")}</p>
          {!uploaded && <SmsSequence steps={[{kind:"UPLOAD",command:"UPLOAD NOW"}]}
            target={{host:""}} done={() => setUploaded(true)} />}
          <CheckGps device={created} token={token} />
        </section>}
        <footer className="actions"><Button className="primary" onClick={() => {
          onDone(created.id);
          onClose();
        }}>{t("close")}</Button></footer>
      </> : <>
      {kind === "claim" && (
              <label>
                {t("trackerType")}
                <select disabled={action.isPending} value={external ? "external" : "native"} onChange={(e) => {
                  setExternal(e.target.value === "external");
                  setClaim(undefined);
                  action.reset();
                }}>
                  <option value="native">{t("nativeTracker")}</option>
                  <option value="external">{t("thirdPartyTracker")}</option>
                </select>
              </label>
      )}
      {kind === "claim" && external && catalog.error && <Problem error={catalog.error} />}
      {kind === "claim" && !external && !claim ?
        <div onChange={() => setDirty(true)}><NativeSetup link={fields => {
          setClaimReply("");
          setClaim(fields);
          setDirty(true);
        }} /></div> : <form
        onChange={() => setDirty(true)}
        onSubmit={(e) => {
          e.preventDefault();
          action.mutate(new FormData(e.currentTarget));
        }}
      >
        <fieldset className={kind === "claim" ? "sms-guide" : undefined} disabled={action.isPending}>
          {kind === "claim" && (
            <>
              {external ? <>
                <label>{t("trackerModel")}
                  <select name="model" value={model?.model || ""} onChange={(e) => {
                    setModelId(e.target.value);
                    action.reset();
                  }} disabled={!models.length}>
                    {!model && <option value="">—</option>}
                    {models.map((item) => <option key={item.model} value={item.model}>{item.brand} {item.model}</option>)}
                  </select>
                </label>
                {model && <ExternalIdentity key={model.model} model={model} />}
              </> : <>
              <label>{t("pasteClaim")}
                <textarea autoComplete="off" rows={2} maxLength={1024} value={claimReply}
                  onChange={event => {
                    const value = event.target.value;
                    setClaimReply(value);
                    const parsed = checkReply({kind:"CLAIM",command:"GET CLAIM"},value,{host:""});
                    setClaim(typeof parsed === "object" ? parsed : {device_id:"",claim_code:""});
                    action.reset();
                  }} />
              </label>
              {claimReply && !claim?.device_id && <p role="alert">{t("wrongReply")}</p>}
              <p>{t("checkClaim")}</p>
              <Button disabled={action.isPending} onClick={() => { setClaim(undefined); action.reset(); }}>{t("back")}</Button>
              <label>
                {t("id")}
                <input
                  name="device_id" value={claim?.device_id || ""}
                  onChange={e => { setClaimReply(""); setClaim({...claim!,device_id:e.target.value}); }}
                  required
                  pattern="[0-9a-f]{12}"
                  maxLength={12}
                  autoComplete="off"
                />
              </label>
              <label>
                {t("claimCode")}
                <input
                  name="claim_code" value={claim?.claim_code || ""}
                  onChange={e => { setClaimReply(""); setClaim({...claim!,claim_code:e.target.value}); }}
                  required
                  maxLength={128}
                  autoComplete="off"
                />
              </label>
              </>}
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
          {action.error && <Problem error={action.error} />}
          <footer className="actions">
            <DialogClose asChild>
              <Button>{t("cancel")}</Button>
            </DialogClose>
            <Button
              type="submit"
              className={kind === "delete" ? "danger" : "primary"}
              disabled={kind === "claim" && external && !model?.available}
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
      </form>}
      </>}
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
  const language = useContext(LocaleContext);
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
  const actions = (
    <div role="group" aria-label={t("device")}>
      <IconButton icon="share" label={t("shareTracker")} title={t("shareTracker")} disabled={demo} onClick={onShare} />
      <IconButton icon="edit" label={t("rename")} title={t("rename")} disabled={demo} onClick={() => onAction("rename")} />
      <IconButton icon="delete" label={t("delete")} title={t("delete")} disabled={demo} onClick={() => onAction("delete")} />
    </div>
  );
  if (device.protocol) {
    return <>
      <div className="device-toolbar">{actions}<code>{device.protocol.toUpperCase()}</code></div>
      <ExternalSetup key={device.id} device={device} token={token} />
    </>;
  }
  return (
    <>
      <div className="device-toolbar">
        {actions}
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
              {new Date(commands.settings.received_at).toLocaleString(language)}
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
            {Object.entries(languageNames).map(([code, name]) =>
              <option key={code} value={code} lang={code}>{name}</option>
            )}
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
