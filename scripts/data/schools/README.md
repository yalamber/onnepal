# Schools: where each figure comes from

Transcribed 14 December 2026 from the Center for Education and Human Resource Development's Flash I reports; read by `scripts/data/build-schools.ts`. No licence is stated on them; the owner decided to use them, credited. Every figure is as printed unless marked computed.


### Sources

Center for Education and Human Resource Development (CEHRD), Ministry of Education, Science and Technology. "School year 2082" means the academic year beginning in Baisakh 2082 (= 2025/26 AD). Report pages on cehrd.gov.np, then the PDF:

| School year | Report page | PDF | PDF created |
|---|---|---|---|
| 2075 (2018/19) | https://cehrd.gov.np/content/15382/ | https://giwmscdnone.gov.np/media/pdf_upload/media_file-17-654490168_mcobnyi.pdf | 19 May 2020 |
| 2076 (2019/20) | https://cehrd.gov.np/content/15374/ | annex only, https://giwmscdntwo.gov.np/media/files/Flash%20Innex%20I%20Flash%20report%202019-020_63ixnyl.pdf — **server sent an empty reply on two tries; not obtained** | – |
| 2077 (2020/21) | https://cehrd.gov.np/content/15376/ | https://giwmscdnone.gov.np/media/pdf_upload/media_file-17-1312592262_akuwdxv.pdf | 12 Jun 2022 |
| 2078 (2021/22) | https://cehrd.gov.np/content/15378/ | https://giwmscdnone.gov.np/media/pdf_upload/media_file-17-660147103_1bzekww.pdf (1,168 pages, with annexes) | 21 Jun 2023 |
| 2079 (2022/23) | https://cehrd.gov.np/content/15379/ | https://giwmscdnone.gov.np/media/pdf_upload/media_file-17-1330449615_icef4p6.pdf | 5 Oct 2023 |
| 2080 (2023/24) | https://cehrd.gov.np/content/15380/ | https://giwmscdnone.gov.np/media/pdf_upload/media_file-17-428622471_nizhbxl.pdf | 3 Jun 2024 |
| 2081 (2024/25) | https://cehrd.gov.np/content/14179/ | https://giwmscdnone.gov.np/media/pdf_upload/Flash%201%20Report%202081%20(2024)_hzq1zgz.pdf | 13 May 2025 |
| 2082 (2025/26, latest) | https://cehrd.gov.np/content/15831/ | https://giwmscdnone.gov.np/media/pdf_upload/Flash%201%20Report%202082_zopasfi.pdf | 8 Jul 2026 |

The old CEHRD site (old.cehrd.gov.np), where earlier reports and annexes lived, refused connections.

### `schools-by-province.csv` (1,588 rows, long format)

Columns: `school_year_bs`, `school_year_ad`, `province` (today's names; Province 1 = Koshi, Province 2 = Madhesh, Province 3 = Bagmati, Province 5 = Lumbini, Far Western = Sudurpashchim, and "Nepal" for the report's own national row), `province_as_printed`, `measure` (`schools`, `students`, `teachers`), `level`, `school_type`, `sex`, `value` (count), `table`, `pdf_page` (page of the PDF file where the table starts, not the printed folio).

Where each year's figures come from:

| Year | Schools | ECED/PPE children | Basic 1–5, 6–8, 1–8 | Secondary 9–10, 11–12, 9–12 | Teachers (all school types) |
|---|---|---|---|---|---|
| 2075 | Table 11 (p. 33) | Table 2 (p. 24) | Table 13 (p. 35), by province | Table 16 (p. 38), by province | Table 28 (p. 54), Table 29 (p. 55): female and total; provinces' 1–8 and 9–12 are the sum of the two levels (marked computed) |
| 2077 | Table 3.2 (p. 43) | Table 2.2 (p. 30) | Table 3.7 (p. 48), by province | Table 3.32 (p. 78), by province | Table 3.25 (p. 72), basic only |
| 2078 | Table 3.1 (p. 31) | Table 2.2 (p. 24) | Table 4.1 (p. 35) 1–8 by province; 1–5 and 6–8 national only (Table 4.2) | Table 5.1 (p. 46) 9–12 by province; 9–10 and 11–12 national only (Table 5.2) | not given as one table |
| 2079 | Table 3.1 (p. 27) | Table 2.2 (p. 19) | Table 4.1 (p. 32); 4.2 national | Table 5.1 (p. 46); 5.2 national | not given as one table |
| 2080 | Table 3.1 (p. 30) | Table 2.3 (p. 22) | Table 4.1 (p. 35); 4.2 national | Table 5.1 (p. 50); 5.2 national | not given as one table |
| 2081 | Table 3.1 (p. 38) | Table 2.2 (p. 29) | Table 4.1 (p. 44); 4.2 national | Table 5.1 (p. 60); 5.2 national | Table 6.7 (basic), 6.13 (secondary), by sex |
| 2082 | Table 3.1 (p. 30) | Table 2.2 (p. 25) | Table 4.1 (p. 36); 4.2 national | Table 5.1 (p. 49); 5.2 national | not given as one table (see problems) |

- Schools: `community (incl. religious)`, `institutional`, `all`; 2081 and 2082 also give `religious (part of community)`. 2081's own table puts religious schools in a column apart from community; they were added back (marked computed) so the column means the same in every year. Schools are counted as units (a school teaching grades 1–12 is one school).
- Students: by sex (girls, boys, total), all school types; ECED also by community/institutional.
- Teachers: "female/male/total" as printed (2077 prints them under "Girls/Boys").

### `schools-by-district.csv` (77 rows, school year 2078 = 2021/22)

The latest Flash I report that includes district figures is **2078**: its Annex 2.1 (PDF pp. 232–234) gives schools by district, community and institutional, each split by the highest grade taught (up to 5, up to 8, basic total, up to 10, up to 12, secondary total). The 2079–2082 reports refer to annexes that are not in the published PDFs and were not found on the site. District names are as printed: "Nawalpur" (Gandaki) is Nawalparasi East and "Nawalparasi" (Lumbini) is Nawalparasi West; "Rukum Paschim"/"Rukum Purba" are West/East Rukum.

### Checks and outcomes

- For every table: the seven provinces add to the report's national row (all columns): **passed in all tables**. Girls + boys = total and community + institutional = total: passed except as listed below. Levels add up (1–5 + 6–8 = 1–8, 9–10 + 11–12 = 9–12): passed.
- Districts: the 77 districts add exactly to 2078 Table 3.1 for each province and for Nepal (34,816 schools; 27,890 community; 6,926 institutional); within each district, community + institutional = total and basic + secondary = total.
- Year to year: the 2082 report's statements about the previous year (35,447 schools; 27,298 community incl. religious; 1,832,140 students in grades 6–8; 1,663,740 in 9–12) match the 2081 tables.
- Problems found in the reports, kept as printed:
  - 2077 Table 3.2: community + institutional ≠ total in every province (Nepal: 28,833 + 6,733 = 35,566 against 35,674 printed).
  - 2079 Table 5.1 (secondary): girls + boys is 5–11 short of the total in each province (Nepal 43 short); probably students of another gender counted only in the total. Not stated.
  - 2075: Table B gives 631,634 students in grades 11–12; Table 16 gives 631,536.
  - 2078: grades 11–12 are 690,802 in Table 5.2 but 690,103 in Table 5.3.
  - 2082 Table 6.4 (teachers in institutional schools) repeats other years' figures: its grade 1–5 and 6–8 columns are identical to 2081's, and its grade 1–8 column is identical, number for number, to 2077 Table 3.25's institutional teachers (and is not the sum of its own 1–5 and 6–8). For that reason no 2082 teacher figures were taken.
  - Teacher counts are not comparable across years: 2075/2077 count every teacher reported in all school types (201,296 at grades 1–5 in 2077), while 2081's Table 6.7 gives 157,456 at grades 1–5. The reports' categories (approved posts, Rahat, local/provincial grants, private and volunteer, institutional) change from year to year.
  - ECED enrolment swings (1,130,521 in 2077, 1,010,195 in 2078, 1,208,425 in 2079) are as printed.

### Gaps

- 2076 (2019/20): no report obtained (only an annex is linked, and its server did not answer).
- 2078–2082: grades 1–5/6–8 and 9–10/11–12 are given by province only in annexes not published; only national splits are included.
- Teachers: none for 2078–2080 and 2082 (no all-types table, or unreliable); 2077 basic only.
- District school counts: 2078 only.
