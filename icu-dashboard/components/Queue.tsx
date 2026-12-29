'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Clock, CheckCircle2, ArrowRight } from 'lucide-react';
import { useDashboard } from '@/lib/store';
import { CatType, Patient, Sample } from '@/lib/types';
import { fmtDMY, daysSince, isPendingCulture, isCommensal, suggest } from '@/lib/logic';
import { isLisMicroBed, simulateLisMicro } from '@/lib/lisSim';
import { loadLisCats, saveLisCat, subscribeLisCats } from '@/lib/lisCats';

interface WardSample {
  sample: Sample;
  patient: Patient;
  isLisSim: boolean;
}

export const Queue = () => {
  const { db, setPid, confirmSample } = useDashboard();
  // Stato persistito in localStorage per validazione clinica sui campioni LIS simulati (letti 1-3)
  const [lisCats, setLisCats] = useState<Record<string, CatType>>({});

  useEffect(() => {
    setLisCats(loadLisCats());
    return subscribeLisCats(setLisCats);
  }, []);

  const allWardSamples = useMemo<WardSample[]>(() => {
    const out: WardSample[] = [];
    for (const p of db.patients) {
      if (isLisMicroBed(p.bed)) {
        for (const s of simulateLisMicro(p)) {
          const override = lisCats[s.id];
          out.push({
            patient: p,
            isLisSim: true,
            sample: override ? { ...s, status: 'confirmed', cat: override } : s,
          });
        }
      } else {
        for (const s of db.samples.filter(x => x.pid === p.id)) {
          out.push({ patient: p, isLisSim: false, sample: s });
        }
      }
    }
    return out;
  }, [db.patients, db.samples, lisCats]);

  const toValidate = allWardSamples
    .filter(({ sample }) => sample.result === 'pos' && sample.status !== 'confirmed')
    .sort((a, b) => b.sample.date.localeCompare(a.sample.date));

  const inProgress = allWardSamples
    .filter(({ sample }) => isPendingCulture(sample))
    .sort((a, b) => a.sample.date.localeCompare(b.sample.date));

  const handleValidate = (item: WardSample, cat: CatType) => {
    if (item.isLisSim) {
      setLisCats(saveLisCat(item.sample.id, cat));
    } else {
      confirmSample(item.sample.id, cat);
    }
  };

  return (
    <div className="micro-feed">
      {/* Sezione 1: Nuovi positivi dal LIS da validare clinicamente */}
      <section className="micro-section-card">
        <div className="micro-sec-head">
          <div>
            <h2>Positività da validare clinicamente ({toValidate.length})</h2>
            <p className="muted">
              Referti positivi importati dal LIS in attesa di classificazione clinica (Infezione vs Colonizzazione). Nessun inserimento manuale richiesto.
            </p>
          </div>
          <span className="lis-badge">Flusso LIS</span>
        </div>

        {toValidate.length > 0 ? (
          <div className="lab-scroll">
            <table className="lab-table compact micro-aligned-table">
              <colgroup>
                <col className="mc-bed" />
                <col className="mc-pt" />
                <col className="mc-date" />
                <col className="mc-site" />
                <col className="mc-main" />
                <col className="mc-action" />
                <col className="mc-link" />
              </colgroup>
              <thead>
                <tr>
                  <th>Letto</th>
                  <th>Paziente</th>
                  <th>Data</th>
                  <th>Materiale</th>
                  <th>Microrganismo</th>
                  <th>Validazione clinica</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {toValidate.map(item => {
                  const { patient: p, sample: s } = item;
                  return (
                    <tr key={s.id}>
                      <td>
                        <button type="button" className="bed-chip-btn" onClick={() => setPid(p.id)}>
                          L{p.bed}
                        </button>
                      </td>
                      <td>
                        <strong>{p.code}</strong> <span className="muted">{p.age}{p.sex}</span>
                      </td>
                      <td className="font-mono" style={{ fontSize: '11.5px' }}>{fmtDMY(s.date)}</td>
                      <td><strong>{s.site}</strong></td>
                      <td>
                        <span className="micro-inline">
                          <strong>{s.org}</strong>
                          {s.resistanceGenes && s.resistanceGenes.length > 0 && (
                            <span className="sp-pill pos">PCR: {s.resistanceGenes.join(', ')}</span>
                          )}
                          {s.mdro && <span className="badge mdro mini-tag">{s.mdro}</span>}
                          {s.cfu && <span className="muted">10<sup>{Math.round(Math.log10(s.cfu))}</sup> UFC</span>}
                        </span>
                      </td>
                      <td>
                        {(() => {
                          const prop = s.proposal || suggest(s);
                          const allowCon = isCommensal(s.org) || prop?.cat === 'con';
                          const opts: { k: CatType; lbl: string }[] = [
                            { k: 'sig', lbl: 'Infezione' },
                            { k: 'col', lbl: 'Colonizz.' },
                            ...(allowCon ? [{ k: 'con' as const, lbl: 'Contaminante' }] : []),
                          ];
                          return (
                            <span className="micro-inline">
                              {opts.map(o => {
                                const isSugg = prop?.cat === o.k;
                                return (
                                  <button
                                    key={o.k}
                                    type="button"
                                    className={`lis-mini-btn ${o.k} ${isSugg ? 'suggested' : ''}`}
                                    title={isSugg && prop?.reason ? `Suggerito dal sistema: ${prop.reason}` : o.lbl}
                                    onClick={() => handleValidate(item, o.k)}
                                  >
                                    {isSugg ? '★ ' : ''}{o.lbl}
                                  </button>
                                );
                              })}
                            </span>
                          );
                        })()}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button type="button" className="link-inline" onClick={() => setPid(p.id)}>
                          Scheda <ArrowRight size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="micro-empty-inline">
            <CheckCircle2 size={16} color="#16a34a" />
            <span>Tutte le positività arrivate dal LIS risultano già validate clinicamente.</span>
          </div>
        )}
      </section>

      {/* Sezione 2: Colturali in incubazione (sola lettura LIS) */}
      <section className="micro-section-card">
        <div className="micro-sec-head">
          <div>
            <h2>Colturali in incubazione ({inProgress.length})</h2>
            <p className="muted">
              Monitoraggio automatico in sola lettura: gli esiti si aggiornano alla ricezione del referto dal LIS.
            </p>
          </div>
          <span className="lis-badge">Sola lettura · LIS</span>
        </div>

        {inProgress.length > 0 ? (
          <div className="lab-scroll">
            <table className="lab-table compact micro-aligned-table">
              <colgroup>
                <col className="mc-bed" />
                <col className="mc-pt" />
                <col className="mc-date" />
                <col className="mc-site" />
                <col className="mc-main" />
                <col className="mc-action" />
                <col className="mc-link" />
              </colgroup>
              <thead>
                <tr>
                  <th>Letto</th>
                  <th>Paziente</th>
                  <th>Prelievo</th>
                  <th>Materiale</th>
                  <th>Esame / Note</th>
                  <th>Stato LIS</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {inProgress.map(({ patient: p, sample: s }) => {
                  const days = daysSince(s.date);
                  const waitLabel = days === 0 ? 'Prelevato oggi' : days === 1 ? 'In incubazione · 24h' : `In incubazione · ${days} gg`;
                  return (
                    <tr key={s.id}>
                      <td>
                        <button type="button" className="bed-chip-btn" onClick={() => setPid(p.id)}>
                          L{p.bed}
                        </button>
                      </td>
                      <td>
                        <strong>{p.code}</strong> <span className="muted">{p.age}{p.sex}</span>
                      </td>
                      <td className="font-mono" style={{ fontSize: '11.5px' }}>{fmtDMY(s.date)}</td>
                      <td><strong>{s.site}</strong></td>
                      <td className="muted">{s.test}{s.label ? ` · ${s.label}` : ''}</td>
                      <td>
                        <span className="lis-wait-pill">
                          <Clock size={11} /> {waitLabel}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button type="button" className="link-inline" onClick={() => setPid(p.id)}>
                          Scheda <ArrowRight size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="micro-empty-inline">
            <CheckCircle2 size={16} color="#16a34a" />
            <span>Nessun esame colturale in incubazione al momento.</span>
          </div>
        )}
      </section>
    </div>
  );
};
