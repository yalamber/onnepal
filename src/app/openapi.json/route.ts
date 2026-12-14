import { NextResponse } from 'next/server';

// OpenAPI 3.1 spec covering OnNepal's public read API. Hand-rolled — the
// surface is small enough that maintaining this directly is less work than
// wiring up zod-to-openapi and chasing edge cases. Whenever you add a new
// public GET route, update the corresponding `paths` entry here.
//
// Consumers: ChatGPT Actions, Claude tool-use, Postman/Insomnia imports,
// generated SDKs, sitemap-style agents.

const SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'OnNepal Public API',
    description:
      "Read-only public API for OnNepal, Nepal's open data portal. Live open data (NRB exchange rates, gold, Kalimati vegetable prices, fuel prices, earthquakes, fire hotspots, air quality, weather, World Bank indicators) under /api/data/{dataset} and /api/nepal-now, plus the content surfaces (voices, news, events, places, cities). All endpoints return JSON unless noted.",
    version: '1.0.0',
    contact: { name: 'OnNepal', email: 'hello@onnepal.com', url: 'https://onnepal.com' },
    license: { name: 'See /llms.txt for content licensing' },
  },
  servers: [{ url: 'https://onnepal.com', description: 'Production' }],
  components: {
    parameters: {
      Page: { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
      Limit: { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
      Search: { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Full-text match against title/description' },
      Category: { name: 'category', in: 'query', schema: { type: 'string' }, description: 'Filter by category (varies per surface)' },
      City: { name: 'city', in: 'query', schema: { type: 'string' }, description: 'City name in proper case (e.g. "Kathmandu")' },
    },
    schemas: {
      DatasetEnvelope: {
        type: 'object',
        properties: {
          dataset: { type: 'string' },
          updatedAt: { type: ['integer', 'null'], description: 'Unix ms of the underlying snapshot fetch' },
          source: {
            type: 'object',
            properties: { name: { type: 'string' }, url: { type: 'string' }, license: { type: 'string' } },
          },
          data: { type: 'object' },
        },
      },
      PaginatedResponse: {
        type: 'object',
        properties: {
          items: { type: 'array', items: { type: 'object' } },
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
        },
      },
      Voice: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          slug: { type: 'string' },
          title: { type: 'string' },
          excerpt: { type: 'string', nullable: true },
          content: { type: 'string', description: 'Markdown body' },
          coverImageUrl: { type: 'string', nullable: true },
          coverCreditName: { type: 'string', nullable: true },
          coverCreditUrl: { type: 'string', nullable: true },
          city: { type: 'string', nullable: true },
          category: { type: 'string', nullable: true },
          status: { type: 'string', enum: ['draft', 'pending', 'published', 'rejected'] },
          isFeatured: { type: 'boolean' },
          publishedAt: { type: 'integer', nullable: true, description: 'Unix ms' },
          authorName: { type: 'string', nullable: true },
          authorUsername: { type: 'string', nullable: true },
        },
      },
      Error: { type: 'object', properties: { error: { type: 'string' } } },
    },
  },
  paths: {
    '/api/data/{dataset}': {
      get: {
        summary: 'Fetch one live open dataset with its source and license',
        description:
          'Datasets: forex (NRB rates + 30-day USD history), gold (per-tola prices + daily history), vegetables (Kalimati wholesale table), earthquakes (USGS M4+ last 90 days, and in `largest` the catalogued M6+ since 1900, incomplete for the early decades, from USGS and, before 1973, the ISC-GEM catalogue, CC BY-SA 3.0), air (Kathmandu AQI/PM2.5/temperature + ~90 days of daily averages), fuel (NOC retail prices by depot + Kathmandu revisions), weather (current + 7-day forecast, 17 cities), fires (NASA FIRMS hotspots inside Nepal, last 7 days + daily counts), rivers (modelled flow on 20 rivers with the week ahead, from the Copernicus flood model: not gauge readings or flood warnings), economy (World Bank indicators since 2000), society (World Bank indicators since 2000 on health, schooling, work, land and energy), neighbours (Nepal beside India, China and the other SAARC members on eight World Bank indicators, the latest year for each country), hospitals (hospitals by name and district with coordinates, from OpenStreetMap under ODbL; not a register), population (people, density and age by district and province: a UNFPA projection for 2023, not census counts), tourism (foreign visitor arrivals by year since 1964, by month since 1995, by nationality, and tourism earnings by fiscal year; government figures, recent months preliminary), schools (schools and students by province by school year from the education ministry’s Flash I reports, and schools by district for 2078 BS). Unknown datasets return 404 JSON.',
        parameters: [
          { name: 'dataset', in: 'path', required: true, schema: { type: 'string', enum: ['forex', 'gold', 'vegetables', 'earthquakes', 'air', 'fuel', 'weather', 'fires', 'rivers', 'economy', 'society', 'population', 'hospitals', 'neighbours', 'tourism', 'schools'] } },
          { name: 'format', in: 'query', required: false, schema: { type: 'string', enum: ['csv'] }, description: 'csv gives a table for a spreadsheet in place of JSON (the same as adding .csv to the dataset name). The file opens with rows naming the source and licence, then a blank line, then the table.' },
          { name: 'table', in: 'query', required: false, schema: { type: 'string' }, description: 'With csv: which of the dataset\'s tables. An unknown name is answered with the list of names.' },
        ],
        responses: {
          '200': { description: 'Dataset envelope; with csv, a table', content: { 'application/json': { schema: { $ref: '#/components/schemas/DatasetEnvelope' } }, 'text/csv': { schema: { type: 'string' } } } },
          '404': { description: 'Unknown dataset, or with csv an unknown table' },
        },
      },
    },
    '/api/events': {
      get: {
        summary: 'List upcoming events',
        parameters: [{ $ref: '#/components/parameters/Search' }, { $ref: '#/components/parameters/Category' }, { $ref: '#/components/parameters/City' }, { $ref: '#/components/parameters/Page' }, { $ref: '#/components/parameters/Limit' }],
        responses: { '200': { description: 'Paginated events' } },
      },
    },
    '/api/places': {
      get: {
        summary: 'List published places',
        parameters: [{ $ref: '#/components/parameters/Search' }, { $ref: '#/components/parameters/Category' }, { $ref: '#/components/parameters/City' }, { $ref: '#/components/parameters/Page' }, { $ref: '#/components/parameters/Limit' }],
        responses: { '200': { description: 'Paginated events' } },
      },
    },
    '/api/voices': {
      get: {
        summary: 'List published voices (editorial articles)',
        parameters: [
          { $ref: '#/components/parameters/Search' },
          { $ref: '#/components/parameters/Category' },
          { $ref: '#/components/parameters/City' },
          { name: 'featured', in: 'query', schema: { type: 'boolean' }, description: 'Return only voices marked featured' },
          { $ref: '#/components/parameters/Page' },
          { $ref: '#/components/parameters/Limit' },
        ],
        responses: { '200': { description: 'Paginated voices' } },
      },
    },
    '/api/voices/{slug}': {
      get: {
        summary: 'Get a single voice. Use ?format=md (or `Accept: text/markdown`) for raw markdown.',
        parameters: [
          { name: 'slug', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'] }, description: 'json (default) or md' },
        ],
        responses: {
          '200': {
            description: 'Voice record',
            content: {
              'application/json': { schema: { type: 'object', properties: { voice: { $ref: '#/components/schemas/Voice' } } } },
              'text/markdown': { schema: { type: 'string', description: 'Article body with YAML frontmatter' } },
            },
          },
          '404': { description: 'Voice not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/api/cities': {
      get: {
        summary: 'All cities ranked by total live content',
        responses: { '200': { description: 'City list' } },
      },
    },
    '/api/news': {
      get: {
        summary: 'Aggregated headlines from Nepali news portals (title + excerpt + outbound link to source)',
        parameters: [
          { name: 'lang', in: 'query', schema: { type: 'string', enum: ['en', 'np'] } },
          { name: 'source', in: 'query', schema: { type: 'string' }, description: 'Comma-separated source ids (see response `sources`)' },
          { $ref: '#/components/parameters/Limit' },
        ],
        responses: { '200': { description: 'Headline list + source registry' } },
      },
    },
    '/api/nepal-now': {
      get: {
        summary: "Today's Nepal snapshot: Bikram Sambat date, festival countdown, NRB forex, gold/silver price, Kathmandu AQI + temperature",
        responses: { '200': { description: 'Daily numbers snapshot. Fields are null when an upstream is unavailable.' } },
      },
    },
    '/api/whats-on': {
      get: {
        summary: "What's on in Nepal: festivals and events that are on now or start soon, with a place where there is one",
        parameters: [
          { name: 'days', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 180, default: 90 }, description: 'How many days ahead to look' },
        ],
        responses: { '200': { description: 'Items soonest first: kind (festival or event), title, start and end (Nepal dates), page address, and places with coordinates. A festival place is a main place to see it; an event is pinned at the centre of its town.' } },
      },
    },
    '/api/calendar': {
      get: {
        summary: 'Bikram Sambat (Nepali) calendar: today, a date converted either way, or every day of a month',
        parameters: [
          { name: 'ad', in: 'query', schema: { type: 'string', format: 'date' }, description: 'A Gregorian date (YYYY-MM-DD) to give in BS' },
          { name: 'bs', in: 'query', schema: { type: 'string' }, description: 'A BS date (YYYY-MM-DD, e.g. 2083-09-01) to give in the Gregorian calendar' },
          { name: 'month', in: 'query', schema: { type: 'string' }, description: 'A BS month (YYYY-MM, e.g. 2083-09): every day with its Gregorian date and weekday' },
        ],
        responses: {
          '200': { description: 'The date in both calendars with weekday; `provisional` is true for BS years whose official calendar is not published yet. With no parameter: today in Nepal.' },
          '400': { description: 'Not a date, or outside 2000–2090 BS' },
        },
      },
    },
    '/api/search': {
      get: {
        summary: 'Search guides, events and places',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, required: true },
          { name: 'loc', in: 'query', schema: { type: 'string' }, description: 'Optional city filter' },
        ],
        responses: { '200': { description: 'Guides, events and places matching the query, grouped by type' } },
      },
    },
  },
};

export async function GET() {
  return NextResponse.json(SPEC, {
    headers: {
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      // Permissive CORS so agent dev tools can fetch this from anywhere.
      'Access-Control-Allow-Origin': '*',
    },
  });
}
