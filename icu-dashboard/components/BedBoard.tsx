'use client';
import React from 'react';
import { Wind, AlertTriangle, Pill, ShieldAlert } from 'lucide-react';
import { useDashboard } from '@/lib/store';
import { CatType, Sample } from '@/lib/types';
import { BEDS, daysSince } from '@/lib/logic';
import { isLisMicroBed, simulateLisMicro } from '@/lib/lisSim';

export const BedBoard = () => {
  const { db, ui, setPid } = useDashboard();

  const getEffectiveCat = (s: Sample): CatType | 'pend' => {
    return s.status === 'confirmed' ? (s.cat as CatType) : 'pend';
  };

  const bedCards = Array.from({ length: BEDS }, (_, i) => {
    const n = i + 1;
    const p = db.patients.find(x => x.bed === n);

    if (!p) {
      return (
        <button
          key={`bed-${n}`}
          type="button"
          className="bed free"
          onClick={() => document.dispatchEvent(new CustomEvent('open-admit-modal', { detail: { bed: n } }))}
        >
          <span className="bed-head">
            <span className="bed-no">Letto {n}</span>
            <span className="bed-free-pill">Libero</span>
          </span>
          <span className="free-a">+ Assegna paziente</span>
        </button>
      );
    }

    const bedSamples = isLisMicroBed(p.bed) ? simulateLisMicro(p) : db.samples.filter(s => s.pid === p.id);
    const pos = bedSamples.filter(s => s.result === 'pos');
    const by = (c: CatType | 'pend') => pos.filter(s => getEffectiveCat(s) === c);

    const level = by('sig').length ? 'sig' : by('pend').length ? 'pend' : by('col').length ? 'col' : 'none';
    const infections = by('sig').sort((a, b) => b.date.localeCompare(a.date));
    const others = [...by('pend'), ...by('col')].sort((a, b) => b.date.localeCompare(a.date));

    const getUnique = (arr: Sample[]) => {
      const seen = new Set();
      return arr.filter(s => {
        if (seen.has(s.org)) return false;
        seen.add(s.org);
        return true;
      });
    };

    const displaySamples = [...getUnique(infections), ...getUnique(others)].slice(0, 3);
    const totalCount = new Set([...infections, ...others].map(s => s.org)).size;
    const hasMore = totalCount > 3;
    const tagTxt: Record<string, string> = { sig: 'Infezione', pend: 'Da validare', col: 'Col.' };

    const isMdro = (s: Sample) => s.result === 'pos' && Boolean(s.mdro);
    const mdros = Array.from(new Set(pos.filter(isMdro).map(s => s.mdro)));
    const activeAbx = (db.antibiotics || []).filter(a => a.pid === p.id && a.status === 'active');
    const patientDevices = (db.devices || []).filter(d => d.pid === p.id && !d.removalDate);
    const los = daysSince(p.admitted);

    return (
      <button
        key={`bed-${n}`}
        type="button"
        className={`bed premium-bed ${level} ${ui.pid === p.id ? 'selected' : ''}`}
        onClick={() => setPid(p.id)}
      >
        <div className="bed-head">
          <div className="bed-title-wrap">
            <span className="bed-no">L{n}</span>
            <span className="bed-code-strong">{p.code}</span>
            <span className="bed-meta-inline">{p.age}{p.sex} · gg {los}</span>
          </div>
          <div className="bed-top-tags">
            {p.airway && (
              <span className={`clin-tag ${p.airway === 'TRK' ? 'trk' : 'iot'}`} title={`Via aerea: ${p.airway}`}>
                <Wind size={10} /> {p.airway}
              </span>
            )}
            {p.saps2 != null && (
              <span className="clin-tag saps" title={`SAPS II: ${p.saps2}`}>
                SAPS {p.saps2}
              </span>
            )}
          </div>
        </div>

        <div className="bed-sum">{p.summary}</div>

        {(p.allergies && p.allergies.toLowerCase() !== 'nessuna') || p.iso ? (
          <div className="bed-alert-strip">
            {p.allergies && p.allergies.toLowerCase() !== 'nessuna' && (
              <span className="clin-tag allergy" title={`Allergie note: ${p.allergies}`}>
                <AlertTriangle size={10} /> All: {p.allergies}
              </span>
            )}
            {p.iso && (
              <span className="clin-tag iso">
                <ShieldAlert size={10} /> Isol. {p.iso.type.toLowerCase()}
              </span>
            )}
          </div>
        ) : null}

        {patientDevices.length > 0 && (
          <div className="bed-devices-line" title={patientDevices.map(d => `${d.type} (${d.insertionDate})`).join(', ')}>
            {patientDevices.map(d => (
              <span key={d.id} className="bed-device-tag">{d.type}</span>
            ))}
          </div>
        )}

        {activeAbx.length > 0 && (
          <div className="bed-abx-line" title={activeAbx.map(a => `${a.drug} (${a.dosage})`).join(', ')}>
            <span className="bed-abx-tag clean">
              <Pill size={11} /> {activeAbx.map(a => a.drug).join(' · ')}
            </span>
          </div>
        )}

        {displaySamples.length > 0 ? (
          <div className="bed-micro-list">
            {displaySamples.map((s, idx) => {
              const cat = getEffectiveCat(s);
              return (
                <div key={idx} className="bed-micro-row">
                  <span className={`micro-dot ${cat}`} />
                  <span className={`bed-micro-org ${cat === 'sig' ? 'sig' : ''}`}>{s.org}</span>
                  {s.mdro && <span className="clin-tag mdro-soft">{s.mdro.replace(/ .*/, '')}</span>}
                  <span className="muted bed-micro-site">{s.site}</span>
                  <span className={`clin-tag cat-${cat}`}>{tagTxt[cat]}</span>
                </div>
              );
            })}
            {hasMore && <div className="muted" style={{ fontSize: '10.5px', textAlign: 'left' }}>+ altri {totalCount - 3} isolati</div>}
          </div>
        ) : (
          <div className="bed-micro-empty">Nessuna positività microbiologica</div>
        )}

        {(mdros.length > 0 || p.nodx) && (
          <div className="bed-foot-tags">
            {mdros.map(m => <span key={m} className="clin-tag mdro-soft">{m}</span>)}
            {p.nodx && <span className="clin-tag muted-soft">Eziologia N/D</span>}
          </div>
        )}
      </button>
    );
  });

  return <div className="beds">{bedCards}</div>;
};
