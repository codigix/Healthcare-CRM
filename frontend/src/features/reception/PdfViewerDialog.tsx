"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Printer, RotateCw, X } from 'lucide-react';
import { downloadPdf, printPdf } from '@/data/prescriptionPdf';
import type { BuiltDoc } from '@/data/patientPdf';

/** The "Patient Information" viewer: blue header, dark toolbar (name, page, refresh, download, print) and the PDF below. */
export default function PdfViewerDialog({ docName, build, onClose }: { docName: string; build: () => Promise<BuiltDoc>; onClose: () => void }) {
  const [doc, setDoc] = useState<BuiltDoc | null>(null); const [url, setUrl] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(true);
  const load = useCallback(() => { setBusy(true); setErr(''); build().then((d) => { setDoc(d); setUrl((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(d.blob); }); }).catch(() => setErr('The document could not be created.')).finally(() => setBusy(false)); }, [build]);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => { window.removeEventListener('keydown', k); }; }, [onClose]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-3 pt-4 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Patient Information" className="ecl-viewer" data-testid="pdf-viewer">
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>Patient Information</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid="viewer-close"><X size={14} strokeWidth={3} /></button></div>
        <div className="ecl-viewer-bar"><span className="font-semibold">{docName}</span><span>1/1</span>
          <span className="flex items-center gap-4">
            <button type="button" onClick={load} title="Refresh" data-testid="viewer-refresh"><RotateCw size={16} /></button>
            <button type="button" onClick={() => doc && downloadPdf(doc.dataUrl, doc.fileName)} title="Download" data-testid="viewer-download" disabled={!doc}><Download size={16} /></button>
            <button type="button" onClick={() => doc && printPdf(doc.dataUrl)} title="Print" data-testid="viewer-print" disabled={!doc}><Printer size={16} /></button>
          </span></div>
        <div className="ecl-viewer-body">
          {busy && <p className="text-white/70 text-sm text-center pt-16">Preparing the document...</p>}
          {err && <p className="text-red-300 text-sm text-center pt-16" role="alert">{err}</p>}
          {!busy && url && <iframe key={url} src={`${url}#toolbar=0&navpanes=0&scrollbar=0&zoom=page-fit`} title={docName} data-testid="viewer-frame" />}
        </div>
      </div>
    </div>
  );
}
