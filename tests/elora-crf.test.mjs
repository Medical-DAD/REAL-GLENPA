import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
 ELORA_VERSION,ELORA_PHASES,ELORA_LABS,ELORA_SCREENING,
 screeningHtml,treatmentProfileHtml,labsHtml,followupHtml,
 readScreeningOutcome,readPatientCrf,readVisitCrf,eloraDetails,eloraPatientDetails
} from '../elora-crf.js';
const f=()=>new FormData();
function screeningData(){
 const x=f();
 for(const [name,,,yes] of ELORA_SCREENING)x.set('sc_'+name,yes?'yes':'no');
 x.set('consentDate','2026-10-01');
 x.set('treatmentMode','Initiated');x.set('treatmentStartDate','2026-10-02');
 x.set('prescribedStrength','10/5 mg');
 x.set('previousDiabetesTherapy','Metformin 1000 mg');
 x.set('diabetesDurationKnown','Known');
 x.append('relevantHistory','Hypertension');
 return x;
}
function labs(phase='baseline'){
 const x=screeningData();
 for(const key of ['hba1c','fpg','weight','egfr','creatinine'])x.set('lab_'+key,({
  hba1c:'8.3',fpg:'170',weight:'82',egfr:'77',creatinine:'1.2'
 })[key]);
 x.set('date','2026-10-02');
 x.set('baselineSamplingRelation','Before');
 if(phase!=='baseline'){
  x.set('visitStatus','Completed');x.set('investigatorCode','INV01');x.set('treatmentStatus','10/5 mg');if(phase==='followup1')x.set('missedDosesReported','No');
  x.set('treatmentChangesStatus','None');x.set('satisfaction','Satisfied');
 }
 return x;
}
test('ELORA CRF version and Month 1 / Month 3 schedule are exact',()=>{
 assert.equal(ELORA_VERSION,'ELORA-CRF-2026');
 assert.deepEqual(ELORA_PHASES,['baseline','followup1','followup2']);
 assert.equal(ELORA_SCREENING.length,12);
 assert.ok(followupHtml('followup1').includes('Follow-up and compliance'));
 assert.ok(followupHtml('followup2').includes('Final study status'));
});
test('all five inclusion and seven exclusion criteria must meet ELORA screening',()=>{
 const data=screeningData();
 const p=readPatientCrf(data,58,8.3);
 assert.equal(p.eligible,true);assert.equal(p.screening.age18,true);
 assert.equal(p.screening.pregnancy,false);
 assert.equal(p.prescribedStrength,'10/5 mg');
 const failed=screeningData();failed.set('sc_hypersensitivity','yes');
 assert.throws(()=>readPatientCrf(failed,58,8.3),/eligib|criteria/);
 assert.throws(()=>readPatientCrf(screeningData(),58,7.5),/HbA1c/);
 assert.throws(()=>readPatientCrf(screeningData(),76,8.3),/age/);
});
test('Baseline captures mandatory HbA1c, FPG, weight, eGFR, creatinine and optional urine/lipids',()=>{
 const data=labs();
 data.set('lab_ldl','132');data.set('lab_cPeptide','2.4');
 data.set('cPeptideCondition','Fasting');
 data.set('lab_spotUrineGlucose','2+ dipstick');
 const out=readVisitCrf(data,'baseline');
 assert.equal(out.labs.hba1c,8.3);assert.equal(out.labs.creatinine,1.2);
 assert.equal(out.labs.ldl,132);assert.equal(out.labs.cPeptideCondition,'Fasting');
 assert.equal(out.labs.spotUrineGlucose,'2+ dipstick');
 assert.equal(out.baselineSamplingRelation,'Before');
 const missing=labs();missing.delete('lab_creatinine');
 assert.throws(()=>readVisitCrf(missing,'baseline'),/creatinine/);
});
test('Follow-up 1 captures adherence, ADRs, doctor satisfaction and no lipid panel',()=>{
 const data=labs('followup1');
 data.set('prescribedDoses','30');data.set('missedDosesReported','Yes');data.set('missedDoses','6');
 data.append('missedReasons','Forgetfulness');data.append('adrs','UTI');
 const out=readVisitCrf(data,'followup1');
 assert.equal(out.compliance,80);assert.equal(out.complianceCategory,'≥80%');
 assert.deepEqual(out.adrs,['UTI']);assert.deepEqual(out.missedReasons,['Forgetfulness']);
 assert.ok(!Object.hasOwn(out.labs,'ldl'));assert.equal(out.satisfaction,'Satisfied');
});
test('Month 3 captures final status and required investigator signature',()=>{
 const data=labs('followup2');
 data.set('lab_ldl','110');data.set('finalStatus','Completed');
 data.set('lastContactDate','2026-12-20');
 data.set('investigatorSignature','Investigator A');
 data.set('investigatorSignatureDate','2026-12-20');
 const out=readVisitCrf(data,'followup2');
 assert.equal(out.finalStatus,'Completed');assert.equal(out.labs.ldl,110);
 assert.equal(out.investigatorSignature,'Investigator A');
});
test('Early exit at Month 1 is captured without creating a false Month 3 visit',()=>{
 const data=labs('followup1');data.set('finalStatus','Withdrawal');
 data.set('lastContactDate','2026-11-04');
 data.set('investigatorSignature','Investigator A');
 data.set('investigatorSignatureDate','2026-11-04');
 const out=readVisitCrf(data,'followup1');assert.equal(out.finalStatus,'Withdrawal');
});
test('Missed follow-up permits missing primary labs but does not invent results',()=>{
 const data=labs('followup1');for(const key of ['hba1c','fpg','weight','egfr','creatinine'])data.delete('lab_'+key);
 data.set('visitStatus','Missed');
 const out=readVisitCrf(data,'followup1');
 assert.equal(out.labs.creatinine,null);
 assert.equal(out.labs.hba1c,null);
});
test('CRF UI includes all six pages’ clinically structured elements',()=>{
 const screen=screeningHtml('en'),profile=treatmentProfileHtml('en');
 assert.ok(screen.includes('Inclusion criteria')&&screen.includes('Exclusion criteria'));
 assert.ok(profile.includes('Previous diabetes therapy')&&profile.includes('Concurrent therapy'));
 const baseline=labsHtml('baseline','en');
 const second=labsHtml('followup1','en'),third=labsHtml('followup2','en');
 for(const key of ['lab_creatinine','lab_hba1c','lab_spotUrineGlucose'])
  assert.ok(baseline.includes(key)&&second.includes(key)&&third.includes(key));
 assert.ok(baseline.includes('lab_ldl')&&!second.includes('lab_ldl')&&third.includes('lab_ldl'));
 assert.ok(followupHtml('followup1').includes('Safety | CIOMS Form'));
 assert.ok(followupHtml('followup2').includes('Investigator signature'));
 const details=eloraDetails({}, {elora:readVisitCrf(labs('followup1'),'followup1')});
 assert.ok(details.includes('Serum creatinine'));
 assert.ok(eloraPatientDetails({elora:readPatientCrf(screeningData(),58,8.3)}).includes('Consent date'));
});
test('Firestore rules are clinic-scoped, require ELORA version, and preserve legacy visits',()=>{
 const rules=fs.readFileSync('firestore.rules','utf8');
 assert.equal((rules.match(/match \/patients\/\{patientId\}/g)||[]).length,1);
 assert.equal((rules.match(/match \/loginHandles/g)||[]).length,1);
 assert.ok(rules.includes("validEloraPatient(request.resource.data)"));
 assert.ok(rules.includes("validEloraVisit(request.resource.data,visitId)"));
 assert.ok(rules.includes("'followup1'")&&rules.includes("'followup2'"));
 assert.ok(rules.includes("['baseline','month3','month6']"),'Legacy records must remain supported');
 assert.ok(rules.includes('getAfter(patientPath(patientId)).data.clinicCode == myClinic()'));
 assert.ok(!rules.includes('allow read, write: if true;'));
});
test('ELORA branding is consistent without renaming the GLENPA medication',()=>{
 for(const name of ['index.html','admin.html','manifest.webmanifest']){
  const html=fs.readFileSync(name,'utf8');
  assert.ok(html.includes('ELORA'),name);
  assert.ok(!html.includes('GLENPA REAL'),name);
 }
 const portal=fs.readFileSync('portal.js','utf8');
 assert.ok(portal.includes('GLENPA strength')||portal.includes('Glenpa strength'));
 assert.ok(portal.includes('ELORA_VERSION')&&portal.includes('ELORA_PHASES'));
 assert.ok(portal.includes('lab_hba1c')&&portal.includes('lab_creatinine')===false||portal.includes('getVisitValues'));
 const csv=portal.slice(portal.indexOf('async function exportCodedCSV'),portal.indexOf('async function downloadQR'));
 assert.ok(csv.includes('screeningKeys'));assert.ok(csv.includes('ELORA-Complete-CRF-Coded-History.csv'));
 assert.ok(!csv.includes('firstName'));assert.ok(!csv.includes('lastName'));
});

test('non-enrollment outcome preserves responses without names or a false patient enrollment',()=>{
 const data=screeningData();
 data.set('screeningDate','2026-10-02');
 data.set('sc_hypersensitivity','yes');data.set('nonEnrollmentReason','Hypersensitivity criterion');
 data.set('firstName','not retained');data.set('participantInitials','not retained');
 const out=readScreeningOutcome(data);
 assert.equal(out.criteriaMet,false);assert.equal(out.enrolled,false);
 assert.equal(out.screening.hypersensitivity,true);
 assert.equal(out.nonEnrollmentReason,'Hypersensitivity criterion');
 assert.ok(!Object.hasOwn(out,'firstName')&&!Object.hasOwn(out,'participantInitials'));
 data.set('sc_consent','no');assert.throws(()=>readScreeningOutcome(data),/consent date/i);
 data.delete('consentDate');assert.equal(readScreeningOutcome(data).consentDate,null);
 data.set('sc_t2dm','unknown');assert.equal(readScreeningOutcome(data).screening.t2dm,null);
 const ordinary=screeningData();ordinary.set('sc_t2dm','unknown');assert.throws(()=>readPatientCrf(ordinary,58,8.3),/Screening response/);
 data.delete('nonEnrollmentReason');assert.throws(()=>readScreeningOutcome(data),/reason/i);
});
test('Month 1 yes/no is explicit and a missed visit does not force undocumented clinical details',()=>{
 const complete=labs('followup1');complete.set('prescribedDoses','30');
 const no=readVisitCrf(complete,'followup1');assert.equal(no.missedDoses,0);assert.equal(no.compliance,100);
 complete.set('missedDoses','4');assert.throws(()=>readVisitCrf(complete,'followup1'),/positive missed/i);
 complete.set('missedDosesReported','Yes');assert.equal(readVisitCrf(complete,'followup1').missedDoses,4);
 const missed=new FormData();missed.set('visitStatus','Missed');missed.set('investigatorCode','INV02');
 const out=readVisitCrf(missed,'followup1');assert.equal(out.labs.hba1c,null);
 assert.equal(out.satisfaction,'');assert.equal(out.treatmentStatus,'');assert.equal(out.missedDoses,null);
 missed.delete('investigatorCode');assert.throws(()=>readVisitCrf(missed,'followup1'),/Investigator code/);
 assert.ok(followupHtml('followup1','en').includes('Reason for missed doses'));
 assert.ok(followupHtml('followup1','en').includes('Investigator code'));
});
