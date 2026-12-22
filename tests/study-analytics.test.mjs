import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {STUDY_PHASES,STUDY_MEASURES,validDate,evaluatePatient,aggregateStudy,patientTrendMarkup,
 patientQualityMarkup,reportHtml,qualityCsv,clinicSummaryCsv} from '../study-analytics.js';
const VERSION='ELORA-CRF-2026';
const patients=[
 {id:'p1',clinicCode:'clinic01',patientCode:'C01-A',age:56,sex:'Female',diabetesYears:8,
  history:'Type 2 diabetes',diagnoses:['Hypertension'],medications:'Metformin | 1000 mg | BID',elora:{version:VERSION}},
 {id:'p2',clinicCode:'clinic01',patientCode:'C01-B',age:50,sex:'Male',diabetesYears:10,
  history:'',diagnoses:[],medications:'',elora:{version:VERSION}},
 {id:'legacy',clinicCode:'clinic02',patientCode:'LEGACY-A',age:48,sex:'Male',diabetesYears:7}
];
const v=(phase,date,hba1c,fpg,egfr,weight,creatinine)=>({
 phase,date,hba1c,fpg,egfr,weight,creatinine,dose:'10/5 mg',
 adverseEvent:'',medicationChanges:'',diagnosis:'',notes:'',
 elora:{version:VERSION,visitStatus:'Completed',investigatorCode:'INV01'}
});
const visits=new Map([
 ['p1',new Map([
  ['baseline',v('baseline','2026-10-10',8.0,170,75,70,1.1)],
  ['followup1',v('followup1','2026-11-10',7.4,145,73,68,1.0)],
  ['followup2',v('followup2','2027-01-10',7.0,135,70,67,1.0)]
 ])],
 ['p2',new Map([['baseline',v('baseline','2026-10-11',9,190,null,79,null)]])],
 ['legacy',new Map([['baseline',v('baseline','2026-06-10',9,190,85,76,1.1)],['month3',v('month3','2026-09-10',8,180,84,75,1.0)]])]
]);
test('ELORA analytics use Month 1 and Month 3, retain legacy separately',()=>{
 assert.deepEqual(STUDY_PHASES,['baseline','followup1','followup2']);
 assert.ok(STUDY_MEASURES.some(m=>m.key==='creatinine'));
 assert.equal(validDate('2026-02-30'),false);
 assert.equal(validDate('2024-02-29'),true);
});
test('charts show real ELORA trends without inventing missing results',()=>{
 const html=patientTrendMarkup(visits.get('p1'));
 assert.equal((html.match(/class="patient-trend-svg"/g)||[]).length,5);
 for(const val of ['8.0','7.4','7.0','170','145','135'])assert.ok(html.includes(val));
 assert.ok(html.includes('Baseline'));
 assert.ok(!html.includes('C01-A'));
 const empty=patientTrendMarkup(new Map());
 assert.ok(empty.includes('No values recorded'));
 assert.equal((empty.match(/<polyline/g)||[]).length,0);
});
test('ELORA data quality evaluates creatinine, chronological dates and missing labs',()=>{
 const a=evaluatePatient(patients[0],visits.get('p1'),'2027-02-01');
 assert.equal(a.visitsRecorded,3);assert.equal(a.errorCount,0);
 const b=evaluatePatient(patients[1],visits.get('p2'),'2027-02-01');
 assert.ok(b.issues.some(x=>x.code==='missing-egfr'));
 assert.ok(b.issues.some(x=>x.code==='missing-creatinine'));
 const bad=new Map(visits.get('p1'));
 bad.set('followup1',v('followup1','2026-10-01',18,900,190,450,18));
 const errors=evaluatePatient(patients[0],bad,'2027-02-01');
 assert.ok(errors.issues.some(x=>x.code==='out-of-order'));
 assert.ok(errors.issues.some(x=>x.code==='range-weight'));
});
test('legacy records are not silently relabeled as new ELORA visit 1 or 2',()=>{
 const q=evaluatePatient(patients[2],visits.get('legacy'),'2027-02-01');
 assert.ok(q.issues.some(x=>x.code==='legacy-crf'));
 assert.equal(q.visitsRecorded,0);
});
test('ELORA report only uses new CRF results for clinical outcomes',()=>{
 const stats=aggregateStudy(patients,visits,[{id:'clinic01'},{id:'clinic02'}],'2027-02-01');
 assert.equal(stats.enrolled,3);assert.equal(stats.legacyCount,1);assert.equal(stats.totalTarget,40);
 assert.equal(stats.visitCounts.baseline,2);
 assert.equal(stats.visitCounts.followup1,1);
 assert.equal(stats.visitCounts.followup2,1);
 assert.equal(stats.completed,1);
 assert.equal(stats.phases[0].measurements.hba1c.mean,8.5);
 assert.equal(stats.phases[1].change.hba1c.mean,-0.6);
 assert.equal(stats.phases[0].measurements.creatinine.n,1);
 const html=reportHtml(stats);
 assert.ok(html.includes('ELORA')&&html.includes('Month 1'));
 assert.ok(html.includes('Legacy CRF records'));
 assert.ok(html.includes('Print / Save as PDF'));
 assert.ok(!html.includes('firstName')&&!html.includes('lastName'));
 assert.ok(!html.includes('Metformin | 1000 mg | BID'));
 assert.ok(qualityCsv(stats).includes('severity'));
 assert.ok(clinicSummaryCsv(stats).includes('clinic01'));
});
test('administrator analytics remain read-only and role protected',()=>{
 const app=fs.readFileSync('portal.js','utf8'),rules=fs.readFileSync('firestore.rules','utf8');
 assert.ok(app.includes("['reports',t('Reports & quality'"));
 assert.ok(app.includes('gatherStudyReport()'));
 assert.ok(app.includes('id="patientTrends"'));
 assert.ok(app.includes('id="patientQuality"'));
 assert.ok(!rules.includes('allow read, write: if true;'));
 assert.ok(patientQualityMarkup(patients[0],visits.get('p1')).includes('Data quality'));
});

test('ELORA charts use Month 1 and Month 3, never Month 6',()=>{
 const html=patientTrendMarkup(visits.get('p1'));assert.ok(html.includes('Month 1'));assert.ok(html.includes('Month 3'));assert.ok(!html.includes('Month 6'));
 const arabic=patientTrendMarkup(visits.get('p1'),{ar:true});assert.ok(arabic.includes('الشهر 1'));assert.ok(arabic.includes('الشهر 3'));
});
test('missed visits and early exits are not counted as completed or included in paired analyses',()=>{
 const missed=new Map(visits.get('p1'));
 missed.set('followup1',{...missed.get('followup1'),elora:{visitStatus:'Missed'}});
 const early=new Map(visits.get('p1'));
 early.delete('followup2');early.set('followup1',{...early.get('followup1'),elora:{visitStatus:'Completed',finalStatus:'Withdrawal',investigatorCode:'INV01'}});
 const stats=aggregateStudy(patients.slice(0,2),new Map([['p1',missed],['p2',early]]),[{id:'clinic01'}],'2027-02-01');
 assert.equal(stats.visitCounts.followup1,2);
 assert.equal(stats.completedVisitCounts.followup1,1);
 assert.equal(stats.missedVisitCounts.followup1,1);
 assert.equal(stats.notApplicableMonth3,1);
 assert.equal(stats.completed,0);
 assert.equal(stats.phases[1].measurements.hba1c.n,1);
 assert.equal(stats.phases[1].change.hba1c.n,1);
 assert.ok(reportHtml(stats).includes('Not applicable (early exit)'));
 assert.ok(clinicSummaryCsv(stats).includes('followup1Missed'));
});
