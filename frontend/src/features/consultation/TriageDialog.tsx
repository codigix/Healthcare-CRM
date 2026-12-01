"use client";

import React from 'react';
import { X } from 'lucide-react';

const BAND = ['#f08a80', '#f6a43a', '#f2e13a', '#79c844', '#2da3ee'];

/** "Triage Color": the adult triage score (TEWS) table and the discriminator list, as in eClinic. */
export default function TriageDialog({ onClose, score, color }: { onClose: () => void; score?: number | string; color?: string }) {
  const cell = (t: string, bg = '#fff') => <td style={{ background: bg, textAlign: 'center', border: '1px solid #8fb4d9', padding: '3px 4px' }}>{t}</td>;
  const head = (t: string) => <td style={{ background: '#1e9bea', color: '#fff', fontWeight: 600, textAlign: 'center', border: '1px solid #8fb4d9', padding: '3px 4px' }}>{t}</td>;
  const g = '#d8f0c8', y = '#bfe6a8';
  const rows: [string, string[]][] = [
    ['Mobility', ['', '', '', 'Walking', 'With Help', 'Stretcher/Immobile', '']],
    ['RR', ['', 'less than 9', '', '9-14', '15-20', '21-29', 'more than 29']],
    ['HR', ['', 'less than 41', '41-50', '51-100', '101-110', '111-129', 'more than 129']],
    ['SBP', ['less than 71', '71-80', '81-100', '101-199', '', 'more than 199', '']],
    ['Temp', ['', 'Cold OR Confused Under 35', '', '35-38.4', '', 'Hot OR Over 38.4', '']],
    ['AVPU', ['', 'Confused', '', 'Alert', 'Reacts to Voice', 'Reacts to Pain', 'Unresponsive']],
    ['Trauma', ['', '', '', 'No', 'Yes', '', '']],
  ];
  return (
    <div className="fixed inset-0 z-[96] flex items-start justify-center bg-black/40 p-4 pt-16 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Triage Color" className="ecl-opv" style={{ width: 700 }} data-testid="triage-dialog">
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>Triage Color</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid="triage-close"><X size={14} strokeWidth={3} /></button></div>
        <div style={{ padding: 14, maxHeight: '70vh', overflow: 'auto', fontSize: 12 }}>
          {score !== undefined && score !== '' && <p style={{ marginBottom: 8 }}>This visit: score <b>{score}</b>{color ? <> · <b style={{ color: '#000', background: BAND[['RED', 'ORANGE', 'YELLOW', 'GREEN'].indexOf(color)] || '#ddd', padding: '1px 8px' }}>{color}</b></> : null}</p>}
          <p style={{ fontSize: 14, marginBottom: 6 }}>Adult Triage Score (TEWS)</p>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}><tbody>
            <tr>{head('')}{['3', '2', '1', '0', '1', '2', '3'].map((n, i) => <React.Fragment key={i}>{head(n)}</React.Fragment>)}{head('')}</tr>
            {rows.map(([k, vals]) => <tr key={k}>{head(k)}{vals.map((v, i) => <React.Fragment key={i}>{cell(v, v ? (i >= 3 && i <= 3 ? g : i > 3 ? y : '#fde0d6') : '#e7ebf0')}</React.Fragment>)}{head(k)}</tr>)}
          </tbody></table>
          <p style={{ fontSize: 14, margin: '14px 0 6px' }}>Discriminator List</p>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}><tbody>
            <tr>{head('COLOUR')}<td style={{ background: '#f08a80', textAlign: 'center', fontWeight: 600, border: '1px solid #999' }}>RED</td><td style={{ background: '#f6a43a', textAlign: 'center', fontWeight: 600, border: '1px solid #999' }}>ORANGE</td><td style={{ background: '#f2e13a', textAlign: 'center', fontWeight: 600, border: '1px solid #999' }}>YELLOW</td><td style={{ background: '#79c844', textAlign: 'center', fontWeight: 600, border: '1px solid #999' }}>GREEN</td><td style={{ background: '#2da3ee', textAlign: 'center', fontWeight: 600, border: '1px solid #999' }}>BLUE</td></tr>
            <tr>{head('TEWS')}{['7 or more', '5-6', '3-4', '0-2', 'DEAD'].map((t, i) => <td key={t} style={{ background: BAND[i], textAlign: 'center', border: '1px solid #999' }}>{t}</td>)}</tr>
            <tr>{head('Target time to treat')}{['Immediate', 'less than 10 mins', 'less than 60 mins', 'less than 240 mins', ''].map((t, i) => <td key={i} style={{ background: BAND[i], textAlign: 'center', border: '1px solid #999' }}>{t}</td>)}</tr>
          </tbody></table>
        </div>
      </div>
    </div>
  );
}
