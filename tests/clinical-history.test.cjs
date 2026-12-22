'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('portal.js','utf8'),rules=fs.readFileSync('firestore.rules','utf8'),html=fs.readFileSync('index.html','utf8');
const part=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)+start.length));
test('guided ELORA enrollment collects screening, treatment and new laboratory fields',()=>{
 const body=part('function openEnrollForm(){','function wizardStep(form){');
 for(const key of ['firstName','lastName','age','sex','diabetesYears','date','screeningHtml(lang)','treatmentProfileHtml(lang)',"labsHtml('baseline',lang)"]){
  assert.ok(body.includes(key),key);
 }
 assert.ok(body.includes('data-wizard-step="0"')&&body.includes('data-wizard-step="2"'));
});
test('new patient with initials and Baseline is stored atomically',()=>{
 const body=part('async function enrollPatient(form){','async function updateMedicalProfile(');
 for(const k of ['const elora=readPatientCrf','const baseline=getVisitValues','batch.set(doc(db,patientCollection(),patientId),payload)',
  'batch.set(doc(db,directoryCollection(),patientId)',"batch.set(doc(db,patientCollection(),patientId,'visits','baseline'),baseline)",'await batch.commit()']){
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
 assert.ok(timeline.includes("(isMissed?'pending':'completed')"));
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
 assert.ok(html.includes('portal.js?v=elora-crf-20261222-v5.1'));
});

test('ELORA branding and recovery controls are correctly scoped to the administrator page',()=>{
 const admin=fs.readFileSync('admin.html','utf8');
 for(const page of [html,admin]){
  assert.ok(!page.includes('GLENPA <em>REAL</em>'));
  assert.ok(page.includes('portal.js?v=elora-crf-20261222-v5.1'));
  assert.ok(page.includes('portal.css?v=elora-crf-20261222-v5.1'));
 }
 assert.ok(admin.includes('id="forgotPasswordLabel"'));
 assert.ok(admin.includes('id="sendResetLink" type="button"'));
 assert.ok(!html.includes('id="sendResetLink"'));
});
function mockAdminRecovery({isAdminPage=true,code='',delayed=false}={}){
 const section=part('const adminRecovery=','async function login(');
 const load=new Function('ADMIN_PAGE','$','t','sendPasswordResetEmail','auth','ADMIN_EMAIL','setTimeout',
  section+';return {requestAdminPasswordReset,renderAdminRecovery,adminRecovery};');
 const nodes={},calls=[],timers=[];
 for(const id of ['sendResetLink','forgotPasswordLabel','recoveryHelp','resetMessage']){
  nodes[id]={disabled:false,textContent:'',classList:{toggle(){}}};
 }
 let lang='en',release;
 const mockSend=async(...args)=>{
  calls.push(args);
  if(delayed)await new Promise(resolve=>{release=resolve});
  if(code)throw {code};
 };
 const api=load(isAdminPage,id=>nodes[id],(en,ar)=>lang==='ar'?ar:en,mockSend,'mock-auth','configured-admin@example.test',
  callback=>{timers.push(callback)});
 return {...api,nodes,calls,timers,setArabic(){lang='ar';api.renderAdminRecovery()},release(){release()}};
}
test('administrator recovery uses only the configured email and suppresses duplicate requests',async()=>{
 const a=mockAdminRecovery({delayed:true});
 const first=a.requestAdminPasswordReset();
 await a.requestAdminPasswordReset();
 assert.equal(a.calls.length,1);
 assert.deepEqual(a.calls[0],['mock-auth','configured-admin@example.test']);
 assert.equal(a.nodes.sendResetLink.disabled,true);
 a.release();await first;
 assert.equal(a.adminRecovery.phase,'sent');
 assert.ok(a.nodes.resetMessage.textContent.includes('spam'));
 await a.requestAdminPasswordReset();
 assert.equal(a.calls.length,1);
 a.setArabic();assert.equal(a.nodes.forgotPasswordLabel.textContent,'نسيت كلمة المرور؟');
 a.timers[0]();assert.equal(a.nodes.sendResetLink.disabled,false);
});
test('administrator recovery handles failures without leaking account existence and rejects clinic requests',async()=>{
 for(const [code,phase] of [['auth/user-not-found','sent'],['auth/user-disabled','sent'],['auth/too-many-requests','rate'],['auth/network-request-failed','failed']]){
  const a=mockAdminRecovery({code});await a.requestAdminPasswordReset();
  assert.equal(a.adminRecovery.phase,phase);assert.equal(a.adminRecovery.pending,false);
 }
 const clinic=mockAdminRecovery({isAdminPage:false});await clinic.requestAdminPasswordReset();assert.equal(clinic.calls.length,0);
});

test('coded screening outcome is separate from patients and clinics cannot reset other accounts from browser',()=>{
 const screen=part('function screeningView(){','function clinicalFact(');
 assert.ok(screen.includes('screeningCollection()'));
 assert.ok(screen.includes('ELORA-Coded-Screening-Outcomes.csv'));
 assert.ok(!screen.includes('patientCollection()'));
 assert.ok(!screen.includes('firstName')&&!screen.includes('lastName'));
 assert.ok(rules.includes('match /screeningOutcomes/{outcomeId}'));
 assert.ok(rules.includes('match /demoScreeningOutcomes/{outcomeId}'));
 assert.ok(rules.includes('allow create: if clinic() && validScreeningOutcome(request.resource.data, outcomeId)'));
 assert.ok(app.includes('data-resetclinicpin'));
 assert.ok(app.includes('node manage.cjs reset '));
 assert.ok(html.includes('id="clinicRecoveryLabel"'));
 assert.ok(!html.includes('id="sendResetLink"'));
 assert.ok(app.includes('Visit recording temporarily unavailable'));
});

test('clinic availability is explicit, recoverable, and cannot enable enrollment with inaccessible storage',()=>{
 const source=part('function enrollmentAvailability(){','function patientsView(){');
 const current={settingsReady:true,settings:{enrollmentEnabled:true},nameDirectoryReady:true,screeningReady:true};
 let authorized=true,clinic=true;
 const api=new Function('current','isAuthorized','isClinic','t',source+';return {enrollmentAvailability,enrollmentControls};')(current,()=>authorized,()=>clinic,en=>en);
 assert.equal(api.enrollmentAvailability(),'ready');
 assert.match(api.enrollmentControls('ready'),/id="newPatientBtn"/);
 for(const key of ['settingsReady','nameDirectoryReady','screeningReady']){
   current[key]=false;
   assert.equal(api.enrollmentAvailability(),'unavailable');
   assert.match(api.enrollmentControls('unavailable'),/disabled/);
   assert.match(api.enrollmentControls('unavailable'),/id="refreshEnrollment"/);
   assert.doesNotMatch(api.enrollmentControls('unavailable'),/newPatientBtn|rules|security/i);
   current[key]=true;
 }
 current.settings.enrollmentEnabled=false;
 assert.equal(api.enrollmentAvailability(),'disabled');
 current.settings.enrollmentEnabled=true;
 clinic=false;assert.equal(api.enrollmentAvailability(),'unauthorized');
 assert.equal(api.enrollmentControls('unauthorized'),'');
 clinic=true;authorized=false;assert.equal(api.enrollmentAvailability(),'unauthorized');
 assert.ok(app.includes('getDocsFromServer(query(collection(db,directoryCollection())'));
 assert.ok(app.includes('getDocsFromServer(query(collection(db,screeningCollection())'));
 assert.ok(app.includes("getDocFromServer(doc(db,'siteSettings','main'))"));
 assert.ok(app.includes("if(enrollmentAvailability()!=='ready')"));
 assert.ok(!app.includes('New enrollment requires publication of the current ELORA database rules'));
});
