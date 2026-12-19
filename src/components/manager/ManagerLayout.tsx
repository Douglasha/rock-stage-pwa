import React, { useState } from 'react';
import {
  ListMusic,
  Library,
  Users,
  Play,
  LogOut,
  Guitar,
  Mic,
  Drum,
  UserCheck,
  Headphones,
  SlidersHorizontal,
  Info
} from 'lucide-react';
import { SetlistManager } from './SetlistManager';
import { SongLibrary } from './SongLibrary';
import { UserManagement } from './UserManagement';
import { PreferencesView } from './PreferencesView';
import { AboutView } from './AboutView';
import { RehearsalManager } from '../rehearsal/RehearsalManager';
import { BrandLogo } from '../common/BrandLogo';
import { formatMemberInstruments } from '../../lib/instruments';
import { APP_VERSION } from '../../data/changelog';
import type { AppTheme, MemberProfile, InstrumentType, Song } from '../../types';

interface ManagerLayoutProps {
  currentProfile: MemberProfile | null;
  theme: AppTheme;
  onChangeTheme: (next: AppTheme) => void;
  onRefreshProfile: () => Promise<void>;
  onEnterStage: (setlistId?: string) => void;
  onPlayStandaloneSong?: (song: Song) => void;
  onLogout: () => void;
  onChangeProfile: () => void;
}

export const ManagerLayout: React.FC<ManagerLayoutProps> = ({
  currentProfile,
  theme,
  onChangeTheme,
  onRefreshProfile,
  onEnterStage,
  onPlayStandaloneSong,
  onLogout,
  onChangeProfile
}) => {
  const [activeTab, setActiveTab] = useState<'setlists' | 'rehearsal' | 'songs' | 'preferences' | 'about' | 'users'>('setlists');
  const isAdmin = currentProfile?.role === 'admin';

  const instrumentIcons: Record<InstrumentType, React.ReactNode> = {
    guitar_1: <Guitar className="w-4 h-4 text-red-500" />,
    guitar_2: <Guitar className="w-4 h-4 text-amber-500" />,
    acoustic_guitar: <Guitar className="w-4 h-4 text-orange-400" />,
    bass: <Guitar className="w-4 h-4 text-cyan-400" />,
    drums: <Drum className="w-4 h-4 text-rose-400" />,
    vocals: <Mic className="w-4 h-4 text-red-400" />,
    backing_vocals: <Mic className="w-4 h-4 text-pink-400" />,
    keys: <Guitar className="w-4 h-4 text-purple-400" />,
    general: <UserCheck className="w-4 h-4 text-zinc-400" />
  };

  return (
    <div className="h-screen w-full bg-black text-white flex flex-col overflow-hidden selection:bg-red-600 selection:text-white">
      {/* Top Header */}
      <header className="bg-zinc-950 border-b border-zinc-800 px-4 sm:px-6 lg:px-8 py-3 select-none flex-shrink-0">
        <div className="max-w-[1800px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Logo e Nome da Banda */}
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo
              variant="full"
              className="h-10 sm:h-11 w-auto object-contain select-none flex-shrink-0"
            />
            <div className="border-l border-zinc-800 pl-3 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 uppercase tracking-wider">
                  GERENCIADOR
                </span>
                <span className="text-[10px] font-mono font-bold text-zinc-500">
                  v{APP_VERSION}
                </span>
              </div>
              {currentProfile && (
                <div className="flex items-center gap-1.5 text-xs text-zinc-300 mt-1 flex-wrap">
                  {instrumentIcons[currentProfile.instrument] || <UserCheck className="w-4 h-4 text-zinc-400" />}
                  <span className="font-semibold">{currentProfile.name}</span>
                  <span className="text-[11px] text-zinc-500 font-mono hidden sm:inline">
                    • {formatMemberInstruments(currentProfile.instrument, currentProfile.secondary_instrument)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Ações de Topo: Botão MODO PALCO + Perfil */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => onEnterStage()}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-black uppercase tracking-wider text-xs sm:text-sm rounded-xl shadow-xl shadow-red-600/20 active:scale-95 transition"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Modo Palco ⚡</span>
            </button>

            <button
              onClick={onChangeProfile}
              className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition"
              title="Trocar Integrante / Instrumento"
            >
              <Users className="w-4 h-4" />
            </button>

            <button
              onClick={onLogout}
              className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-red-400 transition"
              title="Desconectar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Abas de Navegação */}
      <div className="bg-zinc-950/70 border-b border-zinc-800/80 px-4 sm:px-6 lg:px-8 flex-shrink-0 overflow-x-auto">
        <div className="max-w-[1800px] mx-auto flex gap-4 sm:gap-6 text-xs font-bold uppercase tracking-wider whitespace-nowrap">
          <button
            onClick={() => setActiveTab('setlists')}
            className={`flex items-center gap-2 py-3 border-b-2 transition ${
              activeTab === 'setlists'
                ? 'border-red-500 text-red-500'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <ListMusic className="w-4 h-4" />
            <span>Repertórios (Setlists)</span>
          </button>

          <button
            onClick={() => setActiveTab('rehearsal')}
            className={`flex items-center gap-2 py-3 border-b-2 transition ${
              activeTab === 'rehearsal'
                ? 'border-red-500 text-red-500'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <Headphones className="w-4 h-4" />
            <span>Ensaio</span>
          </button>

          <button
            onClick={() => setActiveTab('songs')}
            className={`flex items-center gap-2 py-3 border-b-2 transition ${
              activeTab === 'songs'
                ? 'border-red-500 text-red-500'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <Library className="w-4 h-4" />
            <span>Biblioteca de Músicas</span>
          </button>

          <button
            onClick={() => setActiveTab('preferences')}
            className={`flex items-center gap-2 py-3 border-b-2 transition ${
              activeTab === 'preferences'
                ? 'border-red-500 text-red-500'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Preferências</span>
          </button>

          <button
            onClick={() => setActiveTab('about')}
            className={`flex items-center gap-2 py-3 border-b-2 transition ${
              activeTab === 'about'
                ? 'border-red-500 text-red-500'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <Info className="w-4 h-4" />
            <span>Sobre</span>
          </button>

          {/* Aba exclusiva para Administradores */}
          {isAdmin && (
            <button
              onClick={() => setActiveTab('users')}
              className={`flex items-center gap-2 py-3 border-b-2 transition ${
                activeTab === 'users'
                  ? 'border-red-500 text-red-500 font-black'
                  : 'border-transparent text-red-400/80 hover:text-red-400'
              }`}
            >
              <Users className="w-4 h-4 text-red-500" />
              <span>Integrantes & Permissões</span>
            </button>
          )}
        </div>
      </div>

      {/* Área de Conteúdo com Barra de Rolagem Vertical */}
      <main className="flex-1 overflow-y-auto w-full">
        <div className="max-w-[1800px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 md:py-6 pb-16">
          {activeTab === 'setlists' && <SetlistManager onEnterStage={onEnterStage} />}
          {activeTab === 'rehearsal' && (
            <RehearsalManager
              currentProfile={currentProfile}
              onPlayStandaloneSong={onPlayStandaloneSong}
            />
          )}
          {activeTab === 'songs' && <SongLibrary onPlayStandaloneSong={onPlayStandaloneSong} />}
          {activeTab === 'preferences' && (
            <PreferencesView
              currentProfile={currentProfile}
              theme={theme}
              onChangeTheme={onChangeTheme}
              onProfileUpdated={onRefreshProfile}
            />
          )}
          {activeTab === 'about' && <AboutView />}
          {activeTab === 'users' && <UserManagement currentAdminId={currentProfile?.id || ''} />}
        </div>
      </main>
    </div>
  );
};
