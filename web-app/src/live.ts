export function connectLive(token: string, changed: () => void, state: (ready: boolean) => void) {
  let stopped = false;
  let socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout>;
  let watchdog: ReturnType<typeof setTimeout>;
  let delay = 1000;
  const connect = () => {
    if (stopped) return;
    socket = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/v1/live`);
    const current = socket;
    const watch = (timeout: number) => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => current.close(), timeout);
    };
    watch(10000);
    current.onopen = () => current.send(JSON.stringify({ type: "authenticate", token }));
    current.onmessage = ({ data }) => {
      let message: { type?: string };
      try { message = JSON.parse(data); } catch { current.close(); return; }
      watch(45000);
      if (message.type === "ready") {
        delay = 1000;
        state(true);
        changed();
      } else if (message.type === "changed") changed();
    };
    current.onclose = ({ code }) => {
      clearTimeout(watchdog);
      state(false);
      if (stopped) return;
      if (code === 4401) {
        window.dispatchEvent(new CustomEvent("session-expired"));
        return;
      }
      retry = setTimeout(connect, delay + Math.random() * 500);
      delay = Math.min(delay * 2, 30000);
    };
  };
  connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(watchdog);
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = null;
      socket.close();
    }
  };
}
