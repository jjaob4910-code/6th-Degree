// Loads the Wikipedia sentence that explains a link (built by pipeline step 08), sharded by key.
export type Why = { s: string; in: string };
const SHARDS = 16;
const cache = new Map<number, Promise<Record<string, Why>>>();

function crc32(str: string): number {
  const bytes = new TextEncoder().encode(str);
  let c = ~0;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

export const whyKey = (a: string, b: string) => [a, b].sort().join("|");

export async function loadWhy(route: string[]): Promise<Record<string, Why>> {
  const keys = route.slice(1).map((id, i) => whyKey(route[i], id));
  const out: Record<string, Why> = {};
  await Promise.all(keys.map(async (k) => {
    const i = crc32(k) % SHARDS;
    if (!cache.has(i)) cache.set(i, fetch(`${import.meta.env.BASE_URL}data/why/w${i}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
    const part = await cache.get(i)!;
    if (part[k]) out[k] = part[k];
  }));
  return out;
}
