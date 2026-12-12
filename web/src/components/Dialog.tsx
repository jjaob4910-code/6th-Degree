import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "../icons";

export function Dialog({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const close = () => onClose();
    d.addEventListener("close", close);
    return () => d.removeEventListener("close", close);
  }, [onClose]);
  return (
    <dialog ref={ref} className={`dialog ${className}`} aria-labelledby="dlg-title" onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="dialog-inner">
        <header>
          <h2 id="dlg-title">{title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}><CloseIcon /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
