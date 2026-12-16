import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { request } from "./api";
import { LocaleContext, useText } from "./i18n";
import { loadGoogle } from "./google";
import { Button, Icon, Problem } from "./ui";
import type { Session } from "./types";
export function Auth({
  onSession,
  onDemo,
  expired,
  invited,
}: {
  onSession: (session: Session) => void;
  onDemo: () => void;
  expired: boolean;
  invited: boolean;
}) {
  const t = useText(),
    language = useContext(LocaleContext);
  const [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null),
    [googleError, setGoogleError] = useState<unknown>(null),
    [attempt, setAttempt] = useState(0),
    [googleReady, setGoogleReady] = useState(false);
  const googleHost = useRef<HTMLDivElement>(null),
    onSessionRef = useRef(onSession);
  onSessionRef.current = onSession;
  useEffect(() => {
    let alive = true,
      used = false;
    const controller = new AbortController();
    let renew: ReturnType<typeof setTimeout>;
    setGoogleReady(false);
    setGoogleError(null);
    Promise.all([
      request<{ nonce: string; client_id: string; expires_at: string }>(
        "/auth/google/challenge",
        "",
        {},
        controller.signal,
      ),
      loadGoogle(),
    ])
      .then(([challenge, google]) => {
        if (!alive || !googleHost.current) return;
        renew = setTimeout(
          () => {
            if (alive) setAttempt((n) => n + 1);
          },
          Math.min(
            2147483647,
            Math.max(
              1000,
              Date.parse(challenge.expires_at) - Date.now() - 10000,
            ),
          ),
        );
        google.initialize({
          client_id: challenge.client_id,
          nonce: challenge.nonce,
          auto_select: false,
          ux_mode: "popup",
          callback: async ({ credential }) => {
            if (!alive || used) return;
            if (Date.now() >= Date.parse(challenge.expires_at)) {
              setGoogleError(new Error("googleExpired"));
              setAttempt((n) => n + 1);
              return;
            }
            used = true;
            setBusy(true);
            setError(null);
            try {
              const session = await request<Session>(
                "/auth/google",
                "",
                { id_token: credential, nonce: challenge.nonce },
                controller.signal,
              );
              if (alive) onSessionRef.current(session);
            } catch (e) {
              if (alive) {
                setError(e);
                setAttempt((n) => n + 1);
              }
            } finally {
              if (alive) setBusy(false);
            }
          },
        });
        googleHost.current.replaceChildren();
        google.renderButton(googleHost.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "continue_with",
          width: Math.min(320, googleHost.current.clientWidth),
          locale: language,
        });
        setGoogleReady(true);
      })
      .catch(() => {
        if (alive) setGoogleError(new Error("googleUnavailable"));
      });
    return () => {
      alive = false;
      controller.abort();
      clearTimeout(renew);
      window.google?.accounts?.id?.cancel();
    };
  }, [attempt, language]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = {
      email: String(data.get("email")),
      password: String(data.get("password")),
    };
    setBusy(true);
    setError(null);
    try {
      if (register) {
        const size = new TextEncoder().encode(body.password).length;
        if (size < 12 || size > 72) throw new Error("invalid_password_format");
        await request("/auth/register", "", body);
      }
      onSession(await request<Session>("/auth/login", "", body));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <section className="auth-story">
        <span className="brand">
          <Icon name="navigation" /> Spurenleser
        </span>
        <h1>{t("welcome")}</h1>
        <p>{t("welcomeHint")}</p>
        <div className="story-route" aria-hidden="true">
          <span />
          <i />
          <span />
          <i />
          <span />
        </div>
        <Button icon="map" onClick={onDemo}>
          {t("demo")}
        </Button>
      </section>
      <section className="auth-form panel">
        <h2>{t(register ? "register" : "login")}</h2>
        {invited && <p role="status">{t("inviteLogin")}</p>}
        {expired && <p role="status">{t("expired")}</p>}
        <div
          className={busy ? "google-host busy" : "google-host"}
          ref={googleHost}
          aria-label={t("google")}
        />
        {!googleReady && !googleError && (
          <p className="muted">{t("googleLoading")}</p>
        )}
        {!!googleError && (
          <Problem error={googleError} retry={() => setAttempt((n) => n + 1)} />
        )}
        <div className="divider-label">{t("or")}</div>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <label>
              {t("email")}
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </label>
            <label>
              {t("password")}
              <input
                name="password"
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                required
                maxLength={72}
              />
              {register && <small>{t("passwordHint")}</small>}
            </label>
            {!!error && <Problem error={error} />}
            <Button type="submit" className="primary wide">
              {busy ? t("loading") : t(register ? "register" : "login")}
            </Button>
          </fieldset>
        </form>
        <Button
          className="text-button wide"
          onClick={() => {
            setRegister(!register);
            setError(null);
          }}
          disabled={busy}
        >
          {t(register ? "login" : "register")}
        </Button>
      </section>
    </div>
  );
}
