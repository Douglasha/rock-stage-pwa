import React, { useState, useEffect } from 'react';
import { X, Save, Youtube, Link2, Guitar, Sliders, CheckCircle2 } from 'lucide-react';
import { saveSongRehearsalMeta } from '../../db/database';
import {
  TUNING_PRESETS,
  extractYouTubeVideoId,
  INSTRUMENT_LABELS
} from './rehearsalUtils';
import type {
  MemberProfile,
  RehearsalLifecycleStatus,
  Song,
  SongRehearsalMeta
} from '../../types';

interface RehearsalMetaModalProps {
  isOpen: boolean;
  onClose: () => void;
  song: Song | null;
  initialMeta: SongRehearsalMeta | null;
  bandMembers: MemberProfile[];
  onSaved: () => void;
}

export const RehearsalMetaModal: React.FC<RehearsalMetaModalProps> = ({
  isOpen,
  onClose,
  song,
  initialMeta,
  bandMembers,
  onSaved
}) => {
  const [referenceUrl, setReferenceUrl] = useState('');
  const [tabUrl, setTabUrl] = useState('');
  const [tuning, setTuning] = useState('Padrão (E)');
  const [guitar1Role, setGuitar1Role] = useState('');
  const [guitar2Role, setGuitar2Role] = useState('');
  const [arrangementNotes, setArrangementNotes] = useState('');
  const [status, setStatus] = useState<RehearsalLifecycleStatus>('studying');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && song) {
      setReferenceUrl(initialMeta?.reference_url || '');
      setTabUrl(initialMeta?.tab_url || '');
      setTuning(initialMeta?.tuning || 'Padrão (E)');
      setGuitar1Role(initialMeta?.guitar_1_role || '');
      setGuitar2Role(initialMeta?.guitar_2_role || '');
      setArrangementNotes(initialMeta?.arrangement_notes || '');
      setStatus(initialMeta?.rehearsal_status || 'studying');
    }
  }, [isOpen, song, initialMeta]);

  if (!isOpen || !song) return null;

  const detectedYtId = extractYouTubeVideoId(referenceUrl);
  const approvedMembers = bandMembers.filter((m) => m.status === 'approved');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSongRehearsalMeta({
        song_id: song.id,
        reference_url: referenceUrl.trim(),
        tab_url: tabUrl.trim(),
        tuning: tuning.trim() || 'Padrão (E)',
        guitar_1_role: guitar1Role.trim(),
        guitar_2_role: guitar2Role.trim(),
        arrangement_notes: arrangementNotes.trim(),
        rehearsal_status: status
      });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl z-10 flex flex-col max-h-[92vh] overflow-hidden text-white">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-800 bg-zinc-900/40">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sliders className="w-5 h-5 text-red-500 flex-shrink-0" />
              <h2 className="text-base sm:text-lg font-black uppercase tracking-wide truncate">
                Versão Oficial &amp; Arranjo
              </h2>
            </div>
            <p className="text-xs text-zinc-400 truncate mt-0.5">
              {song.title} — {song.artist} ({song.key} • {song.bpm} BPM)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg active:bg-zinc-800"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Link Oficial (YouTube / Spotify) */}
          <div>
            <label className="flex items-center justify-between text-xs font-bold text-zinc-300 uppercase mb-1">
              <span className="flex items-center gap-1.5">
                <Youtube className="w-4 h-4 text-red-500" />
                Link da Versão Oficial (YouTube / Spotify)
              </span>
              {detectedYtId && (
                <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Player YouTube pronto
                </span>
              )}
            </label>
            <input
              type="url"
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm"
            />
            <p className="text-[11px] text-zinc-500 mt-1">
              Todos os integrantes vão tirar exatamente por esta versão no Modo Treino.
            </p>
          </div>

          {/* Link Cifra / Tablatura / Backing Track */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-300 uppercase mb-1">
              <Link2 className="w-4 h-4 text-cyan-400" />
              Link de Apoio (Cifra, Tablatura, Songsterr ou Backing Track)
            </label>
            <input
              type="url"
              value={tabUrl}
              onChange={(e) => setTabUrl(e.target.value)}
              placeholder="https://www.songsterr.com/... ou CifraClub"
              className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm"
            />
          </div>

          {/* Afinação e Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-red-500 uppercase mb-1">
                Afinação dos Instrumentos
              </label>
              <input
                type="text"
                list="tuning-presets"
                value={tuning}
                onChange={(e) => setTuning(e.target.value)}
                placeholder="ex: Meio Tom Abaixo (Eb)"
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm font-bold"
              />
              <datalist id="tuning-presets">
                {TUNING_PRESETS.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-300 uppercase mb-1">
                Estágio da Música
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as RehearsalLifecycleStatus)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm font-bold"
              >
                <option value="studying">Em Estudo (Tirando em casa)</option>
                <option value="ready">Pronta p/ Ensaio</option>
                <option value="show_ready">Aprovada p/ Show</option>
              </select>
            </div>
          </div>

          {/* Divisão de Guitarras */}
          <div className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase text-red-500">
              <Guitar className="w-4 h-4" />
              <span>Divisão de Guitarras / Papéis</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">
                  Guitarra 1 (Quem faz e qual parte)
                </label>
                <input
                  type="text"
                  value={guitar1Role}
                  onChange={(e) => setGuitar1Role(e.target.value)}
                  placeholder="ex: Douglas — Riff principal + Solo 1"
                  className="w-full px-3 py-2 rounded-lg bg-black border border-zinc-700 text-white focus:outline-none focus:border-red-500 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">
                  Guitarra 2 (Quem faz e qual parte)
                </label>
                <input
                  type="text"
                  value={guitar2Role}
                  onChange={(e) => setGuitar2Role(e.target.value)}
                  placeholder="ex: Rafael — Base pesada + Dobra refrão"
                  className="w-full px-3 py-2 rounded-lg bg-black border border-zinc-700 text-white focus:outline-none focus:border-red-500 text-xs"
                />
              </div>
            </div>

            {approvedMembers.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] text-zinc-500 uppercase font-bold mr-1">
                  Integrantes:
                </span>
                {approvedMembers.map((m) => (
                  <span
                    key={m.id}
                    className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400"
                  >
                    {m.name} ({INSTRUMENT_LABELS[m.instrument]}
                    {m.secondary_instrument ? ` + ${INSTRUMENT_LABELS[m.secondary_instrument]}` : ''})
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Combinados de Arranjo (Intro, Finalização, Cortes, Backing Vocals) */}
          <div>
            <label className="block text-xs font-bold text-zinc-300 uppercase mb-1">
              Combinados de Arranjo (Intro, Fim, Cortes, Backing Vocals)
            </label>
            <textarea
              value={arrangementNotes}
              onChange={(e) => setArrangementNotes(e.target.value)}
              rows={4}
              placeholder={
                'Ex:\n• Intro: Bateria conta 4 no chimbal e entra todo mundo junto\n• Backing vocals no refrão: Baixo + Guitarra 2\n• Fim: Sem fade-out — termina seco no último acorde de A'
              }
              className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-xs leading-relaxed"
            />
          </div>

          {/* Botões */}
          <div className="pt-4 border-t border-zinc-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-lg text-sm font-bold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-black uppercase flex items-center gap-1.5 shadow-lg shadow-red-600/20 active:scale-95 transition disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Salvando...' : 'Salvar Combinados'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
