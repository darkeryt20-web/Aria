/**
 * Time-aware, non-repeating greeting builder for App Open & PC Boot Greetings.
 */

export function getTimeGreetingBucket(date = new Date()): 'morning' | 'afternoon' | 'evening' {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

export function buildBootGreetingCandidates(
  rawName: string,
  date = new Date(),
): string[] {
  const name = rawName.trim() || 'there';
  const bucket = getTimeGreetingBucket(date);

  if (bucket === 'morning') {
    return [
      `Good morning ${name}, how are you today?`,
      `Morning ${name}! Ready whenever you are.`,
      `Hi ${name}, welcome back — hope your morning is off to a great start.`,
      `Good morning ${name}, Aria is online and ready.`,
    ];
  }

  if (bucket === 'afternoon') {
    return [
      `Good afternoon ${name}, how are you?`,
      `Welcome back ${name}, ready when you are.`,
      `Hi ${name}, hope your afternoon is going smoothly.`,
      `Good afternoon ${name}, Aria is synced and listening.`,
    ];
  }

  return [
    `Good evening ${name}, how are you tonight?`,
    `Welcome back ${name}, ready when you are.`,
    `Hi ${name}, hope you're having a relaxing evening.`,
    `Good evening ${name}, Aria is ready whenever you need me.`,
  ];
}

export function pickNonRepeatingBootGreeting(
  rawName: string,
  lastGreetingLine?: string | null,
  date = new Date(),
): string {
  const candidates = buildBootGreetingCandidates(rawName, date);
  const last = String(lastGreetingLine || '').trim();
  const filtered = candidates.filter((line) => line !== last);
  const pool = filtered.length > 0 ? filtered : candidates;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] || candidates[0];
}

export function buildAppOpenWelcomeBanner(rawName: string, date = new Date()): string {
  const name = rawName.trim() || 'there';
  const bucket = getTimeGreetingBucket(date);
  if (bucket === 'morning') return `Good morning, ${name} — Aria is ready.`;
  if (bucket === 'afternoon') return `Welcome back, ${name} — Aria is ready.`;
  return `Good evening, ${name} — Aria is ready.`;
}
