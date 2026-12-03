import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Youtube,
  ExternalLink,
  Volume2,
  VolumeX,
  Guitar,
  Sliders,
  AlertCircle,
  CheckCircle2,
  Minus,
  Plus
} from 'lucide-react';
import { saveSongMemberProgress } from '../../db/database';
import { extractYouTubeVideoId, INSTRUMENT_LABELS } from './rehearsalUtils';
import type {
  MemberProfile,
  Song,
  SongMemberProgress,
  SongNote,
  SongRehearsalMeta
} from '../../types';

interface SongStudyModalProps {
  isOpen: boolean;
  onClose: () => void;
  song: Song | null;
  meta: SongRehearsalMeta | null;
  notes: SongNote[];
  focusNote?: string;
  currentProfile: MemberProfile | null;
  myProgress: SongMemberProgress | null;
  onProgressUpdated: () => void;
  onOpenMetaEditor: () => void;
}

const PROGRESS_STEPS = [0, 25, 50, 75, 100];

export const SongStudyModal: React.FC<SongStudyModalProps> = ({
  isOpen,
  onClose,
  song,
  meta,
  notes,
  focusNote,
  currentProfile,
  myProgress,
  onProgressUpdated,
  onOpenMetaEditor
}) => {
  // Metrônomo
  const [isPlayingClick, setIsPlayingClick] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [customBpm, setCustomBpm] = useState<number>(120);
  const [activeBeat, setActiveBeat] = useState<number>(0);

  // Meu Progresso rápido dentro do modo estudo
  const [progress, setProgress] = useState<number>(0);
  const [blockerNote, setBlockerNote] = useState<string>('');
  const [notApplicable, setNotApplicable] = useState<boolean>(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const beatRef = useRef<number>(0);

  useEffect(() => {
    if (isOpen && song) {
      setCustomBpm(song.bpm || 120);
      setSpeedMultiplier(1);
      setProgress(myProgress?.progress ?? 0);
      setBlockerNote(myProgress?.blocker_note ?? '');
      setNotApplicable(Boolean(myProgress?.not_applicable));
      setSavedFeedback(false);
    } else {
      stopMetronome();
    }
    return () => {
      stopMetronome();
    };
  }, [isOpen, song, myProgress]);

  const stopMetronome = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsPlayingClick(false);
    setActiveBeat(0);
    beatRef.current = 0;
  };

  const effectiveBpm = Math.max(30, Math.min(300, Math.round(customBpm * speedMultiplier)));

  const playClickSound = (isAccent: boolean) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isAccent ? 1200 : 820, ctx.currentTime);

      gain.gain.setValueAtTime(isAccent ? 0.35 : 0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.05);
    } catch {
      // Silencioso se o navegador bloquear Web Audio
    }
  };

  useEffect(() => {
    if (!isPlayingClick) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const intervalMs = Math.round((60 / effectiveBpm) * 1000);

    const tick = () => {
      const nextBeat = (beatRef.current % 4) + 1;
      beatRef.current = nextBeat;
      setActiveBeat(nextBeat);
      playClickSound(nextBeat === 1);
    };

    tick();
    timerRef.current = window.setInterval(tick, intervalMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isPlayingClick, effectiveBpm]);

  if (!isOpen || !song) return null;

  const ytVideoId = extractYouTubeVideoId(meta?.reference_url);

  const handleSaveMyProgress = async (
    nextProgress = progress,
    nextNote = blockerNote,
    nextNA = notApplicable
  ) => {
    if (!currentProfile) return;
    await saveSongMemberProgress({
      song_id: song.id,
      user_id: currentProfile.id,
      member_name: currentProfile.name,
      instrument: currentProfile.instrument,
      progress: nextProgress,
      blocker_note: nextNote.trim(),
      not_applicable: nextNA
    });
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
    onProgressUpdated();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5">
      <div
        className="fixed inset-0 bg-black/85 backdrop-blur-sm"
        onClick={() => {
          stopMetronome();
          onClose();
        }}
      />

      <div className="relative w-full max-w-5xl bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl z-10 flex flex-col max-h-[94vh] overflow-hidden text-white">
        {/* Topo */}
        <div className="flex items-center justify-between gap-2 p-4 border-b border-zinc-800 bg-zinc-900/50">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-yellow-400 text-black">
                MODO TREINO
              </span>
              <h2 className="text-base sm:text-xl font-black uppercase tracking-tight truncate">
                {song.title}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-0.5 font-mono">
              <span>{song.artist}</span>
              <span>•</span>
              <span className="text-yellow-400 font-bold">Tom: {song.key}</span>
              <span>•</span>
              <span className="text-cyan-400 font-bold">{song.bpm} BPM</span>
              {meta?.tuning && (
                <>
                  <span>•</span>
                  <span className="text-amber-300">Afinação: {meta.tuning}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                stopMetronome();
                onOpenMetaEditor();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 flex items-center gap-1.5"
              title="Editar links e combinados"
            >
              <Sliders className="w-3.5 h-3.5 text-yellow-400" />
              <span className="hidden sm:inline">Editar Arranjo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopMetronome();
                onClose();
              }}
              className="p-1.5 text-zinc-400 hover:text-white rounded-lg active:bg-zinc-800"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Conteúdo Principal (2 colunas no desktop) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Coluna Esquerda: YouTube + Metrônomo + Combinados */}
          <div className="lg:col-span-5 space-y-4">
            {/* Player YouTube ou Aviso */}
            <div className="rounded-xl overflow-hidden border border-zinc-800 bg-black">
              {ytVideoId ? (
                <div className="aspect-video w-full bg-black">
                  <iframe
                    src={`https://www.youtube.com/embed/${ytVideoId}?rel=0`}
                    title={`Referência oficial - ${song.title}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
              ) : (
                <div className="p-5 text-center space-y-2.5 bg-zinc-900/40">
                  <Youtube className="w-8 h-8 text-zinc-600 mx-auto" />
                  <p className="text-xs text-zinc-400">
                    {meta?.reference_url
                      ? 'Link de referência cadastrado (não é player YouTube).'
                      : 'Nenhum link oficial do YouTube cadastrado ainda.'}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenMetaEditor}
                    className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-yellow-400 text-xs font-bold rounded-lg transition"
                  >
                    + Adicionar Link da Versão Oficial
                  </button>
                </div>
              )}

              {/* Links externos rápidos */}
              {(meta?.reference_url || meta?.tab_url) && (
                <div className="p-2.5 bg-zinc-900/70 border-t border-zinc-800 flex flex-wrap gap-2">
                  {meta?.reference_url && (
                    <a
                      href={meta.reference_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-[130px] px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-300 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <Youtube className="w-3.5 h-3.5" />
                      <span>Abrir Referência</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {meta?.tab_url && (
                    <a
                      href={meta.tab_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-[130px] px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <span>Abrir Cifra / Tab</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Metrônomo no BPM da Música */}
            <div className="p-3.5 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {isPlayingClick ? (
                    <Volume2 className="w-4 h-4 text-yellow-400 animate-pulse" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-zinc-500" />
                  )}
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-200">
                    Metrônomo de Estudo
                  </span>
                </div>

                {/* Indicador visual de 4 tempos */}
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4].map((beat) => (
                    <span
                      key={beat}
                      className={`w-2.5 h-2.5 rounded-full transition-transform ${
                        activeBeat === beat
                          ? beat === 1
                            ? 'bg-yellow-400 scale-125 shadow-sm shadow-yellow-400'
                            : 'bg-cyan-400 scale-110'
                          : 'bg-zinc-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCustomBpm((b) => Math.max(40, b - 5))}
                    className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                    title="-5 BPM"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <div className="px-2.5 py-1 rounded bg-black border border-zinc-800 font-mono text-sm font-black text-cyan-300 min-w-[82px] text-center">
                    {effectiveBpm} BPM
                  </div>
                  <button
                    type="button"
                    onClick={() => setCustomBpm((b) => Math.min(280, b + 5))}
                    className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                    title="+5 BPM"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPlayingClick((p) => !p)}
                  className={`px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition active:scale-95 ${
                    isPlayingClick
                      ? 'bg-red-500 hover:bg-red-400 text-white'
                      : 'bg-yellow-400 hover:bg-yellow-300 text-black'
                  }`}
                >
                  {isPlayingClick ? 'Parar Click' : 'Tocar Click'}
                </button>
              </div>

              {/* Presets de velocidade para tirar trechos difíceis */}
              <div className="flex items-center gap-1.5 text-[11px] font-mono">
                <span className="text-zinc-500 mr-1">Velocidade:</span>
                {[0.75, 0.85, 1].map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => setSpeedMultiplier(mult)}
                    className={`px-2 py-0.5 rounded border transition ${
                      speedMultiplier === mult
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {Math.round(mult * 100)}%
                  </button>
                ))}
              </div>
            </div>

            {/* Combinados de Arranjo e Divisão de Guitarras */}
            <div className="p-3.5 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase text-yellow-400">
                <Guitar className="w-4 h-4" />
                <span>Combinados da Banda</span>
              </div>

              {focusNote && (
                <div className="p-2 rounded-lg bg-yellow-400/10 border border-yellow-500/30 text-xs text-yellow-200">
                  <strong className="uppercase text-[10px] text-yellow-400 block">
                    Foco neste ensaio:
                  </strong>
                  {focusNote}
                </div>
              )}

              <div className="space-y-1.5 text-xs">
                {meta?.guitar_1_role && (
                  <div className="p-2 rounded bg-black/60 border border-zinc-800">
                    <span className="text-yellow-400 font-bold">Guitarra 1:</span>{' '}
                    <span className="text-zinc-200">{meta.guitar_1_role}</span>
                  </div>
                )}
                {meta?.guitar_2_role && (
                  <div className="p-2 rounded bg-black/60 border border-zinc-800">
                    <span className="text-amber-400 font-bold">Guitarra 2:</span>{' '}
                    <span className="text-zinc-200">{meta.guitar_2_role}</span>
                  </div>
                )}
                {meta?.arrangement_notes ? (
                  <div className="p-2.5 rounded bg-black/60 border border-zinc-800 whitespace-pre-line text-zinc-200 leading-relaxed">
                    {meta.arrangement_notes}
                  </div>
                ) : (
                  !meta?.guitar_1_role &&
                  !meta?.guitar_2_role && (
                    <p className="text-zinc-500 italic">
                      Nenhum combinado de arranjo registrado ainda. Clique em &ldquo;Editar
                      Arranjo&rdquo; para definir intro, fim e divisões.
                    </p>
                  )
                )}
              </div>

              {notes.length > 0 && (
                <div className="pt-2 border-t border-zinc-800 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-zinc-400">
                    Anotações por Instrumento:
                  </span>
                  {notes.map((n) => (
                    <div key={n.id} className="text-xs text-zinc-300">
                      <span className="text-cyan-400 font-bold uppercase mr-1.5">
                        [{INSTRUMENT_LABELS[n.instrument as keyof typeof INSTRUMENT_LABELS] || n.instrument}]
                      </span>
                      {n.content}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Coluna Direita: Letra / Cifra */}
          <div className="lg:col-span-7 flex flex-col">
            <div className="flex-1 bg-black border border-zinc-800 rounded-xl p-4 sm:p-5 overflow-y-auto max-h-[58vh] lg:max-h-none space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 pb-2 border-b border-zinc-900">
                Letra &amp; Estrutura
              </div>
              {song.lyrics ? (
                song.lyrics.split('\n').map((line, i) => {
                  const trimmed = line.trim();
                  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
                    const isChorus = trimmed.toLowerCase().includes('refrão');
                    const isSolo = trimmed.toLowerCase().includes('solo');
                    return (
                      <div
                        key={i}
                        className={`inline-block px-2.5 py-0.5 rounded text-xs font-black uppercase my-1 border ${
                          isChorus
                            ? 'bg-yellow-400 text-black border-yellow-300'
                            : isSolo
                            ? 'bg-cyan-500 text-black border-cyan-400'
                            : 'bg-zinc-800 text-zinc-200 border-zinc-700'
                        }`}
                      >
                        {trimmed}
                      </div>
                    );
                  }
                  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
                    return (
                      <div key={i} className="text-zinc-500 italic text-xs font-mono">
                        {trimmed}
                      </div>
                    );
                  }
                  if (!trimmed) return <div key={i} className="h-2" />;
                  return (
                    <div key={i} className="text-zinc-100 text-sm sm:text-base font-medium leading-relaxed">
                      {line}
                    </div>
                  );
                })
              ) : (
                <p className="text-zinc-500 text-sm italic">
                  Esta música ainda não possui letra cadastrada na Biblioteca.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Rodapé: Atualizar Meu Progresso direto do Modo Treino */}
        {currentProfile && (
          <div className="p-3.5 sm:px-5 border-t border-zinc-800 bg-zinc-900/70 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black uppercase text-zinc-300">
                Meu Progresso ({INSTRUMENT_LABELS[currentProfile.instrument]}):
              </span>
              <div className="flex items-center gap-1">
                {PROGRESS_STEPS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    disabled={notApplicable}
                    onClick={() => {
                      setProgress(val);
                      handleSaveMyProgress(val, blockerNote, notApplicable);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border transition ${
                      !notApplicable && progress === val
                        ? val >= 80
                          ? 'bg-emerald-500 text-black border-emerald-400'
                          : val >= 50
                          ? 'bg-yellow-400 text-black border-yellow-300'
                          : 'bg-red-500 text-white border-red-400'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30'
                    }`}
                  >
                    {val}%
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-1 md:max-w-md items-center gap-2">
              <div className="relative flex-1">
                <AlertCircle className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={blockerNote}
                  onChange={(e) => setBlockerNote(e.target.value)}
                  onBlur={() => handleSaveMyProgress(progress, blockerNote, notApplicable)}
                  placeholder="Alguma dúvida ou parte difícil? (opcional)"
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-black border border-zinc-700 text-xs text-white focus:outline-none focus:border-yellow-400"
                />
              </div>

              {savedFeedback && (
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1 flex-shrink-0">
                  <CheckCircle2 className="w-4 h-4" /> Salvo
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
