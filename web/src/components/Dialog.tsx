import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { useI18n } from "../i18n";

/**
 * Popup unico dell'app: <dialog> nativo (fuoco intrappolato, Esc, sfondo inerte), finestra con
 * barra del titolo come la cornice del sito. Chiusura: icona, Esc, clic sul tratteggio.
 */
export function Dialog({
  open,
  onClose,
  title,
  icon = "info",
  children,
  actions,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: IconName;
  children: ReactNode;
  actions?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { t } = useI18n();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`dialog dialog--${size}`}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog__window">
        <header className="dialog__bar">
          <Icon name={icon} />
          <h2 id={titleId} className="dialog__title">
            {title}
          </h2>
          <button type="button" className="iconbtn" onClick={onClose} aria-label={t("close_dialog")}>
            <Icon name="close" />
          </button>
        </header>
        <div className="dialog__body">{children}</div>
        {actions && <footer className="dialog__actions">{actions}</footer>}
      </div>
    </dialog>
  );
}
