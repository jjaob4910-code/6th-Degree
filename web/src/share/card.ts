// Draws a shareable 1080x1350 result card (portrait, fits Instagram, X, WhatsApp, Facebook).
// Photo tiles: the start and target each fill a 2x2 block, each move is a numbered colour tile,
// and a dotted red line threads the route. No intermediate names, so the card never spoils the day.
import { type FinishResult, type Person } from "../../../shared/game";
import { imageUrl, packedImage } from "../api";
import { hueFor } from "../components/look";

const W = 1080, H = 1350;
const PAPER = "#f1eee7", INK = "#1d1c17", MUTED = "#6f6a5e";
const RED = "#d93a2b", TILE_EMPTY = "#d9d3c5", BG = "#ece7dc";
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

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, weight = 600) {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${SANS}`; s -= 1; } while (ctx.measureText(text).width > max && s > 14);
}

/** The game's mark: three looping links in a row, as in the site header. */
function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
  ctx.save(); ctx.translate(x, y - 12 * k); ctx.scale(k, k);
  ctx.lineWidth = 3.4; ctx.lineCap = "round";
  for (const [d, col] of [["M4 12 C 14 -2, 6 26, 17 12", "#e8743b"], ["M17 12 C 28 -2, 20 26, 30 12", "#3c9a50"], ["M30 12 C 41 -2, 33 26, 42 12", "#4a7be0"]]) {
    ctx.strokeStyle = col; ctx.stroke(new Path2D(d));
  }
  ctx.fillStyle = INK;
  for (const cx of [4, 42]) { ctx.beginPath(); ctx.arc(cx, 12, 3.4, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

export async function drawCard(o: { number: number; start: Person; target: Person; result: FinishResult; path: string[]; practice?: boolean; spare?: string }): Promise<Blob> {
  await document.fonts?.ready;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);

  const cols = 4, g = 18, x0 = 80, y0 = 150, ts = (W - 2 * x0 - (cols - 1) * g) / cols, bw = ts * 2 + g;
  const at = (col: number, row: number) => [x0 + col * (ts + g), y0 + row * (ts + g)] as const;
  const tile = (col: number, row: number, fill: (x: number, y: number) => void) => {
    const [x, y] = at(col, row);
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, ts, ts, 16); ctx.clip(); fill(x, y); ctx.restore();
  };

  // A person's photo spread across a 2x2 block, greyscale, with their name kept inside one tile.
  const [a, b] = await Promise.all([photo(o.start), photo(o.target)]);
  const block = (c0: number, r0: number, p: Person, im: HTMLImageElement | null, role: string, label: [number, number]) => {
    const [bx, by] = at(c0, r0);
    for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) tile(c0 + dc, r0 + dr, () => {
      if (im) {
        const sc = Math.max(bw / im.width, bw / im.height), iw = im.width * sc, ih = im.height * sc;
        ctx.drawImage(im, bx + (bw - iw) / 2, by + (bw - ih) * 0.15, iw, ih);
        ctx.globalCompositeOperation = "saturation"; ctx.fillStyle = "#808080"; ctx.fillRect(bx, by, bw, bw);
        ctx.globalCompositeOperation = "source-over";
      } else {
        ctx.fillStyle = "#3a3832"; ctx.fillRect(bx, by, bw, bw);
        ctx.fillStyle = "#8a857a"; ctx.font = `700 ${bw * 0.36}px ${SANS}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(initials(p.name), bx + bw / 2, by + bw / 2); ctx.textBaseline = "alphabetic";
      }
      ctx.fillStyle = "rgba(0,0,0,.06)";
      for (let yy = by; yy < by + bw; yy += 5) ctx.fillRect(bx, yy, bw, 1.5);
    });
    // label sits inside one tile, on a soft shade at its foot, so the face stays clear
    tile(label[0], label[1], (x, y) => {
      const gr = ctx.createLinearGradient(0, y + ts * 0.45, 0, y + ts);
      gr.addColorStop(0, "rgba(20,19,16,0)"); gr.addColorStop(1, "rgba(20,19,16,.85)");
      ctx.fillStyle = gr; ctx.fillRect(x, y, ts, ts);
      ctx.textAlign = "left"; ctx.fillStyle = "rgba(241,238,231,.75)"; ctx.font = `600 18px ${MONO}`;
      ctx.fillText(role, x + 16, y + ts - 52);
      ctx.fillStyle = PAPER; fitText(ctx, p.name, ts - 32, 30, 700);
      ctx.fillText(p.name, x + 16, y + ts - 20);
    });
  };
  block(0, 0, o.start, a, "START", [0, 1]);
  block(2, 2, o.target, b, "TARGET", [3, 3]);

  // Move tiles: coloured and numbered in order (number in the corner), no names.
  const hops = o.path.slice(1);
  const between = o.result.solved ? hops.slice(0, -1) : hops;
  // Tiles run in route order: each move sits next to the one before, and the last one touches the target.
  const ROUTES: [number, number][][] = [
    [],
    [[2, 1]],
    [[2, 0], [2, 1]],
    [[2, 0], [3, 0], [3, 1]],
    [[2, 0], [3, 0], [3, 1], [2, 1]],
    [[0, 2], [0, 3], [1, 3], [1, 2], [2, 1]],
    [[2, 0], [3, 0], [3, 1], [2, 1], [1, 2], [1, 3]],
  ];
  const slots = o.result.solved ? ROUTES[Math.min(between.length, 6)] : ROUTES[6];
  const FREE: [number, number][] = [[2, 0], [3, 0], [2, 1], [3, 1], [0, 2], [1, 2], [0, 3], [1, 3]];
  const used = new Set(slots.slice(0, between.length).map(([c2, r2]) => `${c2},${r2}`));
  const spare = FREE.filter(([c2, r2]) => !used.has(`${c2},${r2}`));
  slots.slice(0, between.length).forEach(([col, row], i) => tile(col, row, (x, y) => {
    {
      ctx.fillStyle = hueFor(between[i]); ctx.fillRect(x, y, ts, ts);
      ctx.fillStyle = "rgba(255,255,255,.95)"; ctx.font = `700 ${ts * 0.3}px ${SANS}`; ctx.textAlign = "left";
      ctx.fillText(String(i + 1), x + 18, y + ts * 0.32);
    }
  }));
  const quad = [[0, 2], [1, 2], [0, 3], [1, 3]].every(([c2, r2]) => !used.has(`${c2},${r2}`));
  fillSpare(o.spare ?? "plain", spare, quad);

  function fillSpare(kind: string, spare: [number, number][], quad: boolean) {
    const rest = quad ? spare.filter(([c2, r2]) => !(c2 < 2 && r2 >= 2)) : spare;
    const plain = (cells: [number, number][]) => cells.forEach(([col, row]) => tile(col, row, (x, y) => { ctx.fillStyle = TILE_EMPTY; ctx.fillRect(x, y, ts, ts); }));
    const [qx, qy] = at(0, 2);
    const box = (f: () => void) => { ctx.save(); ctx.beginPath(); ctx.roundRect(qx, qy, bw, bw, 16); ctx.clip(); f(); ctx.restore(); };
    const moves = o.result.steps, short = o.result.shortest;
    const loops = (cells: [number, number][]) => {
      const cols = ["#e8743b", "#3c9a50", "#4a7be0", "#d4a72c"];
      cells.forEach(([col, row], i) => tile(col, row, (x, y) => {
        ctx.fillStyle = TILE_EMPTY; ctx.fillRect(x, y, ts, ts);
        ctx.strokeStyle = cols[(i + col) % 4]; ctx.lineWidth = 9; ctx.lineCap = "round";
        const k = ts / 46; ctx.beginPath();
        ctx.moveTo(x + 4 * k, y + ts / 2);
        ctx.bezierCurveTo(x + 18 * k, y + ts / 2 - 18 * k, x + 8 * k, y + ts / 2 + 22 * k, x + 23 * k, y + ts / 2);
        ctx.bezierCurveTo(x + 38 * k, y + ts / 2 - 22 * k, x + 28 * k, y + ts / 2 + 18 * k, x + 42 * k, y + ts / 2);
        ctx.stroke();
      }));
    };
    if (kind === "statsloops" && !quad) { loops(spare); return; }
    if ((kind === "stats" || kind === "statsloops") && quad) {
      (kind === "statsloops" ? loops : plain)(rest);
      box(() => {
        ctx.fillStyle = INK; ctx.fillRect(qx, qy, bw, bw);
        ctx.textAlign = "left"; ctx.fillStyle = "rgba(241,238,231,.6)"; ctx.font = `600 20px ${MONO}`;
        ctx.fillText("MY MOVES", qx + 28, qy + 50);
        ctx.fillStyle = PAPER; ctx.font = `700 ${bw * 0.42}px ${SANS}`;
        ctx.fillText(o.result.solved ? String(moves) : "X", qx + 22, qy + bw * 0.58);
        ctx.fillStyle = "rgba(241,238,231,.6)"; ctx.font = `600 20px ${MONO}`;
        ctx.fillText(`SHORTEST ${short}`, qx + 28, qy + bw - 76);
        for (let i = 0; i < 6; i++) {
          ctx.beginPath(); ctx.arc(qx + 40 + i * 38, qy + bw - 38, 12, 0, Math.PI * 2);
          if (i < moves) { ctx.fillStyle = i < short ? "#3c9a50" : "#e8743b"; ctx.fill(); }
          else { ctx.strokeStyle = "rgba(241,238,231,.5)"; ctx.lineWidth = 3; ctx.stroke(); }
        }
      });
    } else if (kind === "invite" && quad) {
      plain(rest);
      ctx.save(); ctx.strokeStyle = MUTED; ctx.lineWidth = 4; ctx.setLineDash([14, 12]);
      ctx.beginPath(); ctx.roundRect(qx + 2, qy + 2, bw - 4, bw - 4, 16); ctx.stroke(); ctx.restore();
      ctx.textAlign = "center"; ctx.fillStyle = INK; ctx.font = `700 ${bw * 0.4}px ${SANS}`;
      ctx.fillText("?", qx + bw / 2, qy + bw * 0.55);
      ctx.font = `600 24px ${MONO}`; ctx.fillStyle = MUTED; ctx.fillText("YOUR ROUTE", qx + bw / 2, qy + bw * 0.78);
    } else if (kind === "loops") {
      const cols = ["#e8743b", "#3c9a50", "#4a7be0", "#d4a72c"];
      spare.forEach(([col, row], i) => tile(col, row, (x, y) => {
        ctx.fillStyle = TILE_EMPTY; ctx.fillRect(x, y, ts, ts);
        ctx.strokeStyle = cols[(i + col) % 4]; ctx.lineWidth = 9; ctx.lineCap = "round";
        const k = ts / 46; ctx.beginPath();
        ctx.moveTo(x + 4 * k, y + ts / 2);
        ctx.bezierCurveTo(x + 18 * k, y + ts / 2 - 18 * k, x + 8 * k, y + ts / 2 + 22 * k, x + 23 * k, y + ts / 2);
        ctx.bezierCurveTo(x + 38 * k, y + ts / 2 - 22 * k, x + 28 * k, y + ts / 2 + 18 * k, x + 42 * k, y + ts / 2);
        ctx.stroke();
      }));
    } else if (kind === "faces" && quad) {
      plain(rest);
      // the people moved through, as small duotone circles in the spare block
      box(() => { ctx.fillStyle = INK; ctx.fillRect(qx, qy, bw, bw); });
      const n = Math.max(1, between.length), cs = Math.min(110, (bw - 60) / Math.ceil(Math.sqrt(n)));
      between.forEach((id, i) => {
        const per = Math.ceil(Math.sqrt(n)), cx = qx + 40 + (i % per) * (cs + 14) + cs / 2, cy = qy + 40 + Math.floor(i / per) * (cs + 14) + cs / 2;
        ctx.beginPath(); ctx.arc(cx, cy, cs / 2, 0, Math.PI * 2); ctx.fillStyle = hueFor(id); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.font = `700 ${cs * 0.4}px ${SANS}`; ctx.textAlign = "center"; ctx.fillText(String(i + 1), cx, cy + cs * 0.14);
      });
    } else plain(spare);
  }

  // Dotted red pen line: start, through each move (away from its number), to the target.
  const spot = (col: number, row: number): [number, number] => { const [x, y] = at(col, row); return [x + ts * 0.62, y + ts * 0.66]; };
  // begin just inside the start block, on the side nearest the first move (or the target)
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const first = between.length ? spot(...slots[0]) : ([at(2, 2)[0], at(2, 2)[1]] as [number, number]);
  const [sx, sy] = at(0, 0);
  // keep clear of the START tag in the bottom-left tile
  const minX = first[1] > sy + bw ? sx + ts + g + ts * 0.3 : sx + ts * 0.2;
  const pts: [number, number][] = [[clamp(first[0], minX, sx + bw - ts * 0.06), clamp(first[1], sy + ts * 0.2, sy + bw - ts * 0.06)],
    ...between.map((_, i) => spot(...slots[i]))];
  if (o.result.solved) {
    // end just inside the target block, on the side nearest the last move
    const [tx, ty] = at(2, 2), last = pts[pts.length - 1];
    const cl = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    pts.push([cl(last[0], tx + ts * 0.16, tx + bw - ts * 0.16), cl(last[1], ty + ts * 0.14, ty + bw - ts * 0.16)]);
  }
  ctx.strokeStyle = RED; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.setLineDash([2, 16]);
  ctx.beginPath(); ctx.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 2] ?? pts[i - 1], p1 = pts[i - 1], p2 = pts[i], p3 = pts[i + 1] ?? p2;
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 5, p1[1] + (p2[1] - p0[1]) / 5,
      p2[0] - (p3[0] - p1[0]) / 5, p2[1] - (p3[1] - p1[1]) / 5, p2[0], p2[1]);
  }
  ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = RED;
  for (const [px, py] of [pts[0], pts[pts.length - 1]]) { ctx.beginPath(); ctx.arc(px, py, 13, 0, Math.PI * 2); ctx.fill(); }

  // header
  drawLogo(ctx, 80, 78, 2.4);
  ctx.textAlign = "left"; ctx.fillStyle = INK; ctx.font = `700 50px ${SANS}`; ctx.fillText("The Sixth Degree", 80 + 46 * 2.4 + 20, 96);
  ctx.textAlign = "right"; ctx.font = `600 24px ${MONO}`; ctx.fillStyle = MUTED;
  ctx.fillText(o.practice ? "TEST MODE" : `DAILY NO. ${String(o.number).padStart(5, "0")}`, W - 80, 92);

  // result, then the challenge as the headline
  const moves = o.result.steps;
  ctx.textAlign = "left"; ctx.fillStyle = MUTED; ctx.font = `600 30px ${MONO}`;
  ctx.fillText(o.result.solved ? `I CONNECTED THEM IN ${moves} ${moves === 1 ? "MOVE" : "MOVES"}` : "I RAN OUT OF MOVES", 80, H - 150);
  const ask = o.result.solved ? "Can you do it in fewer?" : "Can you connect them?";
  ctx.fillStyle = RED; fitText(ctx, ask, W - 160, 96, 700);
  ctx.fillText(ask, 78, H - 62);

  return new Promise((res, rej) => c.toBlob((bl) => (bl ? res(bl) : rej(new Error("Could not draw card"))), "image/png"));
}
