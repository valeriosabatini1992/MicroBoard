'use client';
import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, ArrowRight } from 'lucide-react';
import { useDashboard } from '@/lib/store';
import { compareBeds, fmtDMY, icuDay } from '@/lib/logic';

function isDeviceLong(type: string, days: number): boolean {
  const t = type.toUpperCase();
  if (t.includes('CV') && !t.includes('CVC')) return days > 7;
  if (t.includes('CVC') || t.includes('PICC') || t.includes('ART')) return days > 10;
  return days > 14;
}

export const WardDevicesPanel = () => {
  const { db, setPid } = useDashboard();
  const [filterType, setFilterType] = useState<string>('ALL');

  const rows = useMemo(() => {
    const active = (db.devices || []).filter(d => !d.removalDate);
    return active
      .map(d => {
        const patient = db.patients.find(p => p.id === d.pid);
        if (!patient) return null;
        const days = icuDay(d.insertionDate);
        return { device: d, patient, days, isLong: isDeviceLong(d.type, days) };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.days - a.days || compareBeds(a.patient.bed, b.patient.bed));
  }, [db.devices, db.patients]);

  const types = useMemo(() => Array.from(new Set(rows.map(r => r.device.type))).sort(), [rows]);
  const visible = filterType === 'ALL' ? rows : rows.filter(r => r.device.type === filterType);
  const longCount = rows.filter(r => r.isLong).length;

  return (
    <div className="micro-feed">
      <section className="micro-section-card">
        <div className="micro-sec-head">
          <div>
            <h2>Presidi invasivi in situ ({rows.length})</h2>
            <p className="muted">
              Ordinati per permanenza. {longCount > 0 ? `${longCount} presidi oltre soglia consigliata (CV > 7 gg, accessi vascolari > 10 gg).` : 'Tutti i presidi entro soglia.'}
            </p>
          </div>
          <div className="quiet-seg-group" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`quiet-seg-btn ${filterType === 'ALL' ? 'active' : ''}`}
              onClick={() => setFilterType('ALL')}
            >
              Tutti <span>{rows.length}</span>
            </button>
            {types.map(t => (
              <button
                key={t}
                type="button"
                className={`quiet-seg-btn ${filterType === t ? 'active' : ''}`}
                onClick={() => setFilterType(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {visible.length > 0 ? (
          <div className="lab-scroll">
            <table className="lab-table compact">
              <thead>
                <tr>
                  <th>Letto</th>
                  <th>Paziente</th>
                  <th>Presidio</th>
                  <th>Inserimento</th>
                  <th>Permanenza</th>
                  <th>Stato</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ device, patient, days, isLong }) => (
                  <tr key={device.id} className={isLong ? 'row-warn-soft' : ''}>
                    <td>
                      <button type="button" className="bed-chip-btn" onClick={() => setPid(patient.id)}>
                        L{patient.bed}
                      </button>
                    </td>
                    <td>
                      <strong>{patient.code}</strong> <span className="muted">{patient.age}{patient.sex}</span>
                    </td>
                    <td>
                      <span className="micro-inline">
                        <Activity size={13} color={isLong ? '#b45309' : '#475569'} />
                        <strong>{device.type}</strong>
                      </span>
                    </td>
                    <td className="font-mono" style={{ fontSize: '11.5px' }}>{fmtDMY(device.insertionDate)}</td>
                    <td>
                      <span className={`duration-pill ${isLong ? 'warn' : 'ok'}`}>
                        {isLong && <AlertTriangle size={11} />}
                        G{days}
                      </span>
                    </td>
                    <td className="muted">{isLong ? 'Da rivalutare' : 'In sede'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button type="button" className="link-inline" onClick={() => setPid(patient.id)}>
                        Scheda <ArrowRight size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="radar-empty">Nessun presidio registrato per il filtro selezionato.</div>
        )}
      </section>
    </div>
  );
};
