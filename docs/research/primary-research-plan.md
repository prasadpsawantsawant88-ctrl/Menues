# Primary research plan (proposal)

Status: **proposal only. No interviews, observations or surveys have been done, and this file contains no results.** Every sample size, duration and sampling rule below is a proposal for the team to confirm. Owners and dates are "TBD by team".

Why this plan exists: `findings.md` states that DineFlow has no primary stakeholder research, and the guidelines (point 2, "Engage with stakeholders") ask for it. This plan turns the Assumption and "Evidence needed" items in `findings.md` into questions and measurements. Source numbers (S1, S26, and so on) refer to `sources.md`.

---

## 1. Items the research must resolve

Each item has an ID. Interview questions and observation measures below carry the same IDs, so every answer can be traced back to a gap in `findings.md`.

| ID | Item (as it stands in findings.md) | Where in findings.md | Status today |
|---|---|---|---|
| R1 | Observed pain points of diners, front-of-house, kitchen and owner at the target restaurant | Section 2 (all four groups); gap 1 | Industry-level evidence only |
| R2 | Real queue wait, quoted vs actual wait, and walk-away (abandonment) rate | Sections 2.1, 3; gap 2 | Only one Indian restaurant study [S20]; none for the target |
| R3 | Whether a phone-based queue position and estimate lowers perceived wait | Section 3 (Assumption on S21) | Assumption |
| R4 | Table turn time and seat occupancy by time segment | Sections 3, 7; gap 2 | US case only [S26] |
| R5 | Ticket time (order accepted to dish ready), prep-time variability, effect of kitchen display | Section 2.3; gap 3 | Not found, evidence needed |
| R6 | How prep times are estimated today, and what data exists to train and test the ridge model | Sections 5, 6 | Note: team judgement, no benchmark |
| R7 | Food over-production and waste practices at the target restaurant | Sections 2.3, 3; gap 5 | Mumbai interview study only [S27] |
| R8 | No-show behaviour and acceptable controls for reservations or queue slots | Section 2.4 | US evidence [S22, S23, S32] |
| R9 | Diner willingness to scan a QR code, order from a phone, and share a phone number; effect on order value | Sections 2.1, 5; gap 4 | US survey only [S10] |
| R10 | Staff attitude to the tools, training needs, and fear of job loss | Sections 2.2, 9 | US evidence [S9, S28] |
| R11 | Owner view on cost, budget, payback, current software spend and hardware | Sections 4, 8; gap 7 | Vendor list prices only |
| R12 | Which Candidate KPIs the owner would act on, and what baseline exists | Section 7 (Candidate KPIs, Assumption) | Assumption |
| R13 | Loyalty: current practice, member share, and what rewards the owner would fund | Section 7; gap 11 | US operator survey and a vendor study only |
| R14 | Data held today (phone numbers, orders), who accesses it, consent practice | Section 9 | Not researched |
| R15 | Payment mix (UPI, card, cash) and which payment aggregator the restaurant uses | Sections 5, 9; gap 9 | Not researched |
| R16 | Whether "low-code is a poor fit for anonymous diners" and the build-vs-buy view of the owner | Section 4 (Note, team inference) | Team inference |
| R17 | Legal classification of DineFlow and the restaurant under the DPDP Act | Section 9; gap 10 | Evidence needed (legal advice, not an interview topic) |

R17 cannot be answered by interviews. It needs legal advice and is listed so it is not forgotten.

---

## 2. Stakeholder groups and proposed sample

All sample sizes are **proposals**. They are sized to be feasible for a student team and are not statistically powered. The team should state this limitation in the PRD. Whether the results can be generalised beyond the sampled restaurant is a limitation the team must state, not assume.

| Group | Who | Proposed sample | Method | Items |
|---|---|---|---|---|
| Diners | Adult guests at the target restaurant, mix of first-time and repeat, solo and group, older and younger, QR users and non-users | 12 to 15 short interviews (10 minutes) plus a 6-question intercept survey for as many diners as the team can reach in the observation sessions (proposal: aim for 60 to 100) | Intercept interview and survey while waiting or after paying | R1, R2, R3, R8, R9, R13, R14 |
| Host / front-of-house | The person who keeps the waitlist, seats guests and takes calls; plus servers or cashiers | 3 to 4 | Semi-structured interview (20 to 30 minutes), ideally after observation | R1, R2, R4, R8, R10, R14 |
| Kitchen lead | Head chef or kitchen supervisor; one other line cook if possible | 2 to 3 | Semi-structured interview (20 to 30 minutes), plus a walk-through of how tickets are handled | R5, R6, R7, R10 |
| Owner / manager | Owner, general manager, or whoever signs off spend | 1 to 2 | Semi-structured interview (30 to 45 minutes) | R1, R7, R11, R12, R13, R14, R15, R16 |

Sampling notes:

- Include diners who do not use phones for ordering. [S10] reports that Boomers are the least likely to use QR codes (US data); an Indian sample may differ, which is why it is a question to ask.
- Do not interview or survey anyone under 18. The DPDP Rules require "verifiable consent from a parent or guardian" for a child's data [S1]; the simplest control is to exclude minors.
- Recruit staff with the owner's permission, and tell staff that taking part is voluntary and will not be reported to the owner by name. Staff may fear job loss from technology [S28]; ask this carefully and never record who said what in a form the owner can read.
- Selection bias: diners who agree to be interviewed are likely to be more patient than those who walked away. The abandonment measure in section 4 exists to cover those who left.
- If more than one restaurant is used, record them separately. Do not pool across restaurants without saying so.

---

## 3. Interview guides

Format: semi-structured. Ask the opening questions first, then the tagged questions. Probe with "can you give a recent example?" because examples are more reliable than opinions. The tag in brackets links each question to a section 1 item. Do not read the tags aloud. Do not lead: ask what happens, not whether the product would fix it.

### 3.1 Diners (10 minutes)

Opening: How often do you eat here, and who with? What did you do when you arrived today?

1. Today, how long did you wait to be seated? How long were you told you would wait? How did you feel about it? [R2, R3]
2. Think of a time you walked away from a restaurant because of the wait. How long had you waited, and what made you leave? What would have made you stay? [R2, R3]
3. While waiting, what did you do? What would have made the wait feel shorter (for example knowing your place in line, or a text when your table is ready)? [R3]
4. If you could see your place in the queue on your phone, would you use it? What would worry you about it? [R3, R9]
5. Would you scan a QR code at your table or at the door to see the menu or order? What would stop you? [R9]
6. Would you give your phone number to join a queue or a loyalty scheme? What would you want to know before you did? Who would you trust with it? [R9, R13, R14]
7. Do you usually order more, less or the same when you order yourself on a phone compared with telling a waiter? Why? [R9]
8. Have you booked a table and not turned up, or been told a booked table was released? What would be a fair rule for a missed booking? [R8]
9. Which loyalty offers have you used at restaurants? What would make you return more often? [R13]
10. What is the most annoying part of eating out here? [R1]

Close: age band (18 to 24, 25 to 34, 35 to 44, 45 to 54, 55+), how many people in the party, and whether they use UPI. Do not record name or number unless the diner separately agrees to a follow-up (section 5).

Survey version (6 questions, to run during observation, adults only): quoted wait, perceived wait (minutes), willing to use a phone queue (yes, no, unsure), willing to scan a QR to order (yes, no, unsure), would share a phone number for a queue update (yes, no, unsure), age band. No free-text field that could capture names.

### 3.2 Host / front-of-house (20 to 30 minutes)

Opening: Walk me through the last busy service, from the first guest arriving to the last table seated.

1. How do you keep the waitlist today (paper, phone, memory, software)? What goes wrong most often? [R1, R2]
2. How do you decide what wait time to quote? How accurate is it? What happens when it is wrong? [R2, R3]
3. How many parties walk away after hearing the wait? Do you count them? What do they say? [R2]
4. How do you handle no-shows, late arrivals and phone reservations? How long do you hold a table? [R8]
5. Which tasks take most of your time that a system could take over? Which tasks must stay with a person? [R1, R10]
6. How does the kitchen tell you when food will be ready, and how do you tell guests? [R5, R4]
7. How long does it take, on average, to clear and reset a table, and what slows it? [R4]
8. If a screen showed you the queue and expected seating time, what would you want it to show? What would you ignore? [R3, R10]
9. How were past systems introduced here (POS, billing)? What helped or hurt adoption? How much training did you get? [R10]
10. Do you worry the tools will replace your job or reduce tips? What would reassure you? [R10]
11. What guest data do you write down or save (names, numbers)? Who sees it? [R14]
12. How do guests pay, and what goes wrong at payment? [R15, R4]

### 3.3 Kitchen lead (20 to 30 minutes)

Opening: Take me through what happens to a ticket from the moment it arrives.

1. How do tickets reach the kitchen (paper, printer, screen, voice)? What gets lost or reordered? [R5]
2. How long does a typical dish take from order to ready? Which dishes vary most, and why (batch size, station, rush)? [R5, R6]
3. How do you decide when to start a dish for a table that has not been seated yet? [R6]
4. Do you record cook times anywhere? Could you let us time a sample of tickets? Would you share past records? [R5, R6]
5. How do you estimate how much to prepare each day? How often do you run out, and how often do you throw food away? [R7]
6. What happens to surplus or unsold food? Who decides? [R7]
7. What would you want a screen in the kitchen to show you? What would make you stop using it? [R5, R10]
8. If the system told you to start a dish at a time you disagree with, what should happen? [R6, R10]
9. How many staff are on each shift, and how hard is it to fill gaps? [R10]
10. What training have you had on new equipment or software, and what worked? [R10]

### 3.4 Owner / manager (30 to 45 minutes)

Opening: What are the three biggest problems in running this restaurant today?

1. How do waiting and walk-aways affect your sales? Do you have any numbers, or only an impression? [R1, R2]
2. Which of these would you want measured first: wait time, walk-away rate, table turn, ticket time, food waste, no-shows, repeat visits? What number would make you change how you run the restaurant? (Record the number the owner gives; do not suggest one.) [R12]
3. What software do you use now (POS, billing, inventory, loyalty), and what do you pay per month? How long have you used it? [R11, R16]
4. What have you tried before to fix waiting or kitchen delays, and what happened? [R1, R11]
5. If a tool like this were available, what would you be willing to pay, how, and over what period for it to pay back? What hardware do you already own (tablets, printers, screens)? [R11]
6. Would you rather subscribe to an existing product or have something built for you? What worries you about each? [R16]
7. How do you estimate daily food needs and manage waste? What does waste cost you in a typical month? [R7]
8. Do you run reservations, deposits or a no-show rule? How often do guests not turn up? [R8]
9. Do you run a loyalty scheme? How many members, and what do they get? [R13]
10. What guest data do you hold, where, and who has access? Have you ever lost or leaked any? [R14]
11. How are payments taken, and through which provider? [R15]
12. How would your staff react to a new system? Who would lead the change? [R10]
13. What would make you say no to this project? [R11, R16]

---

## 4. Time-and-motion observation protocol

Purpose: collect baseline numbers for R2, R4, R5 and R6 at the target restaurant. This replaces the missing Indian benchmarks listed in `findings.md` (gaps 2 and 3). All observation thresholds and sample sizes below are proposals.

### 4.1 Setup

- Get the owner's written permission and tell all staff on shift (section 5). Agree where observers may stand so they do not block service.
- Observers: two per session (proposal), one for the front door and queue, one for the kitchen pass and tables. Each uses a shared clock (phone time on the same network time) and a printed or spreadsheet recording sheet.
- Sessions (proposal): at least two weekday and two weekend service periods, covering both lunch and dinner peaks, and including one quieter period. State the exact dates and times in the study log. The team may extend sessions if data is thin.
- Pilot the sheets for one hour before real data collection. Fix definitions, then freeze them.

### 4.2 Definitions (freeze before data collection)

| Measure | Definition | Start event | End event |
|---|---|---|---|
| Queue wait (actual) | Time a party waits for a table | Party arrives and is noted by the host (or joins the queue) | Party is seated |
| Quoted wait | Time the host tells the party | Time the host states a wait | n/a (record the number as spoken) |
| Wait error | Actual minus quoted | n/a | n/a (computed) |
| Abandonment (walk-away) | Party leaves without being seated | Party noted as waiting, or party arrives and is told the wait | Party leaves; classify as before the quote (balk) or after joining (renege), with the wait so far |
| Ticket time | Order accepted to dish ready | Ticket received in the kitchen | Dish marked ready at the pass |
| Table turn time | Seat occupancy per party | Party is seated | Table is cleared and ready for the next party |
| Seat-time segments | Pre-process, production, in-process, post-process, between-customer, as defined in [S26] | See [S26] | See [S26] |
| Seat occupancy and RevPASH | Seat occupancy multiplied by average check, as defined in [S26] | Counted per hour | Counted per hour |

[S26] gives the segment structure and RevPASH definition from a US dinner-house study; the team should reuse that structure so results are comparable in method (not in value).

### 4.3 Recording sheet columns (one row per party or per ticket)

Front door: `session_id`, `party_id` (a running number, not a name), `party_size`, `arrival_time`, `quoted_wait_min`, `seated_time`, `left_time`, `outcome` (seated, balked, reneged), `wait_when_left_min`, `walk_in_or_booked`, `notes`.

Tables: `table_id`, `party_id`, `seated_time`, `order_taken_time`, `food_delivered_time`, `check_requested_time`, `payment_done_time`, `party_left_time`, `table_ready_time`.

Kitchen: `ticket_id`, `session_id`, `dish`, `qty_in_ticket`, `tickets_open_at_start`, `ticket_received_time`, `dish_ready_time`, `station`, `notes`.

No names, phone numbers or faces are recorded. A `party_id` is a counter that cannot identify a person.

### 4.4 Quality checks

- Both observers time the same 10 parties (proposal) at the start and compare. Resolve differences larger than the team's agreed tolerance (TBD by team) by tightening the definition.
- Mark any period where the restaurant was unusual (private event, power cut, short-staffed) in `notes`. Do not delete these rows.
- Count abandonment honestly. If an observer cannot tell whether a party left or went to the toilet, record "unclear" and report the unclear count.
- Store raw sheets and the cleaned file separately. Keep a study log of changes to definitions.

### 4.5 Outputs

For each group of sessions: median and spread of actual wait, quoted wait and wait error; share of parties that balked or reneged; median ticket time overall and by dish group; median table turn time and the segment split; seat occupancy and RevPASH by hour. Report sample counts next to every figure. Compare against the open items in `findings.md` and update the gaps list.

For the prep-time model (R6): kitchen timing rows are the only real labels for evaluation. Hold them out of any model fitting and use them only to score predictions, because training and scoring on the app's own seed data would repeat the mistake noted in `findings.md` section 9 (model risk).

---

## 5. Consent and data handling (DPDP-aware)

The team is collecting personal data in India, so the plan follows the principles in the DPDP Act and Rules as a design standard. Whether and when each obligation applies to a student research project is **not verified** (Evidence needed: ask the programme office or legal adviser). [S1] describes an eighteen-month phased compliance period from notification on 14 November 2025, and which obligations are in force today was not verified. The controls below cost little and are good practice either way.

What [S1] says and how the plan responds:

| Requirement in [S1] | Plan control |
|---|---|
| "Every Data Fiduciary must issue a separate consent notice that is clear and easy to understand" explaining the specific purpose | Use a one-page notice, separate from any other form, in plain language and in the language the participant prefers (English, Hindi or local). It states the purpose: research for an MBA project on queue and kitchen systems. |
| Individuals "may withdraw their consent at any time" | The notice says so, with a contact. If a person withdraws, delete their data within the response window below, and record the deletion in the study log. |
| Requests for access, correction, update or erasure answered within "a maximum of ninety days" | Commit to answering within a shorter, team-chosen period (TBD by team) and never longer than ninety days. |
| Data Fiduciaries must display contact information for queries | Name one team contact (TBD by team) on the notice. |
| Breach: inform affected individuals "without delay", in plain language, with what happened, impact, steps taken and contact details | Prepare a short breach message template. Name who sends it (TBD by team). |
| "Verifiable consent from a parent or guardian is required" for a child | Do not collect from anyone under 18. Ask age band first and stop if under 18. |
| Data minimisation and storage limitation (listed as principles in [S1]) | Collect only what a question needs. Delete raw notes and recordings after transcription (date TBD by team). |

Practical rules:

- **Consent first.** Read or show the notice, answer questions, and obtain a clear yes before any question. Record consent as a tick or verbal yes in the log (not a signature if a signature would be the only identifying data).
- **Anonymise at capture.** Use participant codes (D01, H01, K01, O01). Keep the key linking codes to names only if a follow-up was agreed, in a separate file with restricted access.
- **No audio or video unless explicitly agreed** by that person. Written notes are the default.
- **Staff.** Staff taking part are told that answers will be reported without names or roles that identify them (for example "kitchen staff", not "the head chef" if only one exists). Report the owner as "owner" only with the owner's agreement.
- **Storage.** Keep raw data on a password-protected, encrypted folder shared only among the named team members. Do not store it in the code repository or share it by messaging apps.
- **Survey tools.** If an online form is used, do not collect phone, email or name unless needed; if needed, collect them on a separate form.
- **Incentives.** Decide whether to offer any (TBD by team); if so, do not make a payment depend on giving particular answers.
- **Venue.** Obtain the owner's written permission for observation and say clearly what is recorded. No photographs of guests.

Draft consent notice (edit before use):

> We are MBA students doing a class project about waiting times and kitchen timing in restaurants. We would like to ask you a few questions (about 10 minutes) / observe how long waits take. We will not record your name or phone number. We will write your answers under a code, and report only combined results. You can say no, skip any question, or ask us to delete your answers at any time by contacting [team contact, TBD by team]. We will keep your answers on a protected team folder and delete them after the project ends [date, TBD by team]. You must be 18 or older to take part. Do you agree to take part? [Yes / No]

---

## 6. Schedule

Owner is "TBD by team" and date is "TBD by team" for every row. Dependencies show the order.

| # | Activity | Depends on | Owner | Date |
|---|---|---|---|---|
| 1 | Confirm sample sizes, definitions and tolerances in this plan | none | TBD by team | TBD by team |
| 2 | Ask programme office or legal adviser about DPDP applicability to the research (R17) | none | TBD by team | TBD by team |
| 3 | Agree venue, get owner's written permission, brief staff | 1 | TBD by team | TBD by team |
| 4 | Finalise consent notice, recording sheets and survey; translate if needed | 1, 2 | TBD by team | TBD by team |
| 5 | Pilot the sheets and notice for one hour; freeze definitions | 3, 4 | TBD by team | TBD by team |
| 6 | Run observation sessions (weekday and weekend; lunch and dinner) | 5 | TBD by team | TBD by team |
| 7 | Run diner interviews and surveys (during sessions in 6) | 5 | TBD by team | TBD by team |
| 8 | Run host / front-of-house interviews | 6 (ideally after observing) | TBD by team | TBD by team |
| 9 | Run kitchen-lead interviews and ticket-handling walk-through | 6 | TBD by team | TBD by team |
| 10 | Run owner / manager interview(s) | 6 (so numbers can be discussed) | TBD by team | TBD by team |
| 11 | Clean and code data; compute measures in section 4.5 | 6 to 10 | TBD by team | TBD by team |
| 12 | Update `findings.md` gaps list and the PRD (replace industry-level evidence with primary results; mark anything still unsupported) | 11 | TBD by team | TBD by team |
| 13 | Delete or anonymise raw personal data as promised in the notice | 11 | TBD by team | TBD by team |

---

## 7. Analysis plan

- Interview notes: code each answer against the R-items. Keep a table of R-item, finding, how many participants said it, and a short quote with no identifying detail. Say how many participants out of how many said each thing; avoid "most" without a count.
- Observation data: compute the measures in section 4.5 with sample counts. Report ranges and unusual periods, not just averages.
- Compare with the industry evidence in `findings.md` and state where they agree or conflict. If results contradict an Assumption (for example R3, R16), update the PRD accordingly and say so.
- Decision triggers (for example, the wait or walk-away rate at which the team would proceed or stop) are **TBD by team**. They should be set before data is collected, so the data does not set its own bar. Owner-stated thresholds from interview question 2 in section 3.4 are a starting point.
- Results are valid for the restaurant and the sessions observed. Do not extrapolate to "Indian restaurants" without stating this limit.

## 8. Limitations to state in the PRD

- Small, non-random samples; results are descriptive, not statistical.
- Observation can change behaviour (staff may work differently when watched).
- Self-reported figures (for example waste, no-shows) can be wrong; where the restaurant has records, use them and cite them.
- A single restaurant may not represent other formats.
- Whether DPDP obligations apply to this research is unverified (R17).
