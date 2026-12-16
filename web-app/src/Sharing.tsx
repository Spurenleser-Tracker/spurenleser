import { useContext, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { devicePath, request } from "./api";
import { LocaleContext, useText } from "./i18n";
import { Button, Modal, Problem } from "./ui";

type Share = {
  id: string;
  email: string;
  status: "pending" | "active" | "expired";
  expires_at?: string;
};

export function ShareTracker({ device, token, close }: {
  device: { id: string; name: string };
  token: string;
  close: () => void;
}) {
  const t = useText();
  const language = useContext(LocaleContext);
  const path = devicePath(device.id, "/shares");
  const [email, setEmail] = useState("");
  const [copied, setCopied] = useState(false);
  const list = useQuery({
    queryKey: ["shares", device.id],
    queryFn: ({ signal }) => request<{ shares: Share[]; smtp: boolean }>(path, token, undefined, signal),
    staleTime: 0,
  });
  const invite = useMutation({
    mutationFn: (send: boolean) =>
      request<Share & { token?: string }>(path, token, { email: email.trim(), send, language }),
    onSuccess: () => {
      setEmail("");
      setCopied(false);
      void list.refetch();
    },
    gcTime: 0,
  });
  const revoke = useMutation({
    mutationFn: (id: string) => request(path + "/" + id, token, undefined, undefined, "DELETE"),
    onSettled: () => { void list.refetch(); },
    onSuccess: (_, id) => {
      if (invite.data?.id === id) invite.reset();
    },
  });
  const busy = invite.isPending || revoke.isPending;
  const link = invite.data?.token ? window.location.origin + "/#invite=" + invite.data.token : "";
  const result = list.data?.shares.find((s) => s.id === invite.data?.id && s.status === "pending");
  const error = invite.error || revoke.error || list.error;
  return (
    <Modal title={t("shareTracker")} description={device.name} onClose={close} busy={busy}>
      <p>{t("shareHint")}</p>
      <form className="share-form" onSubmit={(event) => {
        event.preventDefault();
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        invite.mutate(submitter?.getAttribute("value") === "send");
      }}>
        <label>{t("email")}
          <input required type="email" autoComplete="off" maxLength={254} value={email}
            onChange={(event) => setEmail(event.target.value)} />
        </label>
        <div className="actions">
          {list.data?.smtp && <Button type="submit" value="send" className="primary" disabled={busy}>{t("sendInvite")}</Button>}
          <Button type="submit" value="link" disabled={!list.data || busy}>{t("createLink")}</Button>
        </div>
      </form>
      {error && <Problem error={error} />}
      {result && (link ? (
        <div className="share-result">
          <label>{result.email}
            <input readOnly value={link} onFocus={(event) => event.target.select()} />
          </label>
          <div className="actions">
            <Button onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              } catch { window.prompt(t("copyLink"), link); }
            }}>{copied ? t("copied") : t("copyLink")}</Button>
            {typeof navigator.share === "function" && (
              <Button onClick={() => void navigator.share({ title: "Spurenleser", url: link }).catch(() => {})}>
                {t("shareTracker")}
              </Button>
            )}
            <a href={"mailto:" + encodeURIComponent(result.email) + "?subject=Spurenleser&body=" + encodeURIComponent(t("inviteLogin") + "\n" + link)}>{t("openMail")}</a>
          </div>
        </div>
      ) : <p role="status">{t("sentInvite")} {result.email}</p>)}
      {list.isPending && <p>{t("loading")}</p>}
      {list.data?.shares.map((s) => (
        <div className="share-row" key={s.id}>
          <div>
            <strong>{s.email}</strong>
            <div className="muted">{s.status === "active" ? t("viewer") : s.status === "expired" ?
              t("inviteExpired") : t("invitePending") + " " + new Date(s.expires_at!).toLocaleDateString(language)}</div>
          </div>
          <Button disabled={busy} className="danger-text" onClick={() => revoke.mutate(s.id)}>
            {s.status === "active" ? t("revokeShare") : t("cancelInvite")}
          </Button>
        </div>
      ))}
    </Modal>
  );
}

export function AcceptInvitation({ token, invite, close }: {
  token: string; invite: string; close: () => void;
}) {
  const t = useText();
  const client = useQueryClient();
  const accept = useMutation({
    mutationFn: () => request<{ device: string }>("/invitations/accept", token, { token: invite }),
    onSuccess: ({ device }) => {
      window.location.hash = new URLSearchParams({ panel: "map", device }).toString();
      void client.invalidateQueries({ queryKey: ["devices"] });
      close();
    },
  });
  return (
    <Modal title={t("invitation")} description={t("inviteLogin")} busy={accept.isPending} onClose={close}>
      {accept.error && <Problem error={accept.error} />}
      <footer>
        <Button onClick={close} disabled={accept.isPending}>{t("cancel")}</Button>
        <Button className="primary" disabled={accept.isPending} onClick={() => accept.mutate()}>{t("acceptInvite")}</Button>
      </footer>
    </Modal>
  );
}
