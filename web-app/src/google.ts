export interface GoogleIdentity {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (response: { credential: string }) => void;
    auto_select: boolean;
    ux_mode: "popup";
  }): void;
  renderButton(
    element: HTMLElement,
    options: {
      theme: string;
      size: string;
      shape: string;
      text: string;
      width: number;
      locale: string;
    },
  ): void;
  cancel(): void;
  disableAutoSelect(): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}
let loading: Promise<GoogleIdentity> | undefined;
export function loadGoogle(): Promise<GoogleIdentity> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    const timeout = setTimeout(() => {
      script.remove();
      loading = undefined;
      reject(new Error("googleUnavailable"));
    }, 15000);
    script.onload = () => {
      clearTimeout(timeout);
      if (window.google?.accounts?.id) resolve(window.google.accounts.id);
      else {
        loading = undefined;
        reject(new Error("googleUnavailable"));
      }
    };
    script.onerror = () => {
      clearTimeout(timeout);
      script.remove();
      loading = undefined;
      reject(new Error("googleUnavailable"));
    };
    document.head.append(script);
  });
  return loading;
}
