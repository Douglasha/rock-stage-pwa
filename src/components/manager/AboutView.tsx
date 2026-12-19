import React, { useState } from 'react';
import {
  Info,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  Palette,
  Wrench,
  Wifi,
  WifiOff,
  Tag
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { APP_VERSION, CHANGELOG, type ChangeCategory } from '../../data/changelog';

const CATEGORY_META: Record<
  ChangeCategory,
  { label: string; icon: React.ReactNode; badgeClass: string }
> = {
  feature: {
    label: 'Novidade',
    icon: <Sparkles className="w-3 h-3" />,
    badgeClass: 'bg-red-600/15 text-red-400 border-red-500/30'
  },
  visual: {
    label: 'Visual',
    icon: <Palette className="w-3 h-3" />,
    badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
  },
  fix: {
    label: 'Correção',
    icon: <Wrench className="w-3 h-3" />,
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
  }
};

export const AboutView: React.FC = () => {
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateStatus(null);

    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        if (registrations.length > 0) {
          await Promise.all(registrations.map((reg) => reg.update()));
          const hasWaiting = registrations.some((reg) => reg.waiting || reg.installing);
          if (hasWaiting) {
            setUpdateStatus('Nova versão encontrada! Recarregando o aplicativo...');
            window.setTimeout(() => window.location.reload(), 900);
            return;
          }
          setUpdateStatus(`Você já está na versão mais recente (v${APP_VERSION}).`);
        } else {
          window.location.reload();
        }
      } else {
        window.location.reload();
      }
    } catch {
      setUpdateStatus('Não foi possível verificar agora. Tente recarregar a página.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div>
        <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wide flex items-center gap-2">
          <Info className="w-4 h-4 text-red-500" />
          Sobre o Aplicativo
        </h3>
        <p className="text-xs text-zinc-500 mt-0.5">
          Versão instalada, status offline do PWA e histórico de melhorias da banda Delta Brothers.
        </p>
      </div>

      {/* Card Principal de Identidade & Versão */}
      <section className="p-5 sm:p-6 rounded-2xl bg-zinc-950 border border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <BrandLogo
            variant="full"
            className="h-16 sm:h-20 w-auto object-contain select-none flex-shrink-0"
          />

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-mono font-black tracking-wide shadow-md shadow-red-600/20">
                <Tag className="w-3.5 h-3.5" />
                v{APP_VERSION}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-300">
                {isOnline ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Online</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                    <span>Modo Offline (Dexie)</span>
                  </>
                )}
              </span>
            </div>

            <p className="text-xs text-zinc-400 max-w-xl leading-relaxed">
              PWA oficial da banda <strong className="text-white">Delta Brothers</strong> para shows ao vivo e ensaios — com repertórios, letras, cifras, controle por pedal Bluetooth, modo treino e operação 100% offline no palco.
            </p>
          </div>
        </div>

        <div className="flex flex-col items-stretch sm:items-end gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={handleCheckUpdate}
            disabled={checkingUpdate}
            className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-red-500 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>{checkingUpdate ? 'Verificando...' : 'Verificar Atualização'}</span>
          </button>

          {updateStatus && (
            <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
              {updateStatus}
            </span>
          )}
        </div>
      </section>

      {/* Histórico de Versões (Changelog) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-300">
            Histórico de Melhorias &amp; Correções
          </h4>
          <span className="text-[11px] font-mono text-zinc-500">
            {CHANGELOG.length} versões registradas
          </span>
        </div>

        <div className="space-y-3">
          {CHANGELOG.map((release, index) => {
            const isLatest = index === 0;
            return (
              <div
                key={release.version}
                className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${
                  isLatest
                    ? 'bg-zinc-950 border-red-600/60 shadow-lg shadow-red-600/10'
                    : 'bg-zinc-950/80 border-zinc-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-800/80">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-xs font-mono font-black ${
                        isLatest
                          ? 'bg-red-600 text-white'
                          : 'bg-zinc-900 text-zinc-200 border border-zinc-800'
                      }`}
                    >
                      v{release.version}
                    </span>
                    <h5 className="font-black text-sm sm:text-base text-white">
                      {release.title}
                    </h5>
                    {isLatest && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700/80">
                        Atual
                      </span>
                    )}
                  </div>

                  <span className="text-xs font-mono text-zinc-500">{release.date}</span>
                </div>

                <ul className="space-y-2">
                  {release.highlights.map((item, idx) => {
                    const meta = CATEGORY_META[item.category];
                    return (
                      <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase flex-shrink-0 mt-0.5 ${meta.badgeClass}`}
                        >
                          {meta.icon}
                          {meta.label}
                        </span>
                        <span className="text-zinc-300 leading-relaxed">{item.text}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
