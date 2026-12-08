export const UFS = [
  ["AC", "Acre"], ["AL", "Alagoas"], ["AP", "Amapá"], ["AM", "Amazonas"], ["BA", "Bahia"], ["CE", "Ceará"],
  ["DF", "Distrito Federal"], ["ES", "Espírito Santo"], ["GO", "Goiás"], ["MA", "Maranhão"], ["MT", "Mato Grosso"],
  ["MS", "Mato Grosso do Sul"], ["MG", "Minas Gerais"], ["PA", "Pará"], ["PB", "Paraíba"], ["PR", "Paraná"],
  ["PE", "Pernambuco"], ["PI", "Piauí"], ["RJ", "Rio de Janeiro"], ["RN", "Rio Grande do Norte"],
  ["RS", "Rio Grande do Sul"], ["RO", "Rondônia"], ["RR", "Roraima"], ["SC", "Santa Catarina"], ["SP", "São Paulo"],
  ["SE", "Sergipe"], ["TO", "Tocantins"],
] as const;

export const UF_CODES: readonly string[] = UFS.map(([c]) => c);

export const SEGMENT_SUGGESTIONS = [
  "Clínicas odontológicas",
  "Restaurantes",
  "Escritórios de advocacia",
  "Pizzarias",
  "Salões de beleza",
  "Barbearias",
  "Pet shops",
  "Clínicas veterinárias",
  "Academias",
  "Oficinas mecânicas",
  "Imobiliárias",
  "Escritórios de contabilidade",
  "Clínicas de estética",
  "Psicólogos",
  "Fisioterapia",
  "Lojas de roupas",
  "Padarias",
  "Hamburguerias",
  "Autoescolas",
  "Escolas de idiomas",
];

export const DEDUP_WINDOW_DAYS = 30;

export const POTENTIAL_LABEL = { alto: "Alto", medio: "Médio", baixo: "Baixo" } as const;
export const CRM_LABEL = { novo: "Novo", contatado: "Contatado", negociando: "Em Negociação", descartado: "Descartado" } as const;
export const WEBSITE_LABEL = { own: "Site próprio", social: "Rede social", aggregator: "Agregador", none: "Sem site" } as const;
export const SEARCH_STATUS_LABEL = {
  queued: "Na fila",
  running: "Em andamento",
  done: "Concluída",
  failed: "Falhou",
  blocked: "Bloqueada (CAPTCHA)",
} as const;

/** O worker é considerado online se mandou sinal de vida nesse intervalo. */
export const HEARTBEAT_ONLINE_MS = 30_000;
