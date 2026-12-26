import type { Cell, Doc } from '@recreo/core';
import { fmt } from '@recreo/core';

// Both libraries are heavy and rarely used: they load on demand, from this same site
const excel = () => import('xlsx');
export const SHEETS = '.xlsx,.xls,.csv,.ods';
export const MAX_SHEET = 8 * 1024 * 1024;

export async function readSheetFile(f: File): Promise<Cell[][]> {
  if (f.size > MAX_SHEET) throw new Error('size');
  const X = await excel(),
    buf = await f.arrayBuffer(),
    b = new Uint8Array(buf),
    book = (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf);
  let wb;
  if (book) wb = X.read(buf, { dense: true });
  else {
    // CSV carries no encoding: Excel in Spanish saves Windows-1252, everything else UTF-8
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder('windows-1252').decode(buf);
    }
    wb = X.read(text, { type: 'string', dense: true });
  }
  return X.utils.sheet_to_json<Cell[]>(wb.Sheets[wb.SheetNames[0]!]!, { header: 1, defval: '' }).slice(0, 5000);
}
function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return name;
}

export async function writeSheet(name: string, sheets: { name: string; rows: Cell[][] }[]) {
  const X = await excel(),
    wb = X.utils.book_new();
  for (const s of sheets) {
    const ws = X.utils.aoa_to_sheet(s.rows),
      width = Math.max(...s.rows.map(r => r.length));
    ws['!cols'] = Array.from({ length: width }, (_, i) => ({
      wch: Math.min(44, Math.max(8, ...s.rows.filter(r => r.length > 1).map(r => String(r[i] ?? '').length)) + 2),
    }));
    X.utils.book_append_sheet(wb, ws, s.name);
  }
  return download(
    `${name}.xlsx`,
    new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
}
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
const pdf = async (title: string, subtitle: string) => {
  const { jsPDF } = await import('jspdf'),
    p = new jsPDF();
  p.setFontSize(17);
  p.text(title, 14, 18);
  p.setFontSize(10);
  p.text(p.splitTextToSize(subtitle, 180) as string[], 14, 25);
  return p;
};
export async function docToPdf(d: Doc) {
  const [p, { autoTable }] = await Promise.all([pdf(d.title, d.subtitle), import('jspdf-autotable')]);
  autoTable(p, {
    startY: 32,
    head: [d.head],
    body: d.rows.map(r => r.map(x => (typeof x === 'number' ? fmt(x) : x))),
    styles: { fontSize: 9, cellPadding: 1.8 },
    headStyles: { fillColor: [21, 35, 59] },
  });
  return download(`${d.file}.pdf`, p.output('blob'));
}
export async function textToPdf(file: string, title: string, subtitle: string, text: string) {
  const p = await pdf(title, subtitle);
  let y = 36;
  p.setFontSize(11);
  for (const line of p.splitTextToSize(text, 180) as string[]) {
    if (y > 280) {
      p.addPage();
      y = 20;
    }
    p.text(line, 14, y);
    y += 6;
  }
  return download(`${file}.pdf`, p.output('blob'));
}
/** Phone cameras give 12 MP. This is as much as reading a list needs, and it uploads in a second. */
export async function shrinkPhoto(f: File): Promise<Blob> {
  const img = await createImageBitmap(f, { imageOrientation: 'from-image' }),
    k = Math.min(1, 2200 / Math.max(img.width, img.height)),
    c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('photo'))), 'image/jpeg', 0.85));
}
