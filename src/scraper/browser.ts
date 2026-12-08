import { chromium, type Browser, type LaunchOptions } from "playwright";

export type BrowserChannel = "chromium" | "msedge" | "chrome";

export type LaunchAttempt = { label: string; options: LaunchOptions };

type Env = Record<string, string | undefined>;

const CHANNEL_LABEL: Record<BrowserChannel, string> = {
  chromium: "Chromium do Playwright",
  msedge: "Microsoft Edge",
  chrome: "Google Chrome",
};

export const BROWSER_SETUP_HINT =
  "Rode `npm run setup:browser` (instala o Chromium do Playwright) ou defina SCRAPER_BROWSER_CHANNEL=msedge no .env para usar o Edge do Windows. Teste com `npm run scraper:check`.";

/**
 * Monta as tentativas de abertura do navegador (função pura, testável).
 * - `--no-sandbox` só no Linux (necessário como root em containers); no Windows/macOS ele é dispensável.
 * - Sem SCRAPER_BROWSER_CHANNEL: CHROMIUM_PATH (se houver) → Chromium do Playwright → Edge → Chrome.
 */
export function buildLaunchAttempts(platform: NodeJS.Platform, env: Env): LaunchAttempt[] {
  const args = ["--lang=pt-BR"];
  if (platform === "linux") args.push("--no-sandbox");
  const base: LaunchOptions = { headless: env.SCRAPER_HEADLESS !== "false", args };

  const customPath = env.CHROMIUM_PATH?.trim();
  const fixed = env.SCRAPER_BROWSER_CHANNEL?.trim().toLowerCase() as BrowserChannel | undefined;

  const forChannel = (channel: BrowserChannel): LaunchAttempt =>
    channel === "chromium"
      ? customPath
        ? { label: `Chromium em ${customPath}`, options: { ...base, executablePath: customPath } }
        : { label: CHANNEL_LABEL.chromium, options: base }
      : { label: CHANNEL_LABEL[channel], options: { ...base, channel } };

  if (fixed && fixed in CHANNEL_LABEL) return [forChannel(fixed)];

  const attempts: LaunchAttempt[] = [];
  if (customPath) attempts.push(forChannel("chromium"));
  attempts.push({ label: CHANNEL_LABEL.chromium, options: base });
  attempts.push(forChannel("msedge"), forChannel("chrome"));
  return attempts;
}

export class BrowserLaunchError extends Error {
  constructor(public failures: { label: string; error: string }[]) {
    super(
      `Não foi possível abrir o navegador do robô. ${BROWSER_SETUP_HINT}\n` +
        failures.map((f) => `- ${f.label}: ${f.error}`).join("\n"),
    );
    this.name = "BrowserLaunchError";
  }
}

const firstLine = (err: unknown) =>
  (err instanceof Error ? err.message : String(err)).replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0].trim();

/** Abre o primeiro navegador que funcionar. Lança BrowserLaunchError com o motivo de cada tentativa. */
export async function launchBrowser(log: (msg: string) => void = () => {}): Promise<{ browser: Browser; label: string }> {
  const failures: { label: string; error: string }[] = [];
  for (const attempt of buildLaunchAttempts(process.platform, process.env)) {
    try {
      const browser = await chromium.launch(attempt.options);
      log(`Navegador: ${attempt.label} ${browser.version()}`);
      return { browser, label: attempt.label };
    } catch (err) {
      failures.push({ label: attempt.label, error: firstLine(err) });
      log(`Falha ao abrir ${attempt.label}: ${firstLine(err)}`);
    }
  }
  throw new BrowserLaunchError(failures);
}
