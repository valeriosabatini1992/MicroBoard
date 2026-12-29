'use client';
import React from 'react';
import { useDashboard } from '@/lib/store';
import { compareBeds, fmt, icuDay, getMdroForGenes } from '@/lib/logic';
import { isLisMicroBed, simulateLisMicro } from '@/lib/lisSim';
import { loadLisCats, subscribeLisCats } from '@/lib/lisCats';
import { CatType, Sample } from '@/lib/types';
import { Chip } from './DashboardComponents';

export const MdroList = () => {
  const { db, setPid, startIsolation, stopIsolation } = useDashboard();
  const [confirmStopPid, setConfirmStopPid] = React.useState<string | null>(null);
  const [lisCats, setLisCats] = React.useState<Record<string, CatType>>({});

  React.useEffect(() => {
    setLisCats(loadLisCats());
    return subscribeLisCats(setLisCats);
  }, []);

  const allSamples = React.useMemo(() => {
    const out: Sample[] = [];
    for (const p of db.patients) {
      if (isLisMicroBed(p.bed)) {
        for (const s of simulateLisMicro(p)) {
          const override = lisCats[s.id];
          out.push(override ? { ...s, status: 'confirmed', cat: override } : s);
        }
      } else {
        out.push(...db.samples.filter(s => s.pid === p.id));
      }
    }
    return out;
  }, [db.patients, db.samples, lisCats]);

  const mdroLabel = (s: Sample) => s.mdro || getMdroForGenes(s.resistanceGenes || []) || '';
  const isPos = (s: Sample) => s.result === 'pos';
  const isMdro = (s: Sample) => isPos(s) && Boolean(mdroLabel(s));
  const needsIso = (p: any) => !p.iso && allSamples.filter(s => s.pid === p.id).some(isMdro);

  const noIso = db.patients.filter(needsIso);
  const isoRows = db.patients.filter(p => p.iso).sort((a, b) => compareBeds(a.bed, b.bed));
  const mRows = allSamples.filter(s => isMdro(s) && db.patients.some(p => p.id === s.pid)).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      {noIso.length > 0 && (
        <div className="list" style={{ marginBottom: '16px' }}>
          {noIso.map(p => (
            <div key={p.id} className="alert">
              <span><strong>Letto {p.bed}, {p.code}:</strong> germe MDRO senza isolamento attivo.</span>
              <button type="button" className="btn small" onClick={() => startIsolation(p.id, 'Contatto')}>
                Avvia isolamento di contatto
              </button>
            </div>
          ))}
        </div>
      )}

      <h2 className="sec">Isolamenti attivi</h2>
      {isoRows.length > 0 ? (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Paziente</th>
                <th>Tipo</th>
                <th>Motivo</th>
                <th>Durata</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {isoRows.map(p => (
                <tr key={p.id}>
                  <td>
                    <button type="button" className="bed-chip-btn" onClick={() => setPid(p.id)}>
                      Letto {p.bed}
                    </button>
                    <br /><span className="muted">{p.code}</span>
                  </td>
                  <td>{p.iso!.type}</td>
                  <td>{p.iso!.reason}</td>
                  <td>dal {fmt(p.iso!.since)}, G{icuDay(p.iso!.since)}</td>
                  <td>
                    {confirmStopPid === p.id ? (
                      <span className="micro-inline">
                        <button
                          type="button"
                          className="btn small danger"
                          onClick={() => { stopIsolation(p.id); setConfirmStopPid(null); }}
                        >
                          Conferma revoca
                        </button>
                        <button type="button" className="btn small" onClick={() => setConfirmStopPid(null)}>
                          Annulla
                        </button>
                      </span>
                    ) : (
                      <button type="button" className="btn small" onClick={() => setConfirmStopPid(p.id)}>Revoca</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">Nessun isolamento attivo.</div>
      )}

      <h2 className="sec">Germi multiresistenti (MDRO)</h2>
      {mRows.length > 0 ? (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Paziente</th>
                <th>Germe</th>
                <th>Profilo</th>
                <th>Sito</th>
                <th>Data</th>
                <th>Classificazione</th>
              </tr>
            </thead>
            <tbody>
              {mRows.map(s => {
                const p = db.patients.find(x => x.id === s.pid)!;
                return (
                  <tr key={s.id}>
                    <td>
                      <button type="button" className="bed-chip-btn" onClick={() => setPid(p.id)}>
                        Letto {p.bed}
                      </button>
                      <br /><span className="muted">{p.code}</span>
                    </td>
                    <td>{s.org}</td>
                    <td><span className="badge mdro">{mdroLabel(s)}</span></td>
                    <td>{s.site}</td>
                    <td>{fmt(s.date)}</td>
                    <td>
                      <Chip cat={s.status === 'confirmed' ? s.cat : s.proposal?.cat} />
                      {s.status === 'pending' && ' '}<span className="tag pending" style={{display: s.status === 'pending' ? 'inline-block' : 'none'}}>da rivedere</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">Nessun germe MDRO registrato.</div>
      )}
    </>
  );
};
