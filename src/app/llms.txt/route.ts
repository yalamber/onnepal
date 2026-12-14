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
- [Road distances](https://onnepal.com/distance): kilometres by road from Kathmandu, Pokhara, Bharatpur, Biratnagar, Butwal and Nepalgunj to every town, each pair at /distance/<town>-to-<town> with the road on a map (OpenStreetMap roads, OSRM routing; no driving times)
- [Exchange rates](https://onnepal.com/data/forex): NRB reference rates for 17 currencies + 30-day trends; a page per currency at /data/forex/<code> (usd, aed, qar, sar, myr, inr …) with round amounts and the rate day by day
- [Gold & silver](https://onnepal.com/data/gold): Fine gold / silver per tola (FENEGOSIDA) + daily history
- [Vegetable prices](https://onnepal.com/data/vegetables): Kalimati wholesale table, 100+ commodities, daily
- [Earthquakes](https://onnepal.com/data/earthquakes): M4+ events in and around Nepal, last 90 days (USGS); and the catalogued M6+ since 1900, incomplete for the early decades (USGS; before 1973 the ISC-GEM catalogue, CC BY-SA 3.0)
- [Air quality](https://onnepal.com/data/air): US AQI and PM2.5 for 17 cities; Kathmandu temperature + ~90 days of daily averages
- [Fuel prices](https://onnepal.com/data/fuel): Nepal Oil Corporation petrol, diesel, kerosene, LP gas, jet fuel by depot, with Kathmandu revisions
- [Weather](https://onnepal.com/data/weather): current conditions + 7-day forecast for 17 cities (Open-Meteo)
- [Fire hotspots](https://onnepal.com/data/fires): satellite fire detections inside Nepal, last 7 days (NASA FIRMS)
- [River flow](https://onnepal.com/data/rivers): modelled flow today and the week ahead on 20 of Nepal's rivers, against what is usual for the time of year; a model (Copernicus GloFAS through Open-Meteo; API data CC BY 4.0), not gauge readings or flood warnings
- [Economy](https://onnepal.com/data/economy): GDP, growth, inflation, remittances, population, electricity, internet since 2000 (World Bank WDI)
- [Health, schools, land](https://onnepal.com/data/society): child and maternal deaths, births per woman, literacy, school enrolment, water and sanitation, women in work, migration, forest, energy and carbon dioxide since 2000 (World Bank WDI, CC BY 4.0)
- [Population](https://onnepal.com/data/population): people, density, age groups and women per 100 men in each of the 77 districts and 7 provinces; a projection for 2023, not census counts (UNFPA COD-PS, CC BY 3.0 IGO)
- [Tourist arrivals](https://onnepal.com/data/tourism): foreign visitor arrivals every year since 1964 (by air and land, length of stay), every month since 1995, by nationality since 2014, and tourism earnings by fiscal year (Ministry of Culture, Tourism and Civil Aviation; recent months preliminary, from the Nepal Tourism Board)
- [Schools](https://onnepal.com/data/schools): schools (community and institutional) and students (early childhood, grades 1–8, 9–12, girls) by province for school years 2075 and 2077–2082 BS, and schools by district for 2078 (Flash I reports of the Center for Education and Human Resource Development)
- [Nepal and its neighbours](https://onnepal.com/data/neighbours): Nepal beside India, China and the other SAARC members (Afghanistan, Bangladesh, Bhutan, Maldives, Pakistan, Sri Lanka) on eight figures (population, GDP per person, growth, remittances, life expectancy, child deaths, electricity, internet), the latest year the World Bank has for each country (World Bank WDI, CC BY 4.0)
- [Hospitals](https://onnepal.com/data/hospitals): hospitals by province and district with map links, as mapped and named in OpenStreetMap (ODbL); health posts and clinics left out; not a register
- [Treks of Nepal](https://onnepal.com/treks): a page per trekking route (from OpenStreetMap route relations, plus a few traced by OnNepal along OpenStreetMap paths and marked as such) — length, highest point, elevation profile, districts — with GPX and KML files at https://onnepal.com/treks/<slug>.gpx and .kml (ODbL; for planning, not navigation)
- [Map of Nepal](https://onnepal.com/map): interactive open-source map — provinces, districts, 753 local levels, trekking routes, peaks, health facilities, live earthquakes/fires/air, what's on (festivals at a main place to see them, events at their town); measure, draw routes with elevation profiles, import/export GPX/KML
- [What's on](https://onnepal.com/whats-on): festivals and events in Nepal that are on now or in the next 90 days, with dates in both calendars and places, and events for Nepalis abroad listed apart; calendar file at https://onnepal.com/whats-on.ics
- [Places to see](https://onnepal.com/sights): Nepal's four World Heritage sites and about 180 temples, stupas, palaces, museums, lakes, waterfalls and caves that have a Wikipedia article, each with coordinates (Wikidata, CC0); JSON at https://onnepal.com/api/sights; not a complete list
- [Festivals](https://onnepal.com/festivals): Nepali festival calendar (BS dates, countdowns); hub pages at /festival/<slug>
- [Public holidays](https://onnepal.com/holidays): Nepal's public holidays for the current Bikram Sambat year, with Nepali and Gregorian dates and who each is for, from the Government's notice in the Nepal Gazette; JSON at https://onnepal.com/api/holidays, calendar file at https://onnepal.com/holidays.ics
- [Nepal time](https://onnepal.com/time): the time in Nepal now (UTC+5:45, no daylight saving) and the difference with cities where Nepalis live abroad; per city at /time/<slug> (e.g. /time/doha) with calling hours, an hour-by-hour table and the date the difference next changes
- [Nepali calendar](https://onnepal.com/calendar): today's Bikram Sambat date and every month from 2000 BS at /calendar/<year>/<month> (e.g. /calendar/2083/poush), with Gregorian dates and festivals; [date converter](https://onnepal.com/date-converter) BS to AD and back (\`?bs=2083-09-01\` or \`?ad=2026-12-16\`); an age from a date of birth, by the Nepali and the English calendar: /date-converter?born=2050-05-15 (BS) or ?bornad=1993-08-30, with &on=2083-01-01 (BS) or &onad= for the age on another day
- [Land converter](https://onnepal.com/land-converter): Nepal's land units (ropani, aana, paisa, daam; bigha, kattha, dhur) to square feet and square metres and back, e.g. /land-converter?amount=4&unit=aana, or a land paper's figures: ?r=1&a=2&p=3&d=0 (ropani-aana-paisa-daam), ?b=0&k=5&dh=10 (bigha-kattha-dhur). Worked out from the units' sizes in feet (a ropani is 5,476 square feet, a bigha 72,900)
- [Embassies](https://onnepal.com/embassies): Every Embassy of Nepal and Consulate General abroad, with official links

## Context surfaces

- [News](https://onnepal.com/news): Headlines aggregated from Nepal's major news portals (links go to the source)
- [Voices](https://onnepal.com/voices): Editorial articles, guides, and essays — consular/process guides especially
- [Diaspora Hub](https://onnepal.com/diaspora): For Nepalis abroad — the numbers, guides, embassies, community pages
- [Cities](https://onnepal.com/cities): Nepal's cities plus Nepali-community pages abroad at /city/<slug>

## City landing pages

Every city in our list has a landing page with local voices, Nepal's live numbers, and — for diaspora cities — the serving embassy/consulate and consular guides.
- Pattern: \`https://onnepal.com/city/<slug>\` — e.g. /city/kathmandu, /city/pokhara, /city/doha, /city/sydney.
- Slugs are lowercase, hyphen-separated. The canonical list is at /api/cities.

## API (read-only, public)

All GET endpoints below return JSON and are safe to crawl. Pagination is \`?page=<n>&limit=<n>\` (default 20). City filter is \`?city=<Name>\` (proper-case).

- [Datasets](https://onnepal.com/api/data/forex): \`/api/data/<dataset>\` for forex, gold, vegetables, earthquakes, air, fuel, weather, fires, rivers, economy, society, neighbours, population, tourism, schools, hospitals — envelope \`{ dataset, updatedAt, source: {name,url,license}, data }\`. The same as a spreadsheet table: \`/api/data/<dataset>.csv\` (some datasets have more than one table: \`?table=<name>\`; the file opens with rows naming the source and licence, then a blank line, then the table)
- [Earthquake feed](https://onnepal.com/data/earthquakes.atom): Atom feed of earthquakes of magnitude 4 and above in and around Nepal over the last 90 days, newest first, each with its position (georss:point) and USGS event page (USGS, public domain)
- [Nepal Now](https://onnepal.com/api/nepal-now): Today's BS date, festival countdown, NRB forex, gold/silver, Kathmandu AQI + temperature in one call
- [What's on](https://onnepal.com/api/whats-on): festivals and events on now or in the next 90 days (\`?days=1..180\`), each with dates, its page and, where there is one, a place with coordinates
- [Calendar](https://onnepal.com/api/calendar): today's BS date; \`?ad=YYYY-MM-DD\` or \`?bs=YYYY-MM-DD\` converts a date; \`?month=2083-09\` lists a BS month. Dates after the last published BS year are marked \`provisional\`
- [Events](https://onnepal.com/api/events): \`?search&category&city&page&limit\`
- [Places](https://onnepal.com/api/places): \`?search&category&city&page&limit\`
- [Voices](https://onnepal.com/api/voices): \`?search&category&city&featured&page&limit\`
- [Cities](https://onnepal.com/api/cities): Ranked list of all cities with live content counts
- [Search](https://onnepal.com/api/search): \`?q=<query>&loc=<city>\` — guides, events and places
- [News](https://onnepal.com/api/news): \`?lang=en|np&source=<id>&limit\` — aggregated headlines with outbound links
- [OpenAPI spec](https://onnepal.com/openapi.json): Machine-readable description of the above

## Markdown endpoints

For agents that want raw article content without HTML parsing:

- [Voice as Markdown](https://onnepal.com/voices/twelve-momo-joints.md): Append \`.md\` to any voice slug to get the article body with YAML frontmatter (title, excerpt, author, city, category, publishedAt, coverCredit).

## Full catalog

- [llms-full.txt](https://onnepal.com/llms-full.txt): Deep, generated index of every published voice, event, and place. Use this if you need a queryable corpus instead of crawling.

## Content licensing & attribution

- Contributed content (voices, events, places) is owned by its author. We grant no licence beyond display on onnepal.com.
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
