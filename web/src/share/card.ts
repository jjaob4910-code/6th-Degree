// Draws a shareable 1080x1350 result card (portrait, fits Instagram, X, WhatsApp, Facebook).
// No intermediate names are shown, so the card never spoils the day's route.
import { MAX_STEPS, type FinishResult, type Person } from "../../../shared/game";
import { imageUrl, packedImage } from "../api";
import { hueFor } from "../components/look";

const W = 1080, H = 1350;
const PAPER = "#f1eee7", INK = "#1d1c17", MUTED = "#6f6a5e", LINE = "#d9d4c8";
const SANS = '"Inter Tight", system-ui, sans-serif', MONO = '"IBM Plex Mono", ui-monospace, monospace';

async function photo(p: Person): Promise<HTMLImageElement | null> {
  if (!p.image) return null;
  const src = (await packedImage(p.image.file)) ?? imageUrl(p.image.file);
  if (!src) return null;
  return new Promise((res) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

function initials(name: string) {
  const parts = name.replace(/\(.*?\)/g, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Duotone circle portrait: the person's colour with the photo's light and shade on top. */
function portrait(ctx: CanvasRenderingContext2D, p: Person, im: HTMLImageElement | null, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = hueFor(p.id); ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  if (im) {
    const s = Math.max((r * 2) / im.width, (r * 2) / im.height);
    const w = im.width * s, h = im.height * s;
    ctx.globalCompositeOperation = "luminosity";
    ctx.drawImage(im, cx - w / 2, cy - h / 2.4, w, h);
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = hueFor(p.id); ctx.globalAlpha = 0.35; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = PAPER; ctx.font = `600 ${r * 0.7}px ${SANS}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(initials(p.name), cx, cy);
  }
  ctx.restore();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, weight = 600) {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${SANS}`; s -= 2; } while (ctx.measureText(text).width > max && s > 20);
}

export async function drawCard(o: { number: number; start: Person; target: Person; result: FinishResult; path: string[]; practice?: boolean }): Promise<Blob> {
  await document.fonts?.ready;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  // print lines
  ctx.fillStyle = "rgba(0,0,0,.025)";
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK; ctx.font = `600 52px ${SANS}`; ctx.textAlign = "left";
  ctx.fillText("The Sixth Degree", 80, 130);
  ctx.fillStyle = MUTED; ctx.font = `500 34px ${MONO}`; ctx.textAlign = "right";
  ctx.fillText(o.practice ? "TEST MODE" : `NO. ${o.number}`, W - 80, 128);
  ctx.fillStyle = LINE; ctx.fillRect(80, 170, W - 160, 3);

  const [a, b] = await Promise.all([photo(o.start), photo(o.target)]);
  const y = 430, r = 160;
  // looping line between the two
  ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.setLineDash(o.result.solved ? [] : [16, 14]);
  ctx.beginPath(); ctx.moveTo(300, y);
  ctx.bezierCurveTo(620, y - 200, 460, y + 200, 780, y); ctx.stroke(); ctx.setLineDash([]);
  portrait(ctx, o.start, a, 240, y, r);
  portrait(ctx, o.target, b, W - 240, y, r);
  ctx.lineWidth = 8; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.arc(W - 240, y, r + 10, 0, Math.PI * 2); ctx.stroke();

  ctx.textAlign = "center"; ctx.fillStyle = INK;
  fitText(ctx, o.start.name, 400, 40); ctx.fillText(o.start.name, 240, y + r + 70);
  fitText(ctx, o.target.name, 400, 40); ctx.fillText(o.target.name, W - 240, y + r + 70);
  ctx.fillStyle = MUTED; ctx.font = `500 26px ${MONO}`;
  ctx.fillText("START", 240, y + r + 112); ctx.fillText("TARGET", W - 240, y + r + 112);

  // headline
  const steps = o.result.steps;
  const head = o.result.solved ? `Solved in ${steps}` : "Out of steps";
  ctx.fillStyle = INK; fitText(ctx, head, W - 160, 132, 700);
  ctx.fillText(head, W / 2, 920);
  ctx.fillStyle = MUTED; ctx.font = `500 34px ${MONO}`;
  ctx.fillText(`Shortest route: ${o.result.shortest}`, W / 2, 985);

  // one dot per move, coloured by who was reached (no names, no spoilers)
  const moves = o.path.slice(1);
  const d = 64, gap = 26, total = MAX_STEPS * d + (MAX_STEPS - 1) * gap;
  for (let i = 0; i < MAX_STEPS; i++) {
    const cx = (W - total) / 2 + d / 2 + i * (d + gap), cy = 1100;
    ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
    if (i < moves.length) {
      const hit = o.result.solved && i === moves.length - 1;
      ctx.fillStyle = hit ? INK : hueFor(moves[i]); ctx.fill();
    } else { ctx.lineWidth = 4; ctx.strokeStyle = LINE; ctx.stroke(); }
  }

  ctx.fillStyle = LINE; ctx.fillRect(80, 1210, W - 160, 3);
  ctx.fillStyle = MUTED; ctx.font = `500 30px ${MONO}`;
  ctx.fillText("Can you connect them in fewer?", W / 2, 1275);

  return new Promise((res, rej) => c.toBlob((bl) => (bl ? res(bl) : rej(new Error("Could not draw card"))), "image/png"));
}
