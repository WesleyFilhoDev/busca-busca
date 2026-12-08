import { describe, expect, it } from "vitest";
import { browserSetupHint, buildLaunchAttempts, isWsl, platformLabel } from "@/scraper/browser";

const labels = (p: ReturnType<typeof buildLaunchAttempts>) => p.attempts.map((a) => a.label);

describe("buildLaunchAttempts", () => {
  it("Windows: sem --no-sandbox e com Edge/Chrome como alternativas", () => {
    const plan = buildLaunchAttempts("win32", {});
    expect(labels(plan)).toEqual(["Chromium do Playwright", "Microsoft Edge", "Google Chrome"]);
    expect(plan.attempts[1].options.channel).toBe("msedge");
    for (const a of plan.attempts) expect(a.options.args).not.toContain("--no-sandbox");
    expect(plan.attempts[0].options.headless).toBe(true);
    expect(plan.warnings).toEqual([]);
  });

  it("Linux: só Chromium, com --no-sandbox", () => {
    const plan = buildLaunchAttempts("linux", {});
    expect(labels(plan)).toEqual(["Chromium do Playwright"]);
    expect(plan.attempts[0].options.args).toContain("--no-sandbox");
  });

  it("Linux com SCRAPER_BROWSER_CHANNEL=msedge cai para o Chromium com aviso", () => {
    const plan = buildLaunchAttempts("linux", { SCRAPER_BROWSER_CHANNEL: "msedge" });
    expect(labels(plan)).toEqual(["Chromium do Playwright"]);
    expect(plan.attempts[0].options.channel).toBeUndefined();
    expect(plan.warnings[0]).toMatch(/msedge ignorado/);
  });

  it("CHROMIUM_PATH vem primeiro", () => {
    const plan = buildLaunchAttempts("win32", { CHROMIUM_PATH: "C:\\chrome\\chrome.exe" });
    expect(plan.attempts[0].options.executablePath).toBe("C:\\chrome\\chrome.exe");
    expect(plan.attempts).toHaveLength(4);
  });

  it("SCRAPER_BROWSER_CHANNEL fixa uma única tentativa no Windows", () => {
    const plan = buildLaunchAttempts("win32", { SCRAPER_BROWSER_CHANNEL: "msedge" });
    expect(plan.attempts).toHaveLength(1);
    expect(plan.attempts[0].options.channel).toBe("msedge");
  });

  it("SCRAPER_HEADLESS=false abre visível", () => {
    expect(buildLaunchAttempts("darwin", { SCRAPER_HEADLESS: "false" }).attempts[0].options.headless).toBe(false);
  });
});

describe("browserSetupHint", () => {
  it("Linux + navegador fechou => instalar dependências do sistema", () => {
    const hint = browserSetupHint("linux", [{ error: "browserType.launch: Target page, context or browser has been closed", browserLog: [] }], false);
    expect(hint).toMatch(/sudo npx playwright install --with-deps chromium/);
  });
  it("WSL menciona o terminal do Ubuntu", () => {
    const hint = browserSetupHint("linux", [{ error: "x", browserLog: ["error while loading shared libraries: libnss3.so"] }], true);
    expect(hint).toMatch(/WSL/);
  });
  it("navegador não baixado => setup:browser", () => {
    expect(browserSetupHint("win32", [{ error: "browserType.launch: Executable doesn't exist at C:\\x", browserLog: [] }])).toMatch(/setup:browser/);
  });
  it("detecta WSL", () => {
    expect(isWsl("linux", "5.15.167.4-microsoft-standard-WSL2")).toBe(true);
    expect(isWsl("linux", "6.8.0-45-generic")).toBe(false);
    expect(platformLabel("linux", "5.15.167.4-microsoft-standard-WSL2")).toBe("Linux (WSL)");
  });
});

describe("extractBrowserStderr", () => {
  it("pega as linhas [err] do log do Playwright", async () => {
    const { extractBrowserStderr } = await import("@/scraper/browser");
    const msg = [
      "browserType.launch: Target page, context or browser has been closed",
      "Browser logs:",
      "<launched> pid=671",
      "[pid=671][err] chrome: error while loading shared libraries: libnss3.so: cannot open shared object file",
      "Call log:",
      "\u001b[2m  - [pid=671][err] chrome: error while loading shared libraries: libnss3.so: cannot open shared object file\u001b[22m",
    ].join("\n");
    expect(extractBrowserStderr(msg)).toEqual(["chrome: error while loading shared libraries: libnss3.so: cannot open shared object file"]);
  });
});
