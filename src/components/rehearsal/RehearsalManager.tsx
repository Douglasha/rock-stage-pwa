import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Headphones,
  Calendar,
  MapPin,
  Edit2,
  Copy,
  Trash2,
  RefreshCw,
  Youtube,
  Sliders,
  Play,
  Guitar,
  Mic,
  Drum,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Link2,
  MessageSquareWarning,
  Database
} from 'lucide-react';
import {
  getAllRehearsals,
  getRehearsalFullData,
  getAllProfiles,
  deleteRehearsal,
  setActiveRehearsal,
  saveSongMemberProgress,
  syncRehearsalFromSupabase,
  uploadAllLocalDataToSupabase
} from '../../db/database';
import { isSupabaseConfigured } from '../../lib/supabase';
import { RehearsalEditorModal } from './RehearsalEditorModal';
import { RehearsalMetaModal } from './RehearsalMetaModal';
import { SongStudyModal } from './SongStudyModal';
import {
  computeSongReadiness,
  extractYouTubeVideoId,
  INSTRUMENT_LABELS,
  LIFECYCLE_LABELS
} from './rehearsalUtils';
import type {
  InstrumentType,
  MemberProfile,
  Rehearsal,
  RehearsalSongFull,
  Song
} from '../../types';

interface RehearsalManagerProps {
  currentProfile: MemberProfile | null;
  onPlayStandaloneSong?: (song: Song) => void;
}

const QUICK_PERCENTAGES = [0, 25, 50, 75, 100];

const getInstrumentIcon = (instrument: InstrumentType) => {
  switch (instrument) {
    case 'guitar_1':
      return <Guitar className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />;
    case 'guitar_2':
      return <Guitar className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />;
    case 'acoustic_guitar':
      return <Guitar className="w-3.5 h-3.5 text-orange-400 flex-shrink-0" />;
    case 'bass':
      return <Guitar className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />;
    case 'drums':
      return <Drum className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />;
    case 'vocals':
      return <Mic className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />;
    case 'backing_vocals':
      return <Mic className="w-3.5 h-3.5 text-pink-400 flex-shrink-0" />;
    case 'keys':
      return <Guitar className="w-3.5 h-3.5 text-purple-400 flex-shrink-0" />;
    default:
      return <UserCheck className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0" />;
  }
};

const getBarColor = (pct: number) => {
  if (pct >= 80) return 'bg-emerald-400';
  if (pct >= 50) return 'bg-amber-400';
  if (pct > 0) return 'bg-orange-500';
  return 'bg-zinc-700';
};

export const RehearsalManager: React.FC<RehearsalManagerProps> = ({
  currentProfile,
  onPlayStandaloneSong
}) => {
  const [rehearsals, setRehearsals] = useState<Rehearsal[]>([]);
  const [selectedRehearsalId, setSelectedRehearsalId] = useState<string | null>(null);
  const [songsData, setSongsData] = useState<RehearsalSongFull[]>([]);
  const [bandMembers, setBandMembers] = useState<MemberProfile[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudMigrationNeeded, setCloudMigrationNeeded] = useState(false);

  // Modais
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [rehearsalToEdit, setRehearsalToEdit] = useState<Rehearsal | null>(null);
  const [rehearsalToDuplicate, setRehearsalToDuplicate] = useState<Rehearsal | null>(null);
  const [metaModalSong, setMetaModalSong] = useState<RehearsalSongFull | null>(null);
  const [studyModalSong, setStudyModalSong] = useState<RehearsalSongFull | null>(null);

  // Notas locais de dúvida por song_id para edição fluida antes do blur/save
  const [draftBlockers, setDraftBlockers] = useState<Record<string, string>>({});

  const loadRehearsalDetails = useCallback(async (rehearsalId: string | null) => {
    if (!rehearsalId) {
      setSongsData([]);
      return;
    }
    const full = await getRehearsalFullData(rehearsalId);
    setSongsData(full);

    if (currentProfile) {
      const nextDrafts: Record<string, string> = {};
      for (const entry of full) {
        const mine = entry.progressList.find((p) => p.user_id === currentProfile.id);
        nextDrafts[entry.song.id] = mine?.blocker_note || '';
      }
      setDraftBlockers(nextDrafts);
    }
  }, [currentProfile]);

  const loadAll = useCallback(
    async (preferredId?: string) => {
      const syncStatus = await syncRehearsalFromSupabase();
      if (isSupabaseConfigured && !syncStatus.cloudReady) {
        setCloudMigrationNeeded(true);
      } else {
        setCloudMigrationNeeded(false);
      }

      const [list, profiles] = await Promise.all([getAllRehearsals(), getAllProfiles()]);
      setRehearsals(list);
      setBandMembers(profiles);

      const targetId =
        preferredId && list.some((r) => r.id === preferredId)
          ? preferredId
          : selectedRehearsalId && list.some((r) => r.id === selectedRehearsalId)
          ? selectedRehearsalId
          : list[0]?.id || null;

      setSelectedRehearsalId(targetId);
      await loadRehearsalDetails(targetId);
    },
    [loadRehearsalDetails, selectedRehearsalId]
  );

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectRehearsal = async (id: string) => {
    setSelectedRehearsalId(id);
    await loadRehearsalDetails(id);
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      await uploadAllLocalDataToSupabase();
      await loadAll(selectedRehearsalId || undefined);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteRehearsal = async (rehearsal: Rehearsal) => {
    if (window.confirm(`Deseja excluir a sessão de ensaio "${rehearsal.title}"?`)) {
      await deleteRehearsal(rehearsal.id);
      await loadAll();
    }
  };

  const handleMarkActive = async (rehearsalId: string) => {
    await setActiveRehearsal(rehearsalId);
    await loadAll(rehearsalId);
  };

  const handleUpdateMyProgress = async (
    songId: string,
    progress: number,
    blockerNote: string,
    notApplicable: boolean
  ) => {
    if (!currentProfile) return;

    const saved = await saveSongMemberProgress({
      song_id: songId,
      user_id: currentProfile.id,
      member_name: currentProfile.name,
      instrument: currentProfile.instrument,
      progress,
      blocker_note: blockerNote.trim(),
      not_applicable: notApplicable
    });

    // Atualiza estado imediatamente para sensação instantânea
    setSongsData((prev) =>
      prev.map((entry) => {
        if (entry.song.id !== songId) return entry;
        const exists = entry.progressList.some((p) => p.user_id === currentProfile.id);
        const nextList = exists
          ? entry.progressList.map((p) => (p.user_id === currentProfile.id ? saved : p))
          : [...entry.progressList, saved];
        return { ...entry, progressList: nextList };
      })
    );
  };

  const selectedRehearsal = rehearsals.find((r) => r.id === selectedRehearsalId) || null;

  // Estatísticas globais do ensaio selecionado
  const readinessSummaries = songsData.map((entry) => ({
    entry,
    readiness: computeSongReadiness(bandMembers, entry.progressList, currentProfile)
  }));

  const readyCount = readinessSummaries.filter((s) => s.readiness.status === 'ready').length;
  const almostCount = readinessSummaries.filter((s) => s.readiness.status === 'almost').length;
  const blockedCount = readinessSummaries.filter((s) => s.readiness.status === 'blocked').length;

  // Mantém o modal de estudo sincronizado com os dados atualizados
  const activeStudyEntry = studyModalSong
    ? songsData.find((s) => s.song.id === studyModalSong.song.id) || studyModalSong
    : null;

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wide flex items-center gap-2">
            <Headphones className="w-4 h-4 text-red-500" />
            Sala de Ensaio &amp; Treino em Casa
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Alinhem a versão oficial, combinados de guitarra e acompanhem o preparo de cada integrante antes de ir pro estúdio.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleManualSync}
            disabled={isSyncing}
            className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white font-bold text-xs rounded-lg transition disabled:opacity-50"
            title="Sincronizar ensaios e progresso da banda com a nuvem"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-red-500 ${isSyncing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Sincronizar</span>
          </button>

          <button
            onClick={() => {
              setRehearsalToEdit(null);
              setRehearsalToDuplicate(null);
              setIsEditorOpen(true);
            }}
            className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-black uppercase tracking-wider text-xs rounded-lg shadow-lg shadow-red-600/20 active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            Novo Ensaio
          </button>
        </div>
      </div>

      {/* Aviso discreto caso a migration SQL do módulo Ensaio ainda não tenha sido executada no Supabase */}
      {cloudMigrationNeeded && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-200">
          <Database className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <div>
            <strong className="text-amber-300">Modo local ativo para Ensaios:</strong> os dados estão sendo salvos neste dispositivo. Para sincronizar a aba Ensaio entre os celulares de toda a banda, execute o script{' '}
            <code className="px-1.5 py-0.5 rounded bg-black/50 text-amber-300 font-mono text-[11px]">
              supabase/migration_rehearsal.sql
            </code>{' '}
            no SQL Editor do Supabase.
          </div>
        </div>
      )}

      {/* Lista de Sessões de Ensaio */}
      {rehearsals.length === 0 ? (
        <div className="py-14 px-6 rounded-2xl bg-zinc-950 border border-dashed border-zinc-800 text-center space-y-3">
          <Headphones className="w-10 h-10 text-red-500/80 mx-auto" />
          <h4 className="text-base font-black uppercase text-white">
            Nenhum ensaio planejado ainda
          </h4>
          <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
            Crie uma pauta para o próximo ensaio, adicione as músicas novas, coloque o link oficial do YouTube e deixe cada integrante marcar quantos % já tirou em casa.
          </p>
          <button
            onClick={() => {
              setRehearsalToEdit(null);
              setRehearsalToDuplicate(null);
              setIsEditorOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-black uppercase text-xs rounded-lg shadow-lg shadow-red-600/20 active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            Criar Primeiro Ensaio
          </button>
        </div>
      ) : (
        <>
          {/* Seletor de Sessões */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
            {rehearsals.map((r) => {
              const isSelected = r.id === selectedRehearsalId;
              return (
                <div
                  key={r.id}
                  onClick={() => handleSelectRehearsal(r.id)}
                  className={`cursor-pointer p-3.5 rounded-xl border transition flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-zinc-950 border-red-500 shadow-lg shadow-red-600/15'
                      : 'bg-zinc-950/70 border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="font-black text-sm text-white uppercase tracking-tight truncate">
                        {r.title}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-zinc-400 font-mono mt-1">
                        {r.rehearsal_date && (
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-zinc-500" />
                            {new Date(r.rehearsal_date + 'T00:00:00').toLocaleDateString('pt-BR')}
                          </span>
                        )}
                        {r.location && (
                          <span className="flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-red-500" />
                            {r.location}
                          </span>
                        )}
                      </div>
                    </div>

                    {r.is_active && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-red-600 text-white flex-shrink-0">
                        PRÓXIMO
                      </span>
                    )}
                  </div>

                  <div
                    className="flex items-center justify-between pt-2 border-t border-zinc-800/80"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {!r.is_active ? (
                      <button
                        type="button"
                        onClick={() => handleMarkActive(r.id)}
                        className="text-[11px] font-bold text-zinc-400 hover:text-red-400 transition"
                      >
                        Marcar como próximo
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono text-red-400/90">
                        Ensaio em destaque
                      </span>
                    )}

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRehearsalToDuplicate(null);
                          setRehearsalToEdit(r);
                          setIsEditorOpen(true);
                        }}
                        className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 transition"
                        title="Editar pauta e músicas"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRehearsalToEdit(null);
                          setRehearsalToDuplicate(r);
                          setIsEditorOpen(true);
                        }}
                        className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 transition"
                        title="Copiar / duplicar ensaio"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRehearsal(r)}
                        className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-500 hover:text-red-400 transition"
                        title="Excluir ensaio"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Painel do Ensaio Selecionado */}
          {selectedRehearsal && (
            <div className="space-y-4">
              {/* Barra Termômetro do Ensaio */}
              <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-base sm:text-lg font-black uppercase text-white">
                      {selectedRehearsal.title}
                    </h4>
                    <span className="text-xs font-mono text-zinc-400">
                      ({songsData.length} música{songsData.length === 1 ? '' : 's'})
                    </span>
                  </div>
                  {selectedRehearsal.notes && (
                    <p className="text-xs text-zinc-400">{selectedRehearsal.notes}</p>
                  )}
                </div>

                {/* Contadores de Prontidão */}
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center">
                    <div className="text-lg font-black font-mono text-emerald-400">
                      {readyCount}
                    </div>
                    <div className="text-[10px] font-bold uppercase text-emerald-300/90">
                      Prontas (≥80%)
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-center">
                    <div className="text-lg font-black font-mono text-amber-400">
                      {almostCount}
                    </div>
                    <div className="text-[10px] font-bold uppercase text-amber-300/90">
                      Quase lá
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-center">
                    <div className="text-lg font-black font-mono text-red-400">
                      {blockedCount}
                    </div>
                    <div className="text-[10px] font-bold uppercase text-red-300/90">
                      Em Estudo
                    </div>
                  </div>
                </div>
              </div>

              {/* Cards das Músicas do Ensaio */}
              {songsData.length === 0 ? (
                <div className="p-8 rounded-xl bg-zinc-950 border border-dashed border-zinc-800 text-center space-y-3">
                  <p className="text-sm text-zinc-400">
                    Este ensaio ainda não tem músicas na pauta.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setRehearsalToDuplicate(null);
                      setRehearsalToEdit(selectedRehearsal);
                      setIsEditorOpen(true);
                    }}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-black uppercase text-xs rounded-lg"
                  >
                    + Adicionar Músicas à Pauta
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {readinessSummaries.map(({ entry, readiness }, idx) => {
                    const { song, meta, item } = entry;
                    const myRow = currentProfile
                      ? readiness.rows.find((r) => r.userId === currentProfile.id)
                      : null;
                    const myProgress = myRow?.progress ?? 0;
                    const myNotApplicable = Boolean(myRow?.notApplicable);
                    const myBlockerDraft = draftBlockers[song.id] ?? myRow?.blockerNote ?? '';
                    const hasYouTube = Boolean(extractYouTubeVideoId(meta?.reference_url));
                    const lifecycle = meta?.rehearsal_status
                      ? LIFECYCLE_LABELS[meta.rehearsal_status]
                      : LIFECYCLE_LABELS.studying;

                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-zinc-950 border border-zinc-800 overflow-hidden shadow-lg"
                      >
                        {/* Topo do Card da Música */}
                        <div className="p-4 border-b border-zinc-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="font-mono text-sm font-black text-zinc-500 bg-zinc-900 border border-zinc-800 w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0">
                              {String(idx + 1).padStart(2, '0')}
                            </span>

                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h5 className="font-black text-base text-white truncate">
                                  {song.title}
                                </h5>
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${lifecycle.colorClass}`}
                                >
                                  {lifecycle.label}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 font-mono">
                                <span>{song.artist}</span>
                                <span>•</span>
                                <span className="text-red-400 font-bold">Tom: {song.key}</span>
                                <span>•</span>
                                <span className="text-cyan-400">{song.bpm} BPM</span>
                                {meta?.tuning && (
                                  <>
                                    <span>•</span>
                                    <span className="text-amber-300">Afinação: {meta.tuning}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Selo Automático de Prontidão + Botões de Ação */}
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Selo baseado no elo mais fraco */}
                            {readiness.status === 'ready' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Pronta p/ Ensaio (mín. {readiness.minProgress}%)
                              </span>
                            ) : readiness.status === 'almost' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-bold">
                                <Clock className="w-3.5 h-3.5" />
                                Quase lá —{' '}
                                {readiness.bottleneck
                                  ? `${INSTRUMENT_LABELS[readiness.bottleneck.instrument]} (${readiness.bottleneck.progress}%)`
                                  : `${readiness.minProgress}%`}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-bold">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {readiness.bottleneck
                                  ? `Aguardando ${INSTRUMENT_LABELS[readiness.bottleneck.instrument]} (${readiness.bottleneck.progress}%)`
                                  : 'Aguardando estudo'}
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => setStudyModalSong(entry)}
                              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black uppercase text-xs flex items-center gap-1.5 active:scale-95 transition"
                              title="Abrir Modo Treino com YouTube, Letra e Metrônomo"
                            >
                              {hasYouTube ? (
                                <Youtube className="w-3.5 h-3.5" />
                              ) : (
                                <Headphones className="w-3.5 h-3.5" />
                              )}
                              <span>Treinar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setMetaModalSong(entry)}
                              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-xs flex items-center gap-1.5 transition"
                              title="Definir link YouTube, afinação, divisão de guitarras e combinados"
                            >
                              <Sliders className="w-3.5 h-3.5 text-red-500" />
                              <span>Arranjo</span>
                            </button>

                            {onPlayStandaloneSong && (
                              <button
                                type="button"
                                onClick={() => onPlayStandaloneSong(song)}
                                className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-red-400 transition"
                                title="Abrir no Modo Palco"
                              >
                                <Play className="w-4 h-4 fill-current" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Resumo de Versão Oficial / Combinados (quando preenchido) */}
                        {(item.focus_note ||
                          meta?.reference_url ||
                          meta?.tab_url ||
                          meta?.guitar_1_role ||
                          meta?.guitar_2_role ||
                          meta?.arrangement_notes) && (
                          <div className="px-4 py-3 bg-zinc-900/40 border-b border-zinc-800/80 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              {item.focus_note && (
                                <span className="px-2.5 py-1 rounded-md bg-red-600/15 border border-red-500/30 text-red-200">
                                  <strong className="text-red-400 uppercase text-[10px] mr-1">
                                    Foco:
                                  </strong>
                                  {item.focus_note}
                                </span>
                              )}

                              {meta?.reference_url && (
                                <a
                                  href={meta.reference_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-300 font-bold transition"
                                >
                                  <Youtube className="w-3.5 h-3.5" />
                                  Versão Oficial
                                </a>
                              )}

                              {meta?.tab_url && (
                                <a
                                  href={meta.tab_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 font-bold transition"
                                >
                                  <Link2 className="w-3.5 h-3.5" />
                                  Cifra / Tab
                                </a>
                              )}
                            </div>

                            {(meta?.guitar_1_role || meta?.guitar_2_role) && (
                              <div className="flex flex-wrap gap-2 text-[11px]">
                                {meta?.guitar_1_role && (
                                  <span className="px-2 py-0.5 rounded bg-black border border-zinc-800 text-zinc-200">
                                    <strong className="text-red-400">Guit 1:</strong>{' '}
                                    {meta.guitar_1_role}
                                  </span>
                                )}
                                {meta?.guitar_2_role && (
                                  <span className="px-2 py-0.5 rounded bg-black border border-zinc-800 text-zinc-200">
                                    <strong className="text-amber-400">Guit 2:</strong>{' '}
                                    {meta.guitar_2_role}
                                  </span>
                                )}
                              </div>
                            )}

                            {meta?.arrangement_notes && (
                              <p className="text-zinc-400 text-[11px] whitespace-pre-line line-clamp-2">
                                {meta.arrangement_notes}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Barras de Desenvolvimento da Banda */}
                        <div className="p-4 space-y-3">
                          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                            <span>Desenvolvimento da Banda</span>
                            <span className="font-mono text-zinc-500">
                              Média: {readiness.avgProgress}% • Mínimo: {readiness.minProgress}%
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5">
                            {readiness.rows.map((row) => {
                              const isMe = currentProfile?.id === row.userId;
                              return (
                                <div
                                  key={row.userId}
                                  className={`p-2.5 rounded-xl border ${
                                    row.notApplicable
                                      ? 'bg-zinc-900/30 border-zinc-800/60 opacity-60'
                                      : isMe
                                      ? 'bg-zinc-900 border-red-500/50'
                                      : 'bg-zinc-900/60 border-zinc-800/90'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      {getInstrumentIcon(row.instrument)}
                                      <span className="font-bold text-white truncate">
                                        {row.memberName}
                                      </span>
                                      <span className="text-[10px] text-zinc-500 flex-shrink-0">
                                        ({INSTRUMENT_LABELS[row.instrument]})
                                      </span>
                                    </div>

                                    {row.notApplicable ? (
                                      <span className="text-[10px] font-mono text-zinc-500 flex-shrink-0">
                                        N/A
                                      </span>
                                    ) : (
                                      <span
                                        className={`font-mono font-black text-xs flex-shrink-0 ${
                                          row.progress >= 80
                                            ? 'text-emerald-400'
                                            : row.progress >= 50
                                            ? 'text-amber-400'
                                            : 'text-red-400'
                                        }`}
                                      >
                                        {row.progress}%
                                      </span>
                                    )}
                                  </div>

                                  {!row.notApplicable && (
                                    <div className="w-full h-2 rounded-full bg-black overflow-hidden border border-zinc-800">
                                      <div
                                        className={`h-full rounded-full transition-all duration-300 ${getBarColor(
                                          row.progress
                                        )}`}
                                        style={{ width: `${row.progress}%` }}
                                      />
                                    </div>
                                  )}

                                  {row.blockerNote && !row.notApplicable && (
                                    <div className="mt-1.5 flex items-start gap-1 text-[11px] text-amber-300/90">
                                      <MessageSquareWarning className="w-3 h-3 flex-shrink-0 mt-0.5 text-amber-400" />
                                      <span className="leading-tight">{row.blockerNote}</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Controle Rápido do Integrante Logado */}
                          {currentProfile && (
                            <div className="pt-3 mt-1 border-t border-zinc-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-black uppercase text-red-400">
                                  Seu preparo:
                                </span>

                                <div className="flex items-center gap-1">
                                  {QUICK_PERCENTAGES.map((pct) => (
                                    <button
                                      key={pct}
                                      type="button"
                                      disabled={myNotApplicable}
                                      onClick={() =>
                                        handleUpdateMyProgress(
                                          song.id,
                                          pct,
                                          myBlockerDraft,
                                          myNotApplicable
                                        )
                                      }
                                      className={`px-2 py-1 rounded text-[11px] font-mono font-bold border transition ${
                                        !myNotApplicable && myProgress === pct
                                          ? pct >= 80
                                            ? 'bg-emerald-500 text-black border-emerald-400'
                                            : pct >= 50
                                            ? 'bg-amber-400 text-black border-amber-300'
                                            : 'bg-red-600 text-white border-red-500'
                                          : 'bg-black border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30'
                                      }`}
                                    >
                                      {pct}%
                                    </button>
                                  ))}
                                </div>

                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  step={5}
                                  disabled={myNotApplicable}
                                  value={myProgress}
                                  onChange={(e) =>
                                    handleUpdateMyProgress(
                                      song.id,
                                      Number(e.target.value),
                                      myBlockerDraft,
                                      myNotApplicable
                                    )
                                  }
                                  className="w-24 accent-red-500 cursor-pointer disabled:opacity-30"
                                  title="Ajuste fino do seu percentual (de 5 em 5%)"
                                />

                                <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer select-none ml-1">
                                  <input
                                    type="checkbox"
                                    checked={myNotApplicable}
                                    onChange={(e) =>
                                      handleUpdateMyProgress(
                                        song.id,
                                        myProgress,
                                        myBlockerDraft,
                                        e.target.checked
                                      )
                                    }
                                    className="rounded border-zinc-700 bg-black accent-red-500"
                                  />
                                  <span>Não toco nesta</span>
                                </label>
                              </div>

                              {/* Campo rápido de dúvida / travamento */}
                              {!myNotApplicable && (
                                <div className="flex items-center gap-1.5 lg:w-80">
                                  <input
                                    type="text"
                                    value={myBlockerDraft}
                                    onChange={(e) =>
                                      setDraftBlockers((prev) => ({
                                        ...prev,
                                        [song.id]: e.target.value
                                      }))
                                    }
                                    onBlur={() =>
                                      handleUpdateMyProgress(
                                        song.id,
                                        myProgress,
                                        myBlockerDraft,
                                        myNotApplicable
                                      )
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.currentTarget.blur();
                                      }
                                    }}
                                    placeholder="Dúvida ou onde travou? (Enter para salvar)"
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-red-500"
                                  />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Modal Criar / Editar Sessão de Ensaio */}
      <RehearsalEditorModal
        isOpen={isEditorOpen}
        onClose={() => {
          setIsEditorOpen(false);
          setRehearsalToEdit(null);
          setRehearsalToDuplicate(null);
        }}
        rehearsalToEdit={rehearsalToEdit}
        rehearsalToDuplicate={rehearsalToDuplicate}
        onSaved={(savedId) => loadAll(savedId)}
      />

      {/* Modal Metadados da Versão Oficial & Arranjo */}
      <RehearsalMetaModal
        isOpen={Boolean(metaModalSong)}
        onClose={() => setMetaModalSong(null)}
        song={metaModalSong?.song || null}
        initialMeta={metaModalSong?.meta || null}
        bandMembers={bandMembers}
        onSaved={() => loadRehearsalDetails(selectedRehearsalId)}
      />

      {/* Modal Modo Treino em Casa (YouTube + Metrônomo + Letra) */}
      <SongStudyModal
        isOpen={Boolean(activeStudyEntry)}
        onClose={() => setStudyModalSong(null)}
        song={activeStudyEntry?.song || null}
        meta={activeStudyEntry?.meta || null}
        notes={activeStudyEntry?.notes || []}
        focusNote={activeStudyEntry?.item.focus_note}
        currentProfile={currentProfile}
        myProgress={
          activeStudyEntry && currentProfile
            ? activeStudyEntry.progressList.find((p) => p.user_id === currentProfile.id) || null
            : null
        }
        onProgressUpdated={() => loadRehearsalDetails(selectedRehearsalId)}
        onOpenMetaEditor={() => {
          if (activeStudyEntry) {
            setStudyModalSong(null);
            setMetaModalSong(activeStudyEntry);
          }
        }}
      />
    </div>
  );
};
