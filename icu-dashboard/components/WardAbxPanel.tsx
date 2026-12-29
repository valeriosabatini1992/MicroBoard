'use client';
import React, { useMemo, useState } from 'react';
import { Pill, AlertTriangle, ArrowRight } from 'lucide-react';
import { useDashboard } from '@/lib/store';
import { compareBeds, fmtDMY, icuDay } from '@/lib/logic';

export const WardAbxPanel = () => {
  const { db, setPid } = useDashboard();
  const [onlyLong, setOnlyLong] = useState(false);

  const rows = useMemo(() => {
    const active = (db.antibiotics || []).filter(a => a.status === 'active');
    return active
      .map(a => {
        const patient = db.patients.find(p => p.id === a.pid);
        if (!patient) return null;
        const days = icuDay(a.startDate);
        return { abx: a, patient, days, isLong: days > 7 };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.days - a.days || compareBeds(a.patient.bed, b.patient.bed));
  }, [db.antibiotics, db.patients]);

  const longCount = rows.filter(r => r.isLong).length;
  const visible = onlyLong ? rows.filter(r => r.isLong) : rows;

  return (
    <div className="micro-feed">
      <section className="micro-section-card">
        <div className="micro-sec-head">
          <div>
            <h2>Terapie antibiotiche attive ({rows.length})</h2>
            <p className="muted">
              Ordinate per durata. Le terapie oltre i 7 giorni sono evidenziate per rivalutazione.
            </p>
          </div>
          <div className="quiet-seg-group">
            <button
              type="button"
              className={`quiet-seg-btn ${!onlyLong ? 'active' : ''}`}
              onClick={() => setOnlyLong(false)}
            >
              Tutte <span>{rows.length}</span>
            </button>
            <button
              type="button"
              className={`quiet-seg-btn ${onlyLong ? 'active' : ''}`}
              onClick={() => setOnlyLong(true)}
            >
              &gt; 7 giorni <span>{longCount}</span>
            </button>
          </div>
        </div>

        {visible.length > 0 ? (
          <div className="lab-scroll">
            <table className="lab-table compact">
              <thead>
                <tr>
                  <th>Letto</th>
                  <th>Paziente</th>
                  <th>Farmaco</th>
                  <th>Dose / Via</th>
                  <th>Inizio</th>
                  <th>Durata</th>
                  <th>Indicazione</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ abx, patient, days, isLong }) => (
                  <tr key={abx.id} className={isLong ? 'row-warn-soft' : ''}>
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
                        <Pill size={13} color={isLong ? '#b45309' : '#0f766e'} />
                        <strong>{abx.drug}</strong>
                      </span>
                    </td>
                    <td>{abx.dosage} <span className="muted">· {abx.route}</span></td>
                    <td className="font-mono" style={{ fontSize: '11.5px' }}>{fmtDMY(abx.startDate)}</td>
                    <td>
                      <span className={`duration-pill ${isLong ? 'warn' : 'ok'}`}>
                        {isLong && <AlertTriangle size={11} />}
                        G{days}
                      </span>
                    </td>
                    <td className="muted">{abx.indication || '—'}</td>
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
          <div className="radar-empty">
            {onlyLong ? 'Nessuna terapia antibiotica attiva oltre i 7 giorni.' : 'Nessuna terapia antibiotica attiva registrata.'}
          </div>
        )}
      </section>
    </div>
  );
};
