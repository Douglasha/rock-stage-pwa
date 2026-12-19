// ==============================================================================
// ROCK STAGE PWA - DATA TYPES & SCHEMAS
// ==============================================================================

export interface Band {
  id: string;
  name: string;
  created_at: string;
}

export interface Song {
  id: string;
  band_id: string;
  title: string;
  artist: string;
  key: string;
  bpm: number;
  duration_sec: number;
  lyrics: string;
  structure: string; // e.g., "[Intro] [V1] [Refrão] [Solo] [Outro]"
  created_at: string;
}

export interface Setlist {
  id: string;
  band_id: string;
  title: string;
  event_date: string | null;
  venue: string;
  is_active: boolean;
  created_at: string;
}

export interface SetlistItem {
  id: string;
  setlist_id: string;
  song_id: string;
  position: number;
  set_block: string; // e.g. "Abertura", "Bloco 1", "Bloco 2", "Bis"
  override_key?: string | null;
  specific_note?: string;
  created_at: string;
}

export interface SongNote {
  id: string;
  song_id: string;
  user_id?: string | null;
  instrument: string; // 'guitar_1' | 'guitar_2' | 'bass' | 'drums' | 'keys' | 'vocals' | 'general'
  content: string;
  created_at: string;
}

// Composite type for the active performance view on stage
export interface ActiveStageSong {
  item: SetlistItem;
  song: Song;
  effectiveKey: string;
  notes: SongNote[];
  totalInSet: number;
  currentIndex: number;
}

export type InstrumentType =
  | 'guitar_1'
  | 'guitar_2'
  | 'acoustic_guitar'
  | 'bass'
  | 'drums'
  | 'keys'
  | 'vocals'
  | 'backing_vocals'
  | 'general';

export type AppTheme = 'oled' | 'light';

export type UserStatus = 'pending' | 'approved' | 'blocked';
export type UserRole = 'admin' | 'member';

export interface MemberProfile {
  id: string;
  band_id: string;
  name: string;
  email: string;
  password?: string;
  instrument: InstrumentType;
  secondary_instrument?: InstrumentType | null;
  role: UserRole;
  status: UserStatus;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
}

export type AppViewMode = 'stage' | 'manager' | 'login' | 'pending';

// ==============================================================================
// MÓDULO ENSAIO & TREINO EM CASA
// ==============================================================================

export type RehearsalLifecycleStatus = 'studying' | 'ready' | 'show_ready';

export interface Rehearsal {
  id: string;
  band_id: string;
  title: string;
  rehearsal_date: string | null;
  location: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

export interface RehearsalItem {
  id: string;
  rehearsal_id: string;
  song_id: string;
  position: number;
  focus_note: string;
  created_at: string;
}

export interface SongRehearsalMeta {
  song_id: string;
  reference_url: string;
  tab_url: string;
  tuning: string;
  guitar_1_role: string;
  guitar_2_role: string;
  arrangement_notes: string;
  rehearsal_status: RehearsalLifecycleStatus;
  updated_at: string;
}

export interface SongMemberProgress {
  id: string; // `${song_id}__${user_id}`
  song_id: string;
  user_id: string;
  member_name: string;
  instrument: InstrumentType;
  progress: number; // 0..100
  blocker_note: string;
  not_applicable: boolean;
  updated_at: string;
}

export interface RehearsalSongFull {
  item: RehearsalItem;
  song: Song;
  meta: SongRehearsalMeta | null;
  progressList: SongMemberProgress[];
  notes: SongNote[];
}


