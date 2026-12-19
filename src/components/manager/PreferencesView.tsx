import React, { useState, useEffect } from 'react';
import {
  SlidersHorizontal,
  Sun,
  Moon,
  Guitar,
  KeyRound,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Sparkles,
  Database
} from 'lucide-react';
import { updateOwnProfilePreferences, changeOwnPassword } from '../../db/database';
import { INSTRUMENT_OPTIONS, formatMemberInstruments } from '../../lib/instruments';
import type { AppTheme, InstrumentType, MemberProfile } from '../../types';

interface PreferencesViewProps {
  currentProfile: MemberProfile | null;
  theme: AppTheme;
  onChangeTheme: (next: AppTheme) => void;
  onProfileUpdated: () => Promise<void>;
}

export const PreferencesView: React.FC<PreferencesViewProps> = ({
  currentProfile,
  theme,
  onChangeTheme,
  onProfileUpdated
}) => {
  // Perfil & Habilidades
  const [name, setName] = useState(currentProfile?.name || '');
  const [instrument, setInstrument] = useState<InstrumentType>(
    currentProfile?.instrument || 'guitar_1'
  );
  const [secondaryInstrument, setSecondaryInstrument] = useState<InstrumentType | ''>(
    currentProfile?.secondary_instrument || ''
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [needsMigrationHint, setNeedsMigrationHint] = useState(false);

  // Alteração de Senha
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (currentProfile) {
      setName(currentProfile.name);
      setInstrument(currentProfile.instrument);
      setSecondaryInstrument(currentProfile.secondary_instrument || '');
    }
  }, [currentProfile]);

  if (!currentProfile) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setNeedsMigrationHint(false);

    if (!name.trim()) {
      setProfileError('Informe seu nome.');
      return;
    }

    setSavingProfile(true);
    const res = await updateOwnProfilePreferences(currentProfile.id, {
      name: name.trim(),
      instrument,
      secondary_instrument:
        secondaryInstrument && secondaryInstrument !== instrument
          ? (secondaryInstrument as InstrumentType)
          : null
    });
    setSavingProfile(false);

    if (res.success) {
      await onProfileUpdated();
      setProfileSuccess('Perfil e habilidades atualizados com sucesso!');
      if (res.needsMigration) {
        setNeedsMigrationHint(true);
      }
      window.setTimeout(() => setProfileSuccess(null), 4000);
    } else {
      setProfileError(res.error || 'Erro ao salvar perfil.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 6) {
      setPasswordError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('As senhas digitadas não coincidem.');
      return;
    }

    setSavingPassword(true);
    const res = await changeOwnPassword(currentProfile.id, newPassword);
    setSavingPassword(false);

    if (res.success) {
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Senha alterada com sucesso! Use a nova senha no próximo login.');
      window.setTimeout(() => setPasswordSuccess(null), 5000);
    } else {
      setPasswordError(res.error || 'Não foi possível alterar a senha.');
    }
  };

  const effectiveSecondary =
    secondaryInstrument && secondaryInstrument !== instrument
      ? (secondaryInstrument as InstrumentType)
      : null;

  return (
    <div className="space-y-6">
      {/* Cabeçalho da Aba */}
      <div>
        <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wide flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-red-500" />
          Minhas Preferências
        </h3>
        <p className="text-xs text-zinc-500 mt-0.5">
          Personalize o tema de visualização, suas funções/instrumentos na banda e sua senha de acesso.
        </p>
      </div>

      {/* Seção 1: Aparência / Tema */}
      <section className="p-5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="font-black text-sm uppercase tracking-wide text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-red-500" />
              Tema Visual (Gerenciador &amp; Modo Palco)
            </h4>
            <p className="text-xs text-zinc-400 mt-0.5">
              Essa escolha fica salva apenas para você neste dispositivo — não altera o tema dos outros integrantes.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Opção OLED Escuro */}
          <button
            type="button"
            onClick={() => onChangeTheme('oled')}
            className={`text-left p-4 rounded-xl border-2 transition flex flex-col gap-3 ${
              theme === 'oled'
                ? 'border-red-500 bg-zinc-900 shadow-lg shadow-red-600/15'
                : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-black border border-zinc-800 text-red-500">
                  <Moon className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-black text-sm text-white uppercase">
                    Escuro OLED (Padrão)
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Fundo preto puro para palco escuro
                  </div>
                </div>
              </div>
              {theme === 'oled' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-600 text-white">
                  Ativo
                </span>
              )}
            </div>

            {/* Mini preview OLED */}
            <div className="theme-preview-oled rounded-lg p-3 bg-black border border-zinc-800 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="preview-text text-[11px] font-black uppercase">
                  [Refrão]
                </span>
                <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold">
                  TOM E
                </span>
              </div>
              <div className="preview-surface rounded px-2 py-1.5 text-[11px] preview-text font-medium">
                Letras brancas com contraste máximo no escuro
              </div>
            </div>
          </button>

          {/* Opção Tema Claro */}
          <button
            type="button"
            onClick={() => onChangeTheme('light')}
            className={`text-left p-4 rounded-xl border-2 transition flex flex-col gap-3 ${
              theme === 'light'
                ? 'border-red-500 bg-zinc-900 shadow-lg shadow-red-600/15'
                : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-zinc-800 border border-zinc-700 text-amber-400">
                  <Sun className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-black text-sm text-white uppercase">
                    Tema Claro
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Fundo claro com letras pretas (estilo folha/papel)
                  </div>
                </div>
              </div>
              {theme === 'light' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-600 text-white">
                  Ativo
                </span>
              )}
            </div>

            {/* Mini preview Claro (sempre claro nos dois modos) */}
            <div
              className="rounded-lg p-3 border space-y-1.5"
              style={{ backgroundColor: '#ffffff', borderColor: '#e4e4e7' }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="text-[11px] font-black uppercase"
                  style={{ color: '#09090b' }}
                >
                  [Refrão]
                </span>
                <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold">
                  TOM E
                </span>
              </div>
              <div
                className="rounded px-2 py-1.5 text-[11px] font-medium"
                style={{ backgroundColor: '#f4f4f5', color: '#09090b' }}
              >
                Letras pretas sobre fundo branco para leitura confortável
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Grid 2 colunas no desktop: Perfil/Instrumentos + Alterar Senha */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Seção 2: Perfil e Habilidades na Banda */}
        <section className="p-5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-4">
          <div>
            <h4 className="font-black text-sm uppercase tracking-wide text-white flex items-center gap-2">
              <Guitar className="w-4 h-4 text-red-500" />
              Perfil &amp; Funções na Banda
            </h4>
            <p className="text-xs text-zinc-400 mt-0.5">
              Defina seu instrumento principal e uma segunda habilidade (ex.: Voz + Guitarra Base, ou Bateria + Backing Vocal).
            </p>
          </div>

          {profileSuccess && (
            <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-700/80 text-emerald-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>{profileSuccess}</span>
            </div>
          )}

          {needsMigrationHint && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2">
              <Database className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <span>
                Salvo neste aparelho! Para sincronizar a <strong>2ª habilidade</strong> na nuvem para todos, execute{' '}
                <code className="px-1 py-0.5 rounded bg-black/40 font-mono text-[11px]">
                  supabase/migration_preferences.sql
                </code>{' '}
                no SQL Editor do Supabase.
              </span>
            </div>
          )}

          {profileError && (
            <div className="p-3 rounded-xl bg-red-950/80 border border-red-800/80 text-red-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
              <span>{profileError}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Nome de Exibição
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Instrumento / Função Principal
              </label>
              <select
                value={instrument}
                onChange={(e) => {
                  const next = e.target.value as InstrumentType;
                  setInstrument(next);
                  if (secondaryInstrument === next) {
                    setSecondaryInstrument('');
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm"
              >
                {INSTRUMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                2ª Habilidade / Instrumento Secundário (Opcional)
              </label>
              <select
                value={secondaryInstrument}
                onChange={(e) => setSecondaryInstrument(e.target.value as InstrumentType | '')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm"
              >
                <option value="">Nenhuma (apenas função principal)</option>
                {INSTRUMENT_OPTIONS.filter((opt) => opt.value !== instrument).map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Pré-visualização de como aparece na banda */}
            <div className="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800 text-xs flex items-center justify-between gap-2">
              <span className="text-zinc-400 uppercase font-bold text-[10px]">
                Exibição na banda:
              </span>
              <span className="font-bold text-white truncate">
                {name.trim() || currentProfile.name}{' '}
                <span className="text-red-500 font-mono">
                  • {formatMemberInstruments(instrument, effectiveSecondary)}
                </span>
              </span>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full sm:w-auto px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-black uppercase tracking-wider text-xs rounded-xl shadow-lg shadow-red-600/20 active:scale-95 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingProfile ? 'Salvando...' : 'Salvar Perfil e Habilidades'}</span>
            </button>
          </form>
        </section>

        {/* Seção 3: Alterar Minha Senha */}
        <section className="p-5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-4">
          <div>
            <h4 className="font-black text-sm uppercase tracking-wide text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-red-500" />
              Alterar Minha Senha
            </h4>
            <p className="text-xs text-zinc-400 mt-0.5">
              Conta conectada: <strong className="text-zinc-200 font-mono">{currentProfile.email}</strong>
            </p>
          </div>

          {passwordSuccess && (
            <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-700/80 text-emerald-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          {passwordError && (
            <div className="p-3 rounded-xl bg-red-950/80 border border-red-800/80 text-red-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Nova Senha
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo de 6 caracteres"
                  minLength={6}
                  required
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-zinc-900 border border-zinc-800 text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-0.5"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Confirmar Nova Senha
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a nova senha"
                minLength={6}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="w-full sm:w-auto px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-black uppercase tracking-wider text-xs rounded-xl shadow-lg shadow-red-600/20 active:scale-95 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4" />
              <span>{savingPassword ? 'Atualizando...' : 'Atualizar Minha Senha'}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
