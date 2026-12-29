export type ModelRouteTier =
  | 'carbon'
  | 'neon'
  | 'helium'
  | 'hydrogen'
  | 'live_1'
  | 'live_duplex_1'
  | 'live_4'
  | 'live_translate';

export type ModelOverrideSetting =
  | 'auto'
  | 'gemini-4-carbon'
  | 'gemini-4-neon'
  | 'gemini-helium'
  | 'gemini-4-hydrogen'
  | 'gemini-3.5-flash-lite';

export interface ModelRouteProfile {
  tier: ModelRouteTier;
  displayName: string;
  shortLabel: string;
  endpoint: string;
  freeTierModel: string;
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  requiresPaidKey: boolean;
  description: string;
}

export const MODEL_ROUTE_PROFILES: Record<ModelRouteTier, ModelRouteProfile> = {
  carbon: {
    tier: 'carbon',
    displayName: 'Gemini Carbon',
    shortLabel: 'Carbon',
    endpoint: 'gemini-4-carbon',
    freeTierModel: 'gemini-helium',
    thinkingLevel: 'high',
    requiresPaidKey: true,
    description:
      'Complex software engineering, full project refactors, upgrades, deep debugging, and architecture/security review.',
  },
  neon: {
    tier: 'neon',
    displayName: 'Gemini Neon',
    shortLabel: 'Neon',
    endpoint: 'gemini-4-neon',
    freeTierModel: 'gemini-helium',
    thinkingLevel: 'medium',
    requiresPaidKey: true,
    description:
      'Standard code generation, website creation, multi-file edits, error fixing, and image analysis.',
  },
  helium: {
    tier: 'helium',
    displayName: 'Gemini Helium',
    shortLabel: 'Helium',
    endpoint: 'gemini-helium',
    freeTierModel: 'gemini-helium',
    thinkingLevel: 'low',
    requiresPaidKey: false,
    description:
      'Fast everyday chat, simple Q&A, quick PC commands, short summaries, and high-volume tasks.',
  },
  hydrogen: {
    tier: 'hydrogen',
    displayName: 'Gemini Hydrogen',
    shortLabel: 'Hydrogen',
    endpoint: 'gemini-4-hydrogen',
    freeTierModel: 'gemini-4-hydrogen',
    thinkingLevel: 'low',
    requiresPaidKey: false,
    description:
      'Lightweight fast routing, classification, intent checks, and quick subtasks.',
  },
  live_1: {
    tier: 'live_1',
    displayName: 'Gemini Live 1',
    shortLabel: 'Live 1',
    endpoint: 'gemini-live-1',
    freeTierModel: 'gemini-4-live',
    thinkingLevel: 'minimal',
    requiresPaidKey: false,
    description: 'Real-time conversational voice/audio/video sessions (WebRTC/WS).',
  },
  live_duplex_1: {
    tier: 'live_duplex_1',
    displayName: 'Gemini Live Duplex 1',
    shortLabel: 'Duplex 1',
    endpoint: 'gemini-live-duplex-1',
    freeTierModel: 'gemini-4-live',
    thinkingLevel: 'minimal',
    requiresPaidKey: false,
    description: 'Full-duplex simultaneous listen + speak + 1 FPS video with barge-in.',
  },
  live_4: {
    tier: 'live_4',
    displayName: 'Gemini 4 Live',
    shortLabel: '4 Live',
    endpoint: 'gemini-4-live',
    freeTierModel: 'gemini-4-live',
    thinkingLevel: 'minimal',
    requiresPaidKey: false,
    description: 'Live API WebSocket-only streaming.',
  },
  live_translate: {
    tier: 'live_translate',
    displayName: 'Gemini 4 Live Translate',
    shortLabel: 'Live Translate',
    endpoint: 'gemini-4-live-translate',
    freeTierModel: 'gemini-4-live-translate',
    thinkingLevel: 'minimal',
    requiresPaidKey: false,
    description: 'Real-time speech-to-speech translation (<2s).',
  },
};

export interface ModelRouteDecision {
  tier: ModelRouteTier;
  displayName: string;
  badgeLabel: string;
  preferredModel: string;
  resolvedModel: string;
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  taskType: string;
  reason: string;
  isAuto: boolean;
  escalated: boolean;
  escalatedFrom?: string;
  usingFreeFallback: boolean;
}

export interface RouteRequestInput {
  prompt: string;
  hasImages?: boolean;
  isSubtask?: boolean;
  isLiveVoice?: boolean;
  isFullDuplex?: boolean;
  isLiveWsOnly?: boolean;
  isLiveTranslate?: boolean;
  isProjectInspect?: boolean;
  isCodeBuild?: boolean;
  isCommandHeal?: boolean;
  override?: string;
  allowPaidModels?: boolean;
  escalationStep?: number;
}

const CARBON_PATTERNS = [
  /\b(refactor|architecture|architect|security audit|vulnerability|cybersecurity|penetration|threat model|exploit|encryption|upgrade (?:this|the|my) project|migrate (?:this|the|my)|full[- ]stack|multi[- ]file refactor|deep debug|root[- ]cause|race condition|memory leak|deadlock|performance bottleneck|fix errors in|inspect (?:this|the) project)\b/i,
  /\b(complex|enterprise|scalable|distributed|microservice|compiler|kernel|shader|webgl|database schema migration)\b/i,
];

const NEON_PATTERNS = [
  /\b(create|build|make|generate|write|code|develop|scaffold)\s+(?:a|an|me|my|the)?\s*(?:[\w-]+\s+){0,3}(website|web app|app|portfolio|landing page|dashboard|api|server|script|bot|component|page|game|react|vite|next\.?js|express|python|flask|node|html|css|typescript|project|cli|extension)\b/i,
  /\b(fix (?:this|the|my) (?:bug|error|code|build|type error|syntax)|debug|compile error|typecheck|typescript error|eslint|unit test|edit file|multi-file|implement|add feature|function|regex|sql query|dockerfile)\b/i,
  /```[\s\S]*```/,
  /(?:\b(?:error|exception|typeerror|referenceerror|syntaxerror|traceback|failed to compile|exit code [1-9])\b)/i,
];

const HYDROGEN_PATTERNS = [
  /^(classify|route|tag|categorize|yes or no|true or false|normalize|extract title)\b/i,
];

const IMAGE_GEN_PATTERNS = [
  /^(?:please\s+|hey\s+|aria\s+|can\s+you\s+)*(?:generate|create|make|draw|design|render|paint)\s+(?:me\s+)?(?:a|an|some)?\s*(?:[\w-]+\s+){0,4}(?:image|picture|photo|illustration|artwork|art|logo|icon|wallpaper|banner|poster|avatar|thumbnail|portrait|sticker)\b/i,
  /\b(?:generate|create)\s+(?:an?\s+)?(?:image|wallpaper|logo|poster|illustration)\s+(?:of|with|showing|featuring)\b/i,
];

export function detectImageGenIntent(prompt: string): { isImageGen: boolean; imagePrompt: string; aspectRatio: string } {
  const clean = String(prompt || '').trim();
  if (!clean) return { isImageGen: false, imagePrompt: '', aspectRatio: '1:1' };
  const matched = IMAGE_GEN_PATTERNS.some((re) => re.test(clean));
  if (!matched) return { isImageGen: false, imagePrompt: '', aspectRatio: '1:1' };
  // Avoid hijacking "create a logo component" or "create a website"
  if (/\b(website|web app|react|html|css|component|folder|project|svg code)\b/i.test(clean) && !/\b(image|wallpaper|photo|picture|painting|artwork)\b/i.test(clean)) {
    return { isImageGen: false, imagePrompt: '', aspectRatio: '1:1' };
  }
  const aspectRatio = /\b(wallpaper|banner|widescreen|16:9|landscape|desktop)\b/i.test(clean)
    ? '16:9'
    : /\b(portrait|phone|mobile|story|9:16|vertical)\b/i.test(clean)
      ? '9:16'
      : '1:1';
  const stripped = clean
    .replace(/^(?:please\s+|hey\s+|aria\s+|can\s+you\s+)*(?:generate|create|make|draw|design|render|paint)\s+(?:me\s+)?(?:an?\s+)?/i, '')
    .trim();
  return { isImageGen: true, imagePrompt: stripped || clean, aspectRatio };
}

export function extractWindowsOrUnixPath(text: string): string | null {
  const raw = String(text || '');
  // Match quoted path first
  const quoted = raw.match(/["']([A-Za-z]:\\[^"']+|~\/[^"']+|\/(?:Users|home|tmp|opt|var|mnt|workspace|app)[^"']+)["']/);
  if (quoted?.[1]) return quoted[1].trim();
  // Match unquoted Windows drive path (e.g., D:\Projects\my-site)
  const winMatch = raw.match(/\b([A-Za-z]:\\(?:[^\s"'<>|?*]+\\?)+)/);
  if (winMatch?.[1]) return winMatch[1].replace(/[.,;:!?)]+$/, '').trim();
  // Match ~/ path
  const homeMatch = raw.match(/(~\/[A-Za-z0-9._\-\/]+)/);
  if (homeMatch?.[1]) return homeMatch[1].replace(/[.,;:!?)]+$/, '').trim();
  // Match Unix absolute path following "in " or "at "
  const unixMatch = raw.match(/\b(?:in|at|inside|folder|dir|directory|path)\s+(\/[A-Za-z0-9._\-\/]+)/i);
  if (unixMatch?.[1]) return unixMatch[1].replace(/[.,;:!?)]+$/, '').trim();
  return null;
}

export function detectBuildProjectIntent(prompt: string): {
  isBuild: boolean;
  targetPath: string | null;
  projectHint: string;
} {
  const clean = String(prompt || '').trim();
  if (!clean) return { isBuild: false, targetPath: null, projectHint: '' };
  if (detectImageGenIntent(clean).isImageGen) {
    return { isBuild: false, targetPath: null, projectHint: '' };
  }
  const hasVerb = /\b(create|build|make|scaffold|generate|setup|set up|start)\b/i.test(clean);
  const hasProjectNoun = /\b(website|web app|portfolio|landing page|react app|vite app|node app|express app|python app|html site|dashboard|web page|calculator app|todo app|app|site|project)\b/i.test(clean);
  if (!hasVerb || !hasProjectNoun) {
    return { isBuild: false, targetPath: null, projectHint: '' };
  }
  // Avoid matching simple app launching or music/chat prompts
  if (/\b(play|queue|open|close|restart|shutdown|sleep|lock|discord|spotify|youtube|song|music|playlist)\b/i.test(clean)) {
    return { isBuild: false, targetPath: null, projectHint: '' };
  }
  const targetPath = extractWindowsOrUnixPath(clean);
  const projectHint = clean
    .replace(/\b(?:in|at|inside|to|folder|directory|path)\s+["']?(?:[A-Za-z]:\\[^"'\s]+|~\/[^"'\s]+|\/[^"'\s]+)["']?/gi, '')
    .trim();
  return { isBuild: true, targetPath, projectHint };
}

export function detectInspectProjectIntent(prompt: string): {
  isInspect: boolean;
  mode: 'fix' | 'upgrade' | 'inspect';
  targetPath: string | null;
} {
  const clean = String(prompt || '').trim();
  if (!clean) return { isInspect: false, mode: 'inspect', targetPath: null };
  const targetPath = extractWindowsOrUnixPath(clean);
  const isFix = /\b(fix\s+errors?\s+(?:in|for|on)|repair\s+(?:the\s+)?project|debug\s+(?:the\s+)?project|run\s+typecheck\s+(?:in|on)|fix\s+build\s+(?:in|on))\b/i.test(clean);
  const isUpgrade = /\b(upgrade\s+(?:this|the|my)?\s*project|update\s+(?:dependencies|packages)\s+(?:in|for)|modernize\s+(?:this|the)?\s*project)\b/i.test(clean);
  const isInspectVerb = /\b(inspect|scan|audit|check\s+errors?\s+(?:in|for))\b/i.test(clean);

  if (isFix && (targetPath || /\b(project|app|folder|repo|codebase)\b/i.test(clean))) {
    return { isInspect: true, mode: 'fix', targetPath };
  }
  if (isUpgrade) {
    return { isInspect: true, mode: 'upgrade', targetPath };
  }
  if (isInspectVerb && targetPath) {
    return { isInspect: true, mode: 'inspect', targetPath };
  }
  return { isInspect: false, mode: 'inspect', targetPath: null };
}

export function resolveModelRoute(input: RouteRequestInput): ModelRouteDecision {
  const prompt = String(input.prompt || '').trim();
  const allowPaid = Boolean(input.allowPaidModels);
  const override = String(input.override || 'auto').trim();
  const escalationStep = Math.max(0, Math.min(2, Number(input.escalationStep) || 0));

  // Manual override if explicitly chosen (and allowed)
  if (override && override !== 'auto') {
    const tierByEndpoint: Record<string, ModelRouteTier> = {
      'gemini-4-carbon': 'carbon',
      'gemini-4-neon': 'neon',
      'gemini-helium': 'helium',
      'gemini-4-hydrogen': 'hydrogen',
      'gemini-3.5-flash-lite': 'hydrogen',
    };
    const tier = tierByEndpoint[override] || 'helium';
    const profile = MODEL_ROUTE_PROFILES[tier];
    const usingFreeFallback = profile.requiresPaidKey && !allowPaid;
    const resolvedModel =
      override === 'gemini-3.5-flash-lite'
        ? 'gemini-3.5-flash-lite'
        : usingFreeFallback
          ? profile.freeTierModel
          : profile.endpoint;
    return {
      tier,
      displayName: profile.displayName,
      badgeLabel: usingFreeFallback
        ? `Manual: ${profile.shortLabel} (Helium)`
        : `Manual: ${profile.shortLabel}`,
      preferredModel: override,
      resolvedModel,
      thinkingLevel: profile.thinkingLevel,
      taskType: 'manual_override',
      reason: 'Selected manually in Settings.',
      isAuto: false,
      escalated: false,
      usingFreeFallback,
    };
  }

  // Live API task routing
  let tier: ModelRouteTier = 'helium';
  let taskType = 'everyday_chat';
  let reason = 'Fast everyday chat or quick command.';

  if (input.isLiveTranslate) {
    tier = 'live_translate';
    taskType = 'live_translate';
    reason = 'Real-time speech-to-speech translation (<2s).';
  } else if (input.isFullDuplex) {
    tier = 'live_duplex_1';
    taskType = 'live_duplex';
    reason = 'Full-duplex voice + 1 FPS video session.';
  } else if (input.isLiveWsOnly) {
    tier = 'live_4';
    taskType = 'live_ws';
    reason = 'WebSocket-only Live API streaming.';
  } else if (input.isLiveVoice) {
    tier = 'live_1';
    taskType = 'live_voice';
    reason = 'Real-time conversational voice session.';
  } else if (input.isProjectInspect) {
    tier = 'carbon';
    taskType = 'project_inspect_upgrade';
    reason = 'Multi-file project inspection, error fixing, or upgrade.';
  } else if (input.isCodeBuild) {
    tier = 'neon';
    taskType = 'code_website_build';
    reason = 'Generating runnable project/website files.';
  } else if (input.isCommandHeal) {
    tier = escalationStep >= 1 ? 'carbon' : 'neon';
    taskType = 'command_self_heal';
    reason = escalationStep >= 1
      ? 'Escalated deep diagnosis for stubborn command error.'
      : 'Diagnosing and healing failed command output.';
  } else if (input.hasImages) {
    const complexVisual = /\b(diagram|architecture|ui[- ]to[- ]code|recreate|clone this ui|debug|stack trace|error dialog|flowchart|circuit|schema)\b/i.test(prompt);
    tier = complexVisual ? 'carbon' : 'neon';
    taskType = complexVisual ? 'vision_complex' : 'vision_analysis';
    reason = complexVisual
      ? 'Complex visual diagram or screenshot debugging.'
      : 'Image understanding and visual Q&A.';
  } else if (input.isSubtask || HYDROGEN_PATTERNS.some((re) => re.test(prompt))) {
    tier = 'hydrogen';
    taskType = 'routing_subtask';
    reason = 'Lightweight classification or fast subtask.';
  } else if (CARBON_PATTERNS.some((re) => re.test(prompt))) {
    tier = 'carbon';
    taskType = 'complex_engineering';
    reason = 'Complex architecture, deep debugging, or refactor.';
  } else if (NEON_PATTERNS.some((re) => re.test(prompt))) {
    tier = 'neon';
    taskType = 'coding_edit';
    reason = 'Code generation, editing, or error fixing.';
  } else if (prompt.length > 480) {
    tier = 'neon';
    taskType = 'detailed_reasoning';
    reason = 'Longer technical request routed to higher reasoning.';
  }

  // Smart escalation on retry after a fast model failure
  let escalated = false;
  let escalatedFrom: string | undefined;
  if (escalationStep >= 1 && (tier === 'helium' || tier === 'hydrogen')) {
    escalatedFrom = MODEL_ROUTE_PROFILES[tier].shortLabel;
    tier = escalationStep >= 2 ? 'carbon' : 'neon';
    escalated = true;
    reason = `Escalated from ${escalatedFrom} after retry.`;
  } else if (escalationStep >= 1 && tier === 'neon') {
    escalatedFrom = MODEL_ROUTE_PROFILES[tier].shortLabel;
    tier = 'carbon';
    escalated = true;
    reason = `Escalated from ${escalatedFrom} for deeper diagnosis.`;
  }

  const profile = MODEL_ROUTE_PROFILES[tier];
  const usingFreeFallback = profile.requiresPaidKey && !allowPaid;
  const resolvedModel = usingFreeFallback ? profile.freeTierModel : profile.endpoint;
  const badgePrefix = escalated ? 'Escalated' : 'Auto';
  const badgeLabel = usingFreeFallback
    ? `${badgePrefix}: ${profile.shortLabel} (via Helium)`
    : `${badgePrefix}: ${profile.shortLabel}`;

  return {
    tier,
    displayName: profile.displayName,
    badgeLabel,
    preferredModel: profile.endpoint,
    resolvedModel,
    thinkingLevel: profile.thinkingLevel,
    taskType,
    reason,
    isAuto: true,
    escalated,
    escalatedFrom,
    usingFreeFallback,
  };
}
