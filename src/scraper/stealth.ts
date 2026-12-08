/** RNF02 – utilitários de ritmo humano e resiliência. */

export const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
];

const VIEWPORTS = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1600, height: 900 },
  { width: 1920, height: 1080 },
];

export function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

export function randomUserAgent(): string {
  return pick(USER_AGENTS);
}

export function randomViewport() {
  return pick(VIEWPORTS);
}

export function randomBetween(minMs: number, maxMs: number): number {
  return Math.round(minMs + Math.random() * (maxMs - minMs));
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Pausa aleatória curta entre ações (1,5–4 s). Multiplicador permite acelerar em testes. */
export function humanPause(factor = Number(process.env.SCRAPER_DELAY_FACTOR ?? 1)) {
  return sleep(randomBetween(1500, 4000) * factor);
}

/** Pausa maior entre fichas (3–7 s). */
export function placePause(factor = Number(process.env.SCRAPER_DELAY_FACTOR ?? 1)) {
  return sleep(randomBetween(3000, 7000) * factor);
}

export class BlockedError extends Error {
  constructor(message = "O Google exibiu CAPTCHA ou bloqueio de tráfego. Varredura interrompida.") {
    super(message);
    this.name = "BlockedError";
  }
}

/** Tenta novamente com backoff exponencial + jitter. Não repete em caso de bloqueio. */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, attempts = 3, baseMs = 2000): Promise<T> {
  let lastErr: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn(i);
    } catch (err) {
      if (err instanceof BlockedError) throw err;
      lastErr = err;
      if (i < attempts) await sleep(baseMs * 2 ** (i - 1) + randomBetween(0, 1000));
    }
  }
  throw lastErr;
}
