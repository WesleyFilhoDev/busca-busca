import { release } from "node:os";
import { chromium, type Browser, type LaunchOptions } from "playwright";

export type BrowserChannel = "chromium" | "msedge" | "chrome";

export type LaunchAttempt = { label: string; options: LaunchOptions };
export type LaunchPlan = { attempts: LaunchAttempt[]; warnings: string[] };
export type LaunchFailure = { label: string; error: string; browserLog: string[] };

type Env = Record<string, string | undefined>;

const CHANNEL_LABEL: Record<BrowserChannel, string> = {
  chromium: "Chromium do Playwright",
  msedge: "Microsoft Edge",
  chrome: "Google Chrome",
};

/** Edge/Chrome via "channel" só fazem sentido em Windows e macOS (onde já vêm instalados). */
const supportsBrandedChannels = (platform: NodeJS.Platform) => platform === "win32" || platform === "darwin";

export function isWsl(platform: NodeJS.Platform = process.platform, osRelease: string = release()): boolean {
  return platform === "linux" && /microsoft|wsl/i.test(osRelease);
}

export function platformLabel(platform: NodeJS.Platform = process.platform, osRelease: string = release()): string {
  if (isWsl(platform, osRelease)) return "Linux (WSL)";
  return { win32: "Windows", darwin: "macOS", linux: "Linux" }[platform as string] ?? platform;
}

/**
 * Monta as tentativas de abertura do navegador (função pura, testável).
 * - `--no-sandbox` só no Linux (necessário como root em containers).
 * - Windows/macOS: CHROMIUM_PATH (se houver) → Chromium do Playwright → Edge → Chrome.
 * - Linux: só Chromium (CHROMIUM_PATH ou o do Playwright); Edge/Chrome pedidos são ignorados com aviso.
 */
export function buildLaunchAttempts(platform: NodeJS.Platform, env: Env): LaunchPlan {
  const args = ["--lang=pt-BR"];
  if (platform === "linux") args.push("--no-sandbox");
  const base: LaunchOptions = { headless: env.SCRAPER_HEADLESS !== "false", args };
  const warnings: string[] = [];

  const customPath = env.CHROMIUM_PATH?.trim();
  let fixed = env.SCRAPER_BROWSER_CHANNEL?.trim().toLowerCase() as BrowserChannel | undefined;
  if (fixed && !(fixed in CHANNEL_LABEL)) {
    warnings.push(`SCRAPER_BROWSER_CHANNEL=${fixed} não reconhecido (use chromium, msedge ou chrome). Ignorado.`);
    fixed = undefined;
  }
  if (fixed && fixed !== "chromium" && !supportsBrandedChannels(platform)) {
    warnings.push(
      `SCRAPER_BROWSER_CHANNEL=${fixed} ignorado: este worker roda em ${platformLabel(platform)}, onde só o Chromium é usado. Remova essa linha do .env.`,
    );
    fixed = "chromium";
  }

  const chromiumAttempt: LaunchAttempt = customPath
    ? { label: `Chromium em ${customPath}`, options: { ...base, executablePath: customPath } }
    : { label: CHANNEL_LABEL.chromium, options: base };
  const branded = (channel: "msedge" | "chrome"): LaunchAttempt => ({ label: CHANNEL_LABEL[channel], options: { ...base, channel } });

  if (fixed) return { attempts: [fixed === "chromium" ? chromiumAttempt : branded(fixed)], warnings };

  const attempts: LaunchAttempt[] = [chromiumAttempt];
  if (customPath) attempts.push({ label: CHANNEL_LABEL.chromium, options: base });
  if (supportsBrandedChannels(platform)) attempts.push(branded("msedge"), branded("chrome"));
  return { attempts, warnings };
}

const MISSING_DEPS = /missing dependencies|error while loading shared libraries|Target page, context or browser has been closed|has been closed/i;
const NOT_INSTALLED = /Executable doesn't exist|executable doesn't exist|Please run the following command to download new browsers/i;

/** Dica de correção conforme a plataforma e o erro observado. */
export function browserSetupHint(
  platform: NodeJS.Platform,
  failures: Pick<LaunchFailure, "error" | "browserLog">[],
  wsl = isWsl(platform),
): string {
  const text = failures.map((f) => `${f.error}\n${f.browserLog.join("\n")}`).join("\n");
  if (platform === "linux") {
    const where = wsl ? " no terminal do Ubuntu (WSL)" : " no servidor do worker";
    if (NOT_INSTALLED.test(text) && !MISSING_DEPS.test(text)) {
      return `Rode \`npx playwright install --with-deps chromium\`${where} (use sudo se pedir senha). Depois teste com \`npm run scraper:check\`.`;
    }
    return (
      `Faltam bibliotecas do sistema para o Chromium. Rode \`sudo npx playwright install --with-deps chromium\`${where}` +
      ` e teste com \`npm run scraper:check\`. Em Docker, use o Dockerfile.worker.`
    );
  }
  if (NOT_INSTALLED.test(text)) return "Rode `npm run setup:browser` para baixar o Chromium e teste com `npm run scraper:check`.";
  if (platform === "win32") {
    return (
      "Rode `npm run setup:browser`; se o Chromium continuar fechando, use o Edge com SCRAPER_BROWSER_CHANNEL=msedge no .env" +
      " ou libere a pasta %USERPROFILE%\\AppData\\Local\\ms-playwright no antivírus. Teste com `npm run scraper:check`."
    );
  }
  return "Rode `npm run setup:browser` e teste com `npm run scraper:check`.";
}

export class BrowserLaunchError extends Error {
  constructor(public failures: LaunchFailure[]) {
    super(
      `Não foi possível abrir o navegador do robô. ${browserSetupHint(process.platform, failures)}\n` +
        failures.map((f) => `- ${f.label}: ${f.error}`).join("\n"),
    );
    this.name = "BrowserLaunchError";
  }
}

const stripAnsi = (t: string) => t.replace(/\u001b\[[0-9;]*m/g, "");
const errorText = (err: unknown) => stripAnsi(err instanceof Error ? err.message : String(err));
const firstLine = (err: unknown) => errorText(err).split("\n")[0].trim();

/** Linhas que o navegador escreveu no stderr (ex.: "error while loading shared libraries: libnss3.so"). */
export function extractBrowserStderr(message: string): string[] {
  const lines = stripAnsi(message)
    .split("\n")
    .map((l) => l.match(/\[pid=\d+\]\[err\]\s*(.*)$/)?.[1]?.trim())
    .filter((l): l is string => Boolean(l));
  return [...new Set(lines)].slice(-15);
}

/** Abre o primeiro navegador que funcionar. Lança BrowserLaunchError com o motivo (e o stderr) de cada tentativa. */
export async function launchBrowser(log: (msg: string) => void = () => {}): Promise<{ browser: Browser; label: string }> {
  const { attempts, warnings } = buildLaunchAttempts(process.platform, process.env);
  warnings.forEach((w) => log(`Aviso: ${w}`));

  const failures: LaunchFailure[] = [];
  for (const attempt of attempts) {
    try {
      const browser = await chromium.launch(attempt.options);
      log(`Navegador: ${attempt.label} ${browser.version()}`);
      return { browser, label: attempt.label };
    } catch (err) {
      const browserLog = extractBrowserStderr(errorText(err));
      failures.push({ label: attempt.label, error: firstLine(err), browserLog });
      log(`Falha ao abrir ${attempt.label}: ${firstLine(err)}`);
      browserLog.forEach((l) => log(`  navegador: ${l}`));
    }
  }
  throw new BrowserLaunchError(failures);
}
