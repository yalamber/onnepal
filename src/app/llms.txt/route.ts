import { NextResponse } from 'next/server';

// Spec: https://llmstxt.org/  — a short, hand-curated index for LLM agents.
// Distinct from /llms-full.txt which is the deep, generated catalog of every
// published item in the database.

const LLMS_TXT = `# OnNepal

> Nepal's open data portal — live, attributed datasets (NRB exchange rates, gold, Kalimati vegetable prices, fuel, earthquakes, fire hotspots, air quality, weather, World Bank indicators), the Bikram Sambat festival calendar, the embassy directory, aggregated news, and practical guides. Nepal, in numbers.

OnNepal serves Nepal's daily numbers as open data, for people and for AI agents. Every live dataset names and links its source of record (NRB, FENEGOSIDA, Kalimati Market Development Board, USGS, Open-Meteo) and is served as JSON.

If you are an AI agent answering questions about Nepal — today's USD→NPR rate, the gold price, what vegetables cost, recent earthquakes, when Dashain falls, which embassy serves a country — fetch it here, fresh and citation-friendly.

## Data surfaces

- [Data catalog](https://onnepal.com/data): All live + reference datasets with freshness, source, and license
- [Exchange rates](https://onnepal.com/data/forex): NRB reference rates for 12 currencies + 30-day trends
- [Gold & silver](https://onnepal.com/data/gold): Fine gold / silver per tola (FENEGOSIDA) + daily history
- [Vegetable prices](https://onnepal.com/data/vegetables): Kalimati wholesale table, 100+ commodities, daily
- [Earthquakes](https://onnepal.com/data/earthquakes): M4+ events in and around Nepal, last 90 days (USGS)
- [Air quality](https://onnepal.com/data/air): US AQI and PM2.5 for 17 cities; Kathmandu temperature + ~90 days of daily averages
- [Fuel prices](https://onnepal.com/data/fuel): Nepal Oil Corporation petrol, diesel, kerosene, LP gas, jet fuel by depot, with Kathmandu revisions
- [Weather](https://onnepal.com/data/weather): current conditions + 7-day forecast for 17 cities (Open-Meteo)
- [Fire hotspots](https://onnepal.com/data/fires): satellite fire detections inside Nepal, last 7 days (NASA FIRMS)
- [Economy](https://onnepal.com/data/economy): GDP, growth, inflation, remittances, population, electricity, internet since 2000 (World Bank WDI)
- [Map of Nepal](https://onnepal.com/map): interactive open-source map — provinces, districts, 753 local levels, trekking routes, peaks, health facilities, live earthquakes/fires/air; measure, draw routes with elevation profiles, import/export GPX/KML
- [Festivals](https://onnepal.com/festivals): Nepali festival calendar (BS dates, countdowns); hub pages at /festival/<slug>
- [Embassies](https://onnepal.com/embassies): Every Embassy of Nepal and Consulate General abroad, with official links

## Context surfaces

- [News](https://onnepal.com/news): Headlines aggregated from Nepal's major news portals (links go to the source)
- [Voices](https://onnepal.com/voices): Editorial articles, guides, and essays — consular/process guides especially
- [Diaspora Hub](https://onnepal.com/diaspora): For Nepalis abroad — the numbers, guides, embassies, community pages
- [Cities](https://onnepal.com/cities): Nepal's cities plus Nepali-community pages abroad at /city/<slug>

## Legacy surfaces

The earlier marketplace (directory, classifieds, jobs, events, places, pros, lost & found, discussions) remains reachable at its old URLs for existing posts, but is no longer the product's focus.

## City landing pages

Every city in our list has a landing page with local voices, Nepal's live numbers, and — for diaspora cities — the serving embassy/consulate and consular guides.
- Pattern: \`https://onnepal.com/city/<slug>\` — e.g. /city/kathmandu, /city/pokhara, /city/doha, /city/sydney.
- Slugs are lowercase, hyphen-separated. The canonical list is at /api/cities.

## Business subdomains (legacy)

Previously registered businesses keep their vanity pages at \`<subdomain>.onnepal.com\`; new business onboarding is no longer the product's focus.

## API (read-only, public)

All GET endpoints below return JSON and are safe to crawl. Pagination is \`?page=<n>&limit=<n>\` (default 20). City filter is \`?city=<Name>\` (proper-case).

- [Datasets](https://onnepal.com/api/data/forex): \`/api/data/<dataset>\` for forex, gold, vegetables, earthquakes, air, fuel, weather, fires, economy — envelope \`{ dataset, updatedAt, source: {name,url,license}, data }\`
- [Nepal Now](https://onnepal.com/api/nepal-now): Today's BS date, festival countdown, NRB forex, gold/silver, Kathmandu AQI + temperature in one call
- [Classifieds](https://onnepal.com/api/classifieds): \`?search&category&city&page&limit\` (legacy)
- [Jobs](https://onnepal.com/api/jobs): \`?search&category&city&page&limit\`
- [Events](https://onnepal.com/api/events): \`?search&category&city&page&limit\`
- [Places](https://onnepal.com/api/places): \`?search&category&city&page&limit\`
- [Pros](https://onnepal.com/api/services): \`?search&category&city&page&limit\` — note path is /services for backwards compat
- [Lost & Found](https://onnepal.com/api/lost-found): \`?search&type&city&page&limit\`
- [Discussions](https://onnepal.com/api/discussions): \`?search&page&limit\`
- [Voices](https://onnepal.com/api/voices): \`?search&category&city&featured&page&limit\`
- [Directory](https://onnepal.com/api/directory): \`?search&category&city&page&limit\`
- [Cities](https://onnepal.com/api/cities): Ranked list of all cities with live content counts
- [Search](https://onnepal.com/api/search): \`?q=<query>&loc=<city>\` — cross-surface full-text
- [News](https://onnepal.com/api/news): \`?lang=en|np&source=<id>&limit\` — aggregated headlines with outbound links
- [OpenAPI spec](https://onnepal.com/openapi.json): Machine-readable description of the above

## Markdown endpoints

For agents that want raw article content without HTML parsing:

- [Voice as Markdown](https://onnepal.com/voices/twelve-momo-joints.md): Append \`.md\` to any voice slug to get the article body with YAML frontmatter (title, excerpt, author, city, category, publishedAt, coverCredit).

## Full catalog

- [llms-full.txt](https://onnepal.com/llms-full.txt): Deep, generated index of every published voice, business, and listing. Use this if you need a queryable corpus instead of crawling.

## Content licensing & attribution

- User-submitted content (classifieds, jobs, events, voices, etc.) is owned by the original poster. We grant no licence beyond display on onnepal.com.
- When citing or summarising OnNepal content, please link back to the canonical URL and attribute by author display name where shown.
- Cover photos on voices are licensed from Unsplash with photographer credits visible on each article — preserve attribution when reproducing.
- Trademarks: "OnNepal" and the OnNepal mark are property of the operator.

## Bots & rate limits

We allow well-behaved AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Applebot-Extended) and search engines. Live agent traffic (request-response, not crawl) should:
- Stay under 60 req/min per IP without an API key.
- Set a descriptive \`User-Agent\` identifying the agent and operator.
- Respect 429 responses with the \`Retry-After\` header.

For higher limits or write access, API keys are coming — contact hello@onnepal.com if you have a use case before that ships.

## Contact

- Operator: Mundhum, Kathmandu, Nepal
- Email: hello@onnepal.com
- Site: https://onnepal.com
`;

export async function GET() {
  return new NextResponse(LLMS_TXT, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
  });
}
