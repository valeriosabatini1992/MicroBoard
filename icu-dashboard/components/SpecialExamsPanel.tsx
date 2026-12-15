'use client';
import React, { useMemo, useState } from 'react';
import { Patient } from '@/lib/types';
import { simulateInfectiousLab, InfectiousLabResult } from '@/lib/lisSim';
import { fmtDMY } from '@/lib/logic';

const GROUPS: InfectiousLabResult['group'][] = [
  'Marcatori fungini',
  'Sierologia e virologia',
  'Antigeni urinari',
];

export const SpecialExamsPanel = ({ patient }: { patient: Patient }) => {
  const results = useMemo(() => simulateInfectiousLab(patient), [patient]);
  const [groupFilter, setGroupFilter] = useState<'all' | InfectiousLabResult['group']>('all');
  const [onlyPos, setOnlyPos] = useState(false);

  const visibleGroups = GROUPS.filter(g => groupFilter === 'all' || groupFilter === g);
  const posCount = results.filter(r => r.interp === 'pos').length;

  return (
    <div>
      <div className="exam-table-bar compact" style={{ flexWrap: 'wrap', gap: 6 }}>
        <span style={{ fontWeight: 700, fontSize: '12.5px' }}>
          Diagnostica infettivologica di laboratorio ({results.length}) <span className="lis-badge">LIS · sim.</span>
        </span>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '11.5px', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}>
            <input type="checkbox" checked={onlyPos} onChange={e => setOnlyPos(e.target.checked)} />
            Solo positivi ({posCount})
          </label>
          <select value={groupFilter} onChange={e => setGroupFilter(e.target.value as 'all' | InfectiousLabResult['group'])} style={{ fontSize: '11.5px', padding: '1px 4px' }}>
            <option value="all">Tutte le sezioni</option>
            {GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </span>
      </div>

      <div className="lab-scroll">
        <table className="lab-table compact">
          <thead>
            <tr>
              <th>Data</th>
              <th>Esame</th>
              <th>Valore</th>
              <th>Cut-off / Rif.</th>
              <th>Esito</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {visibleGroups.map(g => {
              const rows = results.filter(r => r.group === g && (!onlyPos || r.interp === 'pos'));
              if (!rows.length) return null;
              return (
                <React.Fragment key={g}>
                  <tr className="lab-group"><td colSpan={6}>{g}</td></tr>
                  {rows.map(r => (
                    <tr key={r.id}>
                      <td className="font-mono" style={{ fontSize: '11.5px' }}>{fmtDMY(r.date)}</td>
                      <td><strong>{r.test}</strong></td>
                      <td>
                        <span className={`sp-val ${r.interp}`}>
                          {r.value}{r.unit ? ` ${r.unit}` : ''}
                        </span>
                      </td>
                      <td className="muted">{r.ref || '—'}</td>
                      <td><span className={`sp-pill ${r.interp}`}>{r.interp === 'pos' ? 'Positivo' : 'Negativo'}</span></td>
                      <td className="muted" style={{ whiteSpace: 'normal', maxWidth: 260 }}>{r.comment || '—'}</td>
                    </tr>
                  ))}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
