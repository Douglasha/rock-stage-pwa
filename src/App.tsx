import { useState, useEffect, useCallback, useRef } from 'react';
import { seedDatabaseIfNeeded } from './db/seed';
import { getActiveSetlist, getSetlistFullData, getSetlistById, syncFromSupabase, getSongNotes } from './db/database';
import { StageView } from './components/stage/StageView';
import { ManagerLayout } from './components/manager/ManagerLayout';
import { LoginScreen } from './components/auth/LoginScreen';
import { PendingApprovalScreen } from './components/auth/PendingApprovalScreen';
import { BrandLogo } from './components/common/BrandLogo';
import { useAuth } from './hooks/useAuth';
import { useTheme } from './hooks/useTheme';
import type { ActiveStageSong, Setlist, AppViewMode, MemberProfile, Song, SetlistItem } from './types';
import { WifiOff } from 'lucide-react';

export function App() {
  const {
    currentProfile,
    loginWithSupabase,
    registerWithSupabase,
    selectQuickProfile,
    refreshProfile,
    logout,
    authError,
    isConfigured: isSupabaseConfigured
  } = useAuth();

  const { theme, setTheme } = useTheme(currentProfile?.id);

  const [viewMode, setViewMode] = useState<AppViewMode>(() => {
    return currentProfile ? 'manager' : 'login';
  });
  const [loading, setLoading] = useState(true);
  const [setlist, setSetlist] = useState<Setlist | null>(null);
  const [songs, setSongs] = useState<ActiveStageSong[]>([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isStandalone, setIsStandalone] = useState(false);
  const originalSetlistRef = useRef<{ setlist: Setlist | null; songs: ActiveStageSong[] } | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Solicita persistência de dados no navegador
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const loadData = useCallback(async (customSetlistId?: string) => {
    try {
      setLoading(true);
      await seedDatabaseIfNeeded();

      // Sincroniza todas as alterações da nuvem (Supabase) para o cache local
      await syncFromSupabase();

      let targetSetlist: Setlist | undefined;
      if (customSetlistId) {
        targetSetlist = await getSetlistById(customSetlistId);
      } else {
        targetSetlist = await getActiveSetlist();
      }

      if (targetSetlist) {
        setSetlist(targetSetlist);
        const stageSongs = await getSetlistFullData(targetSetlist.id);
        setSongs(stageSongs);
      }
    } catch (error) {
      console.error('Erro ao carregar dados do banco offline (Dexie):', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLoginSuccess = (profile: MemberProfile) => {
    selectQuickProfile(profile);
    if (profile.status === 'approved') {
      setViewMode('manager');
    }
  };

  const handleEnterStage = async (setlistId?: string) => {
    if (setlistId) {
      await loadData(setlistId);
    } else {
      await loadData();
    }
    setViewMode('stage');
  };

  const handlePlayStandaloneSong = async (targetSong: Song) => {
    try {
      const notes = await getSongNotes(targetSong.id);
      const standaloneItem: SetlistItem = {
        id: `standalone-${targetSong.id}`,
        setlist_id: 'standalone',
        song_id: targetSong.id,
        position: 1,
        set_block: 'Música Avulsa',
        override_key: targetSong.key,
        specific_note: 'Música Avulsa / Pedido Especial',
        created_at: new Date().toISOString()
      };

      const activeSong: ActiveStageSong = {
        item: standaloneItem,
        song: targetSong,
        effectiveKey: targetSong.key,
        notes,
        totalInSet: 1,
        currentIndex: 0
      };

      setSongs([activeSong]);
      setSetlist({
        id: 'standalone',
        band_id: targetSong.band_id || 'b001-rock-band',
        title: `Música Avulsa: ${targetSong.title}`,
        event_date: null,
        venue: 'Ao Vivo',
        is_active: false,
        created_at: new Date().toISOString()
      });

      setViewMode('stage');
    } catch (err) {
      console.error('Erro ao abrir música avulsa no palco:', err);
    }
  };

  const handleRestoreOriginalSetlist = async () => {
    if (originalSetlistRef.current) {
      setSetlist(originalSetlistRef.current.setlist);
      setSongs(originalSetlistRef.current.songs);
      setIsStandalone(false);
      originalSetlistRef.current = null;
    } else {
      await loadData();
      setIsStandalone(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setViewMode('login');
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-screen w-screen bg-black text-white font-mono gap-4 select-none px-6">
        <BrandLogo
          variant="full"
          className="h-24 sm:h-28 w-auto object-contain animate-pulse"
        />
        <div className="text-sm sm:text-base font-black uppercase tracking-widest text-zinc-200">
          Carregando...
        </div>
        <div className="text-xs text-zinc-500 text-center">
          Sincronizando armazenamento local Dexie.js (Offline First)
        </div>
      </div>
    );
  }

  // 1. SE NÃO HOUVER USUÁRIO LOGADO OU O MODO FOR LOGIN: EXIBE TELA DE LOGIN
  if (!currentProfile || viewMode === 'login') {
    return (
      <LoginScreen
        onLoginSuccess={handleLoginSuccess}
        loginWithSupabase={loginWithSupabase}
        registerWithSupabase={registerWithSupabase}
        authError={authError}
        isSupabaseConfigured={isSupabaseConfigured}
      />
    );
  }

  // 2. SE USUÁRIO ESTIVER PENDENTE DE APROVAÇÃO OU BLOQUEADO: TELA DE ESPERA
  if (currentProfile.status === 'pending' || currentProfile.status === 'blocked') {
    return (
      <PendingApprovalScreen
        currentProfile={currentProfile}
        onRefreshStatus={refreshProfile}
        onLogout={handleLogout}
      />
    );
  }

  // 3. PAINEL DE GERENCIAMENTO (SETLISTS, ENSAIO, BIBLIOTECA, PREFERÊNCIAS, PERMISSÕES)
  if (viewMode === 'manager') {
    return (
      <ManagerLayout
        currentProfile={currentProfile}
        theme={theme}
        onChangeTheme={setTheme}
        onRefreshProfile={refreshProfile}
        onEnterStage={handleEnterStage}
        onPlayStandaloneSong={handlePlayStandaloneSong}
        onLogout={handleLogout}
        onChangeProfile={handleLogout}
      />
    );
  }

  // 4. SE NÃO HOUVER MÚSICAS NO SETLIST SELECIONADO
  if (songs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-screen w-screen bg-black text-white p-6 text-center select-none font-mono">
        <BrandLogo
          variant="icon"
          className="h-16 w-auto object-contain mb-4"
        />
        <h2 className="text-2xl font-black uppercase mb-2">Setlist Vazio</h2>
        <p className="text-zinc-400 max-w-md text-sm mb-6">
          O setlist ativo não possui músicas vinculadas no momento. Abra o Gerenciador de Repertórios para adicionar músicas ao setlist.
        </p>
        <div className="flex gap-3">
          <button
            onClick={() => setViewMode('manager')}
            className="flex items-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-black uppercase tracking-wider rounded-lg shadow-lg active:scale-95 transition text-xs"
          >
            Abrir Gerenciador de Repertórios
          </button>
        </div>
      </div>
    );
  }

  // 5. MODO PALCO (OLED #000000, WAKE LOCK, CONTROLES DE PÉ E TOUCH)
  return (
    <div className="relative h-screen w-screen bg-black overflow-hidden">
      {!isOnline && (
        <div className="absolute top-1 right-2 z-50 flex items-center gap-1 bg-zinc-900/90 border border-zinc-700 text-zinc-400 text-[10px] px-2 py-0.5 rounded-full font-mono pointer-events-none">
          <WifiOff className="w-3 h-3 text-red-500" />
          <span>OFFLINE (DEXIE)</span>
        </div>
      )}
      <StageView
        songs={songs}
        setlist={setlist}
        isStandalone={isStandalone}
        onSelectStandaloneSong={handlePlayStandaloneSong}
        onRestoreOriginalSetlist={handleRestoreOriginalSetlist}
        onExitStage={() => {
          if (isStandalone && originalSetlistRef.current) {
            handleRestoreOriginalSetlist();
          }
          setViewMode('manager');
        }}
      />
    </div>
  );
}

export default App;
