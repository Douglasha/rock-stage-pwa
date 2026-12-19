import type {
  InstrumentType,
  MemberProfile,
  RehearsalLifecycleStatus,
  SongMemberProgress
} from '../../types';

export const INSTRUMENT_LABELS: Record<InstrumentType, string> = {
  vocals: 'Voz',
  backing_vocals: 'Backing Vocal',
  guitar_1: 'Guitarra 1',
  guitar_2: 'Guitarra 2',
  acoustic_guitar: 'Violão',
  bass: 'Baixo',
  drums: 'Bateria',
  keys: 'Teclado',
  general: 'Geral'
};

export const TUNING_PRESETS = [
  'Padrão (E)',
  'Meio Tom Abaixo (Eb)',
  'Drop D',
  'Drop C#',
  'Um Tom Abaixo (D)',
  'Drop C',
  'Open G'
];

export const LIFECYCLE_LABELS: Record<
  RehearsalLifecycleStatus,
  { label: string; colorClass: string }
> = {
  studying: {
    label: 'Em Estudo',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40'
  },
  ready: {
    label: 'Pronta p/ Ensaio',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
  },
  show_ready: {
    label: 'Aprovada p/ Show',
    colorClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
  }
};

/**
 * Extrai o ID de vídeo de URLs do YouTube (watch, youtu.be, shorts, music, embed).
 */
export function extractYouTubeVideoId(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id && id.length >= 6 ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = url.searchParams.get('v');
      if (v) return v;

      const segments = url.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')
      ) {
        return segments[1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export interface MemberProgressRow {
  userId: string;
  memberName: string;
  instrument: InstrumentType;
  progress: number;
  blockerNote: string;
  notApplicable: boolean;
  hasReported: boolean;
}

export interface SongReadinessSummary {
  rows: MemberProgressRow[];
  activeRows: MemberProgressRow[];
  minProgress: number;
  avgProgress: number;
  status: 'ready' | 'almost' | 'blocked';
  bottleneck: MemberProgressRow | null;
}

/**
 * Combina os integrantes aprovados da banda com os registros de progresso da música
 * e calcula a prontidão pela regra do "elo mais fraco" (menor percentual entre participantes).
 */
export function computeSongReadiness(
  bandMembers: MemberProfile[],
  progressList: SongMemberProgress[],
  currentProfile: MemberProfile | null
): SongReadinessSummary {
  const byUserId = new Map<string, SongMemberProgress>();
  for (const p of progressList) {
    byUserId.set(p.user_id, p);
  }

  // Garante lista de integrantes aprovados + usuário atual (se ainda não constar)
  const memberMap = new Map<string, { id: string; name: string; instrument: InstrumentType }>();
  for (const m of bandMembers) {
    if (m.status === 'approved') {
      memberMap.set(m.id, { id: m.id, name: m.name, instrument: m.instrument });
    }
  }
  if (currentProfile && !memberMap.has(currentProfile.id)) {
    memberMap.set(currentProfile.id, {
      id: currentProfile.id,
      name: currentProfile.name,
      instrument: currentProfile.instrument
    });
  }
  // Inclui também quem já registrou progresso mesmo que não esteja no cache local de profiles
  for (const p of progressList) {
    if (!memberMap.has(p.user_id)) {
      memberMap.set(p.user_id, {
        id: p.user_id,
        name: p.member_name,
        instrument: p.instrument
      });
    }
  }

  const rows: MemberProgressRow[] = Array.from(memberMap.values()).map((member) => {
    const rec = byUserId.get(member.id);
    return {
      userId: member.id,
      memberName: rec?.member_name || member.name,
      instrument: rec?.instrument || member.instrument,
      progress: rec ? rec.progress : 0,
      blockerNote: rec?.blocker_note || '',
      notApplicable: Boolean(rec?.not_applicable),
      hasReported: Boolean(rec)
    };
  });

  // Ordena deixando quem tem menor progresso (e participa) em destaque visual coerente, ou por instrumento
  const instrumentOrder: Record<InstrumentType, number> = {
    vocals: 1,
    backing_vocals: 2,
    guitar_1: 3,
    guitar_2: 4,
    acoustic_guitar: 5,
    bass: 6,
    drums: 7,
    keys: 8,
    general: 9
  };
  rows.sort((a, b) => {
    if (a.notApplicable !== b.notApplicable) return a.notApplicable ? 1 : -1;
    return (instrumentOrder[a.instrument] || 99) - (instrumentOrder[b.instrument] || 99);
  });

  const activeRows = rows.filter((r) => !r.notApplicable);

  if (activeRows.length === 0) {
    return {
      rows,
      activeRows,
      minProgress: 0,
      avgProgress: 0,
      status: 'blocked',
      bottleneck: null
    };
  }

  let bottleneck = activeRows[0];
  let sum = 0;
  for (const row of activeRows) {
    sum += row.progress;
    if (row.progress < bottleneck.progress) {
      bottleneck = row;
    }
  }

  const minProgress = bottleneck.progress;
  const avgProgress = Math.round(sum / activeRows.length);

  let status: 'ready' | 'almost' | 'blocked' = 'blocked';
  if (minProgress >= 80) {
    status = 'ready';
  } else if (minProgress >= 50) {
    status = 'almost';
  }

  return {
    rows,
    activeRows,
    minProgress,
    avgProgress,
    status,
    bottleneck
  };
}
