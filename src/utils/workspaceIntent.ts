const IMAGE_GEN_PATTERNS = [
  /^(?:please\s+|hey\s+|aria\s+|can\s+you\s+)*(?:generate|create|make|draw|design|render|paint)\s+(?:me\s+)?(?:a|an|some)?\s*(?:[\w-]+\s+){0,4}(?:image|picture|photo|illustration|artwork|art|logo|icon|wallpaper|banner|poster|avatar|thumbnail|portrait|sticker)\b/i,
  /\b(?:generate|create)\s+(?:an?\s+)?(?:image|wallpaper|logo|poster|illustration)\s+(?:of|with|showing|featuring)\b/i,
];

export function detectImageGenIntent(prompt: string): {
  isImageGen: boolean;
  imagePrompt: string;
  aspectRatio: string;
} {
  const clean = String(prompt || '').trim();
  if (!clean) return { isImageGen: false, imagePrompt: '', aspectRatio: '1:1' };
  const matched = IMAGE_GEN_PATTERNS.some((re) => re.test(clean));
  if (!matched) return { isImageGen: false, imagePrompt: '', aspectRatio: '1:1' };
  // Avoid hijacking "create a logo component" or "create a website"
  if (
    /\b(website|web app|react|html|css|component|folder|project|svg code)\b/i.test(clean) &&
    !/\b(image|wallpaper|photo|picture|painting|artwork)\b/i.test(clean)
  ) {
    return { isImageGen: false, imagePrompt: '', aspectRatio: '1:1' };
  }
  const aspectRatio = /\b(wallpaper|banner|widescreen|16:9|landscape|desktop)\b/i.test(clean)
    ? '16:9'
    : /\b(portrait|phone|mobile|story|9:16|vertical)\b/i.test(clean)
      ? '9:16'
      : '1:1';
  const stripped = clean
    .replace(
      /^(?:please\s+|hey\s+|aria\s+|can\s+you\s+)*(?:generate|create|make|draw|design|render|paint)\s+(?:me\s+)?(?:an?\s+)?/i,
      '',
    )
    .trim();
  return { isImageGen: true, imagePrompt: stripped || clean, aspectRatio };
}

export function extractWindowsOrUnixPath(text: string): string | null {
  const raw = String(text || '');
  const quoted = raw.match(
    /["']([A-Za-z]:\\[^"']+|~\/[^"']+|\/(?:Users|home|tmp|opt|var|mnt|workspace|app)[^"']+)["']/,
  );
  if (quoted?.[1]) return quoted[1].trim();
  const winMatch = raw.match(/\b([A-Za-z]:\\(?:[^\s"'<>|?*]+\\?)+)/);
  if (winMatch?.[1]) return winMatch[1].replace(/[.,;:!?)]+$/, '').trim();
  const homeMatch = raw.match(/(~\/[A-Za-z0-9._\-\/]+)/);
  if (homeMatch?.[1]) return homeMatch[1].replace(/[.,;:!?)]+$/, '').trim();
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
  const hasProjectNoun =
    /\b(website|web app|portfolio|landing page|react app|vite app|node app|express app|python app|html site|dashboard|web page|calculator app|todo app|app|site|project)\b/i.test(
      clean,
    );
  if (!hasVerb || !hasProjectNoun) {
    return { isBuild: false, targetPath: null, projectHint: '' };
  }
  if (
    /\b(play|queue|open|close|restart|shutdown|sleep|lock|discord|spotify|youtube|song|music|playlist)\b/i.test(
      clean,
    )
  ) {
    return { isBuild: false, targetPath: null, projectHint: '' };
  }
  const targetPath = extractWindowsOrUnixPath(clean);
  const projectHint = clean
    .replace(
      /\b(?:in|at|inside|to|folder|directory|path)\s+["']?(?:[A-Za-z]:\\[^"'\s]+|~\/[^"'\s]+|\/[^"'\s]+)["']?/gi,
      '',
    )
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
  const isFix =
    /\b(fix\s+errors?\s+(?:in|for|on)|repair\s+(?:the\s+)?project|debug\s+(?:the\s+)?project|run\s+typecheck\s+(?:in|on)|fix\s+build\s+(?:in|on))\b/i.test(
      clean,
    );
  const isUpgrade =
    /\b(upgrade\s+(?:this|the|my)?\s*project|update\s+(?:dependencies|packages)\s+(?:in|for)|modernize\s+(?:this|the)?\s*project)\b/i.test(
      clean,
    );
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
