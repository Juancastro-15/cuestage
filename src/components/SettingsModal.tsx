'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  ChordColorDark,
  ChordColorLight,
  CueStageSettings,
  StageThemeMode,
  ThemePreference,
} from '@/hooks/useCueStageSettings';

interface SettingsModalProps {
  theme: 'light' | 'dark';
  settings: CueStageSettings;
  userEmail?: string;
  userName?: string;
  groupName?: string | null;
  roleLabel?: string;
  onUpdate: <K extends keyof CueStageSettings>(key: K, value: CueStageSettings[K]) => void;
  onReset: () => void;
  onLogout: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

export function SettingsModal({
  theme,
  settings,
  userEmail,
  userName,
  groupName,
  roleLabel,
  onUpdate,
  onReset,
  onLogout,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: SettingsModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [updateStatus, setUpdateStatus] = useState('');

  const isControlled = typeof controlledOpen === 'boolean';
  const isOpen = isControlled ? controlledOpen : internalOpen;

  function setOpen(nextOpen: boolean) {
    if (!isControlled) {
      setInternalOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  }

  const isDark = theme === 'dark';

  useEffect(() => {
    setMounted(true);
    setIsOnline(navigator.onLine);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  async function handleForceUpdate() {
    setUpdatingApp(true);
    setUpdateStatus('Limpiando caché y buscando nueva versión...');
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
      window.location.reload();
    } catch {
      setUpdateStatus('No se pudo forzar la actualización. Recarga manualmente.');
      setUpdatingApp(false);
    }
  }

  const cardBg = isDark ? '#111827' : '#ffffff';
  const subBg = isDark ? '#0b1220' : '#f8fafc';
  const border = isDark ? '#1f2937' : '#e2e8f0';
  const text = isDark ? '#f8fafc' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#64748b';

  const modalContent = isOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes de CueStage"
      onClick={() => setOpen(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: isDark ? 'rgba(2, 6, 23, 0.78)' : 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        overflowY: 'auto',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '620px',
          maxHeight: '88vh',
          overflowY: 'auto',
          backgroundColor: cardBg,
          color: text,
          border: `1px solid ${border}`,
          borderRadius: '20px',
          padding: '22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
          boxShadow: isDark
            ? '0 25px 70px rgba(0,0,0,0.65)'
            : '0 24px 60px rgba(15,23,42,0.18)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>Ajustes</h2>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: muted }}>
              Preferencias guardadas en este dispositivo
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{
              backgroundColor: subBg,
              color: text,
              border: `1px solid ${border}`,
              borderRadius: '8px',
              padding: '7px 12px',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            Cerrar
          </button>
        </div>

        {/* Apariencia */}
        <section style={{ backgroundColor: subBg, border: `1px solid ${border}`, borderRadius: '14px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '12px', fontWeight: 800, letterSpacing: '0.06em', color: muted }}>
            APARIENCIA Y ACORDES
          </div>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', fontSize: '14px' }}>
            <span>Tema general</span>
            <select
              value={settings.themePreference}
              onChange={(e) => onUpdate('themePreference', e.target.value as ThemePreference)}
              style={{ padding: '7px 10px', borderRadius: '8px', backgroundColor: cardBg, color: text, border: `1px solid ${border}` }}
            >
              <option value="system">Sistema (Auto)</option>
              <option value="light">Claro</option>
              <option value="dark">Oscuro</option>
            </select>
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', fontSize: '14px' }}>
            <span>Color de acordes (Claro)</span>
            <select
              value={settings.chordColorLight}
              onChange={(e) => onUpdate('chordColorLight', e.target.value as ChordColorLight)}
              style={{ padding: '7px 10px', borderRadius: '8px', backgroundColor: cardBg, color: text, border: `1px solid ${border}` }}
            >
              <option value="#1d4ed8">Azul real</option>
              <option value="#4338ca">Índigo</option>
              <option value="#b45309">Ámbar</option>
            </select>
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', fontSize: '14px' }}>
            <span>Color de acordes (Oscuro)</span>
            <select
              value={settings.chordColorDark}
              onChange={(e) => onUpdate('chordColorDark', e.target.value as ChordColorDark)}
              style={{ padding: '7px 10px', borderRadius: '8px', backgroundColor: cardBg, color: text, border: `1px solid ${border}` }}
            >
              <option value="#fde047">Amarillo tarima</option>
              <option value="#38bdf8">Cian</option>
              <option value="#4ade80">Verde</option>
            </select>
          </label>
        </section>

        {/* Stage Mode & Lectura */}
        <section style={{ backgroundColor: subBg, border: `1px solid ${border}`, borderRadius: '14px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '12px', fontWeight: 800, letterSpacing: '0.06em', color: muted }}>
            STAGE MODE Y LECTURA
          </div>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', fontSize: '14px' }}>
            <span>Modo por defecto en tarima</span>
            <select
              value={settings.stageDefaultMode}
              onChange={(e) => onUpdate('stageDefaultMode', e.target.value as StageThemeMode)}
              style={{ padding: '7px 10px', borderRadius: '8px', backgroundColor: cardBg, color: text, border: `1px solid ${border}` }}
            >
              <option value="auto">Seguir sistema (Auto)</option>
              <option value="dark">Siempre oscuro</option>
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Tamaño de fuente en Stage Mode</span>
              <span className="mono">{settings.stageFontSize}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={52}
              step={2}
              value={settings.stageFontSize}
              onChange={(e) => onUpdate('stageFontSize', Number(e.target.value))}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Tamaño de fuente en estudio</span>
              <span className="mono">{settings.studyFontSize}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={32}
              step={1}
              value={settings.studyFontSize}
              onChange={(e) => onUpdate('studyFontSize', Number(e.target.value))}
            />
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px' }}>
            <span>Mostrar cue del director en Stage Mode</span>
            <input
              type="checkbox"
              checked={settings.showDirectorCuesInStage}
              onChange={(e) => onUpdate('showDirectorCuesInStage', e.target.checked)}
            />
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px' }}>
            <span>Mostrar BPM y compás en Stage Mode</span>
            <input
              type="checkbox"
              checked={settings.showBpmBadgeInStage}
              onChange={(e) => onUpdate('showBpmBadgeInStage', e.target.checked)}
            />
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px' }}>
            <span>Vista previa abierta al crear canción</span>
            <input
              type="checkbox"
              checked={settings.showSongPreviewByDefault}
              onChange={(e) => onUpdate('showSongPreviewByDefault', e.target.checked)}
            />
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px' }}>
            <span>Mantener pantalla encendida (Wake Lock)</span>
            <input
              type="checkbox"
              checked={settings.keepScreenAwake}
              onChange={(e) => onUpdate('keepScreenAwake', e.target.checked)}
            />
          </label>
        </section>

        {/* Afinador */}
        <section style={{ backgroundColor: subBg, border: `1px solid ${border}`, borderRadius: '14px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '12px', fontWeight: 800, letterSpacing: '0.06em', color: muted }}>
            AFINADOR
          </div>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px' }}>
            <span>Calibración base A4</span>
            <select
              value={settings.defaultA4Hz}
              onChange={(e) => onUpdate('defaultA4Hz', Number(e.target.value))}
              style={{ padding: '7px 10px', borderRadius: '8px', backgroundColor: cardBg, color: text, border: `1px solid ${border}` }}
            >
              <option value={432}>432 Hz</option>
              <option value={440}>440 Hz (Estándar)</option>
              <option value={442}>442 Hz</option>
              <option value={444}>444 Hz</option>
            </select>
          </label>
        </section>

        {/* PWA y Actualizaciones */}
        <section style={{ backgroundColor: subBg, border: `1px solid ${border}`, borderRadius: '14px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 800, letterSpacing: '0.06em', color: muted }}>
              APP Y ACTUALIZACIONES
            </span>
            <span style={{ fontSize: '12px', fontWeight: 700, color: isOnline ? '#16a34a' : '#dc2626' }}>
              {isOnline ? 'En línea' : 'Sin conexión'}
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              disabled={updatingApp}
              onClick={handleForceUpdate}
              style={{
                backgroundColor: '#4f46e5',
                color: '#ffffff',
                border: 'none',
                borderRadius: '9px',
                padding: '9px 14px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: updatingApp ? 'not-allowed' : 'pointer',
              }}
            >
              {updatingApp ? 'Actualizando...' : 'Buscar actualización y recargar'}
            </button>

            <button
              type="button"
              onClick={onReset}
              style={{
                backgroundColor: cardBg,
                color: text,
                border: `1px solid ${border}`,
                borderRadius: '9px',
                padding: '9px 14px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Restablecer ajustes
            </button>
          </div>

          {updateStatus && (
            <div style={{ fontSize: '12px', color: muted }}>{updateStatus}</div>
          )}
        </section>

        {/* Cuenta */}
        {userEmail && (
          <section style={{ backgroundColor: subBg, border: `1px solid ${border}`, borderRadius: '14px', padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 700 }}>{userName}</div>
              <div style={{ fontSize: '12px', color: muted }}>
                {userEmail}
                {groupName ? ` · ${groupName}` : ''}
                {roleLabel ? ` (${roleLabel})` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              style={{
                backgroundColor: '#dc2626',
                color: '#ffffff',
                border: 'none',
                borderRadius: '9px',
                padding: '8px 14px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Cerrar sesión
            </button>
          </section>
        )}
      </div>
    </div>
  ) : null;

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{
            backgroundColor: cardBg,
            color: text,
            border: `1px solid ${border}`,
            padding: '10px 14px',
            borderRadius: '9px',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            whiteSpace: 'nowrap',
          }}
        >
          Ajustes
        </button>
      )}
      {mounted && modalContent ? createPortal(modalContent, document.body) : null}
    </>
  );
}