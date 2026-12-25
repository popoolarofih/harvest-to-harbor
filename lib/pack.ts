import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';

// A save is repetitive text, so it packs to around a tenth. That keeps big farms inside Firestore's 1 MB a document
// and makes copying after every change light on a player's data.
const MARK = 'gz:';

export function pack(raw: string): string {
  const bytes = gzipSync(strToU8(raw), { mtime: 0 });
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return MARK + btoa(text);
}

/** Also reads copies from before packing. Text that can't be unpacked comes back empty, which no save is. */
export function unpack(data: string): string {
  if (!data.startsWith(MARK)) return data;
  try { return strFromU8(gunzipSync(Uint8Array.from(atob(data.slice(MARK.length)), c => c.charCodeAt(0)))); } catch { return ''; }
}
