'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Printer, X, CheckSquare, Square } from 'lucide-react';
import { useDashboard } from '@/lib/store';
import { openHandoverPrintPreview } from '@/lib/handoverPrint';

interface Props {
  open: boolean;
  onClose: () => void;
  shiftLabel: string;
}

export const HandoverPrintModal = ({ open, onClose, shiftLabel }: Props) => {
  const { db } = useDashboard();
  const occupied = useMemo(
    () => [...db.patients].sort((a, b) => Number(a.bed) - Number(b.bed)),
    [db.patients]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bedsPerPage, setBedsPerPage] = useState<2 | 3>(2);
  const [includePmhx, setIncludePmhx] = useState(true);
  const [includeTimeline, setIncludeTimeline] = useState(true);
  const [includeNotesSpace, setIncludeNotesSpace] = useState(true);

  useEffect(() => {
    if (open) {
      setSelectedIds(occupied.map(p => p.id));
    }
  }, [open, occupied]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const toggleId = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const allSelected = selectedIds.length === occupied.length && occupied.length > 0;
  const pageCount = Math.ceil(selectedIds.length / bedsPerPage);

  const handlePrint = () => {
    const chosen = occupied.filter(p => selectedIds.includes(p.id));
    if (!chosen.length) return;
    openHandoverPrintPreview(chosen, db, {
      bedsPerPage,
      includePmhx,
      includeTimeline,
      includeNotesSpace,
      shiftLabel,
    });
    onClose();
  };

  return (
    <>
      <div className="modal-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="hp-modal" role="dialog" aria-modal="true" aria-labelledby="hp-modal-title">
        <div className="hp-head">
          <div>
            <h2 id="hp-modal-title">Stampa consegne (PDF A4)</h2>
            <p className="muted">Seleziona i letti da includere nel foglio consegne ({shiftLabel}).</p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Chiudi">
            <X size={16} />
          </button>
        </div>

        <div className="hp-body">
          <div className="hp-select-bar">
            <span style={{ fontWeight: 600, fontSize: '12.5px' }}>
              Letti occupati ({selectedIds.length}/{occupied.length} selezionati)
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="ov-action-btn"
                onClick={() => setSelectedIds(allSelected ? [] : occupied.map(p => p.id))}
              >
                {allSelected ? <Square size={11} /> : <CheckSquare size={11} />}
                {allSelected ? 'Deseleziona tutti' : 'Seleziona tutti'}
              </button>
            </div>
          </div>

          <div className="hp-bed-grid">
            {occupied.map(p => {
              const checked = selectedIds.includes(p.id);
              return (
                <label key={p.id} className={`hp-bed-item ${checked ? 'checked' : ''}`}>
                  <input type="checkbox" checked={checked} onChange={() => toggleId(p.id)} />
                  <span className="hp-bed-num">L{p.bed}</span>
                  <div className="hp-bed-info">
                    <strong>{p.code}</strong>
                    <span className="muted">{p.summary}</span>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="hp-options">
            <div className="hp-opt-row">
              <span className="ov-field-lbl" style={{ margin: 0 }}>Impaginazione:</span>
              <div className="lis-filter-group">
                <button
                  type="button"
                  className={`lis-filter-btn ${bedsPerPage === 2 ? 'active' : ''}`}
                  onClick={() => setBedsPerPage(2)}
                >
                  2 letti / foglio A4
                </button>
                <button
                  type="button"
                  className={`lis-filter-btn ${bedsPerPage === 3 ? 'active' : ''}`}
                  onClick={() => setBedsPerPage(3)}
                >
                  3 letti / foglio (compatto)
                </button>
              </div>
            </div>

            <div className="hp-checks">
              <label>
                <input type="checkbox" checked={includePmhx} onChange={e => setIncludePmhx(e.target.checked)} />
                Anamnesi remota
              </label>
              <label>
                <input type="checkbox" checked={includeTimeline} onChange={e => setIncludeTimeline(e.target.checked)} />
                Timeline eventi
              </label>
              <label>
                <input type="checkbox" checked={includeNotesSpace} onChange={e => setIncludeNotesSpace(e.target.checked)} />
                Spazio note a penna
              </label>
            </div>
          </div>
        </div>

        <div className="hp-foot">
          <span className="muted" style={{ fontSize: '12px' }}>
            {selectedIds.length > 0
              ? `${selectedIds.length} ${selectedIds.length === 1 ? 'letto' : 'letti'} → ${pageCount} ${pageCount === 1 ? 'foglio' : 'fogli'} A4`
              : 'Seleziona almeno un letto'}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn small" onClick={onClose}>Annulla</button>
            <button
              type="button"
              className="btn small primary hp-print-btn"
              disabled={selectedIds.length === 0}
              onClick={handlePrint}
            >
              <Printer size={13} /> Prepara PDF / Stampa
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
