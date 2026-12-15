'use client';
import React, { useMemo, useState } from 'react';
import { Patient } from '@/lib/types';
import { simulateRadiology } from '@/lib/lisSim';
import { fmtDMY } from '@/lib/logic';

const MOD_COLOR: Record<string, string> = { RX: '#0369a1', TC: '#7c3aed', ECO: '#0f766e', RM: '#b45309' };

export const RadiologyPanel = ({ patient }: { patient: Patient }) => {
  const reports = useMemo(() => simulateRadiology(patient), [patient]);
  const [open, setOpen] = useState<string | null>(null);
  const [mod, setMod] = useState<string>('all');
  const list = reports.filter(r => mod === 'all' || r.modality === mod);

  return (
    <div>
      <div className="exam-table-bar compact" style={{ flexWrap: 'wrap', gap: 6 }}>
        <span style={{ fontWeight: 700, fontSize: '12.5px' }}>
          Referti radiologici ({reports.length}) <span className="lis-badge">RIS · sim.</span>
          <span className="muted" style={{ fontWeight: 400, fontSize: '11px', marginLeft: 8 }}>
            Clicca una riga per il referto integrale RIS
          </span>
        </span>
        <select value={mod} onChange={e => setMod(e.target.value)} style={{ fontSize: '11.5px', padding: '1px 4px' }}>
          <option value="all">Tutte le metodiche</option>
          <option value="RX">RX</option>
          <option value="TC">TC</option>
          <option value="ECO">Ecografia</option>
          <option value="RM">RM</option>
        </select>
      </div>

      <div className="lab-scroll">
        <table className="lab-table compact">
          <thead>
            <tr>
              <th style={{ width: 46 }}>Mod.</th>
              <th style={{ width: 76 }}>Data</th>
              <th style={{ width: 190 }}>Esame</th>
              <th>Sintesi</th>
            </tr>
          </thead>
          <tbody>
            {list.map(r => {
              const isOpen = open === r.id;
              const canOpen = r.status === 'refertato';
              return (
                <React.Fragment key={r.id}>
                  <tr
                    className={canOpen ? 'lab-row' : ''}
                    onClick={() => canOpen && setOpen(isOpen ? null : r.id)}
                    style={{ opacity: canOpen ? 1 : 0.72 }}
                  >
                    <td>
                      <span className="rad-mod-pill" style={{ background: MOD_COLOR[r.modality] }}>
                        {r.modality}
                      </span>
                    </td>
                    <td className="font-mono" style={{ fontSize: '11.5px' }}>{fmtDMY(r.date)}</td>
                    <td><strong>{r.exam}</strong></td>
                    <td style={{ whiteSpace: 'normal' }}>
                      <span className={canOpen ? '' : 'muted'}>{r.summary}</span>
                      {canOpen && <span className="muted" style={{ fontSize: '10.5px', marginLeft: 6 }}>{isOpen ? '▾' : '▸'}</span>}
                    </td>
                  </tr>
                  {isOpen && canOpen && (
                    <tr className="lab-expanded">
                      <td colSpan={4} style={{ whiteSpace: 'normal', padding: '10px 14px' }}>
                        <div className="ris-full-doc">
                          <div className="ris-doc-head">
                            <div>
                              <strong>{r.exam}</strong>
                              <span className="muted" style={{ marginLeft: 8, fontSize: '11px' }}>Accettazione RIS: {r.accession}</span>
                            </div>
                            <div className="muted" style={{ fontSize: '11px' }}>
                              Validato il {fmtDMY(r.date)} {r.validatedAt.slice(11)} · {r.radiologist}
                            </div>
                          </div>
                          <div className="ris-doc-meta">
                            <div><strong>Quesito clinico:</strong> {r.indication}</div>
                            <div><strong>Tecnica:</strong> {r.technique}</div>
                          </div>
                          <div className="ris-doc-body">
                            {r.fullReport.split('\n\n').map((para, i) => (
                              <p key={i}>{para}</p>
                            ))}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {list.length === 0 && (
              <tr><td colSpan={4} className="muted" style={{ textAlign: 'center', padding: 14 }}>Nessun referto per questa metodica.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
