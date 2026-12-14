'use client';
import React, { useMemo, useState } from 'react';
import { Patient } from '@/lib/types';
import { simulateRadiology } from '@/lib/lisSim';
import { fmtDMY } from '@/lib/logic';

const MOD_COLOR: Record<string, string> = { RX: '#0369a1', TC: '#7c3aed', ECO: '#0f766e', RM: '#b45309' };

export const RadiologyPanel = ({ patient }: { patient: Patient }) => {
  const reports = useMemo(() => simulateRadiology(patient), [patient]);
  const [open, setOpen] = useState<string | null>(reports.find(r => r.status === 'refertato')?.id ?? null);
  const [mod, setMod] = useState<string>('all');
  const list = reports.filter(r => mod === 'all' || r.modality === mod);

  return (
    <div>
      <div className="exam-table-bar">
        <span style={{ fontWeight: 700, fontSize: '13px' }}>
          Referti radiologici ({reports.length}) <span className="lis-badge">RIS · simulazione</span>
        </span>
        <select value={mod} onChange={e => setMod(e.target.value)} style={{ fontSize: '11.5px' }}>
          <option value="all">Tutte le metodiche</option>
          <option value="RX">RX</option>
          <option value="TC">TC</option>
          <option value="ECO">Ecografia</option>
          <option value="RM">RM</option>
        </select>
      </div>
      <div className="rad-list">
        {list.map(r => {
          const isOpen = open === r.id;
          return (
            <div key={r.id} className={`rad-item ${isOpen ? 'open' : ''}`}>
              <button type="button" className="rad-head" onClick={() => setOpen(isOpen ? null : r.id)} disabled={r.status !== 'refertato'}>
                <span className="rad-mod" style={{ background: MOD_COLOR[r.modality] }}>{r.modality}</span>
                <span className="rad-date">{fmtDMY(r.date)}</span>
                <span className="rad-exam">{r.exam}</span>
                <span className="rad-concl muted">{r.status === 'refertato' ? r.conclusion : 'Esame eseguito · in attesa di referto'}</span>
              </button>
              {isOpen && r.status === 'refertato' && (
                <div className="rad-body">
                  <p><strong>Reperti:</strong> {r.findings}</p>
                  <p><strong>Conclusioni:</strong> {r.conclusion}</p>
                  <p className="muted" style={{ fontSize: 11 }}>Refertato da {r.radiologist} · {fmtDMY(r.date)}</p>
                </div>
              )}
            </div>
          );
        })}
        {list.length === 0 && <div className="empty" style={{ padding: 24, textAlign: 'center' }}>Nessun referto per questa metodica.</div>}
      </div>
    </div>
  );
};
