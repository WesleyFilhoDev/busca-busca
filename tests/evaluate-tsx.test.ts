import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Regressão: o worker roda via tsx (esbuild + keepNames), que injeta `__name(...)` em funções
 * nomeadas. Funções passadas a page.evaluate quebravam no navegador com
 * "ReferenceError: __name is not defined". Este teste roda a extração pelo mesmo carregador.
 */
describe("page.evaluate sob tsx (como o worker)", () => {
  it("extrai a ficha sem ReferenceError de __name", () => {
    const root = path.resolve(__dirname, "..");
    const tsx = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "tsx.cmd" : "tsx");
    let out = "";
    try {
      out = execFileSync(tsx, ["tests/scripts/evaluate-place.ts"], { cwd: root, encoding: "utf8", stdio: "pipe" });
    } catch (err) {
      const e = err as { stderr?: string; message: string };
      throw new Error(`Falhou sob tsx: ${e.stderr || e.message}`);
    }
    const snap = JSON.parse(out);
    expect(snap.name).toBe("Pizzaria Bella Napoli");
    expect(snap.phoneItemId).toBe("phone:tel:19998765432");
  }, 60_000);
});
