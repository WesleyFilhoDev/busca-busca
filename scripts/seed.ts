/**
 * Popula o banco com uma varredura de DEMONSTRAÇÃO (dados fictícios) para testar a interface
 * sem acessar o Google Maps. Uso: npm run db:seed
 */
import "dotenv/config";
import { getDb, getPool } from "@/lib/db/client";
import { searches } from "@/lib/db/schema";
import { buildLead } from "@/lib/leads/build";
import { upsertLeadForSearch } from "@/lib/leads/repository";
import { buildQueryKey } from "@/lib/text";
import type { RawPlace, SiteAnalysis } from "@/scraper/types";

const ctx = { segment: "Clínicas odontológicas (demo)", city: "Campinas", uf: "SP" };

type Demo = Omit<RawPlace, "mapsUrl" | "placeKey" | "category"> & { site?: Partial<SiteAnalysis> };

const DEMO: Demo[] = [
  { name: "Odonto Sorriso Feliz", address: "R. das Flores, 120 - Cambuí, Campinas - SP", phone: "(19) 99812-3344", website: "https://instagram.com/odontosorrisofeliz", rating: 4.8, reviewsCount: 212 },
  { name: "Clínica Dente de Ouro", address: "Av. Norte-Sul, 900 - Centro, Campinas - SP", phone: "(19) 99745-1100", website: null, rating: 4.7, reviewsCount: 96 },
  { name: "Dra. Paula Mendes Odontologia", address: "R. Barão de Jaguara, 455 - Centro, Campinas - SP", phone: "(19) 98123-7788", website: "https://linktr.ee/drapaulamendes", rating: 4.9, reviewsCount: 64 },
  { name: "Implantes Campinas", address: "Av. Brasil, 1500 - Jd. Guanabara, Campinas - SP", phone: "(19) 3232-4455", website: "https://implantescampinas.com.br", rating: 4.6, reviewsCount: 340, site: { responsive: true, outdated: false } },
  { name: "Consultório Dr. Ricardo Lima", address: "R. Coronel Quirino, 300 - Cambuí, Campinas - SP", phone: "(19) 3255-9090", website: "http://drricardolima.com.br", rating: 4.3, reviewsCount: 41, site: { responsive: false, outdated: true, outdatedReasons: ["sem meta viewport (não responsivo)", "sem HTTPS", "copyright de 2016"] } },
  { name: "Sorrir Mais Odontologia", address: "R. Maria Monteiro, 77 - Cambuí, Campinas - SP", phone: "(19) 99654-2020", website: "https://www.facebook.com/sorrirmaiscps", rating: 4.5, reviewsCount: 58 },
  { name: "OdontoKids Campinas", address: "Av. Orosimbo Maia, 1010 - Vila Itapura, Campinas - SP", phone: "(19) 99321-6655", website: null, rating: 4.9, reviewsCount: 133, site: { instagramUrl: null } },
  { name: "Clínica Bem Sorrir", address: "R. Dr. Quirino, 1200 - Centro, Campinas - SP", phone: "(19) 3236-1212", website: null, rating: 4.1, reviewsCount: 23 },
  { name: "Ortodontia Prime", address: "Av. José de Souza Campos, 2000 - Nova Campinas, Campinas - SP", phone: "(19) 99888-1234", website: "https://ortodontiaprime.com.br", rating: 4.8, reviewsCount: 510, site: { responsive: true, outdated: false } },
  { name: "Dentista 24h Taquaral", address: "Av. Heitor Penteado, 500 - Taquaral, Campinas - SP", phone: "(19) 99777-0001", website: null, rating: 3.8, reviewsCount: 15 },
  { name: "Odontologia Estética Lumière", address: "R. Sampainho, 88 - Cambuí, Campinas - SP", phone: "(19) 98877-4433", website: "https://beacons.ai/lumiereodonto", rating: 5.0, reviewsCount: 37 },
  { name: "Clínica Odonto Vida", address: "R. Emílio Ribas, 640 - Cambuí, Campinas - SP", phone: null, website: null, rating: 4.4, reviewsCount: 3 },
  { name: "Sorriso Real Barão Geraldo", address: "Av. Albino J. B. de Oliveira, 1300 - Barão Geraldo, Campinas - SP", phone: "(19) 99112-5566", website: null, rating: 4.6, reviewsCount: 178 },
  { name: "Centro Odontológico Ouro Verde", address: "R. Ana Rosa, 45 - Jd. Ouro Verde, Campinas - SP", phone: "(19) 3227-8080", website: "https://odontoouroverde.business.site", rating: 4.2, reviewsCount: 29 },
  { name: "Dr. Felipe Santos Endodontia", address: "R. Jasmim, 900 - Chácara Primavera, Campinas - SP", phone: "(19) 99555-7878", website: null, rating: 4.9, reviewsCount: 88 },
];

const INSTAGRAMS: Record<string, string> = {
  "Clínica Dente de Ouro": "https://www.instagram.com/dentedeouro.cps/",
  "OdontoKids Campinas": "https://www.instagram.com/odontokidscampinas/",
  "Sorriso Real Barão Geraldo": "https://www.instagram.com/sorrisorealbg/",
  "Implantes Campinas": "https://www.instagram.com/implantescampinas/",
};

async function main() {
  const db = getDb();
  const [search] = await db
    .insert(searches)
    .values({
      ...ctx,
      queryKey: buildQueryKey(ctx.segment, ctx.uf, ctx.city),
      maxResults: DEMO.length,
      status: "done",
      progress: 100,
      foundCount: DEMO.length,
      processedCount: DEMO.length,
      startedAt: new Date(),
      finishedAt: new Date(),
    })
    .returning();

  for (const [i, d] of DEMO.entries()) {
    const place: RawPlace = {
      ...d,
      category: "Dentista",
      mapsUrl: `https://www.google.com/maps/search/${encodeURIComponent(d.name + " Campinas")}`,
      placeKey: `demo:${i}`,
    };
    const site: SiteAnalysis = {
      reachable: true,
      finalUrl: d.website,
      responsive: d.site?.responsive ?? null,
      outdated: d.site?.outdated ?? null,
      instagramUrl: INSTAGRAMS[d.name] ?? null,
      whatsappNumber: null,
      outdatedReasons: d.site?.outdatedReasons ?? [],
    };
    await upsertLeadForSearch(search.id, buildLead(place, ctx, site));
  }
  console.log(`Varredura demo #${search.id} criada com ${DEMO.length} leads.`);
  await getPool().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
