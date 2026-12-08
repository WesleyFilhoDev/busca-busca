# Busca Busca: mineração e qualificação de leads B2B

Plataforma para prospecção ativa: varre o Google Maps por **segmento + cidade/UF**, extrai os dados públicos das empresas, aplica regras de **lead scoring** para achar quem mais precisa de um site e organiza tudo num mini-CRM, com filtros, WhatsApp/Instagram/Maps em um clique e exportação CSV/XLSX.

## Arquitetura

| Camada | Tecnologia |
| --- | --- |
| Interface + API REST | Next.js 16 (App Router) + Tailwind CSS 4 |
| Fila assíncrona | [pg-boss](https://github.com/timgit/pg-boss) no próprio PostgreSQL, sem Redis |
| Robô | Worker Node + Playwright (Chromium) |
| Banco | NeonDB / PostgreSQL via Drizzle ORM |

```
Navegador ──POST /api/searches──▶ Next.js ──send──▶ pg-boss (Postgres)
    ▲  polling 2s                                       │
    └──── GET /api/searches/:id ◀── searches/leads ◀── worker (Playwright → Google Maps)
```

### Pastas
- `src/app`: páginas (`/`, `/leads`, `/historico`, `/varreduras/[id]`) e rotas `/api`.
- `src/lib/leads`: regras de negócio puras: `phone.ts` (RN01), `url-classifier.ts` (RN02), `scoring.ts` (RF03), `build.ts`, `filters.ts` e `export.ts`.
- `src/scraper`: `maps.ts` (navegação), `parse.ts` (extração do DOM), `enrich.ts` (leitura do site do lead) e `stealth.ts` (ritmo humano, User-Agents, retry).
- `worker/index.ts`: consome a fila `scan`.
- `tests/`: Vitest, incluindo fixtures HTML do Maps rodando num Chromium real.

## Como rodar

Requisitos: Node 22+ e um banco PostgreSQL (NeonDB ou local).

```bash
npm install
npm run setup:browser              # baixa o Chromium do Playwright (só na primeira vez)
npm run scraper:check              # confere se o robô consegue abrir o navegador
cp .env.example .env               # preencha DATABASE_URL
npm run db:push                    # cria as tabelas
npm run db:seed                    # (opcional) dados fictícios de demonstração
```

Depois, um comando só liga o site e o robô juntos:

```bash
npm run app        # site em http://localhost:3000 + robô (Ctrl+C desliga os dois)
```

Para uso diário mais leve (versão otimizada), use `npm run app:prod`, que compila e roda em modo produção. Se preferir terminais separados, `npm run dev` e `npm run worker` continuam funcionando.

**Varreduras interrompidas continuam sozinhas.** Se o robô for desligado no meio (Ctrl+C, computador suspenso, queda de energia), na próxima vez que você rodar `npm run app` ele retoma de onde parou, sem repetir as fichas já coletadas. Varreduras que **falharam** ou foram **bloqueadas** pelo Google ganham o botão **"Continuar varredura"** na página delas.

> **Neon:** use a connection string **direta** (sem `-pooler`) no `DATABASE_URL`, porque o pg-boss usa `LISTEN/NOTIFY` e advisory locks.

### Variáveis de ambiente
| Variável | Descrição |
| --- | --- |
| `DATABASE_URL` | Conexão PostgreSQL |
| `APP_PASSWORD` | Se definida, protege todo o app com Basic Auth (qualquer usuário + essa senha) |
| `SCRAPER_HEADLESS` | `false` para ver o navegador trabalhando |
| `SCRAPER_MAX_RESULTS` | Limite padrão de empresas por varredura (máx. 120) |
| `SCRAPER_DELAY_FACTOR` | Multiplicador dos intervalos (padrão `1`). Não reduza em produção |
| `SCRAPER_BROWSER_CHANNEL` | Fixa o navegador: `chromium`, `msedge` ou `chrome` (os dois últimos só no Windows/macOS). Deixe vazio |
| `CHROMIUM_PATH` | Caminho de um Chromium já instalado (opcional) |

### Navegador do robô
Rode `npm run scraper:check` primeiro. Ele mostra em qual sistema o worker está rodando (Windows, Linux, WSL), qual navegador abriu e, se falhar, a saída do navegador e o que fazer.

- **Linux / WSL (Ubuntu no Windows):** o erro `browserType.launch: Target page, context or browser has been closed` quase sempre significa que faltam bibliotecas do sistema para o Chromium. Rode no mesmo terminal do worker:
  ```bash
  sudo npx playwright install --with-deps chromium
  ```
  No Linux, `SCRAPER_BROWSER_CHANNEL=msedge` é ignorado, porque o Edge não existe lá.
- **Windows nativo** (PowerShell/CMD): `npm run setup:browser`. Se o Chromium continuar fechando, o robô tenta o Edge e o Chrome sozinho, ou você pode fixar com `SCRAPER_BROWSER_CHANNEL=msedge`. Antivírus corporativos às vezes bloqueiam a pasta `%USERPROFILE%\AppData\Local\ms-playwright`.
- **Docker / servidor:** use o `Dockerfile.worker`, baseado na imagem oficial do Playwright, que já traz o navegador e as bibliotecas.

### Deploy
- **Interface/API:** Vercel ou qualquer host Node (`npm run build && npm start`).
- **Worker:** precisa de um processo de longa duração (VPS, Railway, Fly.io, Render…). Use o `Dockerfile.worker`, que é baseado na imagem oficial do Playwright. Roda uma varredura por vez.

## Regras de negócio

**RN01: Telefones.** Normalizados para `+55 DDD número` com `libphonenumber-js`. Celulares (11 dígitos, começando com 9) ganham link `https://wa.me/55…`. Se o telefone do Maps for fixo, mas o site da empresa tiver um link `wa.me`, esse número é usado.
> A verificação de que o número *realmente* tem WhatsApp ativo não é possível sem a API oficial do WhatsApp Business. O sistema valida o formato e a elegibilidade.

**RN02: Classificação de URL.** Instagram, Facebook, WhatsApp, TikTok etc. viram `Rede social`; Linktree, Beacons, bio.link, business.site, Google Sites etc. viram `Agregador`. Os dois contam como **Sem Site Próprio**.

**RF03: Score (0–100).**

| Critério | Pontos |
| --- | --- |
| Sem site | +45 |
| Rede social / agregador no lugar do site | +35 |
| Site próprio não responsivo ou desatualizado | +20 |
| Nota ≥ 4,0 / ≥ 4,5 | +15 / +20 |
| ≥ 20 / ≥ 50 / ≥ 150 avaliações | +10 / +15 / +20 |
| Instagram identificado | +10 |
| WhatsApp disponível | +10 |
| Menos de 5 avaliações | −25 |
| Sem telefone | −10 |

Faixas: **Alto ≥ 70**, **Médio 40–69**, **Baixo < 40**, com travas que garantem a especificação:
- **Alto** só para quem não tem site, tem nota ≥ 4,0, pelo menos 20 avaliações e Instagram ou WhatsApp;
- rede social/agregador ou site fraco ficam no máximo em **Médio**;
- domínio próprio saudável ou menos de 5 avaliações ficam em **Baixo**.

Os pesos e limiares ficam em `src/lib/leads/scoring.ts`. Cada lead guarda os motivos do score, que aparecem na interface.

"Site desatualizado" é detectado por uma leitura leve do HTML: ausência de meta viewport, falta de HTTPS, copyright com mais de 3 anos, tecnologias obsoletas (frameset, Flash, `<font>`) ou site fora do ar.

**RF05: Histórico e duplicidade.** Uma nova busca com o mesmo nicho+UF+cidade (normalizados) é bloqueada se houver outra na fila/em andamento ou concluída nos últimos 30 dias. A interface oferece "Ver resultados" ou "Forçar nova varredura". Leads são únicos por ficha do Maps: uma nova varredura atualiza os dados sem perder o status de CRM nem as anotações.

## Robô e bloqueios (RNF02)

- Pausas aleatórias de 1,5 a 4 s entre ações e de 3 a 7 s entre fichas; rotação de User-Agent e viewport, com novo contexto de navegador a cada 25 fichas; locale `pt-BR` e fuso `America/Sao_Paulo`.
- Até 3 tentativas por ficha, com backoff exponencial. Uma ficha com problema é pulada e contada como falha, sem derrubar a varredura.
- Imagens, fontes e mídia não são baixadas.
- **CAPTCHA/bloqueio:** a varredura é encerrada com status *Bloqueada*, os leads já coletados são mantidos e a interface avisa. O sistema **não** tenta resolver nem burlar CAPTCHAs.

> ⚠️ **Aviso:** raspar o Google Maps vai contra os Termos de Serviço do Google e o layout da página muda com frequência. Se a extração parar de funcionar, ajuste os seletores em `src/scraper/parse.ts` (os testes com fixtures ajudam a validar). Use com moderação e respeite a LGPD ao abordar contatos.

## Scripts
| Script | O que faz |
| --- | --- |
| `npm run dev` / `build` / `start` | Interface Next.js |
| `npm run app` | Liga site + robô juntos (desenvolvimento) |
| `npm run app:prod` | Compila e liga site + robô em modo produção |
| `npm run worker` | Só o robô de varreduras |
| `npm run setup:browser` | Baixa o Chromium usado pelo robô |
| `npm run setup:browser:linux` | Linux/WSL: baixa o Chromium e instala as bibliotecas do sistema (rode como root/sudo) |
| `npm run scraper:check` | Diagnóstico: abre o navegador e testa o acesso ao Google Maps |
| `npm test` | Testes (Vitest) |
| `npm run typecheck` | Checagem de tipos |
| `npm run db:push` | Sincroniza o schema com o banco |
| `npm run db:seed` | Cria uma varredura de demonstração com dados fictícios |
