import { expect, test, vi } from 'vitest';
import { docToExcel, docToPdf } from './files.ts';

const out = vi.hoisted(() => ({ bytes: new Uint8Array() as Uint8Array, html: '', page: [0, 0] }));
vi.mock('expo-document-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-sharing', () => ({ shareAsync: async () => {} }));
vi.mock('expo-print', () => ({
  printToFileAsync: async (o: { html: string; width: number; height: number }) => {
    Object.assign(out, { html: o.html, page: [o.width, o.height] });
    return { uri: 'x' };
  },
}));
vi.mock('expo-file-system', () => ({
  Paths: { cache: '' },
  File: class {
    exists = false;
    write(b: Uint8Array) {
      out.bytes = b;
    }
    async move() {}
  },
}));

const typed = ['=1+1', '+54 11', '-2', '@SUM(A1)'],
  doc = { title: 'T', subtitle: 'S', file: 'f', head: ['a', 'b', 'c', 'd'], rows: [typed] };

test('what a person typed is stored in Excel as text, never as a formula', async () => {
  await docToExcel(doc);
  const X = await import('xlsx'),
    wb = X.read(out.bytes, { type: 'array' }),
    ws = wb.Sheets[wb.SheetNames[0]!]!;
  for (const [i, v] of typed.entries()) {
    const cell = ws[X.utils.encode_cell({ r: 4, c: i })]!;
    expect(cell).toMatchObject({ t: 's', v });
    expect(cell.f).toBeUndefined();
  }
});

test('the PDF is escaped, and a wide document goes in landscape, block by block', async () => {
  await docToPdf({ ...doc, rows: [['<b>']], landscape: true, parts: [{ title: 'mayo', head: ['x'], rows: [['<i>']] }] });
  expect(out.html).toContain('<h2>mayo</h2>');
  expect(out.html).not.toContain('<i>');
  expect(out.page).toEqual([842, 595]);
});
