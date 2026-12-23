import React, { useState, useEffect } from 'react';
import {
  Plus,
  Play,
  Edit2,
  Copy,
  Trash2,
  Calendar,
  MapPin,
  Clock,
  Music,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';
import {
  getAllSetlists,
  setActiveSetlist,
  deleteSetlist,
  getSetlistFullData,
  syncFromSupabase,
  uploadAllLocalDataToSupabase
} from '../../db/database';
import { SetlistEditorModal } from './SetlistEditorModal';
import type { Setlist } from '../../types';

interface SetlistManagerProps {
  onEnterStage: (setlistId?: string) => void;
}

interface SetlistWithStats extends Setlist {
  songCount: number;
  totalDurationMin: number;
}

export const SetlistManager: React.FC<SetlistManagerProps> = ({ onEnterStage }) => {
  const [setlists, setSetlists] = useState<SetlistWithStats[]>([]);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [selectedSetlist, setSelectedSetlist] = useState<Setlist | null>(null);
  const [duplicateSource, setDuplicateSource] = useState<Setlist | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const loadSetlists = async () => {
    try {
      await syncFromSupabase();
    } catch {}
    const list = await getAllSetlists();
    const withStats: SetlistWithStats[] = [];

    for (const s of list) {
      const fullSongs = await getSetlistFullData(s.id);
      const totalSec = fullSongs.reduce((acc, it) => acc + (it.song.duration_sec || 0), 0);
      withStats.push({
        ...s,
        songCount: fullSongs.length,
        totalDurationMin: Math.floor(totalSec / 60)
      });
    }

    setSetlists(withStats);
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      await uploadAllLocalDataToSupabase();
      await syncFromSupabase();
      await loadSetlists();
    } catch (err) {
      console.warn('Erro ao sincronizar repertórios:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    loadSetlists();
  }, []);

  const handleActivateAndPlay = async (setlistId: string) => {
    await setActiveSetlist(setlistId);
    await loadSetlists();
    onEnterStage(setlistId);
  };

  const handleEdit = (setlist: Setlist) => {
    setDuplicateSource(null);
    setSelectedSetlist(setlist);
    setIsEditorOpen(true);
  };

  const handleDuplicate = (setlist: Setlist) => {
    setSelectedSetlist(null);
    setDuplicateSource(setlist);
    setIsEditorOpen(true);
  };

  const handleCreate = () => {
    setSelectedSetlist(null);
    setDuplicateSource(null);
    setIsEditorOpen(true);
  };

  const handleDelete = async (id: string, title: string) => {
    if (window.confirm(`Tem certeza que deseja excluir o repertório "${title}"?`)) {
      await deleteSetlist(id);
      await loadSetlists();
    }
  };

  return (
    <div className="space-y-4">
      {/* Topo: Resumo e Botão Criar */}
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-sm font-bold text-zinc-300 uppercase tracking-wide">
            Repertórios Cadastrados ({setlists.length})
          </h3>
          <p className="text-xs text-zinc-500">
            Escolha o repertório que a banda vai tocar hoje no palco:
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleManualSync}
            disabled={isSyncing}
            title="Sincronizar repertórios e músicas com a nuvem"
            className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white font-bold text-xs rounded-lg transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-red-500 ${isSyncing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Sincronizar</span>
          </button>

          <button
            onClick={handleCreate}
            className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-black uppercase tracking-wider text-xs rounded-lg shadow-lg shadow-red-600/20 active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            Novo Repertório
          </button>
        </div>
      </div>

      {/* Grid de Repertórios */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
        {setlists.map((s) => (
          <div
            key={s.id}
            className={`p-4 rounded-xl border transition flex flex-col justify-between gap-4 ${
              s.is_active
                ? 'bg-zinc-950 border-red-600/80 shadow-xl shadow-red-600/10'
                : 'bg-zinc-950 border-zinc-800/90 hover:border-zinc-700'
            }`}
          >
            {/* Cabeçalho do Card */}
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-black text-lg text-white uppercase tracking-tight">
                    {s.title}
                  </h4>
                  {s.venue && (
                    <div className="flex items-center gap-1 text-xs text-zinc-400 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
                      <span>{s.venue}</span>
                    </div>
                  )}
                </div>

                {s.is_active && (
                  <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-600 text-white shadow-md">
                    <CheckCircle2 className="w-3 h-3" />
                    ATIVO NO SHOW
                  </span>
                )}
              </div>

              {/* Informações de Data e Duração */}
              <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-zinc-400 font-mono">
                {s.event_date && (
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                    <span>{new Date(s.event_date + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                  </div>
                )}
                <div className="flex items-center gap-1 text-red-500">
                  <Music className="w-3.5 h-3.5" />
                  <span>{s.songCount} músicas</span>
                </div>
                {s.totalDurationMin > 0 && (
                  <div className="flex items-center gap-1 text-cyan-400">
                    <Clock className="w-3.5 h-3.5" />
                    <span>~{s.totalDurationMin} min</span>
                  </div>
                )}
              </div>
            </div>

            {/* Ações do Card */}
            <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-800/80">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleEdit(s)}
                  className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-red-400 transition"
                  title="Editar repertório e ordem das músicas"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDuplicate(s)}
                  className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 transition"
                  title="Copiar / duplicar repertório"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(s.id, s.title)}
                  className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-500 hover:text-red-400 transition"
                  title="Excluir repertório"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={() => handleActivateAndPlay(s.id)}
                className={`flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider transition active:scale-95 ${
                  s.is_active
                    ? 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/20'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-700'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {s.is_active ? 'Tocar no Palco ⚡' : 'Ativar e Tocar'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal de Edição */}
      <SetlistEditorModal
        isOpen={isEditorOpen}
        onClose={() => {
          setIsEditorOpen(false);
          setSelectedSetlist(null);
          setDuplicateSource(null);
        }}
        setlistToEdit={selectedSetlist}
        setlistToDuplicate={duplicateSource}
        onSaved={loadSetlists}
      />
    </div>
  );
};
