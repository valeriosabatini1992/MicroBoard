'use client';
import React, { useMemo, useState } from 'react';
import { Patient, CatType } from '@/lib/types';
import { simulateLisMicro, toHl7 } from '@/lib/lisSim';
import { fmtDMY } from '@/lib/logic';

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
      <div className="exam-table-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontWeight: 700, fontSize: '13px' }}>
          Referti microbiologici ({samples.length}) <span className="lis-badge">LIS · importazione automatica (sim.)</span>
        </span>
        <span style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '11.5px', flexWrap: 'wrap' }}>
          <span className="muted">{sigCount} infezioni confermate · {posCount} positivi · {pendCount} in corso</span>
          <div className="lis-filter-group">
            {([['all', 'Tutti'], ['pos', 'Positivi'], ['pending', 'In corso'], ['neg', 'Negativi']] as const).map(([k, lbl]) => (
              <button key={k} type="button" className={`lis-filter-btn ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>
                {lbl}
              </button>
            ))}
          </div>
        </span>
      </div>

      <div className="lis-info-banner">
        <strong>Flusso LIS attivo su Letto {patient.bed} (simulazione):</strong> i referti non sono modificabili manualmente; al clinico resta solo la validazione clinica (<em>Infezione</em> vs <em>Colonizzazione</em>). Clicca su una riga per antibiogramma e messaggio HL7.
      </div>

      <div className="dense-exam-container">
        <div className="dense-row-header desktop-only">
          <div className="d-col d-date">DATA / ACC.</div>
          <div className="d-col d-site">MATERIALE</div>
          <div className="d-col d-test">ESAME</div>
          <div className="d-col d-result">ESITO / MICRORGANISMO</div>
          <div className="d-col d-cat">VALIDAZIONE CLINICA</div>
          <div className="d-col d-act">ORIGINE</div>
        </div>

        <div className="dense-row-list">
          {filtered.map(s => {
            const isPos = s.result === 'pos';
            const isNeg = s.result === 'neg';
            const isPend = s.result === 'pending';
            const isOpen = expandedId === s.id;
            const effCat = s.status === 'confirmed' ? s.cat : 'pend';
            const rowClass = isPos ? `dense-row ${effCat}` : isNeg ? 'dense-row neg' : 'dense-row pend';
            const abList = parseAb(s.ab);

            return (
              <div key={s.id} className="dense-item-wrapper">
                <div className={rowClass} onClick={() => setExpandedId(isOpen ? null : s.id)}>
                  <div className="d-col d-date font-mono">
                    <div>{fmtDMY(s.date)}</div>
                    <div className="muted" style={{ fontSize: '10px' }}>{s.accession}</div>
                  </div>

                  <div className="d-col d-site">
                    <span className="site-pill-dense">{s.site}</span>
                  </div>

                  <div className="d-col d-test desktop-only muted">{s.test}</div>

                  <div className="d-col d-result">
                    {isPos && (
                      <div className="d-res-content">
                        <strong className={`d-org-text ${effCat === 'sig' ? 'sig' : ''}`}>{s.org}</strong>
                        {s.resistanceGenes && s.resistanceGenes.length > 0 && (
                          <span className="badge mini-tag" style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca', fontWeight: 600, fontSize: '10.5px' }}>
                            PCR: {s.resistanceGenes.join(', ')}
                          </span>
                        )}
                        {s.mdro && <span className="badge mdro mini-tag">{s.mdro}</span>}
                        {s.setsTot && <span className="mini-tag muted">{s.setsPos}/{s.setsTot} set</span>}
                        {s.cfu && <span className="mini-tag muted">10^{Math.round(Math.log10(s.cfu))} UFC</span>}
                      </div>
                    )}
                    {isNeg && (
                      <div className="d-res-content">
                        <span className="badge-neg">Negativo</span>
                        <span className="muted d-label-text">{s.label || 'Nessuna crescita'}</span>
                      </div>
                    )}
                    {isPend && (
                      <div className="d-res-content">
                        <span className="badge-pend">⏳ In corso</span>
                        <span className="muted d-label-text">{s.label || 'Attesa referto LIS'}</span>
                      </div>
                    )}
                  </div>

                  <div className="d-col d-cat" onClick={e => e.stopPropagation()}>
                    {isPos ? (
                      s.status === 'confirmed' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className={`lis-cat-pill ${s.cat}`}>
                            {s.cat === 'sig' ? 'Infezione' : 'Colonizzazione'}
                          </span>
                          <button type="button" className="lis-mini-btn" onClick={() => setCats(prev => ({ ...prev, [s.id]: null }))} title="Riapri classificazione">
                            Riapri
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button type="button" className="lis-mini-btn sig" onClick={() => setCats(prev => ({ ...prev, [s.id]: 'sig' }))}>
                            Infezione
                          </button>
                          <button type="button" className="lis-mini-btn col" onClick={() => setCats(prev => ({ ...prev, [s.id]: 'col' }))}>
                            Colonizz.
                          </button>
                        </div>
                      )
                    ) : (
                      <span className="muted" style={{ fontSize: '11px' }}>—</span>
                    )}
                  </div>

                  <div className="d-col d-act">
                    <span className="lis-source-pill">LIS</span>
                  </div>
                </div>

                {isOpen && (
                  <div className="lis-detail-drawer">
                    <div className="lis-detail-meta">
                      <span><strong>Accettazione:</strong> {s.accession}</span>
                      <span><strong>Ricevuto da LIS:</strong> {s.receivedAt?.replace('T', ' ')}</span>
                      {s.bloodDrawSite && <span><strong>Prelievo:</strong> {s.bloodDrawSite}</span>}
                      {s.proposal && <span><strong>Suggerimento regole:</strong> {s.proposal.reason}</span>}
                    </div>

                    {abList.length > 0 && (
                      <div className="lis-ab-grid">
                        <span className="muted" style={{ fontSize: '11px', fontWeight: 700, marginRight: 4 }}>ANTIBIOGRAMMA:</span>
                        {abList.map((a, idx) => (
                          <span key={idx} className={`lis-ab-chip ${a.sir.toLowerCase()}`}>
                            {a.drug} <strong>{a.sir}</strong>{a.extra ? ` ${a.extra}` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    <div style={{ marginTop: 8 }}>
                      <button type="button" className="lis-mini-btn" onClick={() => setHl7Id(hl7Id === s.id ? null : s.id)}>
                        {hl7Id === s.id ? 'Nascondi messaggio HL7 ORU^R01' : 'Mostra messaggio HL7 ORU^R01'}
                      </button>
                      {hl7Id === s.id && (
                        <pre className="lis-hl7-pre">{toHl7(s, patient)}</pre>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="empty" style={{ padding: 20, textAlign: 'center' }}>Nessun referto con questo filtro.</div>
          )}
        </div>
      </div>
    </div>
  );
};
