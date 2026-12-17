'use client';
import React, { useMemo, useState } from 'react';
import { Patient, CatType } from '@/lib/types';
import { simulateLisMicro, toHl7 } from '@/lib/lisSim';
import { fmtDMY, isCommensal, suggest } from '@/lib/logic';

type FilterType = 'all' | 'pos' | 'pending' | 'neg';

const parseAb = (ab?: string) =>
  (ab || '')
    .split('·')
    .map(x => x.trim())
    .filter(Boolean)
    .map(entry => {
      const m = entry.match(/^(.+?)\s+([SIR])(\s*\(.*\))?$/);
      if (!m) return { drug: entry, sir: '', extra: '' };
      return { drug: m[1], sir: m[2], extra: (m[3] || '').trim() };
    });

export const LisMicroPanel = ({ patient }: { patient: Patient }) => {
  const initial = useMemo(() => simulateLisMicro(patient), [patient]);
  const [cats, setCats] = useState<Record<string, CatType | null>>({});
  const [filter, setFilter] = useState<FilterType>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [hl7Id, setHl7Id] = useState<string | null>(null);

  const samples = useMemo(
    () =>
      initial.map(s => {
        if (s.id in cats) {
          const c = cats[s.id];
          return { ...s, status: c ? ('confirmed' as const) : ('pending' as const), cat: c };
        }
        return s;
      }),
    [initial, cats]
  );

  const filtered = samples.filter(s => filter === 'all' || s.result === filter);
  const posCount = samples.filter(s => s.result === 'pos').length;
  const sigCount = samples.filter(s => s.result === 'pos' && s.cat === 'sig').length;
  const pendCount = samples.filter(s => s.result === 'pending').length;

  return (
    <div>
      <div className="exam-table-bar compact" style={{ flexWrap: 'wrap', gap: 6 }}>
        <span style={{ fontWeight: 700, fontSize: '12.5px' }}>
          Referti microbiologici ({samples.length}) <span className="lis-badge">LIS · auto (sim.)</span>
          <span className="muted" style={{ fontWeight: 400, fontSize: '11px', marginLeft: 8 }}>
            Clicca una riga per antibiogramma e HL7
          </span>
        </span>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '11px', flexWrap: 'wrap' }}>
          <span className="muted">{sigCount} infezioni · {posCount} pos · {pendCount} in corso</span>
          <div className="lis-filter-group">
            {([['all', 'Tutti'], ['pos', 'Positivi'], ['pending', 'In corso'], ['neg', 'Negativi']] as const).map(([k, lbl]) => (
              <button key={k} type="button" className={`lis-filter-btn ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>
                {lbl}
              </button>
            ))}
          </div>
        </span>
      </div>

      <div className="lab-scroll">
        <table className="lab-table compact">
          <thead>
            <tr>
              <th>Data</th>
              <th>Materiale</th>
              <th>Esame</th>
              <th>Microrganismo / Esito</th>
              <th>Validazione clinica</th>
              <th>Origine</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(s => {
              const isPos = s.result === 'pos';
              const isNeg = s.result === 'neg';
              const isPend = s.result === 'pending';
              const isOpen = expandedId === s.id;
              const abList = parseAb(s.ab);

              return (
                <React.Fragment key={s.id}>
                  <tr className="lab-row" onClick={() => setExpandedId(isOpen ? null : s.id)}>
                    <td className="font-mono" style={{ fontSize: '11.5px' }}>{fmtDMY(s.date)}</td>
                    <td><strong>{s.site}</strong></td>
                    <td className="muted">{s.test}</td>
                    <td>
                      {isPos && (
                        <span className="micro-inline">
                          <strong style={{ color: s.cat === 'sig' ? '#be123c' : '#0f172a' }}>{s.org}</strong>
                          {s.resistanceGenes && s.resistanceGenes.length > 0 && (
                            <span className="sp-pill pos">PCR: {s.resistanceGenes.join(', ')}</span>
                          )}
                          {s.mdro && <span className="badge mdro mini-tag">{s.mdro}</span>}
                          {s.setsTot && <span className="muted">{s.setsPos}/{s.setsTot} set</span>}
                          {s.cfu && <span className="muted">10^{Math.round(Math.log10(s.cfu))} UFC</span>}
                        </span>
                      )}
                      {isNeg && (
                        <span className="micro-inline">
                          <span className="sp-pill neg">Negativo</span>
                          {s.label && <span className="muted">{s.label}</span>}
                        </span>
                      )}
                      {isPend && (
                        <span className="micro-inline">
                          <span className="sp-pill pend-solid">In corso</span>
                          {s.label && <span className="muted">{s.label}</span>}
                        </span>
                      )}
                    </td>
                    <td onClick={e => e.stopPropagation()}>
                      {isPos ? (() => {
                        const prop = s.proposal || suggest(s);
                        const allowCon = isCommensal(s.org) || prop?.cat === 'con' || s.cat === 'con';
                        if (s.status === 'confirmed') {
                          const catLabel = s.cat === 'sig' ? 'Infezione' : s.cat === 'con' ? 'Contaminante' : 'Colonizzazione';
                          return (
                            <span className="micro-inline">
                              <span className={`lis-cat-pill ${s.cat}`}>{catLabel}</span>
                              <button type="button" className="lis-mini-btn" onClick={() => setCats(prev => ({ ...prev, [s.id]: null }))}>
                                Riapri
                              </button>
                            </span>
                          );
                        }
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
                                  onClick={() => setCats(prev => ({ ...prev, [s.id]: o.k }))}
                                >
                                  {isSugg ? '★ ' : ''}{o.lbl}
                                </button>
                              );
                            })}
                          </span>
                        );
                      })() : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td><span className="lis-source-pill">LIS</span></td>
                  </tr>

                  {isOpen && (
                    <tr className="lab-expanded">
                      <td colSpan={6} style={{ whiteSpace: 'normal', padding: '6px 10px' }}>
                        <div className="lis-detail-meta">
                          <span><strong>Accettazione:</strong> {s.accession}</span>
                          <span><strong>Ricevuto:</strong> {s.receivedAt?.replace('T', ' ')}</span>
                          {s.bloodDrawSite && <span><strong>Prelievo:</strong> {s.bloodDrawSite}</span>}
                          {s.proposal && <span><strong>Regola clinica:</strong> {s.proposal.reason}</span>}
                        </div>
                        {abList.length > 0 && (
                          <div className="lis-ab-grid">
                            <span className="muted" style={{ fontSize: '10.5px', fontWeight: 700, marginRight: 4 }}>ANTIBIOGRAMMA:</span>
                            {abList.map((a, idx) => (
                              <span key={idx} className={`lis-ab-chip ${a.sir.toLowerCase()}`}>
                                {a.drug} <strong>{a.sir}</strong>{a.extra ? ` ${a.extra}` : ''}
                              </span>
                            ))}
                          </div>
                        )}
                        <div style={{ marginTop: 6 }}>
                          <button type="button" className="lis-mini-btn" onClick={() => setHl7Id(hl7Id === s.id ? null : s.id)}>
                            {hl7Id === s.id ? 'Nascondi HL7 ORU^R01' : 'Mostra HL7 ORU^R01'}
                          </button>
                          {hl7Id === s.id && <pre className="lis-hl7-pre">{toHl7(s, patient)}</pre>}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {filtered.length === 0 && (
              <tr><td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 14 }}>Nessun referto con questo filtro.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
