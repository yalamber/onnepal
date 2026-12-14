# House constituencies: which local levels and wards each one holds

Transcribed 15 December 2026; read by `scripts/map/build-constituencies.ts`, which draws `public/map-assets/constituencies.json` from it.

### Source

Election Commission of Nepal, notice publishing the Constituency Delimitation Commission's description of the constituencies (निर्वाचन क्षेत्रको विवरण), under article 286(1) of the Constitution and section 12 of the Constituency Delimitation Commission Act, 2073. 51 pages, created 12 October 2017 (26 Ashwin 2074). Fetched from the Wayback Machine's copy of the Commission's own file:

https://web.archive.org/web/20171013083753id_/http://election.gov.np:80/ecn/uploads/userfiles/noticenirwachankshetra.pdf

The 2074 delimitation still stands: the 2079 (2022) and 2082 (2026) House elections were held on it, with the same 165 constituencies (`src/lib/elections/hor2026.json`). No licence is stated on the notice; it is a public notice of fact, and the file here is OnNepal's transcription of it.

### `wards.csv`

One row per constituency and local level: `constituency` (the slug in `hor2026.json`), `district` and `local_level` as the boundary files name them (the names `src/lib/elections/local2022.json` keeps as `boundaryName` where a local level has been renamed, otherwise its `name`; `public/map-assets/locallevels-all.json` uses the same), and `wards`: `all`, or the ward numbers in the constituency, separated by spaces. 872 rows: 651 whole local levels and 221 parts of the 102 local levels that are split between constituencies.

### How it was read

The notice is set in the legacy Preeti font mixed with Unicode whose text layer is broken, so `pdftotext` gives no usable text as it stands. The 42 districts with more than one constituency are tables in Preeti: the words were taken out with their positions on the page, put into their columns, converted from Preeti to Unicode, and each name matched to the district's local levels (the Commission's Nepali names in `local2022.json`). The 35 districts with one constituency need no reading: the whole district is one constituency, and the notice says so ("जिल्लाको सम्पूर्ण भाग एक निर्वाचन क्षेत्र").

Each multi-constituency table lists every House constituency twice: once in its own column, and again as its two provincial assembly constituencies. The two were read separately, and for all 130 House constituencies in those districts the House column is exactly the two provincial constituencies put together, ward for ward. Every ward of every local level is in exactly one constituency, and every local level's ward count is the one the Commission used in 2022 (the build checks both again). Pages read by eye to settle questions: 4 (Udayapur), 50 (Kailali).

### Judgements

- **Names in the notice are those of 2017.** Matched to today's boundary-file names: Udayapur's सुनकोशी गा.पा. is Sunkoshi (since renamed Limchungbung); Kanchanpur's महाकाली न.पा. is Mahakali (since renamed Dodhara Chandani); Saptari's बेल्ही चपेना गा.पा. is Belhi Chapena (since renamed Rajgadh); Sunsari's बराह न.पा. is Barah (Barahakshetra); Kathmandu's कागेश्वरी न.पा. is Kageshwori Manahora; Kaski's पोखरा लेखनाथ म.न.पा. is Pokhara Lekhnath (now Pokhara); Dhanusha's जनकपुर उ.म.न.पा. is Janakpur. The seven local levels in `RENAMED` (`scripts/data/build-elections.ts`) are all in one-constituency districts (Rolpa, Salyan, Bajura).
- **Entries with a word missing in the notice**, read as the rest of the table and the provincial columns read them: Kabhrepalanchok, provincial 1(2)(घ) "बेथानचोक वडा नं. ६" has no गा.पा. (p. 23); Palpa, provincial 2(2)(क) "तिनाउ गा.पा. १, २, ३, ४, ६" has no "वडा नं." (p. 37); Kathmandu-1 has a single entry with no (क) (p. 27); Udayapur, provincial 1(2) has no (क) (p. 4). None changes which constituency a ward is in.
- **Kabhrepalanchok**: Bethanchowk ward 6 is in Kabhrepalanchok-1 and wards 1–5 in Kabhrepalanchok-2 (both columns, pp. 22–23).

### Cross-check

Checked against github.com/bidwat/Parliamentary-Constituencies-of-Nepal (MIT, scraped from Wikipedia), used only as a check. It agrees with the notice except in 24 constituencies, and in each the notice, read in both of its columns, is kept:

- Udayapur: the cross-check list gives Udayapur-2 the same local levels as Udayapur-1 (a copying slip). The notice (p. 4, read by eye) puts Belaka, Chaudandigadhi and Triyuga in Udayapur-1, and Rautamai, Udayapurgadhi, Katari, Tapli and Sunkoshi in Udayapur-2.
- The list leaves wards or whole local levels out that the notice places (each is in the constituency given here and in no other): Morang-4 Biratnagar 19; Dhanusha-3 Janakpur 11; Mahottari-2 Aurahi 7–9 and Mahottari-4 Aurahi 1–2; Sarlahi-4 Godaita; Parsa-4 Pokhariya 3; Sindhupalchok-2 Melamchi; Gorkha-2 Sulikot; Kaski-1 Pokhara Lekhnath 26; Tanahu-1 Byas 12–14; Syangja-2 Bhirkot 5–9 and Waling; Rupandehi-1 Omsatiya 6 and Tillotama 17; Banke-2 Nepalgunj 23; Kapilbastu-2 Kapilbastu 12.
- The list places wards differently: Kathmandu-2 has all of Shankharapur in the notice (the list: ward 9 only); Kabhrepalanchok-1 has Bethanchowk 6 (the list: all of it in Kabhrepalanchok-2); Chitawan-2 has Bharatpur 7 (the list: Chitawan-3); Kapilbastu-1 has Kapilbastu 7 (the list: Kapilbastu-2); Kailali-2 has Mohanyal 1–4, 6, 7 and Kailali-1 Bhajani 6, 8 (the list: Mohanyal 1–4, all of Bhajani in Kailali-3; p. 50 read by eye); Rupandehi-3 has all of Sudhdhodhan (the list: wards 6–9 in Rupandehi-5, of a local level with 7 wards); Ilam-1 has Ilam ward 10 only (the list adds wards 13 and 14, which do not exist).

### Drawing the outlines (`scripts/map/build-constituencies.ts`)

- A whole local level is its outline in Open Knowledge Nepal's Local Boundaries (MIT). A split one (102 of them) is cut along OpenStreetMap's ward boundaries (ODbL; one Overpass query for every `admin_level=9` relation in Nepal, kept in `map-build/osm-wards.json`), matched to the local level by the ward's name ("Waling-04").
- **The two sources sit apart.** OpenStreetMap's wards are offset from the Local Boundaries outlines by 150–280 m (median 230 m): before correction, 2–12% of a split local level's outline (median 5%) was not covered by its own wards, though the wards' total area is within 1% of the outline's. Each local level's wards are therefore moved onto its outline, centre on centre, before cutting; afterwards the uncovered share is at most 3.7% (Tokha; median 0.9%) and the wards reach at most 3.3% beyond the outline. The build fails above 5%. Each piece is the outline clipped to its wards, and one constituency takes what is left, so the pieces tile the local level exactly whatever gaps remain.
- **Wards broken in OpenStreetMap** (a way missing from the relation): Nepalgunj 14, Kawasoti 3 and 5, Kathmandu 24 and 25, Tillotama 7 and 8, Butwal 6 and 9. The gap (158 m to 3.1 km) is closed with a straight line. Where both wards of a pair are in one constituency this does not matter. Two pairs straddle a constituency line, which may be off there by up to the gap: Kathmandu 24 (Kathmandu-8) and 25 (Kathmandu-7), 158 m; and Kawasoti 5 (Nawalparasi East-1) and 3 (Nawalparasi East-2), 2.4–3.1 km, the least certain stretch of line in the file. Fixing those relations in OpenStreetMap and rebuilding would mend both.
- **Nepalgunj ward 15 is not in OpenStreetMap.** Banke-2, which holds it, takes what Banke-3's wards (16 and 17) leave of Nepalgunj; with a ward missing, the wards are aligned by their outline's box instead of its centre.
- **Protected areas** that the boundary files keep outside every local level are drawn with the constituency of their district they border along the longest line (the notice lists local levels only): Koshi Tappu → Sunsari-4, Udayapur-1, Saptari-1; Shivapuri and Langtang → Nuwakot-1; Parsa Wildlife Reserve → Makawanpur-2, Bara-4, Parsa-4; Chitwan National Park → Makawanpur-2, Parsa-4, Chitawan-3, Nawalparasi East-1; Dhorpatan → Myagdi-1, Baglung-2, Rukum East-1; Lumbini Development Area → Rupandehi-5; Bardiya National Park → Bardiya-1; Khaptad → Bajura-1, Bajhang-1, Achham-1, Doti-1; Shuklaphanta → Kanchanpur-2. The output's `notes` list them too.
- Shared boundaries are simplified once (about 55 m), so neighbours stay joined. Before simplifying the 165 constituencies cover 148,260.22 km², exactly the boundary files' country, with no overlap; after, 148,259.61 km², with 0.69 km² of overlap and 1.31 km² uncovered between neighbours (simplification noise).

### Pages of the notice, by district

| District | Constituencies | Page(s) |
|---|---|---|
| Taplejung | 1 | 1–2 |
| Panchthar | 1 | 2 |
| Ilam | 2 | 5 |
| Jhapa | 5 | 7–8 |
| Sankhuwasabha | 1 | 3 |
| Terhathum | 1 | 2 |
| Bhojpur | 1 | 3 |
| Dhankuta | 1 | 2 |
| Morang | 6 | 8–9 |
| Sunsari | 4 | 5–6 |
| Solukhumbu | 1 | 3 |
| Khotang | 1 | 4 |
| Okhaldhunga | 1 | 3–4 |
| Udayapur | 2 | 4 |
| Saptari | 4 | 10–11 |
| Siraha | 4 | 11–12 |
| Dolakha | 1 | 20 |
| Ramechhap | 1 | 21 |
| Sindhuli | 2 | 21–22 |
| Dhanusha | 4 | 12–14 |
| Mahottari | 4 | 14–15 |
| Sarlahi | 4 | 15–16 |
| Rasuwa | 1 | 21 |
| Dhading | 2 | 25 |
| Nuwakot | 2 | 24–25 |
| Kathmandu | 10 | 27–28 |
| Bhaktapur | 2 | 23 |
| Lalitpur | 3 | 25–26 |
| Kabhrepalanchok | 2 | 22–23 |
| Sindhupalchok | 2 | 22 |
| Makawanpur | 2 | 24 |
| Rautahat | 4 | 16–17 |
| Bara | 4 | 17–19 |
| Parsa | 4 | 19–20 |
| Chitawan | 3 | 26–27 |
| Gorkha | 2 | 30–31 |
| Manang | 1 | 30 |
| Lamjung | 1 | 29–30 |
| Kaski | 3 | 33–34 |
| Tanahu | 2 | 31 |
| Syangja | 2 | 31–32 |
| Gulmi | 2 | 36–37 |
| Palpa | 2 | 37 |
| Arghakhanchi | 1 | 35 |
| Nawalparasi East | 2 | 33 |
| Rupandehi | 5 | 41–42 |
| Kapilbastu | 3 | 39 |
| Mustang | 1 | 30 |
| Myagdi | 1 | 30 |
| Baglung | 2 | 32 |
| Parbat | 1 | 30 |
| Rukum East | 1 | 36 |
| Rolpa | 1 | 35–36 |
| Pyuthan | 1 | 35 |
| Salyan | 1 | 44 |
| Dang | 3 | 39–40 |
| Dolpa | 1 | 43 |
| Mugu | 1 | 44 |
| Jumla | 1 | 43 |
| Kalikot | 1 | 43 |
| Humla | 1 | 44 |
| Jajarkot | 1 | 44 |
| Dailekh | 2 | 45–46 |
| Surkhet | 2 | 45 |
| Banke | 3 | 40–41 |
| Bardiya | 2 | 38 |
| Bajura | 1 | 47 |
| Achham | 2 | 48–49 |
| Bajhang | 1 | 46 |
| Doti | 1 | 47 |
| Kailali | 5 | 50–51 |
| Darchula | 1 | 48 |
| Baitadi | 1 | 48 |
| Dadeldhura | 1 | 47 |
| Kanchanpur | 3 | 49 |
| Nawalparasi West | 2 | 37–38 |
| Rukum West | 1 | 45 |
