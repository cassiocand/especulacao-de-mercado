import { useState } from "react";
import { Download, Smartphone, Wifi, WifiOff, X } from "lucide-react";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { usePWAInstall } from "@/hooks/usePWAInstall";

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="outline-button whitespace-nowrap shrink-0"
        title="Instalar aplicativo na tela inicial"
      >
        <Download size={14} /> Instalar App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="outline-button whitespace-nowrap shrink-0"
        >
          <Smartphone size={14} /> Instalar no iOS
        </button>

        {showIOSGuide && (
          <div className="pwa-modal-backdrop" role="dialog" aria-modal="true" aria-label="Instalar no iPhone ou iPad">
            <div className="pwa-modal">
              <div className="flex items-center justify-between gap-3 mb-3">
                <strong className="text-sm text-slate-100">Instalar na Tela de Início (iOS)</strong>
                <button type="button" className="icon-button" onClick={() => setShowIOSGuide(false)} aria-label="Fechar">
                  <X size={15} />
                </button>
              </div>
              <ol className="text-xs text-slate-300 space-y-2 pl-4 list-decimal">
                <li>Toque no botão <strong>Compartilhar</strong> na barra do Safari.</li>
                <li>Role para baixo e selecione <strong>Adicionar à Tela de Início</strong>.</li>
                <li>Confirme em <strong>Adicionar</strong> para abrir em modo aplicativo.</li>
              </ol>
              <button
                type="button"
                className="outline-button w-full justify-center mt-4"
                onClick={() => setShowIOSGuide(false)}
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function ConnectionStatusBadge() {
  const isOnline = useOnlineStatus();
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-mono whitespace-nowrap ${
        isOnline ? "text-emerald-400" : "text-amber-400"
      }`}
      title={isOnline ? "Conectado à rede" : "Modo offline — dados em cache/antigos"}
    >
      {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
      {isOnline ? "Online" : "Offline"}
    </span>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="offline-banner" role="status" aria-live="polite">
      <WifiOff size={15} />
      <span>
        <strong>Modo Offline</strong> — Exibindo telas em cache. Cotações exibidas podem estar antigas (STALE) e novas simulações exigem conexão com o servidor.
      </span>
    </div>
  );
}
