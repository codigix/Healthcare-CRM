import { useEffect, useState } from 'react';
import { fetchFile } from './serverStore';

/**
 * The server sends the PDFs and images of the hospital data as references, "data:application/pdf;ref=<hash>;size=<bytes>,"
 * (backend/src/services/storeFiles.ts), so everything that opens a stored file asks for it here. A file chosen or made on this
 * computer is a normal data URL and is returned at once. Records are saved with the reference; the server puts the file back.
 *
 * shortcut: tracings of a cardiology test (tracings[].data) are still sent in full; add them on both sides when they are used a lot.
 */
const parse = (v: string) => v.match(/^data:[^,]*;ref=(\w+);size=(\d+),$/);
/** The hash is of the content, so a loaded file can never be out of date. */
const loaded = new Map<string, Promise<string>>();

export function fileOf(value: string): Promise<string> {
  const hash = parse(value)?.[1];
  if (!hash) return Promise.resolve(value);
  if (!loaded.has(hash)) loaded.set(hash, fetchFile(hash).catch((e) => { loaded.delete(hash); throw e; }));
  return loaded.get(hash)!;
}

/** Size in bytes, without loading the file. */
export const fileSize = (value: string) => Number(parse(value)?.[2] ?? Math.round((value.length * 3) / 4));

export function useFile(value: string): { data: string; error: string } {
  const [state, setState] = useState({ of: '', data: '', error: '' });
  const ready = !parse(value);
  useEffect(() => {
    if (ready) return undefined;
    let open = true;
    fileOf(value).then((data) => open && setState({ of: value, data, error: '' }), (e) => open && setState({ of: value, data: '', error: e.message }));
    return () => { open = false; };
  }, [value, ready]);
  if (ready) return { data: value, error: '' };
  return state.of === value ? state : { data: '', error: '' };
}
