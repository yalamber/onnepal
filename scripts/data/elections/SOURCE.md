# Nepal election results from the Election Commission (fetched 14 December 2026)

All figures are the Election Commission of Nepal's (ECN). No licence is stated anywhere we looked (result.election.gov.np pages and scripts, election.gov.np). election.gov.np/robots.txt allows everything; result.election.gov.np has no robots.txt (404). Fetched at one request a second or slower as `OnNepalBot/1.0 (+https://onnepal.com)`; nothing was refused (one connection-refused error, retried successfully).

Fields ending `_en` for district, province and local-level type, and `district_slug`, are added by OnNepal (district names from OnNepal's own district table). Everything else is the EC's, in its own spelling (runs of spaces collapsed).

## hor2026-fptp.json — House of Representatives, first past the post, 21 Falgun 2082 (5 March 2026)

Source: result.election.gov.np's results map page (`/MapElectionResult2082.aspx`) loads
`https://result.election.gov.np/Handlers/SecureJson.ashx?file=JSONFiles/Election2082/HOR/FPTP/HOR-<districtId>-<n>.json`
with lookups `.../Election2082/Local/Lookup/{states,districts}.json` and `.../Election2082/HOR/Lookup/constituencies.json`.
The handler answers only with the session's `CsrfToken` cookie echoed in an `X-CSRF-Token` header and a Referer from the site (403 otherwise). This is the "undocumented endpoint". A single file with every candidate, `.../SecureJson.ashx?file=JSONFiles/ElectionResultCentral2082.txt` (3,405 rows), matches the per-constituency files exactly (candidate id and votes).

165 constituencies, 3,405 candidates, exactly one `elected` each. Per constituency: province_id/ne/en, ec_district_id, district_ne/en/slug, number, name_ne/name_en ("Kathmandu-1"), total_votes_valid (sum of candidates' votes; the EC file has no turnout or invalid count for FPTP), candidates[].
Per candidate: ec_candidate_id, name_ne, party_ne, ec_party_id, symbol_ne, ec_symbol_id, votes, rank, elected, gender_ne, age, dob_bs, qualification_ne, institution_ne, address_ne, citizenship_district_ne, experience_ne, other_details_ne.
No English names: the EC gives candidate and party names in Nepali only for 2082. Left out: photos, and the father's and spouse's names the EC also publishes.
Seats by province: Koshi 28, Madhesh 32, Bagmati 33, Gandaki 18, Lumbini 26, Karnali 12, Sudurpashchim 16.
Lookup quirk: constituencies.json lists district 77 (Nawalparasi West) twice; de-duplicated.

## hor2026-pr.json — proportional representation

Votes: `.../SecureJson.ashx?file=JSONFiles/Election2082/Common/PRHoRPartyTop5.txt` (national, 57 parties) and `.../Election2082/HOR/PR/Province/<1-7>.json` (by province; they sum to the national total).
Seats: the results site does not publish them. They are from the EC's notice dated 2082/11/28, `https://election.gov.np/admin/public//storage/HOR 2082/PR/notice/1.pdf` (a scan; listed by the site's API at `https://election.gov.np/admin/public/api/resources/notice?lang=np&page=2`), typed by hand. Its votes for the six seated parties match the JSON exactly. It gives 11,280,617 votes cast and 10,835,025 valid (= the JSON sum).
Per party: party_ne, ec_symbol_id, pr_votes, pr_vote_share_pct (computed; equal to the notice's to 5 decimals), pr_seats, fptp_seats (from hor2026-fptp.json), total_seats, pr_votes_by_province. One extra row for independents (1 FPTP seat, no PR vote).
Totals: 110 PR + 165 FPTP = 275. RSP 57+125=182, NC 20+18=38, UML 16+9=25, NCP 9+8=17, Shram Sanskriti 4+3=7, RPP 4+1=5, independent 1.

## pa2022-fptp.json — provincial assemblies, first past the post, 4 Mangsir 2079 (20 November 2022)

Written by `python3 scripts/data/elections/fetch/fetch_pa.py` (run from the repository root; fetched 15 December 2026) from two static files, no token needed:
`https://result.election.gov.np/JSONFiles/ElectionResultState2079.txt` (every candidate, 3,225 rows; the file behind the site's `/ElectionResultState2079.aspx`) and `.../Election2079/Local/Lookup/districts.json`.
330 races (district, House constituency `CenterConstID`, half `SCConstID` 1 or 2), exactly one `Elected` each. Seats by province: Koshi 56, Madhesh 64, Bagmati 66, Gandaki 36, Lumbini 52, Karnali 24, Sudurpashchim 32.
Per constituency: province_id/en, ec_district_id, district_ne/en/slug, house_number, sub (A or B for the Commission's 1 and 2), name_en ("Taplejung 1(A)"), name_ne ("ताप्लेजुंग १(क)"), total_votes_valid (sum of the candidates' votes), candidates[].
Per candidate: ec_candidate_id, name_ne, party_ne, symbol_ne, votes, elected, gender_ne, age, qualification_ne. Not written: date of birth, address, citizenship district, father's and spouse's names.
The Commission marks some parties "(एकल चुनाव चिन्ह)" (stood on one symbol): kept in the raw file, dropped from the party name on the site.
Not in the results site: the 220 party-list members' names (none of election.gov.np's notices lists them either), and the provincial by-elections of 2081 and 2082. The provincial assemblies' own sites list their current members; in December 2026 only Koshi's (pradeshsabha.koshi.gov.np) and Gandaki's (pradeshsabha.gandaki.gov.np) answered.
Checks: Shalik Ram Jamkattel (Dhading 1(B), Maoist Centre) and Saroj Kumar Yadav (Bara 1(B), JSP), chief ministers of Bagmati and Madhesh after the election, are among the winners.

## local2022-heads.json — local elections, 30 Baisakh 2079 (13 May 2022)

Source: `/LocalElectionResult2079.aspx` loads plain static files (no token needed):
`https://result.election.gov.np/JSONFiles/Election2079/Local/<localBodyId>.json` (all posts for one local level), with `.../Election2079/Local/Lookup/{states,districts,localbodies}.json` and `.../Election2079/Local/VdcPost.json` (which posts each level has).
753 local levels: 6 metropolitan, 11 sub-metropolitan, 276 municipalities (mayor + deputy mayor: 293) and 460 rural municipalities (chair + vice chair). 1,506 posts, 10,457 candidates, exactly one winner per post.
Per level: ec_local_body_id, name_ne, type_ne/type_en, ec_district_id, district_ne/en/slug, province_id/ne/en, wards (count), posts[]: post (mayor, deputy_mayor, chair, vice_chair), post_ne, winner (name_ne), candidates[].
Per candidate: ec_candidate_id, name_ne, name_en (the EC's romanisation, present for all), party_ne, party_en (EC's; missing for 1,752 candidates of parties the EC gave no English name, e.g. Janata Samajbadi Party, Janamat, Loktantrik Samajbadi), ec_party_id, symbol_ne, votes, elected, unopposed, remarks_ne, gender_ne, age.
`elected` covers the EC's "निर्वाचित/Elected" and "निर्विरोध/Unopposed"; unopposed winners have 0 votes as the EC gives them (7 heads).
Local level names are in Nepali only (the EC's lookup has no English); one is misspelt by the EC ("प्रसौनी गाउँपालिक", id 5878), kept as given.

## local2022-ward-chairs.json — ward chairs (वडा अध्यक्ष)

Same files. 6,743 wards (the official count), each with candidates (same fields) and winner. Ward members (posts 6–8) are in the raw files but not extracted.
VdcPost.json disagrees with the results in two places: it lists a ward 6 for Nechasalyan (id 5107) that has no results, and omits ward 11 of Solu Dudhkunda (5111), which does; the results' own wards are used.

## Checks
- Counts: 165 constituencies; 110+165=275 seats; 753 local levels; 6,743 wards.
- 2026: Jhapa-5 Balendra Shah 68,348 v K.P. Sharma Oli 18,734 and Sarlahi-4 Amresh Kumar Singh 35,688 v Gagan Thapa 22,831 match news reports (Kathmandu Post, Himalayan Times). PR votes match Wikipedia's for five of six seated parties; Wikipedia has Shram Sanskriti 385,856, the EC JSON and notice 385,902. PR seats match news reports (57/20/16/9/4/4).
- 2022: Kathmandu mayor Balendra Shah (independent) 61,767; mayors/chairs by party NC 329, UML 206, Maoist Centre 121, JSP 30, Unified Socialist 20, LSP 16, independents 13, RPP 4 — the figures widely reported after the election.

Scripts: `scripts/` (fetch_*.py, build_*.py). Raw EC files: `raw/`.
