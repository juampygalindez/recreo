import type { Cell, Doc } from '@recreo/core';
import { fmt } from '@recreo/core';
import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Picker from 'expo-image-picker';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';

const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  MAX_SHEET = 8 * 1024 * 1024;
const excel = () => import('xlsx');
/** CSV carries no encoding: Excel in Spanish saves Windows-1252, everything else UTF-8. */
export function readText(b: Uint8Array): string {
  let latin = '';
  for (const x of b) latin += String.fromCharCode(x);
  try {
    return decodeURIComponent(latin.replace(/[%\x80-\xff]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')));
  } catch {
    return latin;
  }
}
export async function readBook(b: Uint8Array): Promise<Cell[][]> {
  const X = await excel(),
    book = (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf),
    wb = book ? X.read(b, { type: 'array', dense: true }) : X.read(readText(b), { type: 'string', dense: true });
  return X.utils.sheet_to_json<Cell[]>(wb.Sheets[wb.SheetNames[0]!]!, { header: 1, defval: '' }).slice(0, 5000);
}
/** Null when the teacher closes the picker. */
export async function pickSheet(): Promise<{ name: string; rows: Cell[][] } | null> {
  const r = await getDocumentAsync({
      type: [EXCEL, 'application/vnd.ms-excel', 'application/vnd.oasis.opendocument.spreadsheet', 'text/*'],
      copyToCacheDirectory: true,
    }),
    a = r.assets?.[0];
  if (!a) return null;
  const f = new File(a.uri);
  try {
    if ((f.size ?? 0) > MAX_SHEET) throw new Error('size');
    return { name: a.name, rows: await readBook(await f.bytes()) };
  } finally {
    try {
      f.delete();
    } catch {
      /* the cache cleans itself */
    }
  }
}
async function share(name: string, type: string, make: (f: File) => Promise<void> | void) {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  await make(f);
  await shareAsync(f.uri, { mimeType: type, dialogTitle: name });
}
async function writeSheet(name: string, sheets: { name: string; rows: Cell[][] }[]) {
  const X = await excel(),
    wb = X.utils.book_new();
  for (const s of sheets) {
    const ws = X.utils.aoa_to_sheet(s.rows),
      w = Math.max(...s.rows.map(r => r.length));
    ws['!cols'] = Array.from({ length: w }, (_, i) => ({
      wch: Math.min(44, Math.max(8, ...s.rows.filter(r => r.length > 1).map(r => String(r[i] ?? '').length)) + 2),
    }));
    X.utils.book_append_sheet(wb, ws, s.name);
  }
  await share(`${name}.xlsx`, EXCEL, f => f.write(new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)));
}
/** One sheet with everything. Text a person typed stays text: nothing here is ever written as a formula. */
export const docToExcel = (d: Doc) => writeSheet(d.file, [{ name: 'Hoja 1', rows: [[d.title], [d.subtitle], [], d.head, ...d.rows] }]);
export const template = (all: boolean) => {
  const head = all ? ['Escuela', 'Curso', 'Materia', 'Apellido', 'Nombre'] : ['Apellido', 'Nombre'],
    sample = [
      ['E.E.S. N° 1', '3B', 'Lengua', 'Benítez', 'Ana'],
      ['E.E.S. N° 1', '3B', 'Lengua', 'Sosa', 'Bruno'],
      ['Instituto Belgrano', '5A', 'Literatura', 'Paz', 'Uma'],
    ];
  return writeSheet(all ? 'plantilla-recreo' : 'plantilla-estudiantes', [
    { name: 'Completar', rows: [head] },
    { name: 'Ejemplo', rows: [head, ...sample.map(r => (all ? r : r.slice(3)))] },
  ]);
};
const esc = (s: unknown) => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const CSS =
  'body{font:11pt sans-serif;color:#15233b;margin:0}h1{font-size:18pt;margin:0 0 2mm}h2{font-size:12pt;margin:6mm 0 2mm;break-after:avoid}p{white-space:pre-wrap;line-height:1.45}table{border-collapse:collapse;width:100%;font-size:9pt}th{background:#15233b;color:#fff;text-align:left}th,td{padding:1.6mm 2mm;border-bottom:1px solid #cfdde6}tr{break-inside:avoid}.wide table{font-size:8pt}.wide th,.wide td{padding:1.2mm 1mm}';
async function pdf(name: string, body: string, landscape = false) {
  const { uri } = await printToFileAsync({
    html: `<!doctype html><meta charset="utf-8"><style>@page{margin:14mm${landscape ? ';size:A4 landscape' : ''}}${CSS}</style>${body}`,
    // A4 in points
    width: landscape ? 842 : 595,
    height: landscape ? 595 : 842,
  });
  await share(`${name}.pdf`, 'application/pdf', async f => {
    await new File(uri).move(f);
  });
}
const table = (head: string[], rows: Doc['rows']) =>
  `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>${rows.map(r => `<tr>${r.map(x => `<td>${esc(typeof x === 'number' ? fmt(x) : x)}</td>`).join('')}</tr>`).join('')}</table>`;
export const docToPdf = (d: Doc) =>
  pdf(
    d.file,
    `<div${d.landscape ? ' class="wide"' : ''}><h1>${esc(d.title)}</h1><p>${esc(d.subtitle)}</p>${
      d.parts ? d.parts.map(p => `<h2>${esc(p.title)}</h2>${table(p.head, p.rows)}`).join('') : table(d.head, d.rows)
    }</div>`,
    d.landscape,
  );
export const textToPdf = (file: string, title: string, subtitle: string, text: string) =>
  pdf(file, `<h1>${esc(title)}</h1><p>${esc(subtitle)}</p><p>${esc(text)}</p>`);

/** A photo of the list, small enough to upload in a second. Null when the teacher closes the camera. */
export async function pickPhoto(from: 'camera' | 'gallery'): Promise<{ uri: string; bytes: Uint8Array } | null> {
  if (from === 'camera' && !(await Picker.requestCameraPermissionsAsync()).granted) throw new Error('camera');
  const r =
      from === 'camera'
        ? await Picker.launchCameraAsync({ quality: 1 })
        : await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }),
    a = r.assets?.[0];
  if (!a) return null;
  const image = ImageManipulator.manipulate(a.uri),
    side = Math.max(a.width, a.height);
  if (side > 2200) image.resize(a.width >= a.height ? { width: 2200 } : { height: 2200 });
  const out = await (await image.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return { uri: out.uri, bytes: await new File(out.uri).bytes() };
}
