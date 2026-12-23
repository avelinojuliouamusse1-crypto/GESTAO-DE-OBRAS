/** Reconhece a gravação pelos primeiros bytes. O nome do ficheiro não conta. */
export function tipoSom(b: Uint8Array): string | null {
  const t = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length < 12) return null;
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'audio/webm';
  if (t(4, 4) === 'ftyp') return 'audio/mp4';
  if (t(0, 4) === 'OggS') return 'audio/ogg';
  if (t(0, 4) === 'RIFF' && t(8, 4) === 'WAVE') return 'audio/wav';
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'audio/aac';
  if (t(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  return null;
}
