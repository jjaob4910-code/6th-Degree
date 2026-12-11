import { useEffect, useState } from "react";
import { imageUrl, packedImage } from "../api";
import type { Image } from "../../../shared/game";
import { InfoIcon } from "../icons";
import { hueFor } from "./look";

function initials(name: string) {
  const parts = name.replace(/\(.*?\)/g, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Duotone halftone portrait: greyscale photo screened over the person's colour, with print lines. */
export function Portrait({ id, name, image, className = "", credit = false, hue }: {
  id: string; name: string; image?: Image; className?: string; credit?: boolean; hue?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const colour = hue ?? hueFor(id);
  const [src, setSrc] = useState<string | undefined>(() => image && !packedImage(image.file) ? imageUrl(image.file) : undefined);
  useEffect(() => {
    if (!image) return;
    const p = packedImage(image.file);
    if (!p) { setSrc(imageUrl(image.file)); return; }
    let live = true;
    setSrc(undefined);
    p.then((u) => { if (!live) return; if (u) setSrc(u); else setFailed(true); }, () => live && setFailed(true));
    return () => { live = false; };
  }, [image?.file]);
  const has = image && !failed;
  return (
    <div className={`portrait ${className}`} style={{ "--hue": colour } as React.CSSProperties}>
      {has ? (
        src ? <img src={src} alt={`Portrait of ${name}`} loading="lazy" onError={() => setFailed(true)} /> : null
      ) : (
        <span className="portrait-initials" role="img" aria-label={`${name} (no photo)`}>{initials(name)}</span>
      )}
      {credit && has && (
        <>
          <button type="button" className="credit-btn" aria-label="Photo credit" aria-expanded={open}
            onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
            <InfoIcon size={16} />
          </button>
          {open && (
            <div className="credit-pop" role="note">
              Photo: {image.author}. <a href={image.sourceUrl} target="_blank" rel="noreferrer">{image.licence}</a>, Wikimedia Commons
            </div>
          )}
        </>
      )}
    </div>
  );
}
