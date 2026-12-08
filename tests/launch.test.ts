import { describe, expect, it } from "vitest";
import { buildLaunchAttempts } from "@/scraper/browser";

describe("buildLaunchAttempts", () => {
  it("Windows: sem --no-sandbox e com Edge/Chrome como alternativas", () => {
    const attempts = buildLaunchAttempts("win32", {});
    expect(attempts.map((a) => a.label)).toEqual(["Chromium do Playwright", "Microsoft Edge", "Google Chrome"]);
    expect(attempts[1].options.channel).toBe("msedge");
    for (const a of attempts) expect(a.options.args).not.toContain("--no-sandbox");
    expect(attempts[0].options.headless).toBe(true);
  });

  it("Linux: usa --no-sandbox", () => {
    expect(buildLaunchAttempts("linux", {})[0].options.args).toContain("--no-sandbox");
  });

  it("CHROMIUM_PATH vem primeiro", () => {
    const attempts = buildLaunchAttempts("win32", { CHROMIUM_PATH: "C:\\chrome\\chrome.exe" });
    expect(attempts[0].options.executablePath).toBe("C:\\chrome\\chrome.exe");
    expect(attempts).toHaveLength(4);
  });

  it("SCRAPER_BROWSER_CHANNEL fixa uma única tentativa", () => {
    const attempts = buildLaunchAttempts("win32", { SCRAPER_BROWSER_CHANNEL: "msedge" });
    expect(attempts).toHaveLength(1);
    expect(attempts[0].options.channel).toBe("msedge");
  });

  it("SCRAPER_HEADLESS=false abre visível", () => {
    expect(buildLaunchAttempts("darwin", { SCRAPER_HEADLESS: "false" })[0].options.headless).toBe(false);
  });
});
