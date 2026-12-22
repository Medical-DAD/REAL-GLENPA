'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('portal.js','utf8'),rules=fs.readFileSync('firestore.rules','utf8'),html=fs.readFileSync('index.html','utf8');
const part=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)+start.length));
test('guided ELORA enrollment collects screening, treatment and new laboratory fields',()=>{
 const body=part('function openEnrollForm(){','function wizardStep(form){');
 for(const key of ['firstName','lastName','age','sex','diabetesYears','date','screeningHtml(lang)','treatmentProfileHtml(lang)','labsHtml(\\'baseline\\',lang)']){
  assert.ok(body.includes(key),key);
 }
 assert.ok(body.includes('data-wizard-step="0"')&&body.includes('data-wizard-step="2"'));
});
test('new patient with initials and Baseline is stored atomically',()=>{
 const body=part('async function enrollPatient(form){','async function updateMedicalProfile(');
 for(const k of ['const elora=readPatientCrf','const baseline=getVisitValues','batch.set(doc(db,patientCollection(),patientId),payload)',
  'batch.set(doc(db,directoryCollection(),patientId)','batch.set(doc(db,patientCollection(),patientId,\\'visits\\',\\'baseline\\'),baseline)','await batch.commit()']){
  assert.ok(body.includes(k),k);
 }
 assert.ok(!body.includes("await setDoc("));
});
test('patient records preserve legacy phases and use new ELORA follow-up identities',()=>{
 assert.ok(app.includes("const LEGACY_PHASES=['baseline','month3','month6'];"));
 assert.ok(app.includes('const VISIT_PHASES=ELORA_PHASES'));
 assert.ok(app.includes('patientVisitPhases=p=>'));
 assert.ok(app.includes('Follow-up 1 · Month 1'));
 assert.ok(app.includes('Follow-up 2 · Month 3'));
 const body=part('async function saveVisit(form,patient){','async function showVisits(patient){');
 assert.ok(body.includes('patientVisitPhases(patient)'));
 assert.ok(body.includes('const previous=prevPhase(patient,phase)'));
 assert.ok(body.includes('getVisitValues(form,phase,patient)'));
});
test('medical and complete ELORA visit history remain visible to authorized users',()=>{
 const p=part('function patientView(p){','function reportsView(){');
 assert.ok(p.includes('eloraPatientDetails(p,current.language)'));
 const timeline=part('async function showVisits(patient){','function openEnrollForm(){');
 assert.ok(timeline.includes('eloraDetails(patient,v,current.language)'));
 assert.ok(timeline.includes('visit-card completed'));
 assert.ok(timeline.includes('visit-card pending'));
 assert.ok(timeline.includes('Not applicable after documented early exit'));
});
test('Firestore safeguards prevent unconsented enrollment and cross-clinic access',()=>{
 assert.ok(rules.includes('validEloraPatient(request.resource.data)'));
 assert.ok(rules.includes('validEloraVisit(request.resource.data,visitId)'));
 assert.ok(rules.includes('existsAfter(/databases/$(database)/documents/patients/$(patientId)/visits/baseline)'));
 assert.ok(rules.includes('getAfter(patientPath(patientId)).data.clinicCode == myClinic()'));
 assert.ok(!rules.includes('allow read, write: if true;'));
});
test('coded CSV includes ELORA screening and safety but excludes patient names',()=>{
 const csv=part('async function exportCodedCSV(){','async function downloadQR(){');
 for(const k of ['screeningKeys','prescribedDoses','missedDoses','compliance',
 'investigatorSignature','safetyPhysicianSignature','ELORA-Complete-CRF-Coded-History.csv']){
  assert.ok(csv.includes(k),k);
 }
 assert.ok(!csv.includes('firstName')&&!csv.includes('lastName'));
 assert.ok(html.includes('portal.js?v=elora-crf-20261222-v1'));
});
