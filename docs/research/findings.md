# Research findings: restaurant queue, ordering, kitchen and digitisation

Source numbers refer to [`sources.md`](sources.md). Research date: 2026-12-11.

**We have NO primary stakeholder research.** No interviews, surveys or site visits were done. Industry and academic sources stand in for primary research. They describe restaurants in general, mostly in the US, and sometimes in India. Every "pain point" below is an industry-level finding, not an observed pain at a named customer.

Conventions: `[S#, trust]` tags. Figures are quoted as the source gives them. **(India)** marks Indian evidence. "Note" marks the team's own comment. "Assumption" marks unsourced items that must be validated.

## 1. Business landscape (G1)

- NRAI's India Food Services Report 2024 puts the sector at "Rs 5,69,487 crores as of FY24" and Rs 7,76,511 crore by FY28, 8.1% CAGR overall and 13.2% for the organised segment. (India) [S12, reputable secondary]
- It is "1.9 per cent" of GDP, "second largest employer with 85.5 lakh people", and Rs 33.81 thousand crore in tax in 2024. (India) [S13, reputable secondary]
- NRAI's homepage says "valued 5.69 Lakh Crore" and "500000+ restaurants", but another banner reads "INR 5.0 L CR" with no year. Note: treat the outlet count as indicative. [S11, primary]
- Redseer via IBEF (10 Jul 2026): FY26 Rs 7,95,330 crore (US$90bn), FY31 Rs 14,28,150 crore (US$150bn). Organised brands are "45-50% of the overall market". Online share rises "from 11% in FY26 to 18% by FY31". (India) [S15, reputable secondary] Note: NRAI and Redseer definitions differ, so do not mix them in one table.
- Swiggy-Kearney "How India Eats" 2025: "USD 120-125 billion by 2030". Pre-booked tables are "growing seven times faster than walk-ins". Dining-out growth beyond the top 8 cities is "2x". (India) [S16, reputable secondary; interested party]
- Grant Thornton (160+ operators, 50+ cities): "nearly 94% of restaurant operators plan to expand in smaller cities". About 78% expect breakeven within 2 years. (India) [S14, reputable secondary]
- 77 of 104 Mumbai owners say they have "fully integrated" advanced technology, 26 partially and 1 not at all. (India) [S18, reputable secondary; thesis, Mumbai only]
- US pre-tax margins are 3-5%. Menu prices are up "more than 28%" since Feb 2020 to hold "an average 5% profit margin". Note: US figure; no Indian margin source opened. [S9, primary]
- "Close to 60% of operators face shortages in both kitchen and service staff." (India) [S14]
- 76% of US operators say tech gives a competitive edge. "Only 13%" think they are leading-edge, 23% lagging, 64% mainstream. [S10, primary]
- A vendor survey of 300+ Indian operators: "80% ... agreed that deploying technology was important" (COVID-era). (India) [S17, weak]
- Not found, evidence needed: organised vs unorganised outlet share, Indian dine-in vs delivery split for full service, typical Indian outlet P&L.

## 2. Stakeholder pain points (G2)

### 2.1 Diners

- 48% of frequent patrons found waiting for a table "the most stressful part of full-service dining" (Harris 2003, via trade press). US. [S31, reputable secondary]
- "Customers typically wait about 21 minutes before getting a seat" (200 casual restaurants, range 6 to 50 minutes). US. [S31]
- Longer waits at a popular Indian restaurant were linked to reneging, longer return times and shorter meals (94,404 customers). (India) [S20, peer-reviewed]
- Perceived wasted time, control, boredom and neglect mediate perceived wait and satisfaction. Filled time lowers boredom. Waits tested were up to ten minutes. [S21, peer-reviewed]
- US adults rate wait time for food, drinks and the check at 46% (full service, all adults) and 57% (quick service). Note: column attribution from text extraction; confirm in the PDF. [S9, primary]
- 57% of 131 surveyed adults "would never pick a restaurant for business purposes if it did not accept reservations". US, 2007, small sample. [S31]
- US full-service diners: 63% would order via a smartphone app, 48% via QR, 59% would use a QR menu. 65% of limited-service customers would use a kiosk. Boomers are least likely to use QR. US. [S10, primary]

### 2.2 Front-of-house staff

- Staff shortage: "Close to 60% of operators face shortages in both kitchen and service staff." (India) [S14]
- Tabletop tech "helps low-ability waiters improve more than high-ability waiters" and "does not change staffing levels". US. [S24, peer-reviewed]
- Workers "perceive technology that reduces human interaction as a threat to their core professional identity" (25-worker study, summarised). [S28, peer-reviewed]
- Only 15% of US operators say tech "made it easier to recruit or retain employees". 13% say tech eliminated any jobs. "74% say technology integration ... will augment rather than replace human labor." [S9, primary]

### 2.3 Kitchen

- Fixed per-restaurant prep estimates (example: 25 minutes for every order) were replaced at Uber Eats by an ML model using order size, time of day and recent averages. [S34, reputable secondary]
- "About three-quarters of the restaurants prepare 10-20% more food than they need". Only 18% have a full disposal policy. Several owners say they can forecast by day of week. (India) 63 owners and managers, self-reported. [S27, peer-reviewed]
- KDS ticket-time effect: no independent measurement found. Not found, evidence needed.

### 2.4 Owner / manager

- "20% of reservation holders do not show up" without a no-show fee (US single-restaurant case). [S32, reputable secondary]
- No-show rate of "3% to 15%" for one studied restaurant. [S23, reputable secondary]
- OpenTable's claimed "60% reduction in no-shows" from deposits. UK, platform self-report. [S33, weak]
- Mumbai owners scored "maintenance and technical issues" 4.36 and customer acceptance 4.34, above implementation cost 4.19. The thesis is internally inconsistent on which is the main barrier. (India) [S18]
- Diners' view of no-show controls (US online survey): "table-holding policies and credit card guarantees" were the most acceptable and fairest of five policies; "short-show policies were considered to be the least understandable and acceptable"; customers more familiar with a policy found it more acceptable. [S22, reputable secondary] Note: abstract only; US, not India.
- Thin margins mean labour or food-cost swings are material. [S9]
- Not found, evidence needed: India diner wait tolerance by format, India front-of-house time studies, kiosk queue-joining evidence in India, and primary interviews.

## 3. AS-IS inefficiencies and bottlenecks (G3)

- "Eliminating waiting would raise total restaurant revenue by nearly 15%". Flexible seating rules add "up to 7.5%". 20% more capacity "could raise revenue by 7.7%". (India) Simulation, one restaurant. [S20, peer-reviewed]
- Note: reneging, return time and meal duration all respond to waiting, so an invisible queue has a measurable cost. This is the team's inference from the abstract.
- Assumption: that the S21 finding (filled time lowers perceived wait) extends to a phone-based queue position and estimate.
- Table-turn evidence from one US dinner house (Chevys Arrowhead, 230 seats): in the ten "hot" hours average seat occupancy was "50 percent", average check $12.73 and average dining time "fifty-three minutes". Segment means were pre-process about nine minutes, production about eleven and a half, in-process nearly twenty-three, post-process around ten, and between-customer processes about four. The author concluded that "much of the slack was found in the processes that occurred before and after the actual dining period". [S26, peer-reviewed] Note: a 2004 US case, used here for its measurement method (RevPASH = seat occupancy multiplied by average check; time segments), not as an Indian benchmark.
- Reservations lift sales on slow nights but create no-show losses on busy nights. [S23]
- Fixed prep estimates ignore order size and kitchen load. [S34]
- Over-production and unmanaged disposal. (India) [S27]
- Global food waste in 2022 was 1.05 billion tonnes. Households 631 million tonnes (up to 60%), food service 290 million tonnes, retail 131 million tonnes. "19 per cent of food available to consumers was lost overall". [S5, reputable secondary; S6 confirms]
- India has only subnational household estimates, with "substantial variance". (India) [S7, reputable secondary]
- A vendor claim of "30-40%" of prepared food never reaching the plate, and "11.9 million tonnes" food-service waste attributed to UNEP, has no traceable citation. Do not use. [S36, weak]
- Not found, evidence needed: measured queue time, abandonment, table turn and ticket time at Indian restaurants beyond S20, and the UNEP India food-service figure.

## 4. Alternatives and comparable products with pricing (G4 / G6)

List prices from vendors' own pages on 2026-12-11. They are not quotes.

| Option | Published price | Notes | Source |
|---|---|---|---|
| Petpooja Base | INR 12,000 | Ex-tax, billing period unstated. Cloud billing, inventory, unlimited users. | [S37] |
| Petpooja Ops Manager Growth | INR 20,000 | Adds QR ordering, KDS, token management. No reservations or kiosk. | [S37] |
| Petpooja Ops Manager Scale | INR 30,000 | Adds reservations, kiosk, 1,000 e-invoice credits. | [S37] |
| Petpooja Marketing Manager | INR 10,000 / 20,000 / 30,000 | CRM, with loyalty on Core. | [S37] |
| Restroworks (ex-Posist) | Not published, quote only | | [S42] |
| DotPe, Toast, Yelp Guest Manager, Eatsure | Not found, evidence needed | Pages blocked, 404, or not comparable. | n/a |
| Waitwhile | Free (50 visits/mo); from US$31; from US$55; Enterprise custom | Queue and booking only. API on the Business plan. | [S40] |
| Square for Restaurants | US$0 / US$49 / US$149 per month | In-person 2.6% to 2.4% + 15c. Per-device software subscriptions, re-checked on the page: KDS app US$30 per month (Plus) or US$20 (Premium); Kiosk US$99 per month; Kiosk Lite US$50 (Plus) or US$30 (Premium). These are subscriptions, not hardware purchase prices; no hardware prices appear on the page. | [S39] |
| TouchBistro | From US$69 per month (hardware extra); US$119 per month (hardware included) | KDS, reservations and loyalty are add-ons, by quote. | [S41] |
| Power Apps Premium | US$20 per user per month (US$12 at 2,000+ seats); per app US$5 per user per app per month; Power Automate US$15 per user per month | Dataverse US$40 per GB per month. | [S43, S44] |
| Zoho Creator | INR 720 / 1,800 / 2,220 per user per month, monthly billing | Standard allows 1 application. | [S45] |
| AppSheet | US$5 / 10 / 20 per user per month | 2,500 rows per database on Starter and Core. | [S46] |
| Custom build | No unit price found | Team time and hosting. | n/a |

Trade-offs:

- Petpooja Growth lacks reservations and kiosk. Square charges a per-device monthly subscription for KDS and kiosk. [S37, S39]
- Waitwhile covers queue and booking only. [S40]
- Low-code is priced per user, and diners are anonymous. Note: "poor fit" is the team's inference.
- No authoritative build-vs-buy cost source was found. Frame this trade-off as team judgement. Evidence needed.
- Petpooja prices are "indicative and subject to change". [S37] A competing vendor's blog reproduces the base, Growth and Scale figures but says the billing period and whether pricing is per outlet are unconfirmed, so ask Petpooja for a written quote before budgeting. [S38, weak]

## 5. Technology options (G6 / G7)

- Tabletop devices: "approximately 1%" sales per check, "close to 10%" shorter meals, "approximately 11%" sales per minute. The working-paper figures were 2.91% and 9.74%; use the final figures. [S24, S25]
- QR or kiosk effect on order value: no peer-reviewed evidence found. Evidence needed.
- Ridge regression: penalty strength alpha controls shrinkage; coefficients become "more robust to collinearity and ill-conditioning". RidgeCV picks alpha by cross-validation. Standardise features. [S30, primary]
- Platform-scale prep-time ML uses XGBoost with past-week and last-10-minute averages, time of day, day of week, order size and menu embeddings. [S34] Note: that a ridge model fits a one-restaurant data volume is the team's judgement, not sourced.
- Razorpay: 2% platform fee on standard UPI, cards and netbanking, plus 18% GST on the fee (about 2.36%). "Bank MDR on standard bank-to-bank UPI is zero." (India) [S47]
- RBI: PAs "shall ensure that infrastructure of the merchants is compliant with security standards like PCI-DSS and PCI-SSF". "Customer card credentials shall not be stored within the database or the server accessed by the merchant." (India) [S3, primary]
- NPCI UPI statistics: not retrieved. Evidence needed.

## 6. Gen-AI and ML in restaurant operations (G8)

- Prediction is the proven use case, but no accuracy metrics were disclosed. [S34]
- Deloitte commentary: AI can "forecast inventory and demand". Its only figure is general ("improved operational efficiency and productivity (34%)"). [S19, reputable secondary]
- A 2026 preprint reports "R2 of 0.817" against a target built from assumptions, and the authors say it is not validated against measured waste. Note: a caution for DineFlow's seed-data evaluation. [S29, weak]
- Acceptance decides outcomes. Position AI as "intelligence amplifiers rather than automation tools" and involve frontline staff. [S28]
- 74% of US operators say tech will "augment rather than replace" labour. [S9]
- Not found, evidence needed: restaurant-specific LLM benefit evidence, and a published accuracy benchmark for ridge prep-time models.

## 7. Benefits and KPIs (G9)

- Waiting removal: "nearly 15%" revenue in a simulation (upper bound). (India) [S20]
- Throughput: about 10% shorter meals, about 1% larger checks, about 11% more sales per minute. [S24]
- Food waste: 7:1 benefit-cost ratio. 76% of sites recouped within a year and 89% within two. Average waste fell 26% in 12 months and 58% over three years. [S8]
- Loyalty: 52% of US restaurants have a program, and 70% of those say it boosted traffic in 2024. 54% of QSR customers "gravitate toward places where they are loyalty members". [S9] A vendor study says loyalty is "much weaker at growing total spend". [S35, weak] Note: the sources conflict on spend, so assume a traffic benefit only.
- Operators: "7 in 10 say their restaurant became more efficient and productive"; 3 in 10 say employee satisfaction or training improved. [S9]
- Candidate KPIs (Assumption: the team's proposals):
  - quoted vs actual wait, and abandonment rate [S20]
  - meal duration and sales per available seat-hour [S24, S26]
  - no-show rate [S23, S32]
  - prep-time MAE per dish [S34]
  - waste and food-cost % [S8]
  - loyalty repeat rate [S9]
  - QR/kiosk order share [S10]
- Not found, evidence needed: Indian queue-abandonment or table-turn benchmarks, and an independent KDS ticket-time reduction.

## 8. Costs (G9)

- Software list prices: Petpooja INR 12,000–30,000 (ex-tax, period unstated), Square US$49–149 per month, Waitwhile US$31–55 per month. [S37, S39, S40]
- Hardware (vendor POS plans): TouchBistro's POS plan says hardware is "Required, not included"; Square's page lists no hardware purchase prices. [S41, S39]
- Hosting for a custom build (list prices on the vendors' own pages, USD, 2026-12-11; GST and any region-specific uplift not shown):
  - DigitalOcean Droplets: US$4.00 per month (1 vCPU, 512 MiB, 10 GiB SSD), US$6.00 (1 vCPU, 1 GiB, 25 GiB), US$12.00 (1 vCPU, 2 GiB, 50 GiB), US$18.00 (2 vCPU, 2 GiB, 60 GiB). The page states a Bangalore datacenter exists but gives no region-specific price. [S48, primary-vendor-price]
  - Amazon Lightsail Linux instance: US$5 per month (0.5 GB memory, 2 vCPUs, 20 GB SSD, 1 TB transfer) or US$3.50 (IPv6 only). The Mumbai region includes "half the data transfer allowances". [S50, primary-vendor-price]
  - Managed database: DigitalOcean managed PostgreSQL single node "from $15.00/month" (1 GiB RAM); high availability from US$30.00 per month. Bangalore support for managed databases is not stated on the page. [S49, primary-vendor-price] Amazon Lightsail's cheapest managed database is US$15 per month (1 GB memory, 1 core, 40 GB SSD, 100 GB transfer); the page does not name the engine. [S50]
  - Note: DineFlow currently persists to a JSON file (`data/demo-db.json`), so a managed database is a production option, not a current need. Whether a production deployment needs one is the team's decision.
- Hardware for a guest-facing or staff device (India, INR):
  - Tablet: Samsung India lists the Galaxy Tab A11+ "starting at ₹ 31999 with instant bank discount" (limited-period offer including a ₹2,000 bank discount). No base-variant Galaxy Tab A11 price could be read from the page. [S51, primary-vendor-price]
  - Thermal receipt printer: an Indian B2B retailer lists the Epson TM-T82X-461 (USB + Serial) at ₹20,059 "(Incl. of all taxes)", shown as "₹16,999 + 18% GST". [S52, reputable secondary (retailer)]
  - Kiosk-class hardware (enclosure, touch screen) price: Not found, evidence needed.
- Payments: Razorpay 2% plus GST. Square 2.4–2.6% + 15c. [S47, S39]
- Low-code licences: Power Apps US$20 per user per month; Zoho INR 720–2,220; AppSheet US$5–20. [S43–S46]
- Waste programme costs are small relative to return, at 7:1. [S8]
- Training and change management: no quantified figure found. [S28, S18]
- Custom-dev labour and ongoing maintenance costs: Not found, evidence needed. State team hours as an Assumption.

## 9. Risks and compliance (G9)

- DPDP Rules notified 14 Nov 2025, with an "eighteen-month period for phased compliance". [S1, primary]
- A "separate consent notice" with a stated purpose. Consent can be withdrawn "at any time". Rights requests are answered within "a maximum of ninety days". [S1]
- Breach: inform affected individuals "without delay", in plain language, with contacts. [S1, primary] A 72-hour window was seen only in secondary summaries and is not verified.
- Maximum penalties: INR 250 crore for security safeguards, INR 200 crore for breach notification and children's obligations, INR 50 crore for other violations. [S1] The Schedule transcription matches, and adds INR 150 crore for Significant Data Fiduciaries. [S4, weak]
- Children: "verifiable consent from a parent or guardian is required", except for essential services. [S1]
- Data Protection Board of four members. Appeals go to TDSAT. [S1]
- Note: DineFlow holds phone and loyalty data, so the restaurant is a Data Fiduciary (or DineFlow a processor). Classification not researched. Evidence needed (legal advice).
- RBI PA Direction: PCI-DSS review at merchant onboarding, no merchant card-data storage, PA net worth INR 15 crore rising to INR 25 crore. [S3] Note: the duty falls on the PA, but DineFlow must never store card data and should use a licensed PA.
- PCI SAQ eligibility for a redirect-only merchant: not verified. Evidence needed.
- FSSAI order effective 01.04.2026: registration up to Rs. 1.5 crore, State licence above Rs. 1.5 crore up to Rs. 50 crore, Central licence above Rs. 50 crore. [S2, primary] Note: applies to the restaurant, not to DineFlow. No FSSAI rule on queue or order software found.
- Adoption risk: "60-70%" failure claim [S28, unsourced in abstract]. Boomers least likely to use QR. [S10] Mumbai owners call customer acceptance "a considerable challenge". (India) [S18]
- Model risk: prep-time labels are hard to observe (Uber infers them). [S34] Evaluate on observed cook times, not seed data. [S29]

## Gaps / evidence still needed

1. Primary stakeholder research (interviews of diners, hosts, kitchen and owner).
2. Indian queue, abandonment, table-turn and no-show benchmarks for dine-in.
3. Independent KDS ticket-time evidence.
4. QR and kiosk effect on order value and labour in India.
5. UNEP India food-service waste figure.
6. Toast, Yelp, DotPe and Eatsure pricing.
7. Build vs buy vs low-code total-cost benchmarks and custom-development labour cost. (Entry-level hosting, one tablet and one printer list price are now in section 8; kiosk-class hardware price is still missing.)
8. NRAI India Food Services Report primary text.
9. NPCI UPI stats and PCI SAQ eligibility.
10. DPDP Gazette text, the breach window, and the restaurant's Data Fiduciary status.
11. Peer-reviewed loyalty effect on spend.
12. Indian restaurant staff attrition figure from a source actually opened.
13. Restaurant-specific, independently validated Gen-AI evidence.
