// Sample label with a Code 128 (set B) barcode of the sample number. No extra package: the bars are drawn with jsPDF / SVG.
import type { Db, Row } from '@/data/db';
import { ageOf, fullName } from '@/data/receptionActions';

// Bar/space widths of the 107 Code 128 symbols (values 0-102, Start A/B/C = 103-105, Stop = 106).
const P = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 '
  + '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 '
  + '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 '
  + '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 '
  + '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 '
  + '114131 311141 411131 211412 211214 211232 2331112').split(' ');
export const CODE128_PATTERNS = P;

/** Module widths (bar, space, bar ...) for a text in Code 128 set B, with start, checksum and stop. Quiet zones are left to the caller. */
export function code128(text: string): number[] {
  const vals = [...text].map((c) => { const v = c.charCodeAt(0) - 32; if (v < 0 || v > 94) throw new Error('Only plain letters, digits and - can be in a barcode'); return v; });
  const check = (104 + vals.reduce((a, v, i) => a + v * (i + 1), 0)) % 103;
  return [104, ...vals, check, 106].flatMap((v) => [...P[v]].map(Number));
}

/** The label as a PDF (50 x 30 mm per label, one page per copy): patient, UHID, LAB no., sample no., tests and the barcode. */
export async function buildLabelPdf(db: Db, s: Row, copies = 1): Promise<{ dataUrl: string; fileName: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: [50, 30], orientation: 'landscape' });
  const p = db.patients.find((x) => x.id === s.patientId);
  for (let c = 0; c < copies; c++) {
    if (c) doc.addPage([50, 30], 'landscape');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.text(String(p ? fullName(p) : '').slice(0, 34), 2, 3.6);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(5.6);
    doc.text(`${p?.uhid || ''}   ${p ? `${ageOf(p.dob)}/${String(p.gender || '')[0] || ''}` : ''}   ${String(s.requestNo || '')}`, 2, 6.4);
    doc.text(`${String(s.specimen || '')} · ${String(s.container || '')}`.slice(0, 52), 2, 8.9);
    // barcode: 46 mm wide area
    const mods = code128(String(s.sampleNo)); const total = mods.reduce((a, b) => a + b, 0); const w = 46 / total; let x = 2;
    mods.forEach((m, i) => { if (i % 2 === 0) doc.rect(x, 10, m * w, 10.5, 'F'); x += m * w; });
    doc.setFont('courier', 'bold'); doc.setFontSize(7.5); doc.text(String(s.sampleNo), 25, 23.4, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(5.2); doc.text(String(s.testNames || '').slice(0, 58), 2, 26.2);
    doc.text(`Coll. ${String(s.collectedAt || '').slice(0, 16).replace('T', ' ')} ${s.collectedBy ? `by ${String(s.collectedBy).slice(0, 18)}` : ''}${s.priority && s.priority !== 'Routine' ? `  ${s.priority}` : ''}`, 2, 28.6);
  }
  return { dataUrl: doc.output('datauristring'), fileName: `${s.sampleNo}-label.pdf` };
}
