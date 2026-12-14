# Tourist arrivals: where each figure comes from

Transcribed 14 December 2026 from the publications below; read by `scripts/data/build-tourism.ts`. No licence is stated on them; the owner decided to use them, credited. Every figure is as printed.


### Sources

| What | Publisher | Edition / date | Address |
|---|---|---|---|
| Nepal Tourism Statistics 2025 (covers calendar 2025; 122 pages) | Ministry of Culture, Tourism and Civil Aviation (figures from the Department of Immigration; earnings from Nepal Rastra Bank) | PDF created 19 May 2026 | page https://www.tourism.gov.np/content/711/nepal-tourism-statistics-2025/ · PDF https://giwmscdnone.gov.np/media/pdf_upload/Nepal%20tourism%20statistics%202025_ibddtm6.pdf |
| Nepal Tourism Statistics 2024 (used for the cross-check only) | same | 2025 | https://giwmscdnone.gov.np/media/pdf_upload/Nepal%20tourism%20statistics%202024_w3mv58k.pdf |
| Monthly "International Visitor Arrivals" releases, January to November 2026 | Nepal Tourism Board, from the Department of Immigration's preliminary raw data | one per month, 1–3 days after the month ends | e.g. November: https://trade.ntb.gov.np/wp-content/uploads/2026/12/November-2026.jpg.pdf ; January: https://trade.ntb.gov.np/wp-content/uploads/2026/02/Nepal-Tourism-Insights-January-2026.pdf ; the others are listed below |
| Nepal Tourism Insights, December 2025 (NTB's preliminary 2025 by month) | Nepal Tourism Board | January 2026 | https://trade.ntb.gov.np/wp-content/uploads/2026/01/Nepal-Tourism-Insights-December.pdf |
| Open Data Nepal's cleaned copy of NTS 2024 (cross-check) | Open Data Nepal (CKAN `nepal-tourism-statistics`) | – | https://api.opendatanepal.com/api/3/action/package_search?q=tourism |

2026 monthly release files (all under `https://trade.ntb.gov.np/wp-content/uploads/`): `2026/03/February-2026.pdf`, `2026/04/march-2026-1.pdf`, `2026/05/April-2026.pdf`, `2026/06/May-2026.jpg.pdf`, `2026/07/June-2026.jpg.pdf`, `2026/08/July-2026.jpg.pdf`, `2026/09/August-2026.jpg.pdf`, `2026/10/September-2026.jpg.pdf`, `2026/11/October-2026.jpg.pdf`. They are images; the headline total was read by eye from each, and the November release's nationality table confirms October (132,814).

The Department of Immigration's own site (immigration.gov.np/arrival-departure-statistics) now shows only a live dashboard of crossings by office, not monthly tourist arrivals, so NTB's releases are the monthly source for 2026.

### Files

**`arrivals-yearly.csv`** (62 rows, 1964–2025). NTS 2025 Table 2.1 (printed pp. 9–10) and Table 2.5 (p. 19).
- `total_arrivals`, `by_air`, `by_land`: foreign tourist arrivals in the calendar year (persons; arrivals, not unique people).
- `indian_arrivals`, `third_country_arrivals`: Table 2.5, 1996 onward only. Indian arrivals are those recorded by the Department of Immigration (overland Indian visitors are largely not counted).
- `average_length_of_stay_days`: days; blank before 1974 (printed "NA").
- Foreign exchange earnings are by Nepali fiscal year, not calendar year, so they are in a separate file (below) rather than forced onto calendar years.

**`earnings-fiscal.csv`** (26 rows, FY 2057/58–2082/83). NTS 2025 Table 7.1 (p. 73; source Nepal Rastra Bank). `tourism_earnings_npr_million` (million Nepali rupees, gross), `average_npr_per_usd` (annual average rate), `tourism_earnings_usd_million`. The last row (2082/83) is the first six months only and is marked.

**`arrivals-monthly.csv`** (383 rows). 1995–2025 from NTS 2025 Table 2.2 (printed pp. 12–13), `status=final`; January–November 2026 from NTB's monthly releases, `status=preliminary`. Persons arriving in the month.

**`arrivals-by-nationality.csv`** (235 rows, 2014–2025, 12 years). NTS 2025 Table 2.8 (pp. 26–27): the 18 nationalities the table lists, plus "Others" and the printed total (`Total (all nationalities)`). Malaysia (2014–16) and Myanmar (2014–15) are blank in the source and have no row; Bangladesh and South Korea have no 2014–15 share printed but do have counts.

### Checks and outcomes

- 2019: 1,197,191 total, 995,884 by air, 201,307 by land. **Matches** (Tables 2.1, 2.2, 2.5, 2.8 all agree).
- Air + land = total for all 62 years. Twelve months = annual total, and Table 2.2 totals = Table 2.1 totals, for all 31 years. Indian + third country = total (Table 2.5) for all 30 years. Sum of 2026 monthly figures = 1,122,742, the year-to-date figure NTB published.
- Open Data Nepal: air, land and length of stay for 1964–2024 (183 values), all 360 monthly values 1995–2024 and all 211 nationality values 2014–2024 **agree exactly** with NTS 2025. (ODN's yearly file has no total column; total = air + land there.) NTS 2024 itself also agrees for 2019, 2023 and 2024. So NTS 2025 revised nothing before 2025.
- Open Data Nepal also carries an NRB Economic Bulletin monthly series; it differs from NTS for February–May 2022 (e.g. April 58,348 vs 61,589): those bulletin figures were preliminary.
- **NTB's preliminary 2025 vs the final NTS 2025**: preliminary year 1,158,459, final 1,162,365 (+3,906). Months that moved: Feb 96,880 → 99,585; Sep 78,711 → 79,981; Mar 121,687 → 121,632; Dec 98,190 → 98,180; Jan, Apr, Aug, Nov by 1–3. Expect the 2026 months to be revised similarly when NTS 2026 appears (likely May 2027). NTB's November 2026 release compares against preliminary November 2025 (116,553), not the final 116,552.
- Problems in the source, kept as printed:
  - Table 2.1 prints 1989 growth as 53.7%; the figures give −9.8%. (Growth rates were not copied into the CSV.)
  - Table 2.8, U.K. 2015 is printed 204,469, which cannot be right (its own share, 3.8%, implies about 20,469). Kept and flagged in the `note` column. Open Data Nepal copied the same figure.
  - Table 2.8 nationalities + Others do not add to the printed total for 2014 (+30,139), 2015 (+210,761, mostly the U.K. typo), 2016 (−13,642) and 2024 (+20). 2017–2023 and 2025 add up exactly.
  - Table 2.8 India 2015 is 75,124 but Table 2.5 gives 74,814.
  - NTB's November 2026 regional table prints shares that do not match its own counts (Europe 27,563 shown as 30.0%, which is 22.2%). Only counts were used.

