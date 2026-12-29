import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  Mic,
  Bell,
  Server,
  Power,
  ChevronRight,
  ChevronLeft,
  X,
  RefreshCw,
} from 'lucide-react';
import type {
  AppProfileSettings,
  DiscordAlertStyle,
  PermissionState,
  PermissionsSnapshot,
  VoiceTonePreference,
} from '../types/chat';
import {
  collectPermissionsSnapshot,
  requestMicrophonePermission,
  requestNotificationPermission,
} from '../utils/permissions';

interface SetupWizardModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppProfileSettings;
  sttLang: 'auto' | 'en-US' | 'si-LK';
  ttsDuckingEnabled: boolean;
  tunnelUrl: string;
  tunnelOffline?: boolean;
  isSocketConnected: boolean;
  pcAutoStartEnabled?: boolean;
  onCompleteSetup: (opts: {
    settingsPatch: Partial<AppProfileSettings>;
    sttLang: 'auto' | 'en-US' | 'si-LK';
    ttsDuckingEnabled: boolean;
    tunnelUrl: string;
    autostartEnabled?: boolean;
  }) => Promise<void>;
}

function PermissionStatusLabel({ state }: { state: PermissionState }) {
  if (state === 'granted') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Granted
      </span>
    );
  }
  if (state === 'blocked') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-300">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        Blocked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      {state === 'unsupported' ? 'Pending / Web' : 'Pending'}
    </span>
  );
}

export function SetupWizardModal({
  open,
  onClose,
  settings,
  sttLang,
  ttsDuckingEnabled,
  tunnelUrl,
  tunnelOffline = false,
  isSocketConnected,
  pcAutoStartEnabled = false,
  onCompleteSetup,
}: SetupWizardModalProps) {
  const isDesktop = Boolean(window.ariaDesktop?.isDesktop);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [nameDraft, setNameDraft] = useState(settings.userName || 'Alex');
  const [voiceTone, setVoiceTone] = useState<VoiceTonePreference>(settings.voiceTone);
  const [discordStyle, setDiscordStyle] = useState<DiscordAlertStyle>(
    settings.discordAlertStyle,
  );
  const [notesDraft, setNotesDraft] = useState(settings.profileNotes || '');
  const [langDraft, setLangDraft] = useState<'auto' | 'en-US' | 'si-LK'>(sttLang);
  const [duckingDraft, setDuckingDraft] = useState(ttsDuckingEnabled);

  const [autoConnectWeb, setAutoConnectWeb] = useState(settings.autoConnectWeb);
  const [autoConnectDesktop, setAutoConnectDesktop] = useState(
    settings.autoConnectDesktop,
  );
  const [pcBootGreeting, setPcBootGreeting] = useState(
    settings.pcBootGreetingEnabled,
  );
  const [minimizeToTray, setMinimizeToTray] = useState(settings.minimizeToTray);
  const [urlDraft, setUrlDraft] = useState(
    tunnelUrl || `http://127.0.0.1:${settings.agentPort || 3001}`,
  );
  const [autostartWanted, setAutostartWanted] = useState(pcAutoStartEnabled);
  const [saving, setSaving] = useState(false);

  const [perms, setPerms] = useState<PermissionsSnapshot>({
    microphone: 'pending',
    notifications: 'pending',
    localBridge: 'pending',
    autostart: 'pending',
    checkedAt: '',
  });
  const [checkingPerms, setCheckingPerms] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setNameDraft(settings.userName || 'Alex');
    setVoiceTone(settings.voiceTone);
    setDiscordStyle(settings.discordAlertStyle);
    setNotesDraft(settings.profileNotes || '');
    setLangDraft(sttLang);
    setDuckingDraft(ttsDuckingEnabled);
    setAutoConnectWeb(settings.autoConnectWeb);
    setAutoConnectDesktop(settings.autoConnectDesktop);
    setPcBootGreeting(settings.pcBootGreetingEnabled);
    setMinimizeToTray(settings.minimizeToTray);
    setUrlDraft(tunnelUrl || `http://127.0.0.1:${settings.agentPort || 3001}`);
    setAutostartWanted(pcAutoStartEnabled);
  }, [
    open,
    settings,
    sttLang,
    ttsDuckingEnabled,
    tunnelUrl,
    pcAutoStartEnabled,
  ]);

  const refreshPermissions = useCallback(async () => {
    setCheckingPerms(true);
    try {
      const snap = await collectPermissionsSnapshot({
        tunnelUrl: urlDraft,
        agentPort: settings.agentPort || 3001,
        isSocketConnected,
        pcAutoStartEnabled: autostartWanted,
        allowRemoteLocalProbe: Boolean(settings.localBridgeEnabled),
        tunnelOffline: Boolean(tunnelOffline && urlDraft.trim() === tunnelUrl.trim()),
      });
      setPerms(snap);
      if (snap.bridgeUrl && !tunnelUrl) {
        setUrlDraft(snap.bridgeUrl);
      }
    } finally {
      setCheckingPerms(false);
    }
  }, [urlDraft, tunnelOffline, settings.agentPort, settings.localBridgeEnabled, isSocketConnected, autostartWanted, tunnelUrl]);

  useEffect(() => {
    if (open && step === 2) {
      void refreshPermissions();
    }
  }, [open, step, refreshPermissions]);

  if (!open) return null;

  const handleRequestMic = async () => {
    const res = await requestMicrophonePermission();
    setPerms((prev) => ({ ...prev, microphone: res }));
  };

  const handleRequestNotif = async () => {
    const res = await requestNotificationPermission();
    setPerms((prev) => ({ ...prev, notifications: res }));
  };

  const handleEnableAutostart = async () => {
    const next = !autostartWanted;
    setAutostartWanted(next);
    if (window.ariaDesktop?.setAutoStartEnabled) {
      const res = await window.ariaDesktop.setAutoStartEnabled(next);
      setPerms((prev) => ({
        ...prev,
        autostart: res.autoStartEnabled ? 'granted' : 'pending',
      }));
    } else {
      setPerms((prev) => ({
        ...prev,
        autostart: next ? 'granted' : 'pending',
      }));
    }
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      await onCompleteSetup({
        settingsPatch: {
          userName: nameDraft.trim() || 'Alex',
          voiceTone,
          discordAlertStyle: discordStyle,
          profileNotes: notesDraft.trim(),
          setupCompleted: true,
          autoConnectWeb,
          autoConnectDesktop,
          pcBootGreetingEnabled: pcBootGreeting,
          minimizeToTray,
        },
        sttLang: langDraft,
        ttsDuckingEnabled: duckingDraft,
        tunnelUrl: urlDraft.trim(),
        autostartEnabled: autostartWanted,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-wizard-heading"
    >
      <div className="aria-glass-card flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div>
            <h2
              id="setup-wizard-heading"
              className="text-base font-semibold tracking-tight text-slate-50"
            >
              Welcome to Aria — First-Time Setup
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Step {step} of 3 · Personalize your profile, verify permissions, and configure auto-connect.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup wizard"
            className="rounded-lg border border-white/10 bg-[#0B1022] p-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 border-b border-white/10 bg-[#090E1F] text-xs font-medium">
          {[
            { id: 1, label: '01. Profile & Voice' },
            { id: 2, label: '02. Permissions Check' },
            { id: 3, label: '03. Connection & Startup' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id as 1 | 2 | 3)}
              className={`py-2.5 px-4 text-center transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                step === item.id
                  ? 'border-sky-400 text-sky-200 bg-sky-500/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="aria-scroll max-h-[65vh] overflow-y-auto px-6 py-5 space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="wizard-user-name"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Your Preferred Name
                  </label>
                  <input
                    id="wizard-user-name"
                    type="text"
                    maxLength={32}
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Alex"
                    className="w-full rounded-lg border border-white/15 bg-[#080C1A] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-400">
                    Used for app welcome greetings and PC boot greetings.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="wizard-stt-lang"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Voice Input Language
                  </label>
                  <select
                    id="wizard-stt-lang"
                    value={langDraft}
                    onChange={(e) =>
                      setLangDraft(
                        e.target.value === 'en-US' || e.target.value === 'si-LK'
                          ? e.target.value
                          : 'auto',
                      )
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#080C1A] px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer"
                  >
                    <option value="auto">Auto / Mixed (English &amp; Singlish)</option>
                    <option value="en-US">English (en-US)</option>
                    <option value="si-LK">Sinhala / Singlish (si-LK)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="wizard-voice-tone"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Assistant Voice Tone
                  </label>
                  <select
                    id="wizard-voice-tone"
                    value={voiceTone}
                    onChange={(e) =>
                      setVoiceTone(e.target.value as VoiceTonePreference)
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#080C1A] px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer"
                  >
                    <option value="warm_concise">Warm &amp; Concise</option>
                    <option value="direct_fast">Direct &amp; Fast</option>
                    <option value="expressive">Expressive &amp; Friendly</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="wizard-discord-style"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Discord Alert Style
                  </label>
                  <select
                    id="wizard-discord-style"
                    value={discordStyle}
                    onChange={(e) =>
                      setDiscordStyle(e.target.value as DiscordAlertStyle)
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#080C1A] px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer"
                  >
                    <option value="full_readout">Spoken sender + message preview</option>
                    <option value="sender_preview">Sender name only + toast</option>
                    <option value="silent_toast">Silent 5s toast only</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={duckingDraft}
                  onChange={(e) => setDuckingDraft(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                />
                <span>Automatically duck PC music volume while Aria speaks</span>
              </label>

              <div className="space-y-1.5">
                <label
                  htmlFor="wizard-profile-notes"
                  className="block text-xs font-medium text-slate-300"
                >
                  Other Profile Notes (Optional)
                </label>
                <textarea
                  id="wizard-profile-notes"
                  rows={2}
                  maxLength={600}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="E.g., Prefer acoustic & lo-fi playlists at night, keep Discord alerts short."
                  className="w-full rounded-lg border border-white/15 bg-[#080C1A] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-300">
                  Verify capabilities upfront so voice commands, alerts, and local agent sync work cleanly.
                </p>
                <button
                  type="button"
                  onClick={() => void refreshPermissions()}
                  disabled={checkingPerms}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0A1024] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-400/40 whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${checkingPerms ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Re-check All</span>
                </button>
              </div>

              <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#080D1D]">
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Mic className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100">Microphone Access</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        Needed for Wake Word (&ldquo;Aria...&rdquo;) and hands-free voice commands.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <PermissionStatusLabel state={perms.microphone} />
                    <button
                      type="button"
                      onClick={() => void handleRequestMic()}
                      className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap cursor-pointer"
                    >
                      Request Mic
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Bell className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100">
                        Browser / Desktop Notifications
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        Used for Discord mentions, restart notices, and background alerts.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <PermissionStatusLabel state={perms.notifications} />
                    <button
                      type="button"
                      onClick={() => void handleRequestNotif()}
                      className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap cursor-pointer"
                    >
                      Enable Alerts
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Server className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100">
                        Local Bridge / PC Agent
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        Checks local port {settings.agentPort || 3001} and configured tunnel endpoint.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <PermissionStatusLabel state={perms.localBridge} />
                    <button
                      type="button"
                      onClick={() => void refreshPermissions()}
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap cursor-pointer"
                    >
                      Probe Bridge
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Power className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100">
                        OS Autostart / Startup Permission
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        Optional launch at OS login for PC Boot Greeting &amp; tray mode.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <PermissionStatusLabel state={perms.autostart} />
                    <button
                      type="button"
                      onClick={() => void handleEnableAutostart()}
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap cursor-pointer"
                    >
                      {autostartWanted ? 'Enabled' : 'Enable'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {isDesktop ? (
                <p className="rounded-lg border border-white/10 bg-[#080C1A] px-3 py-2.5 text-xs text-slate-300">
                  The Desktop App connects directly to your local PC Agent on port{' '}
                  <span className="font-mono text-slate-100">{settings.agentPort || 3001}</span>. Web links and Web Connection controls live in your system tray menu.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="wizard-agent-url"
                    className="block text-xs font-medium text-slate-300"
                  >
                    PC Agent URL or Cloudflare Tunnel URL
                  </label>
                  <input
                    id="wizard-agent-url"
                    type="url"
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    placeholder="http://127.0.0.1:3001"
                    className="w-full rounded-lg border border-white/15 bg-[#080C1A] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-400">
                    Connect remotely via Cloudflare Tunnel, or use http://127.0.0.1:{settings.agentPort || 3001} locally.
                  </p>
                </div>
              )}

              <div className="space-y-2.5 border-t border-white/10 pt-3">
                {!isDesktop && (
                  <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                    <span>Auto-connect on Web UI open (with backoff retry)</span>
                    <input
                      type="checkbox"
                      checked={autoConnectWeb}
                      onChange={(e) => setAutoConnectWeb(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                    />
                  </label>
                )}

                <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                  <span>Auto-connect in Standalone Desktop App</span>
                  <input
                    type="checkbox"
                    checked={autoConnectDesktop}
                    onChange={(e) => setAutoConnectDesktop(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                  <span>Speak rotating time-aware greeting on PC boot</span>
                  <input
                    type="checkbox"
                    checked={pcBootGreeting}
                    onChange={(e) => setPcBootGreeting(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                  <span>Minimize Desktop App to System Tray on close</span>
                  <input
                    type="checkbox"
                    checked={minimizeToTray}
                    onChange={(e) => setMinimizeToTray(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-[#090E1F] px-6 py-4">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3) : onClose())}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 whitespace-nowrap cursor-pointer"
          >
            {step > 1 ? (
              <>
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </>
            ) : (
              <span>Skip for Now</span>
            )}
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap cursor-pointer"
            >
              <span>Continue</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleFinish()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <span>{saving ? 'Saving...' : 'Finish Setup'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
