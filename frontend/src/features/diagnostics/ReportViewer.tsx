"use client";

import React, { useEffect, useMemo, useRef } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { useFile } from '@/data/files';
import { downloadPdf } from '@/data/prescriptionPdf';

/** A "data:application/pdf;base64,..." string as a Blob, made at once (no fetch), so the viewer opens without a pop-up blocker. */
function blobOf(dataUrl: string): Blob | null {
  try {
    const [head, body] = dataUrl.split(','); const bin = atob(body || ''); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: (head.match(/data:([^;]+)/) || [])[1] || 'application/pdf' });
  } catch { return null; }
}

/** Shows a saved report PDF inside the page, with Download and Print. Used by the lab / radiology desks and the doctor's Test Results. */
export default function ReportViewer({ dataUrl, fileName, title, onClose, onPrinted }: { dataUrl: string; fileName: string; title: string; onClose: () => void; onPrinted?: () => void }) {
  const { data, error } = useFile(dataUrl);
  const url = useMemo(() => { const b = data ? blobOf(data) : null; return b ? URL.createObjectURL(b) : ''; }, [data]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const frame = useRef<HTMLIFrameElement>(null);
  const print = () => {
    try { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); } catch { window.open(url, '_blank'); }
    onPrinted?.();
  };
  return (
    <div className="fixed inset-0 z-[110] flex items-start justify-center bg-black/50 p-4 pt-8" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={title} className="ecl ecl-opv flex flex-col" style={{ width: 960, height: 'calc(100vh - 80px)' }} data-testid="report-viewer">
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{title}</h2>
          <span className="flex items-center gap-2 ml-auto" style={{ marginRight: 10 }}>
            <button type="button" className="inv-top" onClick={() => downloadPdf(dataUrl, fileName)} data-testid="report-download"><Download size={13} style={{ display: 'inline', marginRight: 4 }} />Download</button>
            <button type="button" className="inv-top" onClick={print} disabled={!url} data-testid="report-print"><Printer size={13} style={{ display: 'inline', marginRight: 4 }} />Print</button>
          </span>
          <button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid="report-close"><X size={14} strokeWidth={3} /></button></div>
        {url ? <iframe ref={frame} src={url} title={title} style={{ flex: 1, width: '100%', border: 0, background: '#525659' }} data-testid="report-frame" />
          : !data && !error ? <p className="p-6 text-sm" data-testid="report-loading">Loading the file...</p>
          : <p className="p-6 text-sm" style={{ color: '#c62828' }}>{error || 'This report file cannot be opened. Make the final report again.'}</p>}
      </div>
    </div>
  );
}
