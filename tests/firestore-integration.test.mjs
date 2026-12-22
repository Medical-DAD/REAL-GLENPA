/* Integration tests use only synthetic data in the local Firestore emulator.
   Never run against a real project. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,collection,query,where,getDoc,getDocs,setDoc,updateDoc,writeBatch,serverTimestamp,deleteDoc} from 'firebase/firestore';
import {ELORA_VERSION,ELORA_PHASES,ELORA_SCREENING,readPatientCrf,readVisitCrf,readScreeningOutcome} from '../elora-crf.js';
import {validDate} from '../study-analytics.js';

const rules=fs.readFileSync('firestore.rules','utf8'), portal=fs.readFileSync('portal.js','utf8');
const cut=(a,b)=>portal.slice(portal.indexOf(a),portal.indexOf(b,portal.indexOf(a)+a.length));
const projectId='demo-elora';
const source=cut('function getVisitValues(','async function updateMedicalProfile(')+cut('async function saveVisit(','async function showVisits(')+cut('async function saveScreeningOutcome(','function exportScreeningOutcomes(');
const noop=()=>{};
const date='2026-01-02';
const clinicCode='clinic01';
const clinicUid='rules-test-clinic01',adminUid='rules-test-admin',otherUid='rules-test-clinic02';
function screen(){
 const f=new FormData();
 for(const [key,,,expected] of ELORA_SCREENING)f.set('sc_'+key,expected?'yes':'no');
 f.set('consentDate','2026-01-01');
 return f;
}
function measurements(f){
 for(const [key,v] of Object.entries({hba1c:'8.3',fpg:'170',weight:'82',egfr:'77',creatinine:'1.2'}))f.set('lab_'+key,v);
 return f;
}
function participant(){
 const f=measurements(screen());
 for(const [key,v] of Object.entries({firstName:'Test',lastName:'Participant',participantInitials:'TP',age:'58',sex:'Male',diabetesYears:'8',diabetesDurationKnown:'Known',treatmentMode:'Initiated',prescribedStrength:'10/5 mg',treatmentStartDate:date,date,baselineSamplingRelation:'Before'}))f.set(key,v);
 return f;
}
function followup(phase,options={}){
 const f=options.missed?new FormData():measurements(new FormData());
 for(const [key,v] of Object.entries({phase,date:phase==='followup1'?'2026-02-02':'2026-04-02',visitStatus:options.missed?'Missed':'Completed',investigatorCode:'TEST-INV'}))f.set(key,v);
 if(!options.missed){
  for(const [key,v] of Object.entries({treatmentStatus:'10/5 mg',treatmentChangesStatus:'None',satisfaction:'Satisfied',missedDosesReported:'No',prescribedDoses:'30'}))f.set(key,v);
 }
 if(phase==='followup2'||options.early){
  for(const [key,v] of Object.entries({finalStatus:options.early?'Withdrawal':'Completed',lastContactDate:f.get('date'),investigatorSignature:'Test Investigator',investigatorSignatureDate:f.get('date')}))f.set(key,v);
 }
 return f;
}
function runtime(db,uid,code=clinicCode){
 const demo=code==='clinicdemo';
 const current={user:{uid},settings:{enrollmentEnabled:true},settingsReady:true,nameDirectoryReady:true,screeningReady:true,patients:[]};
 const helpers={db,current,doc,collection,getDocs,writeBatch,serverTimestamp,setDoc,readPatientCrf,readVisitCrf,readScreeningOutcome,ELORA_PHASES,validDate,
  t:(en)=>en,FormData:function(input){return input},crypto:globalThis.crypto,
  isClinic:()=>true,clinicKey:()=>code,enrollmentAvailability:()=>current.settings.enrollmentEnabled?'ready':'disabled',enrollmentAvailabilityText:()=> 'Unavailable',
  patientCollection:()=>demo?'demoPatients':'patients',directoryCollection:()=>demo?'demoPatientDirectory':'patientDirectory',
  screeningCollection:()=>demo?'demoScreeningOutcomes':'screeningOutcomes',
  patientVisitPhases:p=>p.elora?ELORA_PHASES:['baseline','month3','month6'],
  prevPhase:(p,phase)=>{const phases=p.elora?ELORA_PHASES:['baseline','month3','month6'];return phases[phases.indexOf(phase)-1]},
  eligiblePatientWrite:p=>p.clinicCode===code,loadRecords:async()=>{},render:noop,showVisits:async()=>{},status:noop};
 return new Function(...Object.keys(helpers),source+';return {current,enrollPatient,saveVisit,saveScreeningOutcome,getVisitValues};')(...Object.values(helpers));
}

test('ELORA real Firestore rules permit valid workflows and reject cross-clinic, unconsented, duplicate, disabled and uncoded transactions',async()=>{
 assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Local emulator is mandatory');
 const env=await initializeTestEnvironment({projectId,firestore:{rules}});
 try{
  await env.clearFirestore();
  const demoUid=rules.match(/request\.auth\.uid == '([^']+)'/)[1];
  await env.withSecurityRulesDisabled(async context=>{
   const db=context.firestore();
   for(const [uid,role,clinic] of [[clinicUid,'clinic',clinicCode],[otherUid,'clinic','clinic02'],[adminUid,'study_oversight',''],[demoUid,'clinic','clinicdemo']]){
    await setDoc(doc(db,'userProfiles',uid),{username:uid,clinicCode:clinic,role,active:true});
   }
   for(const clinic of [clinicCode,'clinic02','clinicdemo'])await setDoc(doc(db,'clinics',clinic),{doctorName:'Synthetic',specialty:'Test',area:'Test'});
   await setDoc(doc(db,'siteSettings','main'),{studyTitle:'ELORA',enrollmentEnabled:true});
  });
  const clinic=env.authenticatedContext(clinicUid).firestore(),other=env.authenticatedContext(otherUid).firestore(),admin=env.authenticatedContext(adminUid).firestore(),demo=env.authenticatedContext(demoUid).firestore(),anonymous=env.unauthenticatedContext().firestore();
  const app=runtime(clinic,clinicUid);
  const screeningRef=collection(clinic,'screeningOutcomes');
  await assertSucceeds(getDocs(query(screeningRef,where('clinicCode','==',clinicCode))));
  await assertSucceeds(getDocs(query(collection(clinic,'patientDirectory'),where('clinicCode','==',clinicCode))));
  await assertSucceeds(app.enrollPatient(participant()));
  const id=app.current.patient;
  const patient={id,...(await assertSucceeds(getDoc(doc(clinic,'patients',id)))).data()};
  assert.equal(patient.elora.version,ELORA_VERSION);
  assert.equal(patient.age,58);assert.equal(patient.firstName,undefined);
  const directory=(await assertSucceeds(getDoc(doc(clinic,'patientDirectory',id)))).data();
  assert.equal(directory.firstName,'Test');assert.equal(directory.participantInitials,'TP');
  const baseline=(await assertSucceeds(getDoc(doc(clinic,'patients',id,'visits','baseline')))).data();
  assert.equal(baseline.elora.labs.creatinine,1.2);
  await assertSucceeds(getDocs(query(collection(clinic,'patients'),where('clinicCode','==',clinicCode))));
  await assertSucceeds(getDocs(collection(admin,'patients')));
  await assertSucceeds(getDoc(doc(admin,'patients',id,'visits','baseline')));
  await assertFails(getDoc(doc(admin,'patientDirectory',id)));
  await assertFails(getDoc(doc(other,'patientDirectory',id)));
  await assertFails(getDoc(doc(other,'patients',id)));
  await assertFails(getDoc(doc(anonymous,'patients',id)));
  await assertFails(getDocs(collection(clinic,'patients')));
  await assertFails(updateDoc(doc(admin,'patients',id),{age:60}));
  await assert.rejects(app.saveVisit(followup('followup2'),patient),/previous visit/);
  await assertSucceeds(app.saveVisit(followup('followup1'),patient));
  await assertSucceeds(app.saveVisit(followup('followup2'),patient));
  await assert.rejects(app.saveVisit(followup('followup2'),patient),/already/);
  await assertFails(deleteDoc(doc(clinic,'patients',id,'visits','baseline')));
  const f=screen();f.set('sc_consent','no');f.delete('consentDate');f.set('screeningDate',date);f.set('nonEnrollmentReason','Synthetic test: consent not obtained');
  await assertSucceeds(app.saveScreeningOutcome(f));
  const outcomes=await assertSucceeds(getDocs(query(screeningRef,where('clinicCode','==',clinicCode))));
  assert.equal(outcomes.size,1);assert.equal(outcomes.docs[0].data().enrolled,false);
  await assertSucceeds(getDocs(collection(admin,'screeningOutcomes')));
  await assertFails(getDoc(doc(other,'screeningOutcomes',outcomes.docs[0].id)));
  await assertFails(updateDoc(outcomes.docs[0].ref,{firstName:'Not permitted'}));
  const bad=participant();bad.set('sc_type1','yes');
  await assert.rejects(app.enrollPatient(bad),/criteria/);
  const missing=participant();missing.delete('lab_creatinine');
  await assert.rejects(app.enrollPatient(missing),/creatinine/);

  await assertSucceeds(app.enrollPatient(participant()));
  const earlyId=app.current.patient;
  const earlyPatient={id:earlyId,...(await getDoc(doc(clinic,'patients',earlyId))).data()};
  await assertSucceeds(app.saveVisit(followup('followup1',{missed:true,early:true}),earlyPatient));
  // Bypass the UI wrapper intentionally here to prove the database independently denies later visits.
  await assertFails(setDoc(doc(clinic,'patients',earlyId,'visits','followup2'),app.getVisitValues(followup('followup2'),'followup2',earlyPatient)));

  const demoApp=runtime(demo,demoUid,'clinicdemo');
  await assertSucceeds(demoApp.enrollPatient(participant()));
  await assertSucceeds(getDoc(doc(demo,'demoPatients',demoApp.current.patient)));
  await assertFails(getDoc(doc(admin,'demoPatients',demoApp.current.patient)));
  await assertFails(getDoc(doc(clinic,'demoPatients',demoApp.current.patient)));
  await assertSucceeds(demoApp.saveScreeningOutcome(f));
  await assertSucceeds(updateDoc(doc(admin,'siteSettings','main'),{studyTitle:'ELORA',enrollmentEnabled:false,updatedBy:adminUid,updatedAt:serverTimestamp()}));
  // Keep the local state deliberately stale: database must still deny enrollment.
  await assertFails(app.enrollPatient(participant()));
  await assertFails(app.saveScreeningOutcome(f));
  await assertSucceeds(getDoc(doc(clinic,'patients',id)));
  await assertSucceeds(updateDoc(doc(admin,'userProfiles',clinicUid),{active:false}));
  await assertFails(getDoc(doc(clinic,'patients',id)));
  await assertSucceeds(getDoc(doc(admin,'patients',id)));
 }finally{await env.cleanup()}
});
