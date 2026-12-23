import type { Extensao } from './tipos.ts';

export const MAX_FICHEIRO = 10 * 1024 * 1024;
/** Reconhece o ficheiro pelo conteúdo, não pelo nome. As imagens são convertidas à parte. */
export function tipoFicheiro(b: Uint8Array): Exclude<Extensao, 'jpg'> | null {
  const s = String.fromCharCode(...b.subarray(0, 4096));
  if (s.startsWith('%PDF-')) return 'pdf';
  if (/^AC10\d\d/.test(s)) return 'dwg';
  if (s.startsWith('AutoCAD Binary DXF') || /(^|\n)\s*0\r?\n\s*SECTION\r?\n/.test(s.replace(/^\xef\xbb\xbf/, ''))) return 'dxf';
  if (s.slice(0, 64).replace(/\0/g, '').includes('SketchUp Model')) return 'skp';
  return null;
}
