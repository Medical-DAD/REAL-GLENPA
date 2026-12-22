# ELORA · Web eCRF implementation and traceability

**Authoritative source:** CRF-ELORA.docx (6 pages, supplied 22 December 2026). The original document was not edited.

## Branding
- Study name in portal/admin/web manifest/reports/downloads: **ELORA**.
- Medication: **GLENPA** (empagliflozin/linagliptin 10/5 mg or 25/5 mg once daily). It is **not** renamed to ELORA.
- Repository and production URL remain `Medical-DAD/REAL-GLENPA` and `medical-dad.github.io/REAL-GLENPA`, avoiding broken patient/clinic links.
- Existing Firebase project and Spark plan remain unchanged. No new service is required.

## CRF page-by-page crosswalk

| CRF page | Fields in ELORA website |
|---|---|
| 1. Screening & baseline | Clinic code (clinic assignment), participant initials (clinic-private), consent date, baseline date; five inclusion and seven exclusion yes/no responses; eligibility validated before enrollment. |
| 2. Patient & treatment profile | Age, gender, diabetes duration and UNK; relevant history (Hypertension, Dyslipidemia, ASCVD, HF, CKD, Other, None); previous diabetes therapy (drug/dose or None); GLENPA initiated/switched and start date; strength 10/5 or 25/5 mg once daily; concurrent therapy. |
| 3. Routine-care clinical/lab data | HbA1c, fasting glucose, weight, eGFR and serum creatinine required on completed visits; LDL-C, HDL-C, total cholesterol, triglycerides, ALT, C-peptide and sample condition optional at Baseline and Follow-up 2 only; spot urine glucose, 24-h urine glucose, 24-h urine volume and blood glucose at urine sampling optional at all 3 visits; timing of baseline sample relative to first dose. |
| 4. Follow-up and compliance | Visit status Completed/Missed; visit date; prescribed and missed pills; calculated compliance % and ≥80%/<80%; missed-dose reasons; current GLENPA strength, held or stopped; treatment changes including diabetes/lipid drugs, date/reason. |
| 5. Follow-up continued/final status | Month 1 and Month 3 adverse reactions (None, hypoglycemia, UTI, genital infection, polyuria, dizziness/dehydration, other); visit concurrent therapy and relevant history; physician satisfaction 6 levels; completed/withdrawal/lost to follow-up/other; last contact, reason, investigator signature and date. Early withdrawal can be recorded at Month 1. |
| 6. Safety CIOMS | Safety section and physician recorded name/signature and date are provided. **The supplied CRF page does not contain the detailed CIOMS reporting fields**; mandatory pharmacovigilance forms and reporting remain a separate approved process. |

## Visit identity and legacy preservation
- **New ELORA participants**: `baseline`, `followup1` (**Month 1**), `followup2` (**Month 3**).
- **Existing legacy participants**: retain their original `baseline`, `month3` and `month6` documents, with unchanged dates and outcomes. No automatic migration, relabeling, deletion or overwriting.
- New patient record: `patients/{id}` with `elora.version = "ELORA-CRF-2026"`; extended measurements in `patients/{id}/visits/{phase}.elora`.
- The clinic-only `patientDirectory/{id}` holds first name, surname, and the CRF participant initials. Administrator reports use coded patient records only.
- Enrollment and Baseline remain an **atomic** Firestore batch with clinic-directory entry.
- Reporting separates historical cases from ELORA-specific follow-up analyses; CSV includes the full ELORA data dictionary but excludes patient names and initials.
- A **missed** visit is recorded as missed; required clinical measurements are not fabricated.
- A documented Month 1 early withdrawal marks Month 3 as not applicable, without inserting a false visit.

## Before production use
1. Review the code and the site against the signed-off CRF/protocol. The CRF describes a Phase IV observational post-marketing study; GLENPA initiation remains an independent clinical decision.
2. Confirm patient-name and initials collection, storage, access roles, consent procedures and retention with the organization's ethics/privacy/governance process. The original study retained no automatically exported names or initials.
3. Verify the GitHub Actions ELORA CRF checks and Firestore rules emulator compilation.
4. **Publish the updated `firestore.rules` manually from this release** in Firebase Console → Firestore Database → Rules → Publish. No Firebase access is shared with ChatGPT.
5. In Administrator → Settings, save `ELORA` to synchronize the stored site title. Existing clinic accounts and archived patient records are retained.
6. Validate clinic login, screening, one new coded test participant with Baseline, Follow-up 1, Follow-up 2, early exit, administration access, CSV download and clinic isolation **without using real patient data in testing**.
7. A CIOMS safety case and other regulated reporting must follow the approved pharmacovigilance workflow. This software has not been certified as an electronic CRF or validated as a GxP system.

**Important:** The ELORA source CRF does not give enough information to create a complete CIOMS case-report form. Therefore the portal does not fabricate one, and the safety section explicitly directs approved reporting. 


## Alignment correction release (22 December 2026)
- Original six-page CRF retained unchanged. GLENPA remains the treatment; ELORA remains the study title.
- Baseline and Month 1/Month 3 trends now use correct labels in both languages. Recorded, completed, missed, and not-applicable-after-early-exit visits are reported separately. Clinical outcomes/paired changes use completed visits only; existing saved visit documents are not changed.
- A separate coded non-enrollment screening log records the screening date, screening responses (including Not assessed when screening was incomplete), consent date if obtained, and reason not enrolled. It never creates a patient record and is excluded from recruitment counts. No patient names or initials belong in this log. Its use, particularly in cases without consent, requires approval under the study's screening and privacy procedures. Real and demo logs are separate; clinic accounts access their own log only and oversight accounts read coded real outcomes.
- Investigator code is collected at each new follow-up. The Month 1 yes/no missed-dose response is captured; a missed visit permits clinical fields to remain unknown rather than inventing results. The existing CRF version and legacy records are preserved.
- Full names remain mandatory for enrolled participants, stored only in the private clinic directory per the study owner's workflow preference. Confirm this collection is permitted by approved privacy procedures. Recorded investigator/physician names and dates are references to separately retained approved signed documents, not electronic signatures. ADRs must follow the approved CIOMS/PV process.
- Clinic login provides a support route for forgotten PINs. Admin Users provides per-account local reset instructions. No password is retrievable or stored by the portal; only the authorized local Admin SDK tool can assign a new PIN without replacing the account. Do not use the administrator reset-email mechanism for clinic accounts.
- **Production gate:** new screening, enrollment and ELORA visit writing are blocked until the current rules can be read. The updated rules must be reviewed and manually published through the authorized database console; GitHub Pages deployment alone does not publish database rules. Test access and write operations only with dedicated synthetic test participants and approved test accounts before clinical use.
