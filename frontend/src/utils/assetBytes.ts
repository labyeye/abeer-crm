// PDF templates and fonts never change while the app is open, so download each
// one only once. Map lookup is O(1); a failed download is retried next time.
const cache = new Map<string, Promise<ArrayBuffer>>();

export function assetBytes(url: string): Promise<ArrayBuffer> {
  let bytes = cache.get(url);
  if (!bytes) {
    bytes = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Failed to load ${url} (${r.status})`);
      return r.arrayBuffer();
    });
    bytes.catch(() => cache.delete(url));
    cache.set(url, bytes);
  }
  return bytes;
}
