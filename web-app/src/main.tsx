import { AcceptInvitation } from "./Sharing";
import { Component, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Auth } from "./Auth";
import { Dashboard } from "./App";
import { readSession, request, ApiError } from "./api";
import { LocaleContext, dictionaries, languageNames, type Language } from "./i18n";
import type { Session } from "./types";
import { demoOnly } from "./demo";
import "./styles.css";
const client = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) =>
        !(
          error instanceof ApiError && [401, 403, 404].includes(error.status)
        ) && count < 1,
      staleTime: 15000,
      refetchOnWindowFocus: true,
    },
    mutations: { retry: false },
  },
});
function saved(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
function readInvitation() {
  const match = /^#invite=(invite_[a-zA-Z0-9_-]{43})$/.exec(window.location.hash);
  if (!match || demoOnly) return "";
  history.replaceState(null, "", window.location.pathname + window.location.search);
  return match[1];
}
function Root() {
  const [invite, setInvite] = useState(readInvitation);
  useEffect(() => {
    function receive() {
      const value = readInvitation();
      if (value) setInvite(value);
    }
    window.addEventListener("hashchange", receive);
    return () => window.removeEventListener("hashchange", receive);
  }, []);
  const [session, setSession] = useState(readSession),
    [demo, setDemo] = useState(demoOnly),
    [expired, setExpired] = useState(false);
  const [language, setLanguage] = useState<Language>(() => {
    const value =
      new URLSearchParams(window.location.search).get("lang") ||
      saved("tracker-language", "en");
    return Object.hasOwn(dictionaries, value) ? (value as Language) : "en";
  });
  const [theme, setTheme] = useState(() =>
      saved("tracker-theme", "dark") === "light" ? "light" : "dark",
    ),
    [glass, setGlass] = useState(
      () => saved("tracker-glass", "false") === "true",
    );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.surface = glass ? "glass" : "solid";
    document.documentElement.lang = language;
    try {
      localStorage.setItem("tracker-theme", theme);
      localStorage.setItem("tracker-glass", String(glass));
      localStorage.setItem("tracker-language", language);
    } catch {}
  }, [theme, glass, language]);
  function saveSession(value: Session) {
    client.clear();
    setSession(value);
    sessionStorage.setItem("spurenleser-session", JSON.stringify(value));
    setExpired(false);
    setDemo(false);
  }
  function forget() {
    client.clear();
    sessionStorage.removeItem("spurenleser-session");
    setSession(null);
    setDemo(false);
    window.google?.accounts?.id?.disableAutoSelect();
  }
  useEffect(() => {
    const expire = () => {
      forget();
      setExpired(true);
    };
    window.addEventListener("session-expired", expire);
    const delay = session
      ? Math.max(0, Date.parse(session.expires_at) - Date.now())
      : 0;
    const timer = session
      ? setTimeout(expire, Math.min(delay, 2147483647))
      : undefined;
    return () => {
      window.removeEventListener("session-expired", expire);
      clearTimeout(timer);
    };
  }, [session]);
  const [logoutError, setLogoutError] = useState(false);
  async function logout() {
    if (demoOnly) {
      window.location.href = "../";
      return;
    }
    if (demo) {
      forget();
      return;
    }
    try {
      await request("/auth/logout", session!.access_token, {});
      forget();
    } catch {
      setLogoutError(true);
    }
  }
  return (
    <LocaleContext.Provider value={language}>
      <QueryClientProvider client={client}>
        {session || demo ? (
          <Dashboard
            key={session?.access_token || "demo"}
            {...{
              session,
              demo,
              theme,
              setTheme,
              glass,
              setGlass,
              setLanguage,
            }}
            onSession={saveSession}
            onLogout={() => void logout()}
          />
        ) : (
          <>
            <div className="auth-preferences">
              <select
                aria-label={dictionaries[language].language}
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
              >
                {Object.entries(languageNames).map(([code, name]) =>
                  <option key={code} value={code} lang={code}>{name}</option>
                )}
              </select>
              <button
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                {dictionaries[language][theme === "dark" ? "light" : "dark"]}
              </button>
            </div>
            <Auth
              invited={!!invite}
              onSession={saveSession}
              onDemo={() => {
                client.clear();
                setDemo(true);
              }}
              expired={expired}
            />
          </>
        )}
        {invite && session && !demo && (
          <AcceptInvitation token={session.access_token} invite={invite} close={() => setInvite("")} />
        )}
        {logoutError && (
          <div className="logout-error" role="alert">
            <p>{dictionaries[language].network_error}</p>
            <button
              onClick={() => {
                setLogoutError(false);
                void logout();
              }}
            >
              {dictionaries[language].retry}
            </button>
            <button onClick={() => setLogoutError(false)}>
              {dictionaries[language].close}
            </button>
          </div>
        )}
      </QueryClientProvider>
    </LocaleContext.Provider>
  );
}
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    const lang = document.documentElement.lang;
    const labels = dictionaries[Object.hasOwn(dictionaries, lang) ? lang as Language : "en"];
    return this.state.failed ? (
      <main className="fatal">
        <h1>Spurenleser</h1>
        <p>{labels.displayError}</p>
        <button onClick={() => window.location.reload()}>{labels.reloadApp}</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <Root />
  </Boundary>,
);
