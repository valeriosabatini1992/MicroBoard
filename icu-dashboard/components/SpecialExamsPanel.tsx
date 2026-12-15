'use client';
import React, { useMemo, useState } from 'react';
import { Patient, AntibioticTherapy } from '@/lib/types';
import { simulateSpecial, SpecialResult } from '@/lib/lisSim';
import { fmtDMY } from '@/lib/logic';

const GROUPS: SpecialResult['group'][] = ['TDM', 'Marcatori fungini', 'Sierologia e virologia', 'Antigeni urinari'];

const INTERP_LABEL: Record<SpecialResult['interp'], string> = {
  ok: 'In target',
  alto: 'Sovradosato',
  basso: 'Sottodosato',
  pos: 'Positivo',
  neg: 'Negativo',
};

export const SpecialExamsPanel = ({ patient, antibiotics }: { patient: Patient; antibiotics: AntibioticTherapy[] }) => {
  const results = useMemo(() => simulateSpecial(patient, antibiotics), [patient, antibiotics]);
  const [groupFilter, setGroupFilter] = useState<'all' | SpecialResult['group']>('all');
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  const visibleGroups = GROUPS.filter(g => groupFilter === 'all' || groupFilter === g);

  const alertCount = results.filter(r => r.interp === 'alto' || r.interp === 'basso' || r.interp === 'pos').length;

  return (
    <div>
      <div className="exam-table-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontWeight: 700, fontSize: '13px' }}>
          TDM, marcatori fungini e sierologia ({results.length}) <span className="lis-badge">LIS · simulazione</span>
        </span>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '11.5px', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <input type="checkbox" checked={onlyAlerts} onChange={e => setOnlyAlerts(e.target.checked)} />
            Solo positivi / fuori target ({alertCount})
          </label>
          <select value={groupFilter} onChange={e => setGroupFilter(e.target.value as 'all' | SpecialResult['group'])} style={{ fontSize: '11.5px' }}>
            <option value="all">Tutte le sezioni</option>
            {GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </span>
      </div>

      <div className="lab-scroll">
        <table className="lab-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Esame</th>
              <th>Valore</th>
              <th>Target / Rif.</th>
              <th>Esito</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {visibleGroups.map(g => {
              const rows = results.filter(r => r.group === g && (!onlyAlerts || r.interp === 'alto' || r.interp === 'basso' || r.interp === 'pos'));
              if (!rows.length) return null;
              return (
                <React.Fragment key={g}>
                  <tr className="lab-group"><td colSpan={6}>{g}</td></tr>
                  {rows.map(r => (
                    <tr key={r.id}>
                      <td className="font-mono" style={{ fontSize: '12px' }}>{fmtDMY(r.date)}</td>
                      <td><strong>{r.test}</strong></td>
                      <td>
                        <span className={`sp-val ${r.interp}`}>
                          {r.value}{r.unit ? ` ${r.unit}` : ''}
                        </span>
                      </td>
                      <td className="muted">{r.ref || '—'}</td>
                      <td><span className={`sp-pill ${r.interp}`}>{INTERP_LABEL[r.interp]}</span></td>
                      <td className="muted" style={{ whiteSpace: 'normal', maxWidth: 280 }}>{r.comment || '—'}</td>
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
