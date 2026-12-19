import Dexie, { type Table } from 'dexie';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type {
  Band,
  Song,
  Setlist,
  SetlistItem,
  SongNote,
  ActiveStageSong,
  MemberProfile,
  InstrumentType,
  UserStatus,
  UserRole,
  Rehearsal,
  RehearsalItem,
  SongRehearsalMeta,
  SongMemberProgress,
  RehearsalSongFull
} from '../types';

export class StageDatabase extends Dexie {
  bands!: Table<Band, string>;
  songs!: Table<Song, string>;
  setlists!: Table<Setlist, string>;
  setlist_items!: Table<SetlistItem, string>;
  song_notes!: Table<SongNote, string>;
  profiles!: Table<MemberProfile, string>;
  rehearsals!: Table<Rehearsal, string>;
  rehearsal_items!: Table<RehearsalItem, string>;
  song_rehearsal_meta!: Table<SongRehearsalMeta, string>;
  song_member_progress!: Table<SongMemberProgress, string>;

  constructor() {
    super('RockStageDB');
    this.version(3).stores({
      bands: 'id, name',
      songs: 'id, band_id, title, artist, key, bpm',
      setlists: 'id, band_id, is_active',
      setlist_items: 'id, setlist_id, song_id, position, set_block',
      song_notes: 'id, song_id, instrument',
      profiles: 'id, band_id, email, instrument, role, status'
    });
    this.version(4).stores({
      bands: 'id, name',
      songs: 'id, band_id, title, artist, key, bpm',
      setlists: 'id, band_id, is_active',
      setlist_items: 'id, setlist_id, song_id, position, set_block',
      song_notes: 'id, song_id, instrument',
      profiles: 'id, band_id, email, instrument, role, status',
      rehearsals: 'id, band_id, is_active, rehearsal_date',
      rehearsal_items: 'id, rehearsal_id, song_id, position',
      song_rehearsal_meta: 'song_id, rehearsal_status',
      song_member_progress: 'id, song_id, user_id, instrument'
    });
  }
}

export const db = new StageDatabase();

// ==============================================================================
// SINCRONIZAÇÃO NUVEM (SUPABASE) <-> CACHE LOCAL (DEXIE)
// ==============================================================================

/**
 * Envia todos os dados locais do Dexie para a nuvem do Supabase.
 * Garante que músicas, repertórios e itens cadastrados no navegador subam para o servidor
 * e fiquem imediatamente disponíveis para todos os demais integrantes da banda.
 */
export async function uploadAllLocalDataToSupabase(): Promise<{
  success: boolean;
  songsCount: number;
  setlistsCount: number;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, songsCount: 0, setlistsCount: 0, error: 'Supabase não está configurado.' };
  }

  try {
    // 1. Garante que a banda padrão exista no Supabase
    await supabase.from('bands').upsert({ id: 'b001-rock-band', name: 'Delta Brothers' });

    const localBands = await db.bands.toArray();
    for (const b of localBands) {
      if (b.id && b.name) {
        await supabase.from('bands').upsert({ id: b.id, name: b.name });
      }
    }

    // 2. Normaliza e envia todas as músicas locais para o Supabase
    const localSongs = await db.songs.toArray();
    const sanitizedSongs = localSongs.map((s) => ({
      id: s.id,
      band_id: s.band_id || 'b001-rock-band',
      title: s.title ? s.title.trim() : 'Sem título',
      artist: s.artist ? s.artist.trim() : 'Delta Brothers',
      key: s.key || 'E',
      bpm: (Number(s.bpm) > 0 && Number(s.bpm) < 350) ? Number(s.bpm) : 120,
      duration_sec: Number(s.duration_sec) || 0,
      lyrics: s.lyrics || '',
      structure: s.structure || '',
      created_at: s.created_at || new Date().toISOString()
    }));

    if (sanitizedSongs.length > 0) {
      // Envia em lotes de 40 músicas para garantir requisições rápidas e sem falhas de payload
      for (let i = 0; i < sanitizedSongs.length; i += 40) {
        const chunk = sanitizedSongs.slice(i, i + 40);
        const { error: songsErr } = await supabase.from('songs').upsert(chunk);
        if (songsErr) {
          console.error('Erro ao enviar lote de músicas para o Supabase:', songsErr);
          return {
            success: false,
            songsCount: 0,
            setlistsCount: 0,
            error: `Erro ao subir músicas: ${songsErr.message}`
          };
        }
      }
    }

    // 3. Normaliza e envia todos os repertórios (setlists) locais
    const localSetlists = await db.setlists.toArray();
    const sanitizedSetlists = localSetlists.map((sl) => ({
      id: sl.id,
      band_id: sl.band_id || 'b001-rock-band',
      title: sl.title ? sl.title.trim() : 'Repertório',
      event_date: sl.event_date || null,
      venue: sl.venue || '',
      is_active: Boolean(sl.is_active),
      created_at: sl.created_at || new Date().toISOString()
    }));

    if (sanitizedSetlists.length > 0) {
      const { error: slErr } = await supabase.from('setlists').upsert(sanitizedSetlists);
      if (slErr) console.warn('Aviso ao enviar setlists para o Supabase:', slErr);
    }

    // 4. Envia todos os itens de setlists (músicas dentro dos repertórios)
    const localItems = await db.setlist_items.toArray();
    if (localItems.length > 0) {
      const validSongIds = new Set(sanitizedSongs.map((s) => s.id));
      const validItems = localItems
        .filter((it) => validSongIds.has(it.song_id))
        .map((it) => ({
          id: it.id,
          setlist_id: it.setlist_id,
          song_id: it.song_id,
          position: it.position,
          set_block: it.set_block || 'Set 1',
          override_key: it.override_key || null,
          specific_note: it.specific_note || '',
          created_at: it.created_at || new Date().toISOString()
        }));

      if (validItems.length > 0) {
        for (let i = 0; i < validItems.length; i += 40) {
          const chunk = validItems.slice(i, i + 40);
          const { error: itemsErr } = await supabase.from('setlist_items').upsert(chunk);
          if (itemsErr) console.warn('Aviso ao enviar itens de setlist:', itemsErr);
        }
      }
    }

    // 5. Envia notas de músicas se houver
    const localNotes = await db.song_notes.toArray();
    if (localNotes.length > 0) {
      const { error: notesErr } = await supabase.from('song_notes').upsert(localNotes);
      if (notesErr) console.warn('Aviso ao enviar notas para o Supabase:', notesErr);
    }

    // 6. Envia dados do módulo Ensaio (ignora silenciosamente se migration ainda não foi aplicada)
    try {
      const localRehearsals = await db.rehearsals.toArray();
      if (localRehearsals.length > 0) {
        await supabase.from('rehearsals').upsert(localRehearsals);
      }
      const validSongIdsForRehearsal = new Set(sanitizedSongs.map((s) => s.id));
      const localRehearsalItems = (await db.rehearsal_items.toArray()).filter((it) =>
        validSongIdsForRehearsal.has(it.song_id)
      );
      if (localRehearsalItems.length > 0) {
        await supabase.from('rehearsal_items').upsert(localRehearsalItems);
      }
      const localMeta = (await db.song_rehearsal_meta.toArray()).filter((m) =>
        validSongIdsForRehearsal.has(m.song_id)
      );
      if (localMeta.length > 0) {
        await supabase.from('song_rehearsal_meta').upsert(localMeta);
      }
      const localProgress = (await db.song_member_progress.toArray()).filter((p) =>
        validSongIdsForRehearsal.has(p.song_id)
      );
      if (localProgress.length > 0) {
        await supabase.from('song_member_progress').upsert(localProgress);
      }
    } catch (rehearsalErr) {
      console.warn('Aviso ao enviar dados de ensaio para o Supabase:', rehearsalErr);
    }

    return {
      success: true,
      songsCount: sanitizedSongs.length,
      setlistsCount: sanitizedSetlists.length
    };
  } catch (err: any) {
    console.error('Falha ao subir dados locais para o Supabase:', err);
    return {
      success: false,
      songsCount: 0,
      setlistsCount: 0,
      error: err.message || 'Falha de comunicação com o Supabase'
    };
  }
}

export async function syncFromSupabase(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    // 1. Verifica se temos dados locais no dispositivo
    const localSongCount = await db.songs.count();

    // 2. Busca lista de IDs da nuvem para conferir volume
    const { data: cloudSongs } = await supabase.from('songs').select('id');
    const cloudCount = cloudSongs?.length ?? 0;

    // Se o banco local possui músicas cadastradas e a nuvem possui menos (ou nenhuma),
    // subimos os dados locais automaticamente para a nuvem
    if (localSongCount > 0 && cloudCount < localSongCount) {
      console.log(`Subindo ${localSongCount} músicas locais para a nuvem Supabase...`);
      await uploadAllLocalDataToSupabase();
    }

    // 3. Busca todos os dados da nuvem para atualizar o cache local
    const [bandsRes, songsRes, setlistsRes, itemsRes, notesRes, profilesRes] = await Promise.all([
      supabase.from('bands').select('*'),
      supabase.from('songs').select('*').order('title'),
      supabase.from('setlists').select('*'),
      supabase.from('setlist_items').select('*'),
      supabase.from('song_notes').select('*'),
      supabase.from('profiles').select('*')
    ]);

    await db.transaction('rw', [db.bands, db.songs, db.setlists, db.setlist_items, db.song_notes, db.profiles], async () => {
      if (bandsRes.data?.length) {
        for (const b of bandsRes.data) await db.bands.put(b);
      }
      if (songsRes.data?.length) {
        for (const s of songsRes.data) await db.songs.put(s);
      }
      if (setlistsRes.data?.length) {
        for (const sl of setlistsRes.data) await db.setlists.put(sl);
      }
      if (itemsRes.data?.length) {
        for (const it of itemsRes.data) await db.setlist_items.put(it);
      }
      if (notesRes.data?.length) {
        for (const n of notesRes.data) await db.song_notes.put(n);
      }
      if (profilesRes.data?.length) {
        for (const p of profilesRes.data) await db.profiles.put(p);
      }
    });

    // 4. Sincroniza tabelas do módulo Ensaio (sem impactar fluxo principal caso migration ainda não exista)
    await syncRehearsalFromSupabase();
  } catch (err) {
    console.warn('Erro ao sincronizar com o Supabase:', err);
  }
}

export async function syncRehearsalFromSupabase(): Promise<{ cloudReady: boolean }> {
  if (!isSupabaseConfigured || !supabase) return { cloudReady: false };
  try {
    const [rehearsalsRes, rItemsRes, metaRes, progressRes] = await Promise.all([
      supabase.from('rehearsals').select('*').order('created_at', { ascending: false }),
      supabase.from('rehearsal_items').select('*').order('position'),
      supabase.from('song_rehearsal_meta').select('*'),
      supabase.from('song_member_progress').select('*')
    ]);

    if (
      rehearsalsRes.error?.code === '42P01' ||
      rehearsalsRes.error?.message?.includes('does not exist') ||
      rehearsalsRes.error?.message?.includes('schema cache')
    ) {
      return { cloudReady: false };
    }

    await db.transaction(
      'rw',
      [db.rehearsals, db.rehearsal_items, db.song_rehearsal_meta, db.song_member_progress],
      async () => {
        if (!rehearsalsRes.error && rehearsalsRes.data) {
          for (const r of rehearsalsRes.data) await db.rehearsals.put(r);
        }
        if (!rItemsRes.error && rItemsRes.data) {
          for (const it of rItemsRes.data) await db.rehearsal_items.put(it);
        }
        if (!metaRes.error && metaRes.data) {
          for (const m of metaRes.data) await db.song_rehearsal_meta.put(m);
        }
        if (!progressRes.error && progressRes.data) {
          for (const p of progressRes.data) await db.song_member_progress.put(p);
        }
      }
    );

    return { cloudReady: !rehearsalsRes.error };
  } catch (err) {
    console.warn('Aviso ao sincronizar módulo Ensaio:', err);
    return { cloudReady: false };
  }
}

// ==============================================================================
// SETLIST CRUD
// ==============================================================================

export async function getAllSetlists(): Promise<Setlist[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('setlists')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        for (const sl of data) {
          await db.setlists.put(sl);
        }
      }
    } catch (err) {
      console.warn('Erro ao buscar setlists do Supabase:', err);
    }
  }
  return await db.setlists.toArray();
}

export async function getActiveSetlist(): Promise<Setlist | undefined> {
  const active = await db.setlists.filter((s) => Boolean(s.is_active)).first();
  if (active) return active;
  return await db.setlists.toCollection().first();
}

export async function getSetlistById(id: string): Promise<Setlist | undefined> {
  return await db.setlists.get(id);
}

export async function setActiveSetlist(setlistId: string): Promise<void> {
  await db.transaction('rw', db.setlists, async () => {
    const all = await db.setlists.toArray();
    for (const s of all) {
      await db.setlists.update(s.id, { is_active: s.id === setlistId });
    }
  });

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('setlists').update({ is_active: false }).neq('id', setlistId);
      await supabase.from('setlists').update({ is_active: true }).eq('id', setlistId);
    } catch (err) {
      console.warn('Erro ao sincronizar setlist ativo com Supabase:', err);
    }
  }
}

export async function createSetlist(
  data: Omit<Setlist, 'id' | 'created_at'>
): Promise<string> {
  const id = `setlist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const newSetlist: Setlist = {
    ...data,
    id,
    created_at: new Date().toISOString()
  };
  await db.setlists.put(newSetlist);

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('setlists').upsert(newSetlist);
      if (error) console.error('Erro ao salvar setlist no Supabase:', error);
    } catch (err) {
      console.warn('Erro ao salvar setlist no Supabase:', err);
    }
  }

  return id;
}

export async function updateSetlist(id: string, updates: Partial<Setlist>): Promise<void> {
  await db.setlists.update(id, updates);

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('setlists').update(updates).eq('id', id);
      if (error) console.error('Erro ao atualizar setlist no Supabase:', error);
    } catch (err) {
      console.warn('Erro ao atualizar setlist no Supabase:', err);
    }
  }
}

export async function deleteSetlist(id: string): Promise<void> {
  await db.transaction('rw', [db.setlists, db.setlist_items], async () => {
    await db.setlist_items.where('setlist_id').equals(id).delete();
    await db.setlists.delete(id);
  });

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('setlists').delete().eq('id', id);
    } catch (err) {
      console.warn('Erro ao deletar setlist no Supabase:', err);
    }
  }
}

// ==============================================================================
// SONGS CRUD
// ==============================================================================

export async function getAllSongs(): Promise<Song[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('songs')
        .select('*')
        .order('title');
      if (!error && data) {
        for (const s of data) {
          await db.songs.put(s);
        }
      }
    } catch (err) {
      console.warn('Erro ao buscar músicas do Supabase:', err);
    }
  }
  return await db.songs.orderBy('title').toArray();
}

export async function getSongById(id: string): Promise<Song | undefined> {
  return await db.songs.get(id);
}

export async function saveSong(
  data: Omit<Song, 'id' | 'created_at'> & { id?: string }
): Promise<string> {
  const id = data.id || `song-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const bpmNum = Number(data.bpm);
  const song: Song = {
    id,
    band_id: data.band_id || 'b001-rock-band',
    title: data.title ? data.title.trim() : 'Sem título',
    artist: data.artist ? data.artist.trim() : 'Delta Brothers',
    key: data.key || 'E',
    bpm: (bpmNum > 0 && bpmNum < 350) ? bpmNum : 120,
    duration_sec: Number(data.duration_sec) || 0,
    lyrics: data.lyrics || '',
    structure: data.structure || '',
    created_at: new Date().toISOString()
  };

  await db.songs.put(song);

  if (isSupabaseConfigured && supabase) {
    try {
      // Garante que a banda exista no Supabase antes de inserir a música
      await supabase.from('bands').upsert({ id: 'b001-rock-band', name: 'Delta Brothers' });
      const { error } = await supabase.from('songs').upsert(song);
      if (error) {
        console.error('Erro ao salvar música no Supabase:', error);
      }
    } catch (err) {
      console.warn('Erro ao sincronizar música no Supabase:', err);
    }
  }

  return id;
}

export async function deleteSong(songId: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.songs, db.setlist_items, db.song_notes, db.rehearsal_items, db.song_rehearsal_meta, db.song_member_progress],
    async () => {
      await db.setlist_items.where('song_id').equals(songId).delete();
      await db.song_notes.where('song_id').equals(songId).delete();
      await db.rehearsal_items.where('song_id').equals(songId).delete();
      await db.song_rehearsal_meta.delete(songId);
      await db.song_member_progress.where('song_id').equals(songId).delete();
      await db.songs.delete(songId);
    }
  );

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('songs').delete().eq('id', songId);
    } catch (err) {
      console.warn('Erro ao deletar música no Supabase:', err);
    }
  }
}

// ==============================================================================
// SETLIST ITEMS & STAGE
// ==============================================================================

export async function getSetlistFullData(setlistId: string): Promise<ActiveStageSong[]> {
  // Se online, atualiza os itens desse setlist do Supabase
  if (isSupabaseConfigured && supabase) {
    try {
      const { data: cloudItems, error } = await supabase
        .from('setlist_items')
        .select('*')
        .eq('setlist_id', setlistId)
        .order('position');
      if (!error && cloudItems && cloudItems.length > 0) {
        await db.transaction('rw', db.setlist_items, async () => {
          await db.setlist_items.where('setlist_id').equals(setlistId).delete();
          for (const it of cloudItems) {
            await db.setlist_items.put(it);
          }
        });
      }
    } catch (err) {
      console.warn('Erro ao sincronizar itens do setlist:', err);
    }
  }

  const items = await db.setlist_items
    .where('setlist_id')
    .equals(setlistId)
    .sortBy('position');

  const result: ActiveStageSong[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let song = await db.songs.get(item.song_id);

    // Se a música ainda não estiver no banco local, busca do Supabase
    if (!song && isSupabaseConfigured && supabase) {
      try {
        const { data: cloudSong } = await supabase
          .from('songs')
          .select('*')
          .eq('id', item.song_id)
          .single();
        if (cloudSong) {
          song = cloudSong as Song;
          await db.songs.put(song);
        }
      } catch {}
    }

    if (!song) continue;

    const notes = await db.song_notes.where('song_id').equals(song.id).toArray();

    result.push({
      item,
      song,
      effectiveKey: item.override_key || song.key,
      notes,
      totalInSet: items.length,
      currentIndex: i
    });
  }

  return result;
}

export async function saveSetlistItems(
  setlistId: string,
  items: Array<{
    song_id: string;
    position: number;
    set_block: string;
    override_key?: string | null;
    specific_note?: string;
  }>
): Promise<void> {
  const newItems: SetlistItem[] = items.map((it) => ({
    id: `item-${setlistId}-${it.position}-${Math.random().toString(36).substring(2, 6)}`,
    setlist_id: setlistId,
    song_id: it.song_id,
    position: it.position,
    set_block: it.set_block || 'Set 1',
    override_key: it.override_key || null,
    specific_note: it.specific_note || '',
    created_at: new Date().toISOString()
  }));

  await db.transaction('rw', db.setlist_items, async () => {
    await db.setlist_items.where('setlist_id').equals(setlistId).delete();
    for (const it of newItems) {
      await db.setlist_items.add(it);
    }
  });

  if (isSupabaseConfigured && supabase) {
    try {
      // Garante que todas as músicas associadas a este setlist estejam salvas no Supabase
      // para evitar falhas de chave estrangeira (Foreign Key violation)
      for (const it of items) {
        const localSong = await db.songs.get(it.song_id);
        if (localSong) {
          const bpmNum = Number(localSong.bpm);
          await supabase.from('songs').upsert({
            id: localSong.id,
            band_id: localSong.band_id || 'b001-rock-band',
            title: localSong.title ? localSong.title.trim() : 'Sem título',
            artist: localSong.artist ? localSong.artist.trim() : 'Delta Brothers',
            key: localSong.key || 'E',
            bpm: (bpmNum > 0 && bpmNum < 350) ? bpmNum : 120,
            duration_sec: Number(localSong.duration_sec) || 0,
            lyrics: localSong.lyrics || '',
            structure: localSong.structure || '',
            created_at: localSong.created_at || new Date().toISOString()
          });
        }
      }

      await supabase.from('setlist_items').delete().eq('setlist_id', setlistId);
      if (newItems.length > 0) {
        const { error } = await supabase.from('setlist_items').insert(newItems);
        if (error) console.error('Erro ao salvar itens no Supabase:', error);
      }
    } catch (err) {
      console.warn('Erro ao sincronizar itens do setlist no Supabase:', err);
    }
  }
}

// ==============================================================================
// SONG NOTES
// ==============================================================================

export async function getSongNotes(songId: string): Promise<SongNote[]> {
  return await db.song_notes.where('song_id').equals(songId).toArray();
}

export async function saveSongNote(
  data: Omit<SongNote, 'id' | 'created_at'> & { id?: string }
): Promise<string> {
  const id = data.id || `note-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const note: SongNote = {
    id,
    song_id: data.song_id,
    user_id: data.user_id || null,
    instrument: data.instrument,
    content: data.content,
    created_at: new Date().toISOString()
  };
  await db.song_notes.put(note);

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('song_notes').upsert(note);
    } catch (err) {
      console.warn('Erro ao salvar nota no Supabase:', err);
    }
  }

  return id;
}

export async function deleteSongNote(noteId: string): Promise<void> {
  await db.song_notes.delete(noteId);

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('song_notes').delete().eq('id', noteId);
    } catch (err) {
      console.warn('Erro ao deletar nota no Supabase:', err);
    }
  }
}

// ==============================================================================
// PROFILES
// ==============================================================================

export async function getAllProfiles(): Promise<MemberProfile[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at');
      if (!error && data) {
        for (const p of data) {
          await db.profiles.put(p);
        }
      }
    } catch (err) {
      console.warn('Erro ao buscar perfis do Supabase:', err);
    }
  }
  return await db.profiles.toArray();
}

export async function saveProfile(profile: MemberProfile): Promise<void> {
  await db.profiles.put(profile);

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('profiles').upsert(profile);
    } catch (err) {
      console.warn('Erro ao salvar perfil no Supabase:', err);
    }
  }
}

export async function updateUserStatus(
  userId: string,
  status: UserStatus,
  approvedBy?: string
): Promise<void> {
  const updates: Partial<MemberProfile> = {
    status,
    approved_by: status === 'approved' ? approvedBy || 'admin' : null,
    approved_at: status === 'approved' ? new Date().toISOString() : null
  };
  await db.profiles.update(userId, updates);

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('profiles').update(updates).eq('id', userId);
      if (error) {
        console.error('Erro ao aprovar/bloquear usuário no Supabase:', error);
      }
    } catch (err) {
      console.warn('Erro ao atualizar status do usuário no Supabase:', err);
    }
  }
}

export async function updateUserRole(
  userId: string,
  role: UserRole
): Promise<void> {
  await db.profiles.update(userId, { role });

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('profiles').update({ role }).eq('id', userId);
    } catch (err) {
      console.warn('Erro ao atualizar papel do usuário no Supabase:', err);
    }
  }
}

export async function deleteUser(userId: string): Promise<void> {
  await db.profiles.delete(userId);

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('profiles').delete().eq('id', userId);
    } catch (err) {
      console.warn('Erro ao remover usuário no Supabase:', err);
    }
  }
}

export async function adminResetUserPassword(
  userId: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (!newPassword || newPassword.length < 6) {
    return { success: false, error: 'A nova senha deve ter no mínimo 6 caracteres.' };
  }

  // 1. Atualiza no cache local do Dexie
  try {
    await db.profiles.update(userId, { password: newPassword });
  } catch (localErr) {
    console.warn('Aviso ao atualizar senha no cache local:', localErr);
  }

  // 2. Se Supabase estiver configurado, invoca a função RPC admin_reset_password
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.rpc('admin_reset_password', {
        target_user_id: userId,
        new_password: newPassword
      });

      if (error) {
        console.error('Erro na RPC admin_reset_password:', error);
        if (error.message?.includes('function') && error.message?.includes('does not exist')) {
          return {
            success: false,
            error: 'A função admin_reset_password ainda não foi executada no Supabase. Cole o script do schema.sql no SQL Editor do Supabase.'
          };
        }
        return {
          success: false,
          error: error.message || 'Erro ao atualizar senha no Supabase.'
        };
      }
    } catch (err: any) {
      console.error('Falha de conexão com o Supabase ao redefinir senha:', err);
      return {
        success: false,
        error: err.message || 'Falha de comunicação com o Supabase.'
      };
    }
  }

  return { success: true };
}

export async function updateOwnProfilePreferences(
  userId: string,
  updates: {
    name: string;
    instrument: InstrumentType;
    secondary_instrument: InstrumentType | null;
  }
): Promise<{ success: boolean; needsMigration?: boolean; error?: string }> {
  const cleanSecondary =
    updates.secondary_instrument && updates.secondary_instrument !== updates.instrument
      ? updates.secondary_instrument
      : null;

  const payload = {
    name: updates.name.trim(),
    instrument: updates.instrument,
    secondary_instrument: cleanSecondary
  };

  if (!payload.name) {
    return { success: false, error: 'Informe um nome válido.' };
  }

  // 1. Atualiza no Dexie local imediatamente
  await db.profiles.update(userId, payload);

  // 2. Sincroniza com o Supabase se configurado
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', userId);

      if (error) {
        // Se a coluna secondary_instrument ainda não foi criada no Supabase,
        // salva name + instrument sem quebrar e sinaliza migration pendente
        if (
          error.message?.includes('secondary_instrument') ||
          error.code === '42703' ||
          error.code === 'PGRST204'
        ) {
          const { error: fallbackErr } = await supabase
            .from('profiles')
            .update({ name: payload.name, instrument: payload.instrument })
            .eq('id', userId);
          if (fallbackErr) {
            return { success: false, error: fallbackErr.message };
          }
          return { success: true, needsMigration: true };
        }
        return { success: false, error: error.message };
      }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Erro ao salvar preferências na nuvem.' };
    }
  }

  return { success: true };
}

export async function changeOwnPassword(
  userId: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (!newPassword || newPassword.length < 6) {
    return { success: false, error: 'A nova senha deve ter no mínimo 6 caracteres.' };
  }

  // 1. Atualiza no Supabase Auth (se configurado)
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { success: false, error: error.message || 'Erro ao alterar senha no Supabase.' };
      }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Falha de comunicação com o Supabase.' };
    }
  }

  // 2. Atualiza também no cache local do Dexie (Acesso Rápido / offline)
  try {
    await db.profiles.update(userId, { password: newPassword });
  } catch (err) {
    console.warn('Aviso ao atualizar senha localmente:', err);
  }

  return { success: true };
}


// ==============================================================================
// MÓDULO ENSAIO & TREINO EM CASA (CRUD + SUPABASE)
// ==============================================================================

export async function getAllRehearsals(): Promise<Rehearsal[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('rehearsals')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        for (const r of data) {
          await db.rehearsals.put(r);
        }
      }
    } catch (err) {
      console.warn('Aviso ao buscar ensaios do Supabase:', err);
    }
  }
  const list = await db.rehearsals.toArray();
  return list.sort((a, b) => {
    if (a.is_active && !b.is_active) return -1;
    if (!a.is_active && b.is_active) return 1;
    return (b.rehearsal_date || b.created_at).localeCompare(a.rehearsal_date || a.created_at);
  });
}

export async function createRehearsal(
  data: Omit<Rehearsal, 'id' | 'created_at'>
): Promise<string> {
  const id = `rehearsal-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const newRehearsal: Rehearsal = {
    ...data,
    id,
    created_at: new Date().toISOString()
  };

  await db.rehearsals.put(newRehearsal);

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('bands').upsert({ id: 'b001-rock-band', name: 'Delta Brothers' });
      const { error } = await supabase.from('rehearsals').upsert(newRehearsal);
      if (error) console.warn('Aviso ao salvar ensaio no Supabase:', error.message);
    } catch (err) {
      console.warn('Aviso ao sincronizar ensaio no Supabase:', err);
    }
  }

  return id;
}

export async function updateRehearsal(id: string, updates: Partial<Rehearsal>): Promise<void> {
  await db.rehearsals.update(id, updates);

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('rehearsals').update(updates).eq('id', id);
      if (error) console.warn('Aviso ao atualizar ensaio no Supabase:', error.message);
    } catch (err) {
      console.warn('Aviso ao atualizar ensaio no Supabase:', err);
    }
  }
}

export async function setActiveRehearsal(rehearsalId: string): Promise<void> {
  await db.transaction('rw', db.rehearsals, async () => {
    const all = await db.rehearsals.toArray();
    for (const r of all) {
      await db.rehearsals.update(r.id, { is_active: r.id === rehearsalId });
    }
  });

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('rehearsals').update({ is_active: false }).neq('id', rehearsalId);
      await supabase.from('rehearsals').update({ is_active: true }).eq('id', rehearsalId);
    } catch (err) {
      console.warn('Aviso ao marcar ensaio ativo no Supabase:', err);
    }
  }
}

export async function deleteRehearsal(id: string): Promise<void> {
  await db.transaction('rw', [db.rehearsals, db.rehearsal_items], async () => {
    await db.rehearsal_items.where('rehearsal_id').equals(id).delete();
    await db.rehearsals.delete(id);
  });

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('rehearsals').delete().eq('id', id);
    } catch (err) {
      console.warn('Aviso ao excluir ensaio no Supabase:', err);
    }
  }
}

export async function saveRehearsalItems(
  rehearsalId: string,
  items: Array<{
    song_id: string;
    position: number;
    focus_note?: string;
  }>
): Promise<void> {
  const newItems: RehearsalItem[] = items.map((it) => ({
    id: `ritem-${rehearsalId}-${it.position}-${Math.random().toString(36).substring(2, 6)}`,
    rehearsal_id: rehearsalId,
    song_id: it.song_id,
    position: it.position,
    focus_note: it.focus_note || '',
    created_at: new Date().toISOString()
  }));

  await db.transaction('rw', db.rehearsal_items, async () => {
    await db.rehearsal_items.where('rehearsal_id').equals(rehearsalId).delete();
    for (const it of newItems) {
      await db.rehearsal_items.add(it);
    }
  });

  if (isSupabaseConfigured && supabase) {
    try {
      for (const it of items) {
        const localSong = await db.songs.get(it.song_id);
        if (localSong) {
          const bpmNum = Number(localSong.bpm);
          await supabase.from('songs').upsert({
            id: localSong.id,
            band_id: localSong.band_id || 'b001-rock-band',
            title: localSong.title ? localSong.title.trim() : 'Sem título',
            artist: localSong.artist ? localSong.artist.trim() : 'Delta Brothers',
            key: localSong.key || 'E',
            bpm: bpmNum > 0 && bpmNum < 350 ? bpmNum : 120,
            duration_sec: Number(localSong.duration_sec) || 0,
            lyrics: localSong.lyrics || '',
            structure: localSong.structure || '',
            created_at: localSong.created_at || new Date().toISOString()
          });
        }
      }

      await supabase.from('rehearsal_items').delete().eq('rehearsal_id', rehearsalId);
      if (newItems.length > 0) {
        const { error } = await supabase.from('rehearsal_items').insert(newItems);
        if (error) console.warn('Aviso ao salvar itens do ensaio no Supabase:', error.message);
      }
    } catch (err) {
      console.warn('Aviso ao sincronizar itens do ensaio no Supabase:', err);
    }
  }
}

export async function getRehearsalFullData(rehearsalId: string): Promise<RehearsalSongFull[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data: cloudItems, error } = await supabase
        .from('rehearsal_items')
        .select('*')
        .eq('rehearsal_id', rehearsalId)
        .order('position');
      if (!error && cloudItems) {
        await db.transaction('rw', db.rehearsal_items, async () => {
          await db.rehearsal_items.where('rehearsal_id').equals(rehearsalId).delete();
          for (const it of cloudItems) {
            await db.rehearsal_items.put(it);
          }
        });
      }
    } catch (err) {
      console.warn('Aviso ao buscar itens do ensaio no Supabase:', err);
    }
  }

  const items = await db.rehearsal_items
    .where('rehearsal_id')
    .equals(rehearsalId)
    .sortBy('position');

  const result: RehearsalSongFull[] = [];

  for (const item of items) {
    let song = await db.songs.get(item.song_id);
    if (!song && isSupabaseConfigured && supabase) {
      try {
        const { data: cloudSong } = await supabase
          .from('songs')
          .select('*')
          .eq('id', item.song_id)
          .single();
        if (cloudSong) {
          song = cloudSong as Song;
          await db.songs.put(song);
        }
      } catch {}
    }
    if (!song) continue;

    const [meta, progressList, notes] = await Promise.all([
      db.song_rehearsal_meta.get(song.id),
      db.song_member_progress.where('song_id').equals(song.id).toArray(),
      db.song_notes.where('song_id').equals(song.id).toArray()
    ]);

    result.push({
      item,
      song,
      meta: meta || null,
      progressList,
      notes
    });
  }

  return result;
}

export async function getAllSongRehearsalMeta(): Promise<SongRehearsalMeta[]> {
  return await db.song_rehearsal_meta.toArray();
}

export async function saveSongRehearsalMeta(
  data: Omit<SongRehearsalMeta, 'updated_at'>
): Promise<void> {
  const record: SongRehearsalMeta = {
    ...data,
    updated_at: new Date().toISOString()
  };

  await db.song_rehearsal_meta.put(record);

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('song_rehearsal_meta').upsert(record);
      if (error) console.warn('Aviso ao salvar metadados de ensaio no Supabase:', error.message);
    } catch (err) {
      console.warn('Aviso ao sincronizar metadados de ensaio:', err);
    }
  }
}

export async function getAllSongProgress(): Promise<SongMemberProgress[]> {
  return await db.song_member_progress.toArray();
}

export async function saveSongMemberProgress(
  data: Omit<SongMemberProgress, 'id' | 'updated_at'>
): Promise<SongMemberProgress> {
  const clampedProgress = Math.max(0, Math.min(100, Math.round(Number(data.progress) || 0)));
  const record: SongMemberProgress = {
    ...data,
    id: `${data.song_id}__${data.user_id}`,
    progress: clampedProgress,
    updated_at: new Date().toISOString()
  };

  await db.song_member_progress.put(record);

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('song_member_progress').upsert(record);
      if (error) console.warn('Aviso ao salvar progresso no Supabase:', error.message);
    } catch (err) {
      console.warn('Aviso ao sincronizar progresso no Supabase:', err);
    }
  }

  return record;
}

// ==============================================================================
// BACKUP & RESTORE (PERSISTÊNCIA DE SEGURANÇA)
// ==============================================================================

export interface DatabaseBackup {
  version: number;
  exportedAt: string;
  bands?: Band[];
  songs?: Song[];
  setlists?: Setlist[];
  setlist_items?: SetlistItem[];
  song_notes?: SongNote[];
  rehearsals?: Rehearsal[];
  rehearsal_items?: RehearsalItem[];
  song_rehearsal_meta?: SongRehearsalMeta[];
  song_member_progress?: SongMemberProgress[];
}

export async function exportDatabaseBackup(): Promise<string> {
  const [
    bands,
    songs,
    setlists,
    setlist_items,
    song_notes,
    rehearsals,
    rehearsal_items,
    song_rehearsal_meta,
    song_member_progress
  ] = await Promise.all([
    db.bands.toArray(),
    db.songs.toArray(),
    db.setlists.toArray(),
    db.setlist_items.toArray(),
    db.song_notes.toArray(),
    db.rehearsals.toArray(),
    db.rehearsal_items.toArray(),
    db.song_rehearsal_meta.toArray(),
    db.song_member_progress.toArray()
  ]);

  const backup: DatabaseBackup = {
    version: 2,
    exportedAt: new Date().toISOString(),
    bands,
    songs,
    setlists,
    setlist_items,
    song_notes,
    rehearsals,
    rehearsal_items,
    song_rehearsal_meta,
    song_member_progress
  };

  return JSON.stringify(backup, null, 2);
}

export async function importDatabaseBackup(jsonContent: string): Promise<{ success: boolean; count: number; error?: string }> {
  try {
    const data: DatabaseBackup = JSON.parse(jsonContent);
    if (!data.songs || !Array.isArray(data.songs)) {
      return { success: false, count: 0, error: 'Arquivo de backup inválido: lista de músicas não encontrada.' };
    }

    const songsToImport = data.songs;

    await db.transaction(
      'rw',
      [
        db.bands,
        db.songs,
        db.setlists,
        db.setlist_items,
        db.song_notes,
        db.rehearsals,
        db.rehearsal_items,
        db.song_rehearsal_meta,
        db.song_member_progress
      ],
      async () => {
        if (data.bands?.length) {
          for (const b of data.bands) await db.bands.put(b);
        }
        for (const s of songsToImport) {
          await db.songs.put(s);
        }
        if (data.setlists?.length) {
          for (const sl of data.setlists) await db.setlists.put(sl);
        }
        if (data.setlist_items?.length) {
          for (const item of data.setlist_items) await db.setlist_items.put(item);
        }
        if (data.song_notes?.length) {
          for (const note of data.song_notes) await db.song_notes.put(note);
        }
        if (data.rehearsals?.length) {
          for (const r of data.rehearsals) await db.rehearsals.put(r);
        }
        if (data.rehearsal_items?.length) {
          for (const ri of data.rehearsal_items) await db.rehearsal_items.put(ri);
        }
        if (data.song_rehearsal_meta?.length) {
          for (const m of data.song_rehearsal_meta) await db.song_rehearsal_meta.put(m);
        }
        if (data.song_member_progress?.length) {
          for (const p of data.song_member_progress) await db.song_member_progress.put(p);
        }
      }
    );

    // Se o Supabase estiver configurado, sincroniza tudo imediatamente com a nuvem
    if (isSupabaseConfigured && supabase) {
      try {
        await uploadAllLocalDataToSupabase();
      } catch (uploadErr) {
        console.warn('Aviso: dados importados localmente, mas houve falha ao enviar para o Supabase:', uploadErr);
      }
    }

    return { success: true, count: data.songs.length };
  } catch (err: any) {
    return { success: false, count: 0, error: err?.message || 'Erro ao processar arquivo de backup.' };
  }
}


