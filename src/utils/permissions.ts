import type { PermissionState, PermissionsSnapshot } from '../types/chat';

export async function checkMicrophonePermission(): Promise<PermissionState> {
  if (typeof navigator === 'undefined') return 'unsupported';
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return 'unsupported';
  }
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (status.state === 'granted') return 'granted';
      if (status.state === 'denied') return 'blocked';
      return 'pending';
    }
  } catch {
    // Some browsers throw on microphone permission query; treat as pending
  }
  return 'pending';
}

export async function requestMicrophonePermission(): Promise<PermissionState> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return 'unsupported';
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore stop errors
      }
    });
    return 'granted';
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'blocked';
    }
    return 'pending';
  }
}

export function checkNotificationPermission(): PermissionState {
  if (window.ariaDesktop?.isDesktop) {
    if (typeof Notification === 'undefined') return 'granted';
    if (Notification.permission === 'denied') return 'blocked';
    return 'granted';
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'blocked';
  return 'pending';
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  if (window.ariaDesktop?.isDesktop) {
    await window.ariaDesktop.showNotification({
      title: 'Aria Notifications Ready',
      body: 'Desktop alerts and DM notifications are enabled.',
    });
    return 'granted';
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    const res = await Notification.requestPermission();
    if (res === 'granted') return 'granted';
    if (res === 'denied') return 'blocked';
    return 'pending';
  } catch {
    return 'blocked';
  }
}

export async function probeBridgeReachability(
  tunnelUrl: string,
  agentPort = 3001,
  isSocketConnected = false,
  allowRemoteLocalProbe = false,
  tunnelOffline = false,
): Promise<{ state: PermissionState; reachableUrl?: string }> {
  if (isSocketConnected) {
    return {
      state: 'granted',
      reachableUrl: tunnelUrl || `http://127.0.0.1:${agentPort}`,
    };
  }

  const candidates: string[] = [];
  if (tunnelUrl && /^https?:\/\//i.test(tunnelUrl.trim())) {
    const cleaned = tunnelUrl.trim().replace(/\/+$/, '');
    const isLoopback = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(cleaned);
    const isCloudflareTunnel = /\.trycloudflare\.com$/i.test(
      (() => {
        try {
          return new URL(cleaned).hostname || '';
        } catch {
          return '';
        }
      })(),
    );
    const isLocalOrigin =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'file:' ||
        Boolean(window.ariaDesktop?.isDesktop) ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1');
    if (
      (!isLoopback || isLocalOrigin || allowRemoteLocalProbe) &&
      !(tunnelOffline && isCloudflareTunnel)
    ) {
      candidates.push(cleaned);
    }
  }
  const canProbeLocal =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' ||
      Boolean(window.ariaDesktop?.isDesktop) ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      allowRemoteLocalProbe);

  if (canProbeLocal) {
    const localBase = `http://127.0.0.1:${agentPort}`;
    if (!candidates.includes(localBase)) {
      candidates.push(localBase);
    }
  }

  for (const base of candidates) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2200);
    try {
      const resp = await fetch(`${base}/api/info`, {
        method: 'GET',
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (resp.ok) {
        return { state: 'granted', reachableUrl: base };
      }
    } catch {
      window.clearTimeout(timer);
    }
  }

  return { state: candidates.length > 0 ? 'pending' : 'pending' };
}

export async function collectPermissionsSnapshot(opts: {
  tunnelUrl: string;
  agentPort: number;
  isSocketConnected: boolean;
  pcAutoStartEnabled?: boolean;
  allowRemoteLocalProbe?: boolean;
  tunnelOffline?: boolean;
}): Promise<PermissionsSnapshot> {
  const [mic, bridge, desktopAuto] = await Promise.all([
    checkMicrophonePermission(),
    probeBridgeReachability(
      opts.tunnelUrl,
      opts.agentPort,
      opts.isSocketConnected,
      Boolean(opts.allowRemoteLocalProbe),
      Boolean(opts.tunnelOffline),
    ),
    window.ariaDesktop?.getAutoStartStatus
      ? window.ariaDesktop.getAutoStartStatus().catch(() => null)
      : Promise.resolve(null),
  ]);

  const notifications = checkNotificationPermission();
  let autostart: PermissionState = 'pending';
  if (desktopAuto) {
    if (!desktopAuto.platformSupported) {
      autostart = 'unsupported';
    } else {
      autostart = desktopAuto.autoStartEnabled ? 'granted' : 'pending';
    }
  } else if (opts.isSocketConnected) {
    autostart = opts.pcAutoStartEnabled ? 'granted' : 'pending';
  }

  return {
    microphone: mic,
    notifications,
    localBridge: bridge.state,
    autostart,
    checkedAt: new Date().toISOString(),
    bridgeUrl: bridge.reachableUrl,
  };
}
