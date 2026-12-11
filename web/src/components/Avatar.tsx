import { useState } from "react";
import { imageUrl } from "../api";
import type { Image } from "../../../shared/game";
import { InfoIcon } from "../icons";

const COLOURS = ["#1d5c63", "#7a4b94", "#a0522d", "#2f6f3e", "#8a3b4c", "#3b5b92", "#6b6b2f", "#9a5b1e"];

function initials(name: string) {
  const parts = name.replace(/\(.*?\)/g, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, image, size, credit = false }: { name: string; image?: Image; size: number; credit?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [showCredit, setShowCredit] = useState(false);
  const colour = COLOURS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % COLOURS.length];
  const style = { width: size, height: size };
  return (
    <div className="avatar" style={style}>
      {image && !failed ? (
        <img src={imageUrl(image.file)} alt={`Photo of ${name}`} width={size} height={size} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <div className="avatar-fallback" style={{ background: colour, fontSize: size * 0.38 }} role="img" aria-label={`${name} (no photo)`}>
          {initials(name)}
        </div>
      )}
      {credit && image && !failed && (
        <>
          <button className="credit-btn" aria-label="Photo credit" aria-expanded={showCredit} onClick={(e) => { e.stopPropagation(); setShowCredit((s) => !s); }}>
            <InfoIcon size={16} />
          </button>
          {showCredit && (
            <div className="credit-pop" role="note">
              Photo: {image.author}. <a href={image.sourceUrl} target="_blank" rel="noreferrer">{image.licence}</a>, via Wikimedia Commons
            </div>
          )}
        </>
      )}
    </div>
  );
}
