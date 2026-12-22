/* Rendering test on synthetic fixtures: uses the production CRF components and CSS.
   It never loads or writes patient data, nor connects to the live database. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {screeningHtml,screeningOutcomeHtml,treatmentProfileHtml,labsHtml,followupHtml,ELORA_SCREENING} from '../elora-crf.js';

const css=fs.readFileSync('portal.css','utf8');
const portal=fs.readFileSync('portal.js','utf8');
const openEnrollSource=portal.slice(portal.indexOf('function openEnrollForm(){'),portal.indexOf('function wizardStep(form)'));
const stepSource=portal.slice(portal.indexOf('function wizardStep(form)'),portal.indexOf('function nextWizardStep(form)'));

function enrollmentMarkup(lang){
 const root={innerHTML:'',querySelector:()=>null};
 const t=(en,ar)=>lang==='ar'?ar:en;
 const f=new Function('current','enrollmentAvailability','screeningHtml','treatmentProfileHtml','labsHtml','t','panel','$',
   openEnrollSource+';openEnrollForm();');
 f({language:lang},()=> 'ready',screeningHtml,treatmentProfileHtml,labsHtml,t,(title,body)=>'<section class="panel"><h2>'+title+'</h2>'+body+'</section>',()=>root);
 return root.innerHTML;
}
function fixture({lang='en',theme='dark',kind='enroll'}={}){
 const content=kind==='enroll'?enrollmentMarkup(lang):
 kind==='screening'?'<section class="panel"><h2>Screening outcomes</h2><form id="screeningOutcomeForm">'+screeningOutcomeHtml(lang)+'</form></section>':
 '<section class="panel"><h2>Follow-up</h2><form id="visitForm">'+labsHtml(kind,lang)+followupHtml(kind,lang)+'</form></section>';
 return '<!doctype html><html lang="'+lang+'" dir="'+(lang==='ar'?'rtl':'ltr')+'" data-theme="'+theme+'"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body data-portal="clinic"><header class="topbar"><div class="brand"><strong>ELORA</strong></div><div class="toptools"><button class="quiet">English / العربية</button></div></header><main class="shell"><div class="view">'+content+'</div></main><script>'+stepSource+';if(document.querySelector("#wizardNext")){document.querySelector("#wizardNext").onclick=()=>setWizardStep(document.querySelector("#enrollForm"),wizardStep(document.querySelector("#enrollForm"))+1);document.querySelector("#wizardBack").onclick=()=>setWizardStep(document.querySelector("#enrollForm"),wizardStep(document.querySelector("#enrollForm"))-1);}</script></body></html>';
}
const size=async locator=>locator.boundingBox();
async function ensureNoOverflow(page){
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
 assert.equal(overflow,false,'page must not scroll horizontally');
}
async function assertQuestionLayout(page,desktop,three){
 const questions=page.locator('.elora-question');
 assert.equal(await questions.count(),12);
 for(const q of await questions.all()){
  const label=q.locator('.elora-question-text'),choices=q.locator('.elora-choice');
  assert.equal(await choices.count(),three?3:2);
  const {qr,lr,answers,radios}=await q.evaluate(el=>{
   const rect=e=>{const {x,y,width,height}=e.getBoundingClientRect();return {x,y,width,height}};
   return {qr:rect(el),lr:rect(el.querySelector('.elora-question-text')),answers:[...el.querySelectorAll('.elora-choice')].map(rect),radios:[...el.querySelectorAll('input')].map(rect)};
  });
  for(let i=0;i<answers.length;i++){
   const cr=answers[i],ir=radios[i];
   assert.ok(ir.width>=16&&ir.width<=20&&ir.height>=16&&ir.height<=20,'Native radio must stay compact');
   assert.ok(cr.height>=40&&cr.height<=75,'Choice must be a comfortable compact target');
   assert.ok(cr.x>=qr.x-1&&cr.x+cr.width<=qr.x+qr.width+1,'Answer must remain inside its row');
  }
  if(desktop){
   assert.ok(qr.height<=100,'Desktop row should not exceed 100px');
   assert.ok(Math.abs(answers[0].y-answers[1].y)<1,'Yes and No align horizontally: '+JSON.stringify(answers));
   assert.ok(answers.every(a=>a.x>=lr.x+lr.width-1||a.x+a.width<=lr.x+1),'Answers separate from question text');
  }else{
   assert.ok(answers[0].y>=lr.y+lr.height-1,'On mobile, answers appear beneath question');
   assert.ok(qr.height<=195,'Mobile question must fit a compact block');
  }
 }
 const q=questions.first();
 const yes=q.locator('input[value="yes"]'),no=q.locator('input[value="no"]');
 assert.equal(await yes.isChecked(),false,'Eligibility questions must not be preselected');
 await q.locator('label:has(input[value="yes"])').click();
 assert.equal(await yes.isChecked(),true);
 await q.locator('label:has(input[value="no"])').click();
 assert.equal(await no.isChecked(),true);
 assert.equal(await yes.isChecked(),false,'Radio responses remain mutually exclusive');
 if(three){
  await q.locator('input[value="unknown"]').check();
  assert.equal(await no.isChecked(),false);
 }
 await ensureNoOverflow(page);
}
async function assertCheckboxLayout(page){
 const boxes=page.locator('.diagnosis-option input[type="checkbox"]:visible');
 assert.ok(await boxes.count()>0);
 for(const input of await boxes.all()){
  const b=await size(input);assert.ok(b.width>=16&&b.width<=20&&b.height>=16&&b.height<=20,'Checkbox must stay compact');
 }
 const c=boxes.first();await c.check();assert.equal(await c.isChecked(),true);
 await ensureNoOverflow(page);
}

test('ELORA CRF stays compact, usable and responsive in English and Arabic',async()=>{
 const launch={headless:true,args:['--no-sandbox']};
 if(process.env.CHROMIUM_PATH)launch.executablePath=process.env.CHROMIUM_PATH;
 const browser=await chromium.launch(launch);
 try{
  for(const {lang,theme,width,height} of [
   {lang:'en',theme:'dark',width:1440,height:1000},
   {lang:'en',theme:'blue',width:1024,height:900},
   {lang:'ar',theme:'dark',width:390,height:844},
   {lang:'ar',theme:'blue',width:1440,height:1000},
   {lang:'en',theme:'dark',width:360,height:800}
  ]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const desktop=width>700;
   await page.setContent(fixture({lang,theme}));
   await assertQuestionLayout(page,desktop,false);
   assert.equal(await page.locator('[data-elora-progress][aria-current="step"]').getAttribute('data-elora-progress'),'0');
   if(process.env.CRF_SCREENSHOT_DIR&&width===1440&&lang==='en'){
    await page.locator('.elora-section>h4').first().scrollIntoViewIfNeeded();
    await page.screenshot({path:process.env.CRF_SCREENSHOT_DIR+'/elora-enrollment-dark.png',fullPage:true});
   }
   if(process.env.CRF_SCREENSHOT_DIR&&lang==='ar'&&width===390)await page.screenshot({path:process.env.CRF_SCREENSHOT_DIR+'/elora-enrollment-mobile-ar.png',fullPage:true});
   await page.locator('#wizardNext').click();
   assert.equal(await page.locator('[data-elora-progress][aria-current="step"]').getAttribute('data-elora-progress'),'1');
   await assertCheckboxLayout(page);
   if(process.env.CRF_SCREENSHOT_DIR&&width===1440&&lang==='en')await page.screenshot({path:process.env.CRF_SCREENSHOT_DIR+'/elora-treatment-dark.png',fullPage:true});
   await page.locator('#wizardNext').click();
   assert.equal(await page.locator('[data-elora-progress][aria-current="step"]').getAttribute('data-elora-progress'),'2');
   assert.equal(await page.locator('[name="lab_creatinine"]:visible').count(),1);
   await ensureNoOverflow(page);
   if(process.env.CRF_SCREENSHOT_DIR&&width===1440&&lang==='en')await page.screenshot({path:process.env.CRF_SCREENSHOT_DIR+'/elora-baseline-dark.png',fullPage:true});
   await page.locator('#wizardBack').click();
   await page.locator('#wizardBack').click();
   assert.equal(await page.locator('input[name="sc_'+ELORA_SCREENING[0][0]+'"][value="no"]').isChecked(),true,'Back/next preserve selected screening response');
   await page.setContent(fixture({lang,theme,kind:'screening'}));
   await assertQuestionLayout(page,desktop,true);
   for(const kind of ['followup1','followup2']){
    await page.setContent(fixture({lang,theme,kind}));
    await assertCheckboxLayout(page);
    await ensureNoOverflow(page);
    if(process.env.CRF_SCREENSHOT_DIR&&width===1440&&lang==='en'&&kind==='followup2')await page.screenshot({path:process.env.CRF_SCREENSHOT_DIR+'/elora-followup-dark.png',fullPage:true});
   }
   await page.close();
  }
 }finally{await browser.close()}
});
