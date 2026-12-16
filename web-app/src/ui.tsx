import { useState, type ReactNode, type ButtonHTMLAttributes } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  mdiShareVariantOutline,
  mdiPulse,
  mdiMapOutline,
  mdiCrosshairsGps,
  mdiDevices,
  mdiHistory,
  mdiCogOutline,
  mdiMessageTextOutline,
  mdiChartTimelineVariant,
  mdiAccountCircleOutline,
  mdiPlus,
  mdiMinus,
  mdiClose,
  mdiRefresh,
  mdiBattery,
  mdiMapMarker,
  mdiCheck,
  mdiChevronRight,
  mdiLogout,
  mdiPlay,
  mdiPause,
  mdiPencilOutline,
  mdiDeleteOutline,
  mdiMagnify,
  mdiArrowLeft,
  mdiNavigationVariantOutline,
} from "@mdi/js";
import { useText, errorText } from "./i18n";
export const icons = {
  share: mdiShareVariantOutline,
  status: mdiPulse,
  map: mdiMapOutline,
  devices: mdiDevices,
  history: mdiHistory,
  device: mdiCogOutline,
  messages: mdiMessageTextOutline,
  diagnostics: mdiChartTimelineVariant,
  places: mdiMapMarker,
  profile: mdiAccountCircleOutline,
  plus: mdiPlus,
  minus: mdiMinus,
  close: mdiClose,
  refresh: mdiRefresh,
  battery: mdiBattery,
  pin: mdiMapMarker,
  check: mdiCheck,
  chevron: mdiChevronRight,
  logout: mdiLogout,
  center: mdiCrosshairsGps,
  play: mdiPlay,
  pause: mdiPause,
  edit: mdiPencilOutline,
  delete: mdiDeleteOutline,
  search: mdiMagnify,
  back: mdiArrowLeft,
  navigation: mdiNavigationVariantOutline,
};
export function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path fill="currentColor" d={icons[name]} />
    </svg>
  );
}
export function Button({
  icon,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: keyof typeof icons }) {
  return (
    <button type="button" className={`button ${className}`} {...props}>
      {icon && <Icon name={icon} />}
      <span>{children}</span>
    </button>
  );
}
export function IconButton({
  icon,
  label,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: keyof typeof icons;
  label: string;
}) {
  return (
    <button type="button" className="icon-button" aria-label={label} {...props}>
      <Icon name={icon} />
      {!props.title && <span className="tooltip">{label}</span>}
    </button>
  );
}
export function Problem({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  const t = useText();
  return (
    <div className="problem" role="alert">
      <p>{errorText(error, t)}</p>
      {retry && (
        <Button onClick={retry} icon="refresh">
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
export function Empty({
  children,
  icon = "pin",
}: {
  children: ReactNode;
  icon?: keyof typeof icons;
}) {
  return (
    <div className="empty">
      <Icon name={icon} />
      <p>{children}</p>
    </div>
  );
}
export function Modal({
  title,
  description,
  children,
  onClose,
  dirty = false,
  busy = false,
}: {
  title: string;
  description: string;
  children: ReactNode;
  onClose: () => void;
  dirty?: boolean;
  busy?: boolean;
}) {
  const t = useText(),
    [discard, setDiscard] = useState(false);
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          if (dirty) setDiscard(true);
          else onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="modal-backdrop" />
        <Dialog.Content
          className="modal"
          onPointerDownOutside={(e) => e.preventDefault()}
          aria-busy={busy}
        >
          <header>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton icon="close" label={t("close")} disabled={busy} />
            </Dialog.Close>
          </header>
          <Dialog.Description className="muted">
            {description}
          </Dialog.Description>
          {discard && (
            <div className="problem">
              <p>{t("unsaved")}</p>
              <div className="actions">
                <Button onClick={() => setDiscard(false)}>{t("cancel")}</Button>
                <Button className="danger" onClick={onClose}>
                  {t("discard")}
                </Button>
              </div>
            </div>
          )}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
