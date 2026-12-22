/* ELORA CRF, 6 pages. v1 additive schema; no legacy data conversion.
 * GLENPA refers to the investigationally observed marketed treatment, not the study title.
 * Patient initials remain in clinic-only patientDirectory, never in study records.
 */
export const ELORA_VERSION='ELORA-CRF-2026';
export const ELORA_PHASES=['baseline','followup1','followup2'];
export const ELORA_SCREENING=[
 ['age18','Age ≥18 years','العمر 18 سنة أو أكثر',true],
 ['t2dm','Confirmed type 2 diabetes mellitus','السكري من النوع الثاني مؤكد',true],
 ['hba1cRange','HbA1c >7.5% and <10%','HbA1c أعلى من 7.5% وأقل من 10%',true],
 ['independentTreatment','GLENPA initiated or switched per local labeling, independent clinical decision','بدء أو التحويل إلى GLENPA وفق النشرة وبقرار طبي مستقل',true],
 ['consent','Able and willing to consent; informed consent obtained','تم الحصول على الموافقة المستنيرة',true],
 ['type1','Type 1 diabetes mellitus','السكري من النوع الأول',false],
 ['hypersensitivity','Hypersensitivity to empagliflozin, linagliptin, SGLT2/DPP4 inhibitors or excipients','فرط حساسية للمكونات أو الأدوية ذات الصلة',false],
 ['pregnancy','Pregnancy or lactation','حمل أو إرضاع',false],
 ['ageOver75','Age >75 years','عمر أكبر من 75 سنة',false],
 ['unreliableAssessments','Condition preventing reliable study assessments','حالة تعيق تقييمات الدراسة',false],
 ['contraindication','GLENPA contraindication per local labeling','مانع استعمال GLENPA وفق النشرة',false],
 ['interventionalTrial','Interventional trial that interferes with assessments','مشاركة بتجربة تدخلية تعيق التقييم',false]
];
export const ELORA_HISTORY=[
 ['Hypertension','ارتفاع ضغط الدم'],
 ['Dyslipidemia','اضطراب الدهون'],
 ['ASCVD','مرض قلبي وعائي تصلبي'],
 ['HF','قصور القلب'],
 ['CKD','مرض الكلى المزمن'],
 ['Other','أخرى'],
 ['None','لا يوجد']
];
export const ELORA_ADRS=[
 ['Hypoglycemia','هبوط السكر'],
 ['UTI','عدوى المسالك البولية'],
 ['Genital infection','عدوى تناسلية'],
 ['Polyuria','كثرة التبول'],
 ['Dizziness/dehydration','دوار / جفاف'],
 ['Other','أخرى'],
 ['None','لا يوجد']
];
export const ELORA_SATISFACTION=['Very satisfied','Satisfied','Neutral','Dissatisfied','Very dissatisfied','Unknown'];
export const ELORA_LABS=[
 ['hba1c','HbA1c (%)','HbA1c (%)','number','0.1',true,'all'],
 ['fpg','Fasting plasma glucose (mg/dL)','سكر صائم (mg/dL)','number','0.1',true,'all'],
 ['weight','Weight (kg)','الوزن (kg)','number','0.1',true,'all'],
 ['egfr','eGFR (mL/min/1.73 m²)','eGFR','number','0.1',true,'all'],
 ['creatinine','Serum creatinine (mg/dL)','كرياتينين الدم (mg/dL)','number','0.01',true,'all'],
 ['ldl','LDL-C (mg/dL)','LDL-C','number','0.1',false,'ends'],
 ['hdl','HDL-C (mg/dL)','HDL-C','number','0.1',false,'ends'],
 ['totalChol','Total cholesterol (mg/dL)','الكوليسترول الكلي','number','0.1',false,'ends'],
 ['triglycerides','Triglycerides (mg/dL)','الدهون الثلاثية','number','0.1',false,'ends'],
 ['alt','ALT (U/L)','ALT','number','0.1',false,'ends'],
 ['cPeptide','C-peptide (ng/mL)','C-peptide','number','0.01',false,'ends'],
 ['spotUrineGlucose','Spot urine glucose (value/unit or dipstick grade)','سكر البول العشوائي (القيمة والوحدة أو الدرجة)','text','',false,'all'],
 ['urine24hGlucose','24-hour urine glucose excretion (g/24 h)','طرح سكر البول خلال 24 ساعة','number','0.1',false,'all'],
 ['urine24hVolume','24-hour urine volume (mL)','حجم البول خلال 24 ساعة','number','1',false,'all'],
 ['glucoseAtUrineSampling','Blood glucose at urine sampling (mg/dL)','سكر الدم وقت سحب عينة البول','number','0.1',false,'all']
];
const x=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=(en,ar,lang)=>lang==='ar'?ar:en;
const opt=(value,text)=>'<option value="'+x(value)+'">'+x(text)+'</option>';
const input=(name,title,type='text',more='')=>'<label>'+title+'<input name="'+name+'" type="'+type+'" '+more+'></label>';
const select=(name,title,values,lang,required=false)=>'<label>'+title+'<select name="'+name+'" '+(required?'required':'')+'>'+opt('',label('Select…','اختر…',lang))+values.map(e=>typeof e==='string'?opt(e,e):opt(e[0],label(e[1],e[2],lang))).join('')+'</select></label>';
const checklist=(name,entries,lang)=>'<div class="span2 elora-field-group"><span class="field-label">'+
 label(name==='adrs'?'Adverse drug reactions':name==='missedReasons'?'Reason for missed doses':'Relevant medical history',name==='adrs'?'التفاعلات الدوائية الضارة':name==='missedReasons'?'سبب فوات الجرعات':'التاريخ المرضي المهم',lang)+'</span><div class="diagnosis-grid">'+
 entries.map(([v,ar])=>'<label class="diagnosis-option"><input type="checkbox" name="'+name+'" value="'+x(v)+'"><span>'+label(v,ar,lang)+'</span></label>').join('')+'</div></div>';
function yesNo(key,title,lang,allowUnknown=false){
 const questionId='elora-question-'+key;
 const answer=(value,text,required=false)=>'<label class="elora-choice"><input type="radio" name="sc_'+key+'" value="'+value+'" '+(required?'required':'')+'><span>'+text+'</span></label>';
 return '<div class="elora-question" role="group" aria-labelledby="'+questionId+'"><span class="elora-question-text" id="'+questionId+'">'+title+'</span><div class="elora-answers'+(allowUnknown?' elora-answers-three':'')+'">'+
 answer('yes',label('Yes','نعم',lang),true)+
 answer('no',label('No','لا',lang))+
 (allowUnknown?answer('unknown',label('Not assessed','لم يقيّم',lang)):'')+'</div></div>';
}
export function screeningHtml(lang='en'){
 return '<div class="elora-section"><h3>'+label('1 | Screening and baseline','1 | الفحص والزيارة الأساسية',lang)+'</h3>'+
 '<p class="help">'+label('Only eligible, consented participants can be enrolled. Record every inclusion and exclusion response.','لا يُسجّل إلا المشارك المستوفي للشروط بعد الموافقة المستنيرة. يجب توثيق جميع إجابات الأهلية.',lang)+'</p>'+
 '<div class="field-grid">'+input('consentDate',label('Informed consent date','تاريخ الموافقة المستنيرة',lang),'date','required')+
 input('participantInitials',label('Participant initials (clinic-only)','الأحرف الأولى للمشارك (للعيادة فقط)',lang),'text','maxlength="12" required')+'</div>'+
 '<h4>'+label('Inclusion criteria','معايير الاشتمال',lang)+'</h4>'+
 ELORA_SCREENING.filter(e=>e[3]).map(([key,en,ar,yes])=>yesNo(key,label(en,ar,lang),lang)).join('')+
 '<h4>'+label('Exclusion criteria — present?','معايير الاستبعاد — هل هي موجودة؟',lang)+'</h4>'+
 ELORA_SCREENING.filter(e=>!e[3]).map(([key,en,ar,yes])=>yesNo(key,label(en,ar,lang),lang)).join('')+
 '</div>';
}
export function screeningOutcomeHtml(lang='en'){
 return '<div class="elora-section"><h3>'+label('Screening outcome · Not enrolled','نتيجة الفحص · لم يسجل',lang)+'</h3>'+
 '<p class="help">'+label('Record a coded screening outcome only when permitted by approved study procedures. Do not enter names, initials or contact information in this separate log.','وثّق نتيجة فحص مرمّزة فقط وفق إجراءات الدراسة المعتمدة. لا تدخل أسماء أو أحرفًا أولى أو بيانات اتصال في هذا السجل المنفصل.',lang)+'</p>'+
 '<div class="field-grid">'+input('screeningDate',label('Screening date','تاريخ الفحص',lang),'date','required')+
 input('consentDate',label('Consent date, if obtained','تاريخ الموافقة إن تم الحصول عليها',lang),'date')+'</div>'+
 '<h4>'+label('Inclusion criteria','معايير الاشتمال',lang)+'</h4>'+
 ELORA_SCREENING.filter(e=>e[3]).map(([key,en,ar,yes])=>yesNo(key,label(en,ar,lang),lang,true)).join('')+
 '<h4>'+label('Exclusion criteria — present?','معايير الاستبعاد — هل هي موجودة؟',lang)+'</h4>'+
 ELORA_SCREENING.filter(e=>!e[3]).map(([key,en,ar,yes])=>yesNo(key,label(en,ar,lang),lang,true)).join('')+
 '<label>'+label('Reason not enrolled (coded clinical reason only)','سبب عدم التسجيل (سبب سريري مرمّز فقط)',lang)+'<textarea name="nonEnrollmentReason" maxlength="400" rows="3" required></textarea></label></div>';
}
export function treatmentProfileHtml(lang='en'){
 return '<div class="elora-section"><h3>'+label('2 | Patient and treatment profile','2 | بيانات المريض والعلاج',lang)+'</h3>'+
 '<div class="field-grid">'+
 '<label>'+label('Diabetes duration','مدة الإصابة بالسكري',lang)+
 '<select name="diabetesDurationKnown" required>'+opt('Known',label('Known','معروفة',lang))+opt('Unknown',label('Unknown (UNK)','غير معروفة',lang))+'</select></label>'+
 checklist('relevantHistory',ELORA_HISTORY,lang)+
 '<label class="span2">'+label('Previous diabetes therapy (drug / dose, or None)','علاج السكري السابق (الدواء/الجرعة أو لا يوجد)',lang)+
 '<textarea name="previousDiabetesTherapy" rows="2" maxlength="600" placeholder="'+label('None or drug / dose','لا يوجد أو اسم الدواء / الجرعة',lang)+'" required></textarea></label>'+
 select('treatmentMode',label('GLENPA initiation / switch','بدء GLENPA أو التحويل إليه',lang),['Initiated','Switched'],lang,true)+
 input('treatmentStartDate',label('GLENPA start date','تاريخ بدء GLENPA',lang),'date','required')+
 select('prescribedStrength',label('Prescribed strength (once daily)','التركيز الموصوف (مرة يوميًا)',lang),['10/5 mg','25/5 mg'],lang,true)+
 '<label class="span2">'+label('Concurrent therapy: diabetes drugs / others (drug / dose)','العلاجات المصاحبة: السكري وغيرها (الدواء/الجرعة)',lang)+
 '<textarea name="concurrentTherapy" maxlength="1000" rows="3"></textarea></label></div></div>';
}
const activeLab=(lab,phase)=>lab[6]==='all'||phase==='baseline'||phase==='followup2';
export function labsHtml(phase,lang='en'){
 const baseline=phase==='baseline';
 return '<div class="elora-section"><h3>'+label('3 | Routine-care laboratory & clinical data','3 | التحاليل والبيانات السريرية الروتينية',lang)+'</h3>'+
 '<p class="help">'+label('All five primary parameters are required for a completed visit. Other measurements are optional and follow the CRF visit schedule.','القياسات الخمسة الأساسية مطلوبة للزيارة المكتملة. القياسات الأخرى اختيارية حسب جدول الزيارات في CRF.',lang)+'</p>'+
 '<div class="field-grid">'+ELORA_LABS.filter(l=>activeLab(l,phase)).map(([key,en,ar,type,step,required])=>
  input('lab_'+key,label(en,ar,lang),type,type==='number'?'min="0" step="'+step+'" '+(baseline&&required?'required':''):'maxlength="120"')).join('')+
 (phase!=='followup1'?select('cPeptideCondition',label('C-peptide sample condition','حالة عينة C-peptide',lang),['Fasting','Random','ND'],lang):'')+
 (baseline?select('baselineSamplingRelation',label('Baseline sample relative to first GLENPA dose','توقيت عينة Baseline بالنسبة لأول جرعة GLENPA',lang),['Before','After','Unknown'],lang,true):'')+
 '</div></div>';
}
export function followupHtml(phase,lang='en'){
 if(phase==='baseline')return '';
 const last=phase==='followup2';
 return '<div class="elora-section"><h3>'+label('4 | Follow-up and compliance','4 | المتابعة والالتزام بالعلاج',lang)+'</h3>'+
 '<div class="field-grid">'+
 select('visitStatus',label('Visit status','حالة الزيارة',lang),['Completed','Missed'],lang,true)+
 input('investigatorCode',label('Investigator code','رمز الباحث',lang),'text','maxlength="40" required')+
 input('prescribedDoses',label('Prescribed doses in period','الجرعات الموصوفة خلال الفترة',lang),'number','min="0" step="1"')+
 (phase==='followup1'?select('missedDosesReported',label('Missed doses reported? (Month 1)','هل أبلغ المريض عن جرعات فائتة؟ (الشهر الأول)',lang),['No','Yes'],lang):'')+
 input('missedDoses',label('Missed pills (patient report)','عدد الجرعات الفائتة حسب المريض',lang),'number','min="0" step="1"')+
 '<div class="span2 help">'+label('Compliance (%) = (prescribed − missed) / prescribed × 100. Automatically calculated from entered doses.','نسبة الالتزام = (الموصوف − الفائت) ÷ الموصوف × 100. تُحسب تلقائيًا من عدد الجرعات.',lang)+'</div>'+
 checklist('missedReasons',[['NA','لا ينطبق'],['Forgetfulness','النسيان'],['AE','أحداث ضارة'],['Cost','التكلفة'],['Availability','التوفر'],['Concerns','مخاوف'],['Other','أخرى']],lang)+
 '<label class="span2">'+label('Other missed-dose reason','سبب آخر لفوات الجرعات',lang)+'<input name="missedReasonOther" maxlength="200"></label>'+
 select('treatmentStatus',label('Current GLENPA status / strength','الحالة الحالية لـ GLENPA / التركيز',lang),['10/5 mg','25/5 mg','Held','Stopped'],lang)+
 select('treatmentChangesStatus',label('Treatment changes, holds or stops','تغييرات العلاج أو إيقافه',lang),['None','Yes'],lang)+
 '<label class="span2">'+label('Changes including diabetes/lipid drugs','التغييرات بما فيها أدوية السكري والدهون',lang)+'<textarea name="treatmentChanges" maxlength="600" rows="2"></textarea></label>'+
 '<label class="span2">'+label('Date / reason of change','تاريخ / سبب التغيير',lang)+'<textarea name="treatmentChangeReason" maxlength="300" rows="2"></textarea></label>'+
 '</div><h3>'+label('Adverse drug reactions and evaluation','التفاعلات الدوائية الضارة والتقييم',lang)+'</h3>'+
 checklist('adrs',ELORA_ADRS,lang)+
 '<div class="field-grid">'+
 '<label class="span2">'+label('Other adverse reaction (specify)','تفاعل ضار آخر (حدد)',lang)+'<input name="otherAdr" maxlength="200"></label>'+
 '<label class="span2">'+label('Concurrent therapy at this visit','العلاجات المصاحبة في هذه الزيارة',lang)+'<textarea name="visitConcurrentTherapy" maxlength="600" rows="2"></textarea></label>'+
 '<label class="span2">'+label('Relevant history at this visit','التاريخ المرضي المهم في هذه الزيارة',lang)+'<textarea name="visitRelevantHistory" maxlength="600" rows="2"></textarea></label>'+
 select('satisfaction',label("Doctor's overall treatment satisfaction","تقييم الطبيب للرضا العام عن العلاج",lang),ELORA_SATISFACTION,lang)+
 '</div></div>'+
 ((last||phase==='followup1')?'<div class="elora-section"><h3>'+label(last?'5 | Final study status (Month 3)':'Early exit (if applicable)',last?'5 | الوضع النهائي للدراسة (الشهر الثالث)':'خروج مبكر (إن وجد)',lang)+'</h3>'+
 '<p class="help">'+label(last?'Complete final status and investigator details.':'Leave final status blank unless the participant exits early.',last?'أكمل الوضع النهائي وبيانات الباحث.':'اترك الوضع النهائي فارغًا إلا إذا خرج المشارك مبكرًا.',lang)+' '+label('Retain the approved signed document separately. A recorded name and date are not an electronic signature.','احتفظ بالوثيقة الموقّعة المعتمدة بشكل منفصل. الاسم والتاريخ الموثقان ليسا توقيعًا إلكترونيًا.',lang)+'</p>'+
 '<div class="field-grid">'+select('finalStatus',label('Final study status','الوضع النهائي',lang),last?['Completed','Withdrawal','Lost to follow-up','Others']:['Withdrawal','Lost to follow-up','Others'],lang,last)+
 input('lastContactDate',label('Last contact date','آخر تاريخ تواصل',lang),'date',last?'required':'')+
 '<label class="span2">'+label('Reason for early exit / Other status','سبب الخروج المبكر / وضع آخر',lang)+'<textarea name="earlyExitReason" rows="2" maxlength="400"></textarea></label>'+
 input('investigatorSignature',label('Investigator signature reference · recorded name','مرجع توقيع الباحث · الاسم الموثّق',lang),'text',(last?'required ':'')+'maxlength="120"')+
 input('investigatorSignatureDate',label('Investigator signature date','تاريخ توقيع الباحث',lang),'date',last?'required':'')+
 '</div></div>':'')+
 '<div class="elora-section"><h3>'+label('Safety | CIOMS Form','السلامة | نموذج CIOMS',lang)+'</h3>'+
 '<p class="help">'+label('For a suspected adverse drug reaction, complete the applicable CIOMS safety documentation and follow your organization’s pharmacovigilance reporting procedure. Recording an ADR here does not replace safety reporting. Retain the approved signed safety form separately.','عند الاشتباه بتفاعل دوائي ضار، يجب تعبئة نموذج CIOMS المطلوب واتباع إجراءات اليقظة الدوائية المعتمدة. التسجيل هنا لا يُغني عن الإبلاغ الرسمي. احتفظ بنموذج السلامة الموقّع المعتمد بشكل منفصل.',lang)+'</p>'+
 input('safetyPhysicianSignature',label('Physician signature reference · recorded name','مرجع توقيع الطبيب · الاسم الموثّق',lang),'text','maxlength="120"')+
 input('safetySignatureDate',label('Safety signature date','تاريخ توقيع نموذج السلامة',lang),'date')+'</div>';
}
const val=(form,key)=>String(form.get(key)||'').trim();
const num=(form,key,required)=>{const raw=val(form,key);if(!raw){if(required)throw Error(key+' is required');return null}const x=Number(raw);if(!Number.isFinite(x)||x<0||x>100000)throw Error('Invalid '+key);return x};
const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
const requiredDate=(v,key)=>{if(!validDate(v))throw Error('Invalid '+key);return v};
const many=(form,name,allowed)=>{const list=form.getAll(name).map(String);if(list.some(x=>!allowed.includes(x)))throw Error('Invalid '+name);return [...new Set(list)]};
export function readScreeningOutcome(form){
 const screening={};
 for(const [key] of ELORA_SCREENING){
  const v=val(form,'sc_'+key);
  if(!['yes','no','unknown'].includes(v))throw Error('Screening response missing: '+key);
  screening[key]=v==='unknown'?null:v==='yes';
 }
 const screeningDate=requiredDate(val(form,'screeningDate'),'screening date');
 const consentDate=val(form,'consentDate');
 if(screening.consent&&(!validDate(consentDate)||consentDate>screeningDate))throw Error('Enter consent date on or before screening');
 if(screening.consent!==true&&consentDate)throw Error('Do not record a consent date if consent was not obtained');
 const nonEnrollmentReason=val(form,'nonEnrollmentReason');
 if(!nonEnrollmentReason||nonEnrollmentReason.length>400)throw Error('Reason not enrolled is required (maximum 400 characters)');
 const criteriaMet=ELORA_SCREENING.every(([key,,,expected])=>screening[key]===expected);
 return {version:ELORA_VERSION,screeningDate,consentDate:consentDate||null,screening,criteriaMet,enrolled:false,nonEnrollmentReason};
}
export function readScreening(form,age,hba1c){
 const s={};
 for(const [key,_,__,expected] of ELORA_SCREENING){
  const v=val(form,'sc_'+key);
  if(!['yes','no'].includes(v))throw Error('Screening response missing: '+key);
  s[key]=v==='yes';
  if(s[key]!==expected)throw Error('Participant does not meet ELORA criteria: '+key);
 }
 if(age>75||!(hba1c>7.5&&hba1c<10))throw Error('ELORA eligibility: age must be 18–75 and baseline HbA1c >7.5% and <10%.');
 return s;
}
export function readPatientCrf(form,age,hba1c){
 const screening=readScreening(form,age,hba1c);
 const history=many(form,'relevantHistory',ELORA_HISTORY.map(x=>x[0]));
 if(history.includes('None')&&history.length>1)throw Error('None cannot be combined with conditions');
 const mode=val(form,'treatmentMode'),strength=val(form,'prescribedStrength');
 if(!['Initiated','Switched'].includes(mode)||!['10/5 mg','25/5 mg'].includes(strength))throw Error('GLENPA initiation and strength are required');
 return {
  version:ELORA_VERSION,screening,eligible:true,
  consentDate:requiredDate(val(form,'consentDate'),'consent date'),
  relevantHistory:history,
  previousDiabetesTherapy:val(form,'previousDiabetesTherapy').slice(0,600),
  diabetesDurationUnknown:val(form,'diabetesDurationKnown')==='Unknown',
  treatmentMode:mode,treatmentStartDate:requiredDate(val(form,'treatmentStartDate'),'GLENPA start date'),
  prescribedStrength:strength,concurrentTherapy:val(form,'concurrentTherapy').slice(0,1000)
 };
}
export function readVisitCrf(form,phase){
 const status=phase==='baseline'?'Completed':val(form,'visitStatus');
 if(!['Completed','Missed'].includes(status))throw Error('Visit status required');
 const completed=status==='Completed';
 const labs={};
 for(const [key,_,__,type,step,required] of ELORA_LABS){
  if(!activeLab([key,_,__,type,step,required,key==='ldl'||key==='hdl'||key==='totalChol'||key==='triglycerides'||key==='alt'||key==='cPeptide'?'ends':'all'],phase))continue;
  labs[key]=type==='text'?val(form,'lab_'+key).slice(0,120):num(form,'lab_'+key,completed&&required);
 }
 labs.cPeptideCondition=phase==='followup1'?'':val(form,'cPeptideCondition');
 if(labs.cPeptideCondition&&!['Fasting','Random','ND'].includes(labs.cPeptideCondition))throw Error('Invalid C-peptide condition');
 if(phase==='baseline'){
  const relation=val(form,'baselineSamplingRelation');
  if(!['Before','After','Unknown'].includes(relation))throw Error('Baseline sampling relative to dose required');
  return {version:ELORA_VERSION,visitStatus:status,labs,baselineSamplingRelation:relation};
 }
 const investigatorCode=val(form,'investigatorCode');
 if(!investigatorCode||investigatorCode.length>40)throw Error('Investigator code required (maximum 40 characters)');
 const prescribedDoses=num(form,'prescribedDoses',false);
 let missedDoses=num(form,'missedDoses',false);
 let missedDosesReported=phase==='followup1'?val(form,'missedDosesReported'):'';
 if(phase==='followup1'&&completed&&!['No','Yes'].includes(missedDosesReported))throw Error('Record whether missed doses were reported');
 if(missedDosesReported&&!['No','Yes'].includes(missedDosesReported))throw Error('Invalid missed-dose response');
 if(missedDosesReported==='No'){
  if(missedDoses!==null&&missedDoses!==0)throw Error('No missed doses cannot be combined with a positive missed-pill count');
  missedDoses=0;
 }else if(missedDosesReported==='Yes'&&(!Number.isInteger(missedDoses)||missedDoses<1))throw Error('Record the number of missed pills when Yes is selected');
 if(prescribedDoses!==null&&(!Number.isInteger(prescribedDoses)||prescribedDoses<1))throw Error('Prescribed doses must be a positive integer');
 if(missedDoses!==null&&(!Number.isInteger(missedDoses)||(prescribedDoses!==null&&missedDoses>prescribedDoses)))throw Error('Missed doses cannot exceed prescribed doses');
 if(!missedDosesReported&&missedDoses!==null)missedDosesReported=missedDoses===0?'No':'Yes';
 const compliance=prescribedDoses===null||missedDoses===null?null:
  Math.round(((prescribedDoses-missedDoses)/prescribedDoses)*10000)/100;
 const reasons=many(form,'missedReasons',['NA','Forgetfulness','AE','Cost','Availability','Concerns','Other']);
 const adrs=many(form,'adrs',ELORA_ADRS.map(x=>x[0]));
 const treatmentStatus=val(form,'treatmentStatus'),changed=val(form,'treatmentChangesStatus');
 if((completed||treatmentStatus)&&!['10/5 mg','25/5 mg','Held','Stopped'].includes(treatmentStatus)||
  (completed||changed)&&!['None','Yes'].includes(changed))throw Error('Treatment status and treatment changes must be recorded for a completed visit');
 const satisfaction=val(form,'satisfaction');
 if((completed||satisfaction)&&!ELORA_SATISFACTION.includes(satisfaction))throw Error('Doctor satisfaction is required for a completed visit');
 if(reasons.includes('NA')&&reasons.length>1)throw Error('NA cannot be combined with other missed-dose reasons');
 if(missedDoses!==null&&missedDoses>0&&reasons.includes('NA'))throw Error('NA does not apply when doses were missed');
 if(adrs.includes('None')&&adrs.length>1)throw Error('None cannot be combined with adverse reactions');
 if(reasons.includes('Other')&&!val(form,'missedReasonOther'))throw Error('Specify the other missed-dose reason');
 if(adrs.includes('Other')&&!val(form,'otherAdr'))throw Error('Specify the other adverse reaction');
 const safetyName=val(form,'safetyPhysicianSignature'),safetyDate=val(form,'safetySignatureDate');
 if((safetyName||safetyDate)&&(!safetyName||!validDate(safetyDate)))throw Error('Enter both the safety physician recorded name and date');
 const followup={version:ELORA_VERSION,visitStatus:status,labs,investigatorCode,missedDosesReported,
  prescribedDoses,missedDoses,compliance,complianceCategory:compliance===null?'Unknown':compliance>=80?'≥80%':'<80%',
  missedReasons:reasons,missedReasonOther:val(form,'missedReasonOther').slice(0,200),
  treatmentStatus,treatmentChangesStatus:changed,treatmentChanges:val(form,'treatmentChanges').slice(0,600),
  treatmentChangeReason:val(form,'treatmentChangeReason').slice(0,300),
  adrs,otherAdr:val(form,'otherAdr').slice(0,200),
  concurrentTherapy:val(form,'visitConcurrentTherapy').slice(0,600),
  relevantHistory:val(form,'visitRelevantHistory').slice(0,600),
  satisfaction,
  safetyPhysicianSignature:val(form,'safetyPhysicianSignature').slice(0,120),
  safetySignatureDate:val(form,'safetySignatureDate')
 };
 if(phase==='followup2'||(phase==='followup1'&&val(form,'finalStatus'))){
  const finalStatus=val(form,'finalStatus');
  if(!['Completed','Withdrawal','Lost to follow-up','Others'].includes(finalStatus))throw Error('Final study status required');
  followup.finalStatus=finalStatus;
  followup.lastContactDate=requiredDate(val(form,'lastContactDate'),'last contact date');
  followup.earlyExitReason=val(form,'earlyExitReason').slice(0,400);
  followup.investigatorSignature=val(form,'investigatorSignature').slice(0,120);
  followup.investigatorSignatureDate=requiredDate(val(form,'investigatorSignatureDate'),'investigator signature date');
  if(!followup.investigatorSignature)throw Error('Investigator signature/name required');
 }
 return followup;
}
export function eloraDetails(patient,visit,lang='en'){
 const d=visit?.elora||{},labs=d.labs||{};
 const header=([en,ar])=>label(en,ar,lang);
 const row=(label,value)=>'<div class="elora-detail"><small>'+x(label)+'</small><strong>'+x(value==null||value===''?'—':Array.isArray(value)?value.join(', '):value)+'</strong></div>';
 const list=[];
 for(const [key,en,ar,_,__,required] of ELORA_LABS){
  if(labs[key]!==undefined)list.push(row(header([en,ar]),labs[key]));
 }
 if(labs.cPeptideCondition)list.push(row(header(['C-peptide sample condition','حالة عينة C-peptide']),labs.cPeptideCondition));
 if(d.baselineSamplingRelation)list.push(row(header(['Baseline sampling relative to first dose','توقيت عينة Baseline']),d.baselineSamplingRelation));
 if(d.visitStatus)list.push(row(header(['Visit status','حالة الزيارة']),d.visitStatus));
 if(d.prescribedDoses!=null)list.push(row(header(['Prescribed doses','الجرعات الموصوفة']),d.prescribedDoses));
 if(d.missedDosesReported)list.push(row(header(['Missed doses reported?','هل أُبلغ عن جرعات فائتة؟']),d.missedDosesReported));
 if(d.missedDoses!=null)list.push(row(header(['Missed pills','الجرعات الفائتة']),d.missedDoses));
 if(d.compliance!=null)list.push(row(header(['Compliance','الالتزام']),d.compliance+'% ('+d.complianceCategory+')'));
 for(const [key,en,ar] of [
  ['investigatorCode','Investigator code','رمز الباحث'],
  ['missedReasons','Missed-dose reasons','أسباب فوات الجرعات'],
  ['missedReasonOther','Other missed-dose reason','سبب آخر لفوات الجرعات'],
  ['treatmentStatus','GLENPA current status','حالة GLENPA'],
  ['treatmentChangesStatus','Treatment changes recorded?','هل تم تسجيل تغييرات العلاج؟'],
  ['treatmentChanges','Treatment changes','تغييرات العلاج'],
  ['treatmentChangeReason','Date / reason for changes','تاريخ/سبب التغيير'],
  ['adrs','Adverse drug reactions','التفاعلات الدوائية الضارة'],
  ['otherAdr','Other ADR','تفاعل آخر'],
  ['concurrentTherapy','Concurrent therapy','العلاجات المصاحبة'],
  ['relevantHistory','Relevant history','التاريخ المرضي'],
  ['satisfaction','Doctor satisfaction','رضا الطبيب'],
  ['finalStatus','Final study status','الحالة النهائية'],
  ['lastContactDate','Last contact date','آخر تواصل'],
  ['earlyExitReason','Early exit reason','سبب الخروج المبكر'],
  ['investigatorSignature','Investigator recorded name (signed document retained separately)','اسم الباحث الموثّق (التوقيع محفوظ بشكل منفصل)'],
  ['investigatorSignatureDate','Signature date','تاريخ التوقيع'],
  ['safetyPhysicianSignature','Safety physician recorded name','اسم طبيب السلامة الموثّق'],
  ['safetySignatureDate','Safety signature date','تاريخ توقيع السلامة']
 ]){
  if(d[key]!==undefined)list.push(row(header([en,ar]),d[key]));
 }
 return '<div class="elora-details-grid">'+list.join('')+'</div>';
}
export function eloraPatientDetails(patient,lang='en'){
 const e=patient?.elora;if(!e)return '';
 const arr=[
  ['Consent date','تاريخ الموافقة',e.consentDate],
  ['Screening / eligible','الأهلية',e.eligible?'Eligible / Enrolled':'Not eligible'],
  ['Previous diabetes therapy','علاج السكري السابق',e.previousDiabetesTherapy],
  ['Initiated / switched','بدأ / حوّل',e.treatmentMode],
  ['GLENPA start date','تاريخ بدء GLENPA',e.treatmentStartDate],
  ['Prescribed strength','التركيز الموصوف',e.prescribedStrength],
  ['Relevant history','التاريخ المرضي المهم',e.relevantHistory],
  ['Concurrent therapy','العلاجات المصاحبة',e.concurrentTherapy],
  ['Diabetes duration unknown','مدة السكري غير معروفة',e.diabetesDurationUnknown?'Yes':'No']
 ];
 return '<div class="elora-details-grid">'+arr.map(([en,ar,value])=>
  '<div class="elora-detail"><small>'+x(label(en,ar,lang))+'</small><strong>'+x(value==null||value===''?'—':Array.isArray(value)?value.join(', '):value)+'</strong></div>'
 ).join('')+'</div>';
}
