/** Hands the image being analysed from one page to another without uploading or storing it. */
let pending: { blob: Blob; name: string } | null = null;

export function handOff(blob: Blob, name: string) {
  pending = { blob, name };
}

export function takeHandOff(): { blob: Blob; name: string } | null {
  const p = pending;
  pending = null;
  return p;
}
