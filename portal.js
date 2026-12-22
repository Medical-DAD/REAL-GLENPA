
import{initializeApp,deleteApp}from'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import{getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,deleteUser,setPersistence,browserSessionPersistence,sendPasswordResetEmail}from'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import{getFirestore,doc,getDoc,getDocs,getDocFromServer,getDocsFromServer,collection,query,where,setDoc,updateDoc,writeBatch,serverTimestamp}from'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import{firebaseConfig}from'./firebase-config.js';
import{downloadClinicTemplate,readClinicTemplate}from'./excel-lite.js?v=20261014-excel-fix-v4';
import{STUDY_PHASES,STUDY_MEASURES,validDate,evaluatePatient,aggregateStudy,patientTrendMarkup,patientQualityMarkup,reportHtml,qualityCsv,clinicSummaryCsv}from'./study-analytics.js?v=elora-alignment-v5';
import{ELORA_VERSION,ELORA_PHASES,ELORA_SCREENING,ELORA_LABS,screeningHtml,screeningOutcomeHtml,treatmentProfileHtml,labsHtml,followupHtml,readScreeningOutcome,readPatientCrf,readVisitCrf,eloraPatientDetails,eloraDetails}from'./elora-crf.js?v=elora-alignment-v5';

const fb=initializeApp(firebaseConfig),auth=getAuth(fb),db=getFirestore(fb);
const ADMIN_EMAIL='medicaldepartmentdad@gmail.com';
// Firebase Auth requires an internal email identifier, but clinic staff never enter or see it.
// Using this app's Firebase Auth domain avoids needing real staff email addresses.
const INTERNAL_CLINIC_DOMAIN='glenpa-real.firebaseapp.com';

const ADMIN_PAGE=document.body.dataset.portal==='admin';
const WEB_URL='https://medical-dad.github.io/REAL-GLENPA/';
const $=id=>document.getElementById(id);
const current={language:'en',theme:'blue',user:null,profile:null,view:'overview',clinics:[],patients:[],users:[],patient:null,selectedClinic:null,visitDocs:new Map(),patientNames:new Map(),nameDirectoryReady:false,screeningOutcomes:[],screeningReady:false,settingsReady:false,bulkRows:null,settings:{studyTitle:'ELORA',enrollmentEnabled:false},busy:false,alert:'',ready:false};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;',"'":'&#39;'}[c]));
const t=(en,ar)=>current.language==='ar'?ar:en;
const isAdmin=()=>current.profile?.role==='study_oversight';
const clinicKey=()=>current.profile?.clinicCode||'';
const isDemo=()=>clinicKey()==='clinicdemo';
const patientCollection=()=>isDemo()?'demoPatients':'patients';
const directoryCollection=()=>isDemo()?'demoPatientDirectory':'patientDirectory';
const screeningCollection=()=>isDemo()?'demoScreeningOutcomes':'screeningOutcomes';
const isClinic=()=>current.profile?.role==='clinic';
const isAuthorized=()=>current.user&&current.profile?.active===true&&(isAdmin()||isClinic());
const parseCode=s=>String(s||'').toLowerCase().trim();
const validClinic=s=>/^clinic(0[1-9]|1[0-9]|2[0-6])$/.test(s);
async function emailForUsername(u){if(u==='msl.admin')return ADMIN_EMAIL;const handle=await getDoc(doc(db,'loginHandles',u));if(!handle.exists())throw Error('Account has not been provisioned.');return handle.data().email;}
function escapeCsv(x){let v=String(x??'');if(/^[\s]*[=+@-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'}
function status(message,kind){current.alert=message;const el=$('globalStatus');el.textContent=message;el.classList.toggle('hidden',!message);el.classList.toggle('critical',kind==='error')}
function settingsTheme(){try{current.theme=localStorage.getItem('glenpa-theme')||'blue'}catch(e){}document.documentElement.dataset.theme=current.theme}
function themeNext(){const a=['blue','green','violet','dark'];current.theme=a[(a.indexOf(current.theme)+1)%a.length];document.documentElement.dataset.theme=current.theme;try{localStorage.setItem('glenpa-theme',current.theme)}catch(e){}}
function updateLanguage(){
 document.documentElement.lang=current.language;document.documentElement.dir=current.language==='ar'?'rtl':'ltr';
 $('language').textContent=current.language==='ar'?'English':'العربية';
 $('signout').textContent=t('Sign out','تسجيل الخروج');
 $('welcomeTitle').textContent=ADMIN_PAGE?t('Study administration, securely connected.','إدارة الدراسة بأمان وسهولة.'):t('Clinical study, connected.','دراستك السريرية، في منصة واحدة.');
 $('welcomeDesc').textContent=ADMIN_PAGE?t('Administrator oversight, clinic account management, study records and enrollment progress.','الإشراف على الدراسة وإدارة العيادات والحسابات والزيارات وتقدم التسجيل.'):t('Secure access for participating clinics. Study records are synchronized through the research database.','دخول مخصص للعيادات المشاركة، وسجلات دراسة متصلة بقاعدة البيانات.');
 $('loginTitle').textContent=ADMIN_PAGE?t('Administrator login','دخول مسؤول الدراسة'):t('Login','تسجيل الدخول');
 $('loginDesc').textContent=ADMIN_PAGE?t('Authorized Medical Affairs access only.','دخول مخصص للمخولين من القسم الطبي فقط.'):t('Access your assigned study workspace.','ادخل إلى مساحة العمل المخصصة لعيادتك.');
 $('usernameLabel').textContent=t('Username','اسم المستخدم');$('passwordLabel').textContent=t('Password','كلمة المرور');
 $('loginButton').textContent=ADMIN_PAGE?t('Open admin dashboard →','فتح لوحة الأدمن ←'):t('Enter portal →','دخول بوابة الدراسة ←');
 if(ADMIN_PAGE)renderAdminRecovery();
 if(!ADMIN_PAGE&&$('clinicRecoveryLabel')){
  $('clinicRecoveryLabel').textContent=t('Forgot your clinic PIN?','نسيت الرقم السري للعيادة؟');
  $('clinicRecoveryHelp').textContent=t('Contact Medical Affairs using the approved support channel. Clinic PINs cannot be retrieved or reset by email from this page.','تواصل مع القسم الطبي عبر قناة الدعم المعتمدة. لا يمكن استرجاع أو تغيير الرقم السري للعيادة بالبريد من هذه الصفحة.');
  $('clinicRecoveryContact').textContent=t('Contact clinic support','التواصل مع دعم العيادات');
 }
 if(isAuthorized())render();
}
function showLoader(message){
 const screen=$('pageLoader');
 if(!screen)return;
 const text=$('loaderMessage');
 if(text)text.textContent=message||t('Connecting securely to your study workspace…','جارٍ الاتصال الآمن بمساحة الدراسة…');
 screen.classList.remove('is-hidden');
 screen.setAttribute('aria-busy','true');
}
function hideLoader(){
 const screen=$('pageLoader');
 if(!screen)return;
 screen.classList.add('is-hidden');
 screen.setAttribute('aria-busy','false');
}
function setBusy(id,bool){const el=$(id);if(el)el.disabled=bool}
function errorMessage(err){
 const code=String(err?.code||'');
 if(code==='auth/invalid-credential'||code==='auth/wrong-password'||code==='auth/user-not-found')return ADMIN_PAGE?t('The administrator credentials are incorrect. Verify your password or use Forgot password?','بيانات دخول الأدمن غير صحيحة. تحقق من كلمة المرور أو استخدم نسيت كلمة المرور؟'):t('Incorrect clinic username or PIN. Contact Medical Affairs if you have forgotten your PIN.','اسم مستخدم العيادة أو الرقم السري غير صحيح. تواصل مع القسم الطبي إذا نسيت الرقم السري.');
 if(code==='auth/unauthorized-domain')return t('Add medical-dad.github.io to Firebase Authentication authorized domains.','يجب إضافة medical-dad.github.io إلى النطاقات المسموحة في Firebase Authentication.');
 if(code==='auth/operation-not-allowed')return t('Enable Email/Password in Firebase Authentication sign-in methods.','يجب تفعيل تسجيل الدخول بالبريد وكلمة المرور في Firebase Authentication.');
 if(code==='auth/email-already-in-use')return t('A Firebase account already exists for this username. Please choose another username or manage the previous account using the local administration tool.','يوجد حساب Firebase بنفس اسم المستخدم. اختر اسمًا آخر أو استخدم أداة الإدارة المحلية لإدارة الحساب القديم.');
 if(code==='auth/weak-password')return t('Firebase requires a password of at least six digits.','يتطلب Firebase كلمة مرور من ستة أرقام على الأقل.');
 if(code.includes('permission-denied'))return t('Firestore denied this operation. Confirm published rules and the active user profile.','رفضت Firestore العملية. تأكد من نشر القواعد وصلاحية حساب المستخدم.');
 if(code.includes('unavailable'))return t('Database temporarily unavailable. Retry.','قاعدة البيانات غير متاحة مؤقتًا. حاول مجددًا.');
 if(err?.message?.startsWith('No study access profile')||err?.message?.startsWith('Inactive or invalid study access profile'))return t('Firebase login succeeded, but this account has no active study access profile.','تم تسجيل الدخول إلى Firebase، لكن حسابك لا يملك صلاحية دراسة مفعلة.');
 return t('Could not complete operation.','تعذّر إكمال العملية.')+' '+String(err?.message||'').slice(0,140);
}
// Administrator recovery sends only to the preconfigured account, never to a user-supplied email.
const adminRecovery={phase:'idle',pending:false,cooling:false};
function renderAdminRecovery(){
 const button=$('sendResetLink');if(!ADMIN_PAGE||!button)return;
 $('forgotPasswordLabel').textContent=t('Forgot password?','نسيت كلمة المرور؟');
 $('recoveryHelp').textContent=t('Send a secure password reset link to the registered administrator email address. No study records will be changed.','أرسل رابطًا آمنًا لإعادة تعيين كلمة المرور إلى بريد الأدمن المسجّل. لن يتم تغيير أي من سجلات الدراسة.');
 button.disabled=adminRecovery.pending||adminRecovery.cooling;
 button.textContent=adminRecovery.pending?t('Sending…','جارٍ الإرسال…'):t('Send reset link','إرسال رابط إعادة التعيين');
 const messages={
  idle:'',
  sending:t('Requesting a reset link…','جارٍ طلب رابط إعادة التعيين…'),
  sent:t('If the administrator account is eligible, a reset link has been sent to its registered email address. Check your inbox and spam folder.','إذا كان حساب الأدمن مؤهلاً، فقد تم إرسال رابط إعادة التعيين إلى بريده المسجّل. تحقق من البريد الوارد والبريد غير المرغوب فيه.'),
  rate:t('Too many requests. Please wait before trying again.','طلبات كثيرة. يرجى الانتظار قبل المحاولة مرة أخرى.'),
  failed:t('Could not send the reset link. Check your connection and try again.','تعذّر إرسال رابط إعادة التعيين. تحقق من الاتصال وحاول مرة أخرى.')
 };
 const message=$('resetMessage');message.textContent=messages[adminRecovery.phase]||'';
 message.classList.toggle('critical',['rate','failed'].includes(adminRecovery.phase));
}
function adminResetCooldown(){
 adminRecovery.cooling=true;
 setTimeout(()=>{adminRecovery.cooling=false;renderAdminRecovery()},60000);
}
async function requestAdminPasswordReset(){
 if(!ADMIN_PAGE||adminRecovery.pending||adminRecovery.cooling)return;
 adminRecovery.pending=true;adminRecovery.phase='sending';renderAdminRecovery();
 try{
  await sendPasswordResetEmail(auth,ADMIN_EMAIL);
  adminRecovery.phase='sent';adminResetCooldown();
 }catch(err){
  const code=String(err?.code||'');
  // Do not reveal whether a registered administrator account exists.
  if(code==='auth/user-not-found'||code==='auth/user-disabled'){
   adminRecovery.phase='sent';adminResetCooldown();
  }else if(code==='auth/too-many-requests'){
   adminRecovery.phase='rate';adminResetCooldown();
  }else adminRecovery.phase='failed';
 }finally{adminRecovery.pending=false;renderAdminRecovery()}
}
async function login(username,password,admin){
 const u=parseCode(username);
 if(admin&&u!=='msl.admin')throw Error('Invalid administrator username');
 if(!admin&&(!/^[a-z0-9._-]{3,40}$/.test(u)||u==='msl.admin'))throw Error('Invalid clinic username');
 await setPersistence(auth,browserSessionPersistence);
 await signInWithEmailAndPassword(auth,await emailForUsername(u),password);
}
function renderNav(){
 const links=isAdmin()?[
 ['overview',t('Overview','نظرة عامة')],['clinics',t('Clinics','العيادات')],['patients',t('Study records','سجلات الدراسة')],['screening',t('Screening outcomes','نتائج الفحص')],['users',t('Users','المستخدمون')],['reports',t('Reports & quality','التقارير والجودة')],['settings',t('Settings','الإعدادات')],['qr','QR Code']]:
 [['patients',t('Study records','سجلات الدراسة')],['screening',t('Screening outcomes','نتائج الفحص')],['contact',t('Contact Us','اتصل بنا')]];
 $('nav').innerHTML=links.map(([key,name])=>'<button type="button" data-nav="'+key+'" class="'+(current.view===key?'active':'')+'">'+esc(name)+'</button>').join('');
}
function render(){
 $('authScreen').classList.toggle('hidden',isAuthorized());
 $('appScreen').classList.toggle('hidden',!isAuthorized());
 $('signout').classList.toggle('hidden',!isAuthorized());
 if(!isAuthorized())return;
 renderNav();
 $('scopeCaption').textContent=isAdmin()?t('STUDY OVERSIGHT','الإشراف على الدراسة'):t('PARTICIPATING CLINIC','العيادة المشاركة');
 const label={overview:t('Study overview','نظرة عامة على الدراسة'),clinics:t('Participating clinics','العيادات المشاركة'),patients:t('Patient records','سجلات المرضى'),screening:t('Screening outcomes · Not enrolled','نتائج الفحص · لم يتم التسجيل'),users:t('Access management','إدارة المستخدمين'),reports:t('Study reports & data quality','تقارير الدراسة وجودة البيانات'),settings:t('Study settings','إعدادات الدراسة'),qr:'QR Code',account:t('My account','حسابي'),contact:t('Contact Us','اتصل بنا')};
 $('sectionTitle').textContent=label[current.view]||label.overview;
 $('sectionSub').textContent=isAdmin()?t('Authorized medical affairs workspace','مساحة الإشراف الطبي المخوّلة'):
   (current.clinics.find(c=>c.id===clinicKey())?.doctorName||clinicKey());
 $('roleBadge').textContent=isAdmin()?t('Study administrator','مسؤول الدراسة'):t('Clinic account','حساب العيادة');
 if(!current.ready){$('view').innerHTML=panel(t('Connecting to study database','جارٍ الاتصال بقاعدة بيانات الدراسة'),'<p>'+t('Clinical functions remain unavailable until the database permission checks complete.','تبقى الوظائف السريرية غير متاحة حتى يكتمل التحقق من صلاحيات قاعدة البيانات.')+'</p>');return;}
 const views={overview:overview,clinics:clinicsView,patients:patientsView,screening:screeningView,users:usersView,reports:reportsView,settings:settingsView,qr:qrView,account:accountView,contact:contactView};
 $('view').innerHTML=(views[current.view]||overview)();
 if(current.view==='qr')setTimeout(renderQR,0);
 if(current.view==='patients'&&current.patient){const p=current.patients.find(x=>x.id===current.patient);if(p)showVisits(p)}
}
function panel(title,body){return '<section class="panel"><h2>'+title+'</h2>'+body+'</section>'}
function metric(title,value){return '<article class="metric"><small>'+title+'</small><b class="tabular">'+value+'</b></article>'}
function overview(){
 const cnt=current.patients.length,all=current.clinics.length;
 return '<div class="grid">'+metric(t('Enrolled coded records','السجلات المرمّزة المسجلة'),cnt)+metric(t('Participating clinics','العيادات المشاركة'),all)+'</div>'+
 panel(t('Research data workspace','مساحة بيانات الدراسة'),
 '<p class="muted">'+t('All clinical records here are retrieved from Firestore. Access to each clinic is restricted by database authorization rules.','تُقرأ سجلات الدراسة مباشرة من Firestore، وتُفرض صلاحيات كل عيادة من قواعد قاعدة البيانات.')+'</p>'+
 '<div class="actions"><button class="cta" data-nav="patients">'+t('Open study records','فتح سجلات الدراسة')+'</button>'+
 (isAdmin()?'<button class="secondary" data-nav="clinics">'+t('Clinic roster','قائمة العيادات')+'</button><button class="secondary" data-nav="reports">'+t('Study reports','تقارير الدراسة')+'</button>':'')+'</div>')+
 panel(t('Data protection','حماية البيانات'),'<div class="security-note">'+t('Use coded study IDs only. Do not enter patient names, civil IDs, telephone numbers or other direct identifiers. Follow your approved protocol, ethics, privacy and pharmacovigilance procedures.','استخدم رموز مرضى الدراسة فقط. يمنع إدخال أسماء المرضى أو الأرقام الوطنية أو الهواتف أو أي معرف مباشر. يجب الالتزام بالبروتوكول المعتمد وإجراءات الأخلاقيات والخصوصية واليقظة الدوائية.')+'</div>');
}
const CLINIC_PATIENT_TARGET=20;
function enrolledInClinic(clinicId){
 return current.patients.filter(p=>p.clinicCode===clinicId);
}
function clinicPatientLabel(p){
 // No personally identifying names are read by the administrator.
 // Use a list position solely as a friendly label in the clinic's roster.
 const records=enrolledInClinic(p.clinicCode);
 const index=records.findIndex(row=>row.id===p.id);
 return t('Patient ','المريض ')+String(index+1).padStart(2,'0');
}
function enrollmentProgress(count){
 const percent=Math.min(100,Math.round((count/CLINIC_PATIENT_TARGET)*100));
 return '<div class="clinic-progress-wrap"><div class="clinic-progress-track" role="progressbar" aria-label="'+
 t('Enrolled of 20 patients','المرضى المسجلون من أصل 20')+'" aria-valuemin="0" aria-valuemax="20" aria-valuenow="'+Math.min(count,20)+'">'+
 '<span style="width:'+percent+'%"></span></div><small class="clinic-progress-percentage">'+percent+'%</small></div>';
}
function clinicDetailView(clinic){
 const records=enrolledInClinic(clinic.id);
 const n=records.length;
 const summary='<div class="actions"><button class="secondary" type="button" data-backclinics="1">'+
 t('← Back to all clinics','← الرجوع إلى جميع العيادات')+'</button></div>'+
 '<div class="clinic-detail-hero"><div><p class="clinic-detail-eyebrow">'+t('CLINIC PROGRESS','إنجاز العيادة')+'</p><h3>'+
 esc(clinic.doctorName||clinic.name||clinic.id)+'</h3><p class="muted">'+esc(clinic.specialty||'')+
 (clinic.area?' · '+esc(clinic.area):'')+'</p></div><div class="clinic-detail-count"><strong>'+n+' / '+CLINIC_PATIENT_TARGET+
 '</strong><span>'+t('patients enrolled','مريض مسجل')+'</span></div></div>'+
 enrollmentProgress(n)+
 '<p class="help">'+(n>=CLINIC_PATIENT_TARGET?
   t('Enrollment target reached.','تم الوصول للعدد المستهدف.'):
   t('Remaining to target: ','المتبقي للوصول للمستهدف: ')+(CLINIC_PATIENT_TARGET-n))+'</p>'+
 '<div class="security-note">'+t('Study oversight can review coded clinical records, medical history, medications and all visits. Patient names remain private to the assigned clinic.','يمكن للأدمن مراجعة السجلات السريرية المرمّزة والتاريخ المرضي والأدوية وجميع الزيارات. أسماء المرضى متاحة لعياداتهم فقط.')+'</div>';
 const table='<div class="table-scroll"><table><thead><tr><th>'+t('Patient','المريض')+'</th>'+
 '<th>'+t('Age / sex','العمر / الجنس')+'</th>'+
 '<th>'+t('Diabetes duration','مدة السكري')+'</th>'+
 '<th>'+t('Comorbidities','الأمراض المصاحبة')+'</th>'+
 '<th>'+t('Medical file and visits','الملف الطبي والزيارات')+'</th></tr></thead><tbody>'+
 records.map(p=>{
  const diseases=(Array.isArray(p.diagnoses)?p.diagnoses:[]).slice(0,3).map(labelComorbidity);
  if(p.otherDiagnoses)diseases.push(esc(p.otherDiagnoses));
  return '<tr><td><b>'+clinicPatientLabel(p)+'</b></td><td>'+showValue(p.age)+' / '+showValue(p.sex)+'</td>'+
   '<td>'+showValue(p.diabetesYears)+' '+t('years','سنوات')+'</td>'+
   '<td>'+ (diseases.length?diseases.join('، '):t('Not recorded','غير مسجل'))+'</td>'+
   '<td><button type="button" class="link" data-patient="'+esc(p.id)+'">'+
   t('View clinical details','عرض التفاصيل الطبية')+'</button></td></tr>';
 }).join('')+'</tbody></table></div>';
 return panel(t('Clinic patient records','سجلات مرضى العيادة'),summary+
  (records.length?table:'<div class="empty">'+t('No patients enrolled at this clinic yet.','لم تسجل هذه العيادة أي مريض بعد.')+'</div>'));
}
function clinicsView(){
 if(!isAdmin())return panel(t('Restricted','غير مخوّل'),
  t('Clinic management requires administrator permission.','إدارة العيادات تتطلب صلاحية المسؤول.'));
 if(current.selectedClinic){
  const found=current.clinics.find(c=>c.id===current.selectedClinic);
  if(found)return clinicDetailView(found);
  current.selectedClinic=null;
 }
 const total=current.clinics.reduce((sum,c)=>sum+enrolledInClinic(c.id).length,0);
 const target=current.clinics.length*CLINIC_PATIENT_TARGET;
 const complete=current.clinics.filter(c=>enrolledInClinic(c.id).length>=CLINIC_PATIENT_TARGET).length;
 const summary='<div class="actions"><button class="secondary" type="button" id="refreshClinicProgress">'+t('Refresh clinic counts','تحديث أعداد المرضى')+'</button></div>'+ 
 '<div class="clinic-overview-stats">'+
  metric(t('Total enrolled patients','إجمالي المرضى المسجلين'),total+' / '+target)+
  metric(t('Clinics at target','العيادات التي حققت المستهدف'),complete+' / '+current.clinics.length)+
  metric(t('Target per clinic','المستهدف لكل عيادة'),CLINIC_PATIENT_TARGET)+'</div>'+
  '<p class="muted">'+t('Counts reflect actual patient records in Firestore. Select a clinic to review its enrolled patients and full clinical visit histories.','الأعداد مأخوذة من سجلات المرضى الفعلية في Firestore. اختر عيادة للاطلاع على مرضاها وتفاصيل الزيارات.')+'</p>';
 return panel(t('Doctor and clinic roster','قائمة الأطباء والعيادات'),summary+
 '<div class="table-scroll"><table><thead><tr><th>'+t('Code','الرمز')+'</th><th>'+t('Doctor','الطبيب')+'</th>'+
 '<th>'+t('Specialty','الاختصاص')+'</th><th>'+t('Area','المنطقة')+'</th>'+
 '<th>'+t('Enrolled / 20','المسجلون / 20')+'</th><th>'+t('Progress','الإنجاز')+'</th>'+
 '<th>'+t('Details','التفاصيل')+'</th><th>'+t('Edit','تعديل')+'</th></tr></thead><tbody>'+
 current.clinics.map(c=>{
  const n=enrolledInClinic(c.id).length;
  return '<tr><td>'+esc(c.id)+'</td>'+
   '<td><button class="link clinic-doctor-link" type="button" data-viewclinic="'+esc(c.id)+'">'+
    esc(c.doctorName||c.name||c.id)+'</button></td>'+
   '<td>'+esc(c.specialty||'')+'</td><td>'+esc(c.area||'')+'</td>'+
   '<td><strong class="tabular">'+n+' / '+CLINIC_PATIENT_TARGET+'</strong></td>'+
   '<td>'+enrollmentProgress(n)+'</td>'+
   '<td><button class="link" type="button" data-viewclinic="'+esc(c.id)+'">'+
    t('View patients','عرض المرضى')+'</button></td>'+
   '<td><button class="link" type="button" data-editclinic="'+esc(c.id)+'">'+t('Edit','تعديل')+'</button></td></tr>';
 }).join('')+'</tbody></table></div>');
}
// Clinical profile fields mirror the original ELORA baseline form.
// No patient names or other direct identifiers are collected.
const COMORBIDITIES=[
 ['Hypertension','ارتفاع ضغط الدم'],
 ['Dyslipidemia','اضطراب شحميات الدم'],
 ['Chronic kidney disease','مرض الكلى المزمن'],
 ['Coronary artery disease','مرض الشريان التاجي'],
 ['Heart failure','قصور القلب'],
 ['Obesity','السمنة'],
 ['Hypothyroidism','قصور الغدة الدرقية'],
 ['Atrial fibrillation','الرجفان الأذيني'],
 ['Peripheral arterial disease','مرض الشرايين المحيطية'],
 ['Stroke or TIA','السكتة الدماغية أو النوبة الإقفارية العابرة'],
 ['Chronic liver disease','مرض الكبد المزمن'],
 ['Chronic obstructive pulmonary disease','داء الانسداد الرئوي المزمن'],
 ['Asthma','الربو'],
 ['Other','أخرى']
];
const LEGACY_PHASES=['baseline','month3','month6'];
const VISIT_PHASES=ELORA_PHASES;
const patientVisitPhases=p=>p?.elora?.version===ELORA_VERSION?ELORA_PHASES:LEGACY_PHASES;
const prevPhase=(p,phase)=>{const list=patientVisitPhases(p),i=list.indexOf(phase);return i>0?list[i-1]:null};
const visitLabel=phase=>({baseline:t('Baseline · Visit 1','الزيارة الأساسية · Baseline'),followup1:t('Follow-up 1 · Month 1','المتابعة الأولى · الشهر الأول'),followup2:t('Follow-up 2 · Month 3','المتابعة الثانية · الشهر الثالث'),month3:t('Legacy Follow-up · Month 3','متابعة سابقة · الشهر الثالث'),month6:t('Legacy Follow-up · Month 6','متابعة سابقة · الشهر السادس')})[phase]||phase;
const showValue=value=>value===undefined||value===null||String(value).trim()===''?t('Not recorded','غير مسجّل'):esc(value);
const labelComorbidity=value=>{const pair=COMORBIDITIES.find(c=>c[0]===value);return pair?t(pair[0],pair[1]):esc(value)};
function medicationLines(p){
 if(Array.isArray(p.medications))return p.medications.map(m=>typeof m==='string'?m:[m.name,m.dose,m.frequency,m.status].filter(Boolean).join(' | ')).join('\n');
 return String(p.medications||'');
}
function medicationTable(value){
 const lines=String(value||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,25);
 if(!lines.length)return '<p class="muted">'+t('No baseline medications entered.','لم تُسجل أدوية أساسية بعد.')+'</p>';
 return '<div class="table-scroll"><table class="medications-table"><thead><tr><th>'+t('Medicine','الدواء')+'</th><th>'+t('Dose','الجرعة')+'</th><th>'+t('Frequency','التكرار')+'</th><th>'+t('Status','الحالة')+'</th></tr></thead><tbody>'+
 lines.map(line=>{const a=line.split('|').map(s=>s.trim());return '<tr>'+Array.from({length:4},(_,i)=>'<td>'+showValue(a[i])+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div>';
}
function diagnosisSelector(selected=[]){
 return '<div class="diagnosis-grid">'+COMORBIDITIES.map(([en,ar])=>
  '<label class="diagnosis-option"><input type="checkbox" name="diagnoses" value="'+esc(en)+'" '+(selected.includes(en)?'checked':'')+'><span>'+t(en,ar)+'</span></label>'
 ).join('')+'</div>';
}
function medicalFields(p={}){
 const diagnoses=Array.isArray(p.diagnoses)?p.diagnoses:[];
 return '<div class="field-grid">'+
 '<label class="span2">'+t('Medical history','التاريخ المرضي')+'<textarea name="history" maxlength="1500" rows="3" placeholder="'+t('Coded clinical background only, no names or contact information','تاريخ مرضي دون أسماء أو بيانات تواصل')+'">'+esc(p.history||'')+'</textarea></label>'+
 '<div class="span2"><span class="field-label">'+t('Comorbidities (select all applicable)','الأمراض المصاحبة (اختر جميع الحالات)')+'</span>'+diagnosisSelector(diagnoses)+'</div>'+
 '<label class="span2">'+t('Other comorbidities (specify)','أمراض مصاحبة أخرى (حدّد)')+'<input name="otherDiagnoses" maxlength="500" value="'+esc(p.otherDiagnoses||'')+'"></label>'+
 '<label class="span2">'+t('Concomitant medications · medicine | dose | frequency | status (one per line)','الأدوية المصاحبة · الدواء | الجرعة | التكرار | الحالة (سطر لكل دواء)')+
 '<textarea name="medications" maxlength="1600" rows="5" placeholder="Metformin | 1000 mg | Twice daily | Ongoing">'+esc(medicationLines(p))+'</textarea></label></div>'+
 '<p class="help">'+t('Do not enter names, national IDs, phone numbers or other direct patient identifiers.','يرجى عدم إدخال أسماء أو أرقام وطنية أو هواتف أو أي معرفات شخصية مباشرة.')+'</p>';
}
function readMedicalFields(form){
 const f=new FormData(form);
 const diagnoses=f.getAll('diagnoses').map(String);
 return {
  history:String(f.get('history')||'').trim(),
  diagnoses:COMORBIDITIES.filter(pair=>diagnoses.includes(pair[0])).map(pair=>pair[0]),
  otherDiagnoses:String(f.get('otherDiagnoses')||'').trim(),
  medications:String(f.get('medications')||'').trim()
 };
}

function patientName(p){
 const entry=current.patientNames.get(p.id);
 return entry?entry.firstName+' '+entry.lastName:(p.patientCode||t('Patient name not recorded','اسم المريض غير مسجل'));
}
const normalizeSearch=value=>String(value||'').normalize('NFKD').replace(/[\u064B-\u065F\u0670]/g,'').toLocaleLowerCase().trim().replace(/\s+/g,' ');
function enrollmentAvailability(){
 if(!isAuthorized()||!isClinic())return 'unauthorized';
 if(!current.settingsReady)return 'unavailable';
 if(current.settings.enrollmentEnabled!==true)return 'disabled';
 return current.nameDirectoryReady&&current.screeningReady?'ready':'unavailable';
}
function enrollmentAvailabilityText(state){
 return state==='disabled'?t('Enrollment is paused','التسجيل متوقف مؤقتًا'):t('Enrollment temporarily unavailable','التسجيل غير متاح مؤقتًا');
}
function enrollmentControls(state){
 if(state==='unauthorized')return '';
 if(state==='ready')return '<button class="cta" id="newPatientBtn">'+t('+ Enroll patient','+ تسجيل مريض')+'</button>';
 return '<button class="cta" type="button" disabled>'+enrollmentAvailabilityText(state)+'</button>'+
 '<button class="secondary" type="button" id="refreshEnrollment">'+t('Refresh','تحديث')+'</button>';
}
function patientsView(){
 const enrollment=enrollmentAvailability();
 const myList=isAdmin()?current.patients:current.patients.filter(p=>p.clinicCode===clinicKey());
 const patient=current.patient&&myList.find(x=>x.id===current.patient);
 if(patient)return patientView(patient);
 const search=isClinic()?'<label class="patient-search">'+t('Search patients by first and last name','ابحث عن المريض بالاسم الأول واسم العائلة')+
 '<input id="patientSearch" type="search" autocomplete="off" placeholder="'+t('Type the patient name…','اكتب اسم المريض…')+'"></label>':'';
 const heading='<div class="row"><p class="muted">'+(isAdmin()?t('Coded study records','سجلات الدراسة المرمّزة'):
 current.nameDirectoryReady?t('Search by patient name. Study reporting remains coded.','ابحث باسم المريض. تبقى بيانات الدراسة مرمّزة.'):t('Patient name search temporarily unavailable.','البحث بأسماء المرضى غير متاح مؤقتًا.'))+'</p>'+
 '<div class="actions">'+enrollmentControls(enrollment)+
 '<button class="secondary" id="exportCsvBtn">'+t('Export coded study data','تصدير بيانات الدراسة المرمّزة')+'</button></div></div>';
 return panel(t('Patient registry','سجل المرضى'),heading+(current.nameDirectoryReady?search:'')+
 '<div class="table-scroll"><table><thead><tr><th>'+t('Patient','المريض')+'</th><th>'+t('Clinic','العيادة')+'</th><th>'+t('Age / Sex','العمر / الجنس')+'</th><th>'+t('Diabetes years','سنوات السكري')+'</th><th>'+t('History','السجل')+'</th></tr></thead><tbody>'+
 myList.map(p=>'<tr class="patient-list-row" data-patient-search="'+esc(normalizeSearch(patientName(p)))+'">'+
 '<td><b>'+(isAdmin()?clinicPatientLabel(p):esc(patientName(p)))+'</b></td>'+
 '<td>'+esc(p.clinicCode)+'</td><td>'+esc(p.age)+' / '+esc(p.sex)+'</td><td>'+esc(p.diabetesYears)+'</td>'+
 '<td><button class="link" data-patient="'+esc(p.id)+'">'+t('View patient','عرض الملف')+'</button></td></tr>').join('')+
 '</tbody></table></div>'+'<p id="patientSearchEmpty" class="empty hidden">'+t('No matching patients.','لا يوجد مرضى مطابقون للبحث.')+'</p>'+
 (myList.length?'':'<div class="empty">'+t('No patients enrolled.','لا يوجد مرضى مسجلون.')+'</div>'));
}
function screeningView(){
 if(!isAuthorized())return '';
 if(!current.screeningReady)return panel(t('Screening outcomes','نتائج الفحص'),
 '<p class="muted">'+t('Screening records temporarily unavailable.','سجلات الفحص غير متاحة مؤقتًا.')+'</p><button class="secondary" type="button" id="refreshEnrollment">'+t('Refresh','تحديث')+'</button>');
 const rows=current.screeningOutcomes;
 const intake=isClinic()&&current.settingsReady&&current.settings.enrollmentEnabled===true?
 '<button type="button" class="cta" id="newScreeningOutcome">'+t('Record not enrolled','تسجيل حالة لم يتم تسجيلها')+'</button>':'';
 const detail=r=>ELORA_SCREENING.filter(([key,,,expected])=>r.screening?.[key]!==expected).map(([key,en,ar])=>esc(t(en,ar)+(r.screening?.[key]===null?' ('+t('Not assessed','لم يقيّم')+')':''))).join(' · ');
 return panel(t('Coded screening outcomes','نتائج الفحص المرمّزة'),
 '<p class="muted">'+t('This log is separate from enrolled patients. It does not count toward enrollment targets and contains no patient names or initials. Follow approved screening and privacy procedures.','السجل منفصل عن المرضى المسجلين ولا يدخل في أهداف التسجيل ولا يحتوي أسماء أو أحرفًا أولى. اتبع إجراءات الفحص والخصوصية المعتمدة.')+'</p>'+
 '<div class="actions">'+intake+'<button type="button" class="secondary" id="exportScreeningOutcomes">'+t('Export coded screening outcomes','تصدير نتائج الفحص المرمّزة')+'</button></div>'+
 '<div class="table-scroll"><table><thead><tr><th>'+t('Screening code','رمز الفحص')+'</th><th>'+t('Clinic','العيادة')+'</th><th>'+t('Date','التاريخ')+'</th><th>'+t('Eligibility criteria','معايير الأهلية')+'</th><th>'+t('Reason not enrolled','سبب عدم التسجيل')+'</th></tr></thead><tbody>'+
 rows.map(r=>'<tr><td>'+esc(r.screeningCode)+'</td><td>'+esc(r.clinicCode)+'</td><td>'+esc(r.screeningDate)+'</td><td>'+esc(r.criteriaMet?t('All criteria met','كل المعايير مستوفاة'):t('Criteria not met or incomplete','المعايير غير مستوفاة أو غير مكتملة'))+(r.criteriaMet?'':'<p class="muted">'+detail(r)+'</p>')+'</td><td>'+esc(r.nonEnrollmentReason)+'</td></tr>').join('')+'</tbody></table></div>'+
 (!rows.length?'<p class="muted">'+t('No screening outcomes recorded.','لا توجد نتائج فحص مسجلة.')+'</p>':''));
}
function openScreeningOutcomeForm(){
 if(!isClinic()||!current.screeningReady||!current.settingsReady||current.settings.enrollmentEnabled!==true)return;
 $('view').innerHTML=panel(t('Record screening outcome · Not enrolled','تسجيل نتيجة الفحص · لم يتم التسجيل'),
 '<form id="screeningOutcomeForm">'+screeningOutcomeHtml(current.language)+'<div class="actions"><button class="cta" type="submit">'+t('Save coded outcome','حفظ النتيجة المرمّزة')+'</button><button class="secondary" type="button" data-nav="screening">'+t('Cancel','إلغاء')+'</button></div></form>');
}
async function saveScreeningOutcome(form){
 if(!isClinic()||!current.screeningReady||!current.settingsReady||current.settings.enrollmentEnabled!==true)throw Error('Screening outcome not authorized');
 const outcome=readScreeningOutcome(new FormData(form));
 const today=new Date().toISOString().slice(0,10);
 if(outcome.screeningDate>today)throw Error('Screening date cannot be in the future');
 const random=new Uint8Array(10);crypto.getRandomValues(random);
 const screeningCode='S-'+Array.from(random,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
 const clinicCode=clinicKey();
 await setDoc(doc(db,screeningCollection(),clinicCode+'_'+screeningCode),{...outcome,screeningCode,clinicCode,createdBy:current.user.uid,createdAt:serverTimestamp()});
 current.view='screening';await loadRecords();
 status(t('Coded screening outcome saved separately from enrollment.','تم حفظ نتيجة الفحص المرمّزة بشكل منفصل عن التسجيل.'));
}
function exportScreeningOutcomes(){
 if(!isAuthorized()||!current.screeningReady)return;
 const keys=ELORA_SCREENING.map(([key])=>key);
 const rows=[['screeningCode','clinicCode','screeningDate','consentDate','criteriaMet','enrolled',...keys,'nonEnrollmentReason']];
 for(const r of current.screeningOutcomes)rows.push([r.screeningCode,r.clinicCode,r.screeningDate,r.consentDate,r.criteriaMet,false,...keys.map(key=>r.screening?.[key]),r.nonEnrollmentReason]);
 downloadTextFile('\ufeff'+rows.map(row=>row.map(escapeCsv).join(',')).join('\r\n'),'ELORA-Coded-Screening-Outcomes.csv','text/csv;charset=utf-8');
}
function clinicalFact(label,value,suffix=''){
 return '<div class="clinical-fact"><span>'+label+'</span><strong>'+showValue(value)+(value!==null&&value!==undefined&&String(value)!==''?suffix:'')+'</strong></div>';
}
function patientView(p){
 const canWrite=isClinic()&&p.clinicCode===clinicKey();
 const conditions=Array.isArray(p.diagnoses)?p.diagnoses:[];
 const names=conditions.map(labelComorbidity);
 if(p.otherDiagnoses)names.push(esc(p.otherDiagnoses));
 const fullName=current.patientNames.get(p.id);
 const clinicalProfile=panel(t('Diabetes profile & medical history','ملف السكري والتاريخ المرضي'),
  '<div class="clinical-kv">'+
  '<div><small>'+t('Sex','الجنس')+'</small><strong>'+(p.sex==='Female'?t('Female','أنثى'):p.sex==='Male'?t('Male','ذكر'):showValue(p.sex))+'</strong></div>'+
  '<div><small>'+t('Diabetes duration','مدة السكري')+'</small><strong>'+(p.elora?.diabetesDurationUnknown?t('Unknown (UNK)','غير معروف'):showValue(p.diabetesYears)+' '+t('years','سنة'))+'</strong></div>'+
  '<div><small>'+t('Medical history','التاريخ المرضي')+'</small><strong>'+showValue(p.history)+'</strong></div>'+
  '<div><small>'+t('Comorbidities','الأمراض المصاحبة')+'</small><strong>'+(names.length?names.join('، '):t('Not recorded','غير مسجّلة'))+'</strong></div>'+
  '</div><h3>'+t('Baseline concomitant medications','الأدوية المصاحبة الأساسية')+'</h3>'+
  medicationTable(medicationLines(p))+
  (p.elora?'<h3>'+t('ELORA CRF · Patient and treatment profile','ELORA CRF · بيانات المريض والعلاج')+'</h3>'+eloraPatientDetails(p,current.language):'')+
  (canWrite?'<div class="actions"><button class="secondary" type="button" id="editMedicalProfile">'+t('Edit medical profile','تعديل التاريخ المرضي والأدوية')+'</button></div>':''));
 return '<div class="actions"><button class="secondary" type="button" id="backPatients">'+(isAdmin()&&current.selectedClinic?t('← Back to clinic patients','← الرجوع إلى مرضى العيادة'):t('← Back to patient registry','← الرجوع إلى سجل المرضى'))+'</button></div>'+ 
 '<div class="patient-name-hero"><h2>'+(isAdmin()?clinicPatientLabel(p):esc(patientName(p)))+'</h2></div>'+
 (canWrite&&current.nameDirectoryReady?'<div class="actions"><button class="secondary" id="editPatientName">'+t(fullName?'Correct patient name':'Add patient name',fullName?'تصحيح اسم المريض':'إضافة اسم المريض')+'</button></div>':'')+
 '<div class="grid">'+metric(t('Age','العمر'),esc(p.age))+
 metric(t('Recorded study visits','الزيارات المسجّلة'),'<span id="patientVisitCount">…</span>')+'</div>'+
 clinicalProfile+
 panel(t('Clinical trends · Baseline to follow-ups','الرسوم البيانية · من الأساسية إلى المتابعات'),
 '<p class="muted">'+t('Recorded HbA1c, fasting glucose, eGFR and weight across the three study visits.','HbA1c والسكر الصائم وeGFR والوزن عبر زيارات الدراسة الثلاث.')+'</p>'+
 '<div id="patientTrends">'+t('Loading charts…','جارٍ تحميل الرسوم…')+'</div>')+
 panel(t('Data quality · patient record','جودة البيانات · ملف المريض'),
 '<div id="patientQuality">'+t('Checking data completeness…','جارٍ فحص اكتمال البيانات…')+'</div>')+
 panel(t('Visit history · Baseline & follow-ups','سجل الزيارات · Baseline والمتابعات'),
 '<p class="muted">'+t('Open each visit to review its clinical values, therapy changes, newly diagnosed diseases, adverse events and notes.','افتح أي زيارة لمراجعة نتائجها السريرية وتغييرات الأدوية والتشخيصات الجديدة والأحداث الضارة والملاحظات.')+'</p>'+
 '<div id="visitsArea" class="visit-history">'+t('Loading patient visit history…','جارٍ تحميل سجل زيارات المريض…')+'</div>'+
 '<div class="security-note">'+t('Safety entries here do not replace formal pharmacovigilance reporting.','تسجيل الأحداث الضارة هنا لا يحل محل إجراءات الإبلاغ الرسمية لليقظة الدوائية.')+'</div>');
}
function reportsView(){
 if(!isAdmin())return panel(t('Restricted','غير مصرح'),t('Administrator access required.','يتطلب صلاحية الأدمن.'));
 const clinicCounts=current.clinics.map(c=>({id:c.id,n:current.patients.filter(p=>p.clinicCode===c.id).length}));
 const total=current.patients.length,target=current.clinics.length*20;
 return '<div class="reports-hero"><div><div class="report-eyebrow">'+t('ELORA · EVIDENCE WORKSPACE','ELORA · مساحة الدراسة')+'</div>'+
 '<h2>'+t('Study reporting, ready in one click','تقارير الدراسة جاهزة بضغطة زر')+'</h2>'+
 '<p>'+t('Generate descriptive results directly from Firestore. Downloads contain no patient names or direct identifiers.','أنشئ تقارير وصفية من بيانات Firestore الفعلية. التنزيلات لا تحتوي أسماء المرضى أو معرّفاتهم الشخصية.')+'</p></div>'+
 '<div class="report-enrollment-pill"><strong>'+total+' / '+target+'</strong><span>'+t('enrolled patients / total target','مريض مسجل / إجمالي المستهدف')+'</span></div></div>'+
 '<div class="report-action-grid">'+
 '<article><div class="report-action-icon" aria-hidden="true">▤</div><h3>'+t('Study summary report','التقرير الشامل للدراسة')+'</h3>'+
 '<p>'+t('By-clinic enrollment, visit completion, measured outcomes, sample sizes and data-quality overview.','التسجيل لكل عيادة، اكتمال الزيارات، المؤشرات السريرية وأعداد القياسات وملخص جودة البيانات.')+'</p>'+
 '<button id="downloadStudyReport" class="cta" type="button">'+t('Download study report','تنزيل تقرير الدراسة')+'</button></article>'+
 '<article><div class="report-action-icon" aria-hidden="true">✓</div><h3>'+t('Data quality review','مراجعة جودة البيانات')+'</h3>'+
 '<p>'+t('Scan saved patient visits for missing values, date inconsistencies and unusual measurements.','فحص السجلات للكشف عن القيم الناقصة وتعارض التواريخ والقياسات التي تستدعي المراجعة.')+'</p>'+
 '<button id="runStudyQuality" class="secondary" type="button">'+t('Check data quality','فحص جودة البيانات')+'</button> '+
 '<button id="downloadQualityCsv" class="secondary" type="button">'+t('Download quality CSV','تنزيل CSV للجودة')+'</button></article>'+
 '<article><div class="report-action-icon" aria-hidden="true">↗</div><h3>'+t('Clinic performance data','بيانات أداء العيادات')+'</h3>'+
 '<p>'+t('Download enrollment progress out of 20 and visit counts per clinic as a spreadsheet-ready CSV.','تنزيل أعداد التسجيل من 20 وأعداد الزيارات لكل عيادة بملف CSV قابل للفتح في Excel.')+'</p>'+
 '<button id="downloadClinicSummary" class="secondary" type="button">'+t('Download clinic summary','تنزيل ملخص العيادات')+'</button></article></div>'+
 '<p id="reportRunStatus" class="report-run-status" aria-live="polite">'+
 t('No report generated yet. Your downloadable study report is an offline HTML document that can be printed or saved as PDF.','لم يُنشأ تقرير بعد. تقرير الدراسة ملف HTML مستقل يمكن طباعته أو حفظه PDF.')+'</p>'+
 '<div id="studyQualityResults"></div>'+
 '<div class="security-note">'+t('These outputs are descriptive, not validated statistical analyses or a substitute for clinical and pharmacovigilance review.','هذه تقارير وصفية وليست تحليلات إحصائية معتمدة أو بديلًا عن المراجعة السريرية واليقظة الدوائية.')+'</div>';
}
function studyQualityView(stats){
 const q=stats.quality;
 const topIssues=new Map();
 for(const item of q.issues){
  const key=item.code+'|'+(current.language==='ar'?item.ar:item.en);
  const entry=topIssues.get(key)||{label:current.language==='ar'?item.ar:item.en,count:0,severity:item.severity};
  entry.count++;topIssues.set(key,entry);
 }
 const listing=[...topIssues.values()].sort((a,b)=>b.count-a.count).slice(0,14);
 return '<div class="quality-dashboard"><h3>'+t('Quality results for saved records','نتائج الجودة للسجلات المحفوظة')+'</h3>'+
 '<div class="grid">'+metric(t('Records needing review','سجلات تحتاج مراجعة'),q.recordsNeedingAttention)+
 metric(t('Data errors','أخطاء البيانات'),q.errors)+metric(t('Review warnings','تنبيهات المراجعة'),q.warnings)+
 metric(t('Missing / notes','النواقص والملاحظات'),q.notices)+'</div>'+
 (listing.length?'<div class="table-scroll"><table><thead><tr><th>'+t('Finding','الملاحظة')+'</th><th>'+t('Affected fields or visits','عدد الحالات')+'</th></tr></thead><tbody>'+
 listing.map(x=>'<tr><td>'+esc(x.label)+'</td><td><b>'+x.count+'</b></td></tr>').join('')+'</tbody></table></div>':
 '<p class="dq-clean">'+t('No issues were found by the automated checks.','لم ترصد الفحوصات الآلية أي مشاكل.')+'</p>')+'</div>';
}
function downloadTextFile(content,filename,mime){
 const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=filename;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function gatherStudyReport(){
 if(!isAdmin())throw Error('Study reports require administrator access.');
 // Visit subcollections are queried by patient; no broad public collectionGroup rules required.
 const patients=current.patients.slice();
 const visits=new Map(),total=patients.length;let completed=0,next=0;
 const progress=$('reportRunStatus');
 const notice=()=>{const message=t('Reading study visits ','جارٍ قراءة الزيارات ')+completed+' / '+total; if(progress)progress.textContent=message;if($('loaderMessage'))$('loaderMessage').textContent=message;};
 notice();
 const workers=Array.from({length:Math.min(8,total)},async()=>{
  while(next<total){
   const index=next++,p=patients[index];
   const snap=await getDocs(collection(db,patientCollection(),p.id,'visits'));
   visits.set(p.id,new Map(snap.docs.map(v=>[v.id,v.data()])));
   completed++;if(completed%5===0||completed===total)notice();
  }
 });
 await Promise.all(workers);
 // Fail closed if any patient visit collection cannot be fetched.
 if(visits.size!==total)throw Error(t('Incomplete visit retrieval; report was not generated.','لم يكتمل تحميل الزيارات؛ لم يتم إنشاء التقرير.'));
 const stats=aggregateStudy(patients,visits,current.clinics);
 current.reportSnapshot=stats;
 return stats;
}
async function runStudyReport(kind){
 if(!isAdmin())return;
 const statusEl=$('reportRunStatus');
 if(statusEl)statusEl.textContent=t('Preparing the latest coded study data…','جارٍ تجهيز أحدث بيانات الدراسة المرمّزة…');
 const stats=await gatherStudyReport();
 const stamp=new Date().toISOString().slice(0,10);
 if(kind==='html'){
  downloadTextFile(reportHtml(stats,{ar:current.language==='ar'}),'ELORA-Study-Report-'+stamp+'.html','text/html;charset=utf-8');
 }else if(kind==='quality'){
  const place=$('studyQualityResults');
  if(place)place.innerHTML=studyQualityView(stats);
 }else if(kind==='issues'){
  downloadTextFile(qualityCsv(stats),'ELORA-Data-Quality-'+stamp+'.csv','text/csv;charset=utf-8');
 }else if(kind==='clinics'){
  downloadTextFile(clinicSummaryCsv(stats),'ELORA-Clinic-Summary-'+stamp+'.csv','text/csv;charset=utf-8');
 }
 if(statusEl)statusEl.textContent=t('Report generated from saved Firestore records. Patients: ','تم إنشاء التقرير من سجلات Firestore المحفوظة. المرضى: ')+stats.enrolled+
   (kind==='clinics'?'':t(' · reviewed issues: ',' · ملاحظات الجودة: ')+stats.quality.issues.length)+
   t('. Names are excluded.','. الأسماء غير مضمّنة.');
}
function usersView(){
 if(!isAdmin())return '';
 return panel(t('Account directory','دليل الحسابات'),
 '<p class="muted">'+t('Create clinic usernames and numeric passwords. No email address is required from doctors.','أنشئ حسابات العيادات بأسماء مستخدمين وكلمات مرور رقمية، بدون طلب إيميل من الأطباء.')+'</p>'+
 '<form id="createUserForm"><div class="field-grid"><label>'+t('Username','اسم المستخدم')+'<input name="username" placeholder="clinic01" pattern="[a-zA-Z0-9._\\-]{3,40}" required></label>'+
 '<label>'+t('Clinic','العيادة')+'<select name="clinicCode" required>'+current.clinics.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.id+' · '+(c.doctorName||''))+'</option>').join('')+'</select></label>'+
 '<label>'+t('Numeric password (6 digits minimum)','كلمة مرور رقمية (6 أرقام على الأقل)')+'<input type="password" name="password" inputmode="numeric" pattern="[0-9]{6,32}" required minlength="6" maxlength="32" autocomplete="new-password" title="6 to 32 digits"></label></div>'+
 '<div class="actions"><button class="cta" type="submit">'+t('Create clinic account','إنشاء حساب العيادة')+'</button></div></form>'+
 '<p class="help">'+t('Six digits are the minimum, not a strong medical-data password. You can remove users from this study immediately, but permanent Firebase Authentication deletion requires the local administrator tool.','ستة أرقام هي الحد الأدنى وليست كلمة مرور قوية لبيانات طبية. يمكنك إزالة صلاحية المستخدم من الدراسة فورًا، أما الحذف النهائي من Firebase Authentication فيتم باستخدام أداة الأدمن على جهازك.')+'</p>'+
 '<div class="excel-import-card"><div class="row"><div><h3>'+t('Import clinic accounts from Excel','استيراد حسابات العيادات من Excel')+'</h3>'+
 '<p class="muted">'+t('Download the template, fill doctor details, username and PIN, then upload the .xlsx file. Up to 26 clinics.','نزّل القالب واملأ اسم الطبيب والتخصص والمنطقة واسم المستخدم والرقم السري ثم ارفع ملف Excel. حتى 26 عيادة.')+'</p></div></div>'+
 '<div class="actions"><button type="button" class="secondary" id="downloadClinicXlsx">'+t('Download Excel template','تنزيل قالب Excel')+'</button>'+
 '<label class="file-button">'+t('Choose completed Excel file','اختيار ملف Excel المعبّأ')+'<input id="clinicWorkbookFile" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>'+
 '<button type="button" class="cta" id="importClinicWorkbook" disabled>'+t('Import clinic accounts','استيراد حسابات العيادات')+'</button></div>'+
 '<p id="clinicWorkbookStatus" class="muted" aria-live="polite">'+t('No Excel file selected yet.','لم يتم اختيار ملف Excel بعد.')+'</p>'+
 '<p class="help">'+t('Excel contains PINs in plain text: keep it private and delete it after import. Existing users are not reset by import.','ملف Excel يحتوي الأرقام السرية بنص واضح. احتفظ به بشكل خاص واحذفه بعد الاستيراد. الاستيراد لا يغيّر كلمات مرور الحسابات الموجودة.')+'</p></div>'+
 '<div class="security-note"><strong>'+t('Forgotten clinic PINs','الأرقام السرية المنسية للعيادات')+'</strong><p>'+t('Passwords cannot be retrieved. To set a new PIN, use the authorized local administrator tool. Select Reset PIN instructions for the clinic below. Existing accounts and study records are retained.','لا يمكن استرجاع كلمات المرور. لتعيين رقم سري جديد، استخدم أداة الأدمن المحلية المعتمدة. اختر تعليمات إعادة تعيين الرقم السري بجانب العيادة. تبقى الحسابات وسجلات الدراسة محفوظة.')+'</p><a href="https://github.com/Medical-DAD/REAL-GLENPA/blob/main/ADMIN_USERS_GUIDE_AR.md" target="_blank" rel="noopener noreferrer">'+t('Local PIN reset guide','دليل إعادة تعيين الرقم السري محليًا')+'</a></div>'+ 
 '<h3>'+t('Existing profiles','الحسابات المسجلة')+'</h3>'+
 '<div class="table-scroll"><table><thead><tr><th>'+t('Username','المستخدم')+'</th><th>'+t('Role','الصلاحية')+'</th><th>'+t('Clinic','العيادة')+'</th><th>'+t('Status','الحالة')+'</th><th>'+t('Action','الإجراء')+'</th></tr></thead><tbody>'+
 current.users.filter(u=>u.removed!==true).map(u=>'<tr><td>'+esc(u.username)+'</td><td>'+esc(u.role)+'</td><td>'+esc(u.clinicCode||'—')+'</td><td><span class="pill">'+(u.active?t('Active','نشط'):t('Disabled','معطّل'))+'</span></td><td>'+(u.role==='clinic'&&u.id!==current.user.uid?'<div class="user-row-actions"><button type="button" class="link" data-toggleuser="'+esc(u.id)+'">'+(u.active?t('Disable','تعطيل'):t('Enable','تفعيل'))+'</button><button type="button" class="link" data-resetclinicpin="'+esc(u.id)+'">'+t('Reset PIN instructions','تعليمات إعادة تعيين الرقم السري')+'</button><button type="button" class="link destructive" data-removeuser="'+esc(u.id)+'">'+t('Remove user','إزالة المستخدم')+'</button></div>':'—')+'</td></tr>').join('')+'</tbody></table></div>'+
 '<details class="removed-users"><summary>'+t('Removed study accounts','الحسابات التي تمت إزالتها')+' ('+current.users.filter(u=>u.removed===true).length+')</summary>'+
 '<p class="help">'+t('Removed users have no study access. Their Firebase Authentication records can be permanently deleted using the local administrator tool.','الحسابات التي تمت إزالتها لا تستطيع الوصول إلى الدراسة. يمكن حذفها نهائيًا من Firebase Authentication باستخدام أداة الأدمن المحلية.')+'</p>'+
 '<div class="removed-user-list">'+current.users.filter(u=>u.removed===true).map(u=>'<span class="pill">'+esc(u.username)+'</span>').join(' ')+
 '</div></details>');
}
function settingsView(){
 if(!isAdmin())return '';
 return panel(t('Study configuration','إعدادات الدراسة'),
 '<form id="settingsForm"><div class="field-grid"><label>'+t('Study title','اسم الدراسة')+'<input name="studyTitle" value="ELORA" maxlength="90" readonly required></label>'+
 '<label>'+t('Patient enrollment','تسجيل المرضى')+'<select name="enrollmentEnabled"><option value="false" '+(!current.settings.enrollmentEnabled?'selected':'')+'>'+t('Disabled','متوقف')+'</option><option value="true" '+(current.settings.enrollmentEnabled?'selected':'')+'>'+t('Enabled','مفعّل')+'</option></select></label></div>'+
 '<div class="actions"><button class="cta" type="submit">'+t('Save to Firestore','حفظ في Firestore')+'</button></div></form>'+
 '<p class="help">'+t('Turn on enrollment only after approving access controls, clinical governance and validation.','لا تفعّل تسجيل المرضى إلا بعد اعتماد الصلاحيات والحوكمة السريرية والتحقق من النظام.')+'</p>'+
 '<div class="actions"><span class="muted">'+t('Screening service: ','خدمة الفحص: ')+(current.screeningReady?t('Available','متاحة'):t('Unavailable','غير متاحة'))+' · '+t('Study settings: ','إعدادات الدراسة: ')+(current.settingsReady?t('Available','متاحة'):t('Unavailable','غير متاحة'))+'</span><button type="button" class="secondary" id="refreshEnrollment">'+t('Refresh','تحديث')+'</button></div>');
}
function qrView(){
 return panel(t('Website QR code','رمز QR للموقع'),
 '<p class="muted">'+t('Download a high-resolution card linking to the study portal.','نزّل بطاقة عالية الدقة تحتوي على رابط بوابة الدراسة.')+'</p>'+
 '<div id="qrContainer" class="hidden"></div><canvas id="qrCanvas" class="qr-card" width="960" height="1220"></canvas>'+
 '<p class="url">'+WEB_URL+'</p><button class="cta" id="downloadQR" disabled>'+t('Download Premium PNG','تنزيل صورة PNG فاخرة')+'</button>');
}
function accountView(){
 return panel(t('Account details','بيانات الحساب'),
 '<p>'+t('Username','اسم المستخدم')+': <b>'+esc(current.profile.username)+'</b></p>'+
 '<p>'+t('Clinic','العيادة')+': <b>'+esc(clinicKey())+'</b></p>'+
 '<div class="security-note">'+t('To change your own password, use the account recovery process approved for your organization.','لتغيير كلمة المرور اتبع إجراءات استعادة الحساب المعتمدة لدى مؤسستك.')+'</div>');
}
function contactView(){
 return panel(t('Medical Department · Clinic Support','القسم الطبي · دعم العيادات'),
 '<p>'+t('For study coordination, operational questions and technical assistance, please contact:','للتنسيق بخصوص الدراسة والاستفسارات التشغيلية والمساعدة التقنية، يرجى التواصل مع:')+'</p>'+
 '<p><b>Tareq M. Jrab</b><br>'+t('Regional Medical Science Liaison','مسؤول الارتباط العلمي الطبي الإقليمي')+'</p>'+
 '<p>'+t('Office','هاتف المكتب')+': <a href="tel:+96262222200">+962 6 2222200</a> '+t('extension','تحويلة')+' 779</p>'+
 '<p>'+t('Mobile','هاتف محمول')+': <a href="tel:+962770078453">+962 77 0078453</a></p>'+
 '<p><a href="https://www.dadgroup.com/" target="_blank" rel="noopener noreferrer">dadgroup.com</a></p>');
}
function renderQR(){
 const c=$('qrCanvas');if(!c)return;
 const button=$('downloadQR');if(button)button.disabled=true;
 const ctx=c.getContext('2d');const gradient=ctx.createLinearGradient(0,0,960,1220);gradient.addColorStop(0,'#132e46');gradient.addColorStop(.7,'#1a6f73');gradient.addColorStop(1,'#1f9c88');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,960,1220);ctx.textAlign='center';
 ctx.fillStyle='#fff';ctx.font='bold 57px system-ui';ctx.fillText('ELORA',480,125);
 ctx.fillStyle='#c8ece8';ctx.font='25px system-ui';ctx.fillText('STUDY PORTAL · DIGITAL ACCESS',480,172);
 // A QR code is only displayed after the QR library has generated a scannable matrix.
 const square=720,x=120,y=242;
 ctx.fillStyle='#fff';ctx.fillRect(x,y,square,square);
 if(typeof window.QRCode==='undefined'){ctx.fillStyle='#193448';ctx.font='23px system-ui';ctx.fillText('QR code service unavailable',480,620);return}
 const holder=$('qrContainer');holder.replaceChildren();
 new window.QRCode(holder,{text:WEB_URL,width:640,height:640,colorDark:'#173e49',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.H});
 setTimeout(()=>{
   const matrix=holder.querySelector('canvas')||holder.querySelector('img');
   if(!matrix)return;
   try{ctx.drawImage(matrix,160,282,640,640);if(button)button.disabled=false}catch(err){status(t('QR preview unavailable','معاينة QR غير متاحة'),'error')}
 },90);
 ctx.fillStyle='#fff';ctx.font='bold 42px system-ui';ctx.fillText('SCAN TO OPEN',480,1060);
 ctx.font='25px system-ui';ctx.fillText('medical-dad.github.io/REAL-GLENPA',480,1120);
}
async function loadRecords(){
 if(!isAuthorized()){hideLoader();return}
 showLoader(t('Synchronizing study records…','جارٍ مزامنة سجلات الدراسة…'));
 try{
  const cs=isAdmin()?await getDocs(collection(db,'clinics')):null;
  const own=isClinic()?await getDoc(doc(db,'clinics',clinicKey())):null;
  current.clinics=isAdmin()?cs.docs.filter(d=>d.id!=='clinicdemo').map(d=>({id:d.id,...d.data()})):own?.exists()?[{id:own.id,...own.data()}]:[];
  current.clinics.sort((a,b)=>a.id.localeCompare(b.id));
  const ps=isAdmin()?await getDocs(collection(db,patientCollection())):await getDocs(query(collection(db,patientCollection()),where('clinicCode','==',clinicKey())));
  current.patients=ps.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.id.localeCompare(b.id));
  if(isClinic()){
   try{
    const directory=await getDocsFromServer(query(collection(db,directoryCollection()),where('clinicCode','==',clinicKey())));
    current.patientNames=new Map(directory.docs.map(d=>[d.id,d.data()]));
    current.nameDirectoryReady=true;
   }catch(error){
    // Keep existing coded study pages usable while the user manually publishes updated rules.
    current.patientNames=new Map();current.nameDirectoryReady=false;
   }
  }else{current.patientNames=new Map();current.nameDirectoryReady=false;}
  try{const settings=await getDocFromServer(doc(db,'siteSettings','main'));current.settings=settings.exists()?settings.data():{studyTitle:'ELORA',enrollmentEnabled:false};current.settings.studyTitle='ELORA';current.settingsReady=true}catch(e){current.settings={studyTitle:'ELORA',enrollmentEnabled:false};current.settingsReady=false}
  if(isAdmin()){
   const users=await getDocs(collection(db,'userProfiles'));current.users=users.docs.filter(d=>d.data().clinicCode!=='clinicdemo').map(d=>({id:d.id,...d.data()}));
  }
  try{
   const outcomes=isAdmin()?await getDocsFromServer(collection(db,screeningCollection())):await getDocsFromServer(query(collection(db,screeningCollection()),where('clinicCode','==',clinicKey())));
   current.screeningOutcomes=outcomes.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(b.screeningDate).localeCompare(String(a.screeningDate)));
   current.screeningReady=true;
  }catch(e){current.screeningOutcomes=[];current.screeningReady=false}
  current.ready=true;status('');render();
 }catch(e){
  current.ready=false;status(errorMessage(e),'error');
  $('view').innerHTML=panel(t('Configuration required','الإعدادات المطلوبة'),
    '<p>'+t('The authenticated study backend has not been enabled for this account. No records are stored locally or substituted with fabricated content.','الخادم المعتمد للدراسة غير مفعّل لهذا الحساب. لا تُحفظ سجلات محليًا ولا تُستبدل ببيانات مصطنعة.')+'</p>');
 }finally{hideLoader()}
}
function eligiblePatientWrite(patient){
 return isClinic()&&patient.clinicCode===clinicKey();
}
function getVisitValues(form,phase,patient=null){
 if(ELORA_PHASES.includes(phase)){
  const crf=readVisitCrf(new FormData(form),phase);
  const f=new FormData(form);
  const date=String(f.get('date')||'');
  if(!validDate(date)||date>new Date().toISOString().slice(0,10))throw Error(t('Enter a valid visit date, not in the future.','أدخل تاريخ زيارة صحيحًا لا يقع في المستقبل.'));
  const dose=phase==='baseline'?String(f.get('prescribedStrength')||''):
   ['10/5 mg','25/5 mg'].includes(crf.treatmentStatus)?crf.treatmentStatus:null;
  if(phase==='baseline'&&!['10/5 mg','25/5 mg'].includes(dose))throw Error('GLENPA strength missing');
  const l=crf.labs;
  return {phase,date,hba1c:l.hba1c??null,fpg:l.fpg??null,weight:l.weight??null,
   egfr:l.egfr??null,creatinine:l.creatinine??null,dose,
   adverseEvent:(crf.adrs||[]).join(', '),
   medicationChanges:(crf.treatmentChanges||'').slice(0,400),
   diagnosis:(crf.relevantHistory||'').slice(0,400),notes:'',
   elora:crf,updatedBy:current.user.uid,updatedAt:serverTimestamp()};
 }
  const f=new FormData(form),date=String(f.get('date')||'').trim();
 const hba1c=Number(f.get('hba1c')),fpg=Number(f.get('fpg'));
 const egfr=f.get('egfr')===''?null:Number(f.get('egfr'));
 const weight=f.get('weight')===''?null:Number(f.get('weight'));
 const today=new Date(),localToday=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
 if(!validDate(date)||date>localToday)throw Error(t('Enter a valid visit date, not in the future.','أدخل تاريخ زيارة صحيحًا ولا يقع في المستقبل.'));
 if(!Number.isFinite(hba1c)||hba1c<3||hba1c>20||!Number.isFinite(fpg)||fpg<30||fpg>1000||
 (egfr!==null&&(!Number.isFinite(egfr)||egfr<0||egfr>200))||
 (weight!==null&&(!Number.isFinite(weight)||weight<1||weight>400)))throw Error(t('Check clinical measurements and units.','تحقق من القياسات السريرية ووحداتها.'));
 const dose=String(f.get('dose')||'');
 if(!['10/5 mg','25/5 mg'].includes(dose))throw Error('Invalid Glenpa strength');
 const value=k=>String(f.get(k)||'').trim().slice(0,400);
 return {phase,date,hba1c,fpg,egfr,weight,dose,
  adverseEvent:value('adverseEvent'),medicationChanges:value('medicationChanges'),
  diagnosis:value('diagnosis'),notes:value('notes'),
  updatedBy:current.user.uid,updatedAt:serverTimestamp()};
}

async function enrollPatient(form){
 if(enrollmentAvailability()!=='ready')
  throw Error(enrollmentAvailabilityText(enrollmentAvailability()));
 const f=new FormData(form),firstName=String(f.get('firstName')||'').trim(),lastName=String(f.get('lastName')||'').trim();
 const namePattern=/^[\p{L}][\p{L}\p{M}'-]{1,59}$/u;
 if(!namePattern.test(firstName)||!namePattern.test(lastName))throw Error(t('Enter first and last names separately.','أدخل الاسم الأول واسم العائلة بشكل منفصل.'));
 const age=Number(f.get('age')),rawYears=String(f.get('diabetesYears')||'').trim();
 const elora=readPatientCrf(f,age,Number(f.get('lab_hba1c')));
 const diabetesYears=elora.diabetesDurationUnknown?null:Number(rawYears);
 if(!Number.isInteger(age)||age<18||age>75||
  (!elora.diabetesDurationUnknown&&(!rawYears||!Number.isInteger(diabetesYears)||diabetesYears<0||diabetesYears>age)))
  throw Error(t('Age or diabetes duration is inconsistent with ELORA eligibility.','العمر أو مدة السكري غير متوافقين مع شروط ELORA.'));
 if(elora.consentDate>String(f.get('date')||''))throw Error(t('Consent must be obtained no later than the Baseline visit.','يجب الحصول على الموافقة في موعد لا يتجاوز الزيارة الأساسية.'));
 const participantInitials=String(f.get('participantInitials')||'').trim().slice(0,12);
 if(!participantInitials||participantInitials.length>12)throw Error('Participant initials required');
 const relevant=elora.relevantHistory,historyOther=String(f.get('historyOther')||'').trim().slice(0,500);
 const translate={'Hypertension':'Hypertension','Dyslipidemia':'Dyslipidemia','ASCVD':'Coronary artery disease','HF':'Heart failure','CKD':'Chronic kidney disease','Other':'Other'};
 const diagnoses=relevant.filter(v=>translate[v]).map(v=>translate[v]);
 const clinicCode=clinicKey(),random=new Uint8Array(10);crypto.getRandomValues(random);
 const id='P-'+Array.from(random,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase(),patientId=clinicCode+'_'+id;
 const baseline=getVisitValues(form,'baseline');
 const payload={clinicCode,patientCode:id,age,sex:String(f.get('sex')),diabetesYears,
  history:historyOther,diagnoses,otherDiagnoses:historyOther,medications:elora.concurrentTherapy,
  elora,createdBy:current.user.uid,createdAt:serverTimestamp()};
 const batch=writeBatch(db);
 batch.set(doc(db,patientCollection(),patientId),payload);
 batch.set(doc(db,directoryCollection(),patientId),{
  clinicCode,firstName,lastName,participantInitials,createdBy:current.user.uid,createdAt:serverTimestamp()
 });
 batch.set(doc(db,patientCollection(),patientId,'visits','baseline'),baseline);
 await batch.commit();
 current.patient=patientId;current.view='patients';await loadRecords();
 const patient=current.patients.find(p=>p.id===patientId);
 if(patient){render();await showVisits(patient)}
 status(t('ELORA participant and Baseline saved together.','تم حفظ مشارك ELORA والزيارة الأساسية معًا.'));
}
async function updateMedicalProfile(form,patient){
 if(!eligiblePatientWrite(patient))throw Error(t('Only the assigned clinic may edit medical history.','العيادة المسؤولة فقط يمكنها تعديل التاريخ المرضي.'));
 const medical=readMedicalFields(form);
 if(medical.history.length>1500||medical.otherDiagnoses.length>500||medical.medications.length>1600)throw Error(t('Clinical text exceeds permitted limits.','النص السريري أطول من الحد المسموح.'));
 await updateDoc(doc(db,patientCollection(),patient.id),{...medical,updatedBy:current.user.uid,updatedAt:serverTimestamp()});
 current.patient=patient.id;current.view='patients';
 await loadRecords();
 status(t('Medical history and medicines saved. Previous visits remain unchanged.','تم حفظ التاريخ المرضي والأدوية دون تغيير الزيارات السابقة.'));
}

async function saveVisit(form,patient){
 if(!eligiblePatientWrite(patient))throw Error('Visit writing not authorized');
 if(patient?.elora&&!current.screeningReady)throw Error(t('Visit recording temporarily unavailable. Refresh and try again.','تسجيل الزيارات غير متاح مؤقتًا. حدّث الصفحة وحاول مجددًا.'));
 const phase=String(new FormData(form).get('phase')||''),phases=patientVisitPhases(patient);
 if(!phases.includes(phase))throw Error('Invalid phase for this patient CRF version');
 const existing=await getDocs(collection(db,patientCollection(),patient.id,'visits'));
 if(existing.docs.some(v=>v.id===phase))throw Error(t('This visit has already been saved.','هذه الزيارة مسجلة مسبقًا.'));
 const previous=prevPhase(patient,phase),prior=previous?existing.docs.find(v=>v.id===previous):null;
 if(previous&&!prior)throw Error(t('Save the previous visit first.','سجل الزيارة السابقة أولًا.'));
 if(phase==='followup2'&&['Withdrawal','Lost to follow-up','Others'].includes(prior?.data()?.elora?.finalStatus))throw Error('Month 3 is not applicable after documented early exit');
 const visit=getVisitValues(form,phase,patient);
 if(prior){
  const priorDate=prior.data().date;
  if(visit.date<priorDate)throw Error(t('Follow-up cannot precede the previous visit.','لا يمكن أن يسبق تاريخ المتابعة تاريخ الزيارة السابقة.'));
  if(!patient.elora){
   const prevDate=new Date(priorDate+'T12:00:00Z');prevDate.setUTCMonth(prevDate.getUTCMonth()+3);
   if(visit.date<prevDate.toISOString().slice(0,10))throw Error(t('Legacy follow-up requires 3 calendar months.','المتابعة السابقة تتطلب 3 أشهر تقويمية.'));
  }
 }
 await setDoc(doc(db,patientCollection(),patient.id,'visits',phase),visit);
 render();await showVisits(patient);
 status(t('ELORA visit saved in patient history.','تم حفظ زيارة ELORA في سجل المريض.'));
}
async function showVisits(patient){
 const container=$('visitsArea');
 if(!container||current.patient!==patient.id)return;
 try{
  const result=await getDocs(collection(db,patientCollection(),patient.id,'visits'));
  if(current.patient!==patient.id||current.view!=='patients'||!$('visitsArea'))return;
  const records=new Map(result.docs.map(d=>[d.id,d.data()]));
  current.visitDocs=records;
  if($('patientTrends'))$('patientTrends').innerHTML=patient.elora?
   patientTrendMarkup(records,{ar:current.language==='ar'}):
   '<p class="muted">'+t('Legacy follow-up records are preserved without reinterpretation under the ELORA schedule.','تبقى زيارات النموذج القديم محفوظة دون إعادة تفسيرها وفق مواعيد ELORA.')+'</p>';
  if($('patientQuality'))$('patientQuality').innerHTML=patient.elora?
   patientQualityMarkup(patient,records,{ar:current.language==='ar'}):
   '<p class="muted">'+t('Historical records: use the original study CRF for quality assessment.','السجلات السابقة: يجب الرجوع إلى نموذج الدراسة الأصلي لتقييم الجودة.')+'</p>';
  const phases=patientVisitPhases(patient);
  const n=phases.filter(phase=>records.has(phase)).length;
  if($('patientVisitCount'))$('patientVisitCount').textContent=n+' / 3';
  const canWrite=isClinic()&&patient.clinicCode===clinicKey();
  $('visitsArea').innerHTML=phases.map((phase,index)=>{
   const v=records.get(phase),prior=index===0||records.has(phases[index-1]);
   const endedEarly=Boolean(patient.elora?.version===ELORA_VERSION&&phase==='followup2'&&
    ['Withdrawal','Lost to follow-up','Others'].includes(records.get('followup1')?.elora?.finalStatus));
   const step='<span class="visit-step">'+(index+1)+'</span>';
   if(!v&&endedEarly)return '<article class="visit-card pending"><div class="visit-title-line">'+step+
    '<div><strong>'+visitLabel(phase)+'</strong><div class="muted">'+t('Not applicable after documented early exit','لا تنطبق بعد توثيق الخروج المبكر')+'</div></div></div></article>';
   if(!v)return '<article class="visit-card pending"><div class="visit-title-line">'+step+'<div><strong>'+visitLabel(phase)+'</strong><div class="muted">'+t('Not recorded yet','لم تُسجّل بعد')+'</div></div>'+
    '<span class="visit-status">'+t('Pending','بانتظار التسجيل')+'</span></div>'+
    (canWrite&&prior?'<button class="cta" type="button" data-addvisit="'+phase+'">'+t('Record this visit','تسجيل هذه الزيارة')+'</button>':
     canWrite?'<p class="help">'+t('Record the preceding visit first.','سجّل الزيارة السابقة أولًا.')+'</p>':'')+
    '</article>';
   const isMissed=v.elora?.visitStatus==='Missed';
   return '<details class="visit-card '+(isMissed?'pending':'completed')+'" open><summary class="visit-title-line">'+step+
   '<div><strong>'+visitLabel(phase)+'</strong><div class="muted">'+showValue(v.date)+'</div></div>'+
   '<span class="visit-status">'+(isMissed?t('Missed','فائتة'):v.elora?.visitStatus==='Completed'?t('Completed','مكتملة'):t('Recorded','مسجّلة'))+'</span></summary>'+
   '<div class="visit-content"><div class="clinical-kv">'+
    clinicalFact('HbA1c',v.hba1c,'%')+
    clinicalFact(t('Fasting glucose','السكر الصائم'),v.fpg,' mg/dL')+
    clinicalFact('eGFR',v.egfr,' mL/min/1.73m²')+
    clinicalFact(t('Weight','الوزن'),v.weight,' kg')+
    clinicalFact(t('GLENPA status / strength','حالة / تركيز GLENPA'),v.elora?.treatmentStatus||v.dose)+
   '</div><div class="visit-notes">'+
   '<div><b>'+t('Adverse events','الأحداث الضارة')+'</b><p>'+showValue(v.adverseEvent)+'</p></div>'+
   '<div><b>'+t('Concomitant medication changes','التغييرات في الأدوية المصاحبة')+'</b><p>'+showValue(v.medicationChanges)+'</p></div>'+
   '<div><b>'+t('New diagnoses / comorbidities','تشخيصات أو أمراض جديدة')+'</b><p>'+showValue(v.diagnosis)+'</p></div>'+
   '<div><b>'+t('Clinical visit notes','ملاحظات الزيارة')+'</b><p>'+showValue(v.notes)+'</p></div>'+
   '</div>'+(v.elora?eloraDetails(patient,v,current.language):'')+'</div></details>';
  }).join('');
 }catch(err){
  const target=$('visitsArea');
  if(target&&current.patient===patient.id)target.textContent=errorMessage(err);
  if($('patientTrends'))$('patientTrends').textContent=t('Charts cannot load until the patient visits are available.','لا يمكن عرض الرسوم قبل تحميل الزيارات.');
  if($('patientQuality'))$('patientQuality').textContent=t('Quality assessment unavailable while visits cannot load.','تقييم الجودة غير متاح أثناء تعذر تحميل الزيارات.');
 }
}
function openEnrollForm(){
 if(enrollmentAvailability()!=='ready')return status(enrollmentAvailabilityText(enrollmentAvailability()),'error');
 const lang=current.language;
 const html='<form id="enrollForm" class="patient-wizard elora-wizard">'+
 '<div class="wizard-progress"><div class="wizard-progress-head"><span>'+t('ELORA · Guided CRF','ELORA · تعبئة نموذج الدراسة')+'</span><strong id="wizardProgressText">1 / 3</strong></div>'+
 '<div class="wizard-track"><span id="wizardProgressFill" style="width:33.33%"></span></div>'+
 '<ol class="elora-step-list" aria-label="'+t('Enrollment steps','خطوات التسجيل')+'">'+
 [t('Participant & eligibility','المشارك والأهلية'),t('Treatment profile','بيانات العلاج'),t('Baseline','الزيارة الأساسية')].map((title,i)=>'<li data-elora-progress="'+i+'"'+(i===0?' aria-current="step"':'')+'><span class="elora-step-index">'+(i+1)+'</span><span>'+title+'</span></li>').join('')+'</ol></div>'+
 '<section class="wizard-step" data-wizard-step="0">'+
 '<div class="wizard-kicker">'+t('STEP 01 · PARTICIPANT & ELIGIBILITY','الخطوة 01 · المريض والأهلية')+'</div>'+
 '<h2>'+t('Participant registration & screening','تسجيل المشارك وفحص الأهلية')+'</h2>'+
 '<p class="muted">'+t('Clinic-only name used for searching. Screening and consent must match the approved ELORA CRF.','اسم المريض يظهر لعيادته فقط. يجب توثيق الأهلية والموافقة وفق CRF المعتمد.')+'</p>'+
 '<div class="field-grid">'+
 '<label>'+t('First name','الاسم الأول')+'<input name="firstName" maxlength="60" autocomplete="off" required></label>'+
 '<label>'+t('Last name','اسم العائلة')+'<input name="lastName" maxlength="60" autocomplete="off" required></label>'+
 '<label>'+t('Age (years)','العمر (سنة)')+'<input name="age" type="number" min="18" max="75" required></label>'+
 '<label>'+t('Gender','الجنس')+'<select name="sex"><option value="Male">'+t('Male','ذكر')+'</option><option value="Female">'+t('Female','أنثى')+'</option></select></label>'+
 '<label>'+t('Years with diabetes (when known)','سنوات الإصابة بالسكري (إن كانت معروفة)')+'<input name="diabetesYears" type="number" min="0" max="75" step="1"></label></div>'+
 screeningHtml(lang)+'</section>'+
 '<section class="wizard-step" data-wizard-step="1" hidden>'+
 '<div class="wizard-kicker">'+t('STEP 02 · TREATMENT PROFILE','الخطوة 02 · بيانات العلاج')+'</div>'+
 '<h2>'+t('History, GLENPA and concurrent therapies','التاريخ المرضي وGLENPA والعلاجات المصاحبة')+'</h2>'+
 treatmentProfileHtml(lang)+
 '<label class="span2">'+t('Other relevant history (specify, if selected)','تاريخ مرضي آخر (اذكر التفاصيل إن اخترت أخرى)')+
 '<textarea name="historyOther" maxlength="500" rows="2"></textarea></label></section>'+
 '<section class="wizard-step" data-wizard-step="2" hidden>'+
 '<div class="wizard-kicker">'+t('STEP 03 · BASELINE','الخطوة 03 · الزيارة الأساسية')+'</div>'+
 '<h2>'+t('Baseline laboratory and clinical data','تحاليل وبيانات الزيارة الأساسية')+'</h2>'+
 '<div class="field-grid">'+
 '<label>'+t('Baseline date','تاريخ Baseline')+'<input type="date" name="date" required></label></div>'+
 labsHtml('baseline',lang)+
 '<div class="security-note">'+t('Save creates the participant record and Baseline together. GLENPA remains the medicine name; ELORA is the study name.','الحفظ ينشئ سجل المريض وزيارة Baseline معًا. GLENPA هو اسم الدواء وELORA هو اسم الدراسة.')+'</div></section>'+
 '<div class="wizard-actions"><button class="secondary" type="button" id="wizardBack" hidden>'+t('← Previous','← السابق')+'</button>'+
 '<button class="cta" type="button" id="wizardNext">'+t('Continue →','متابعة ←')+'</button>'+
 '<button class="cta" type="submit" id="wizardSave" hidden>'+t('Save ELORA participant & Baseline','حفظ المشارك والزيارة الأساسية')+'</button>'+
 '<button class="secondary" type="button" data-nav="patients">'+t('Cancel','إلغاء')+'</button></div>'+
 '<p class="wizard-hint">'+t('Nothing is saved before final confirmation. Ineligible participants cannot be enrolled.','لا تُحفظ أي بيانات قبل التأكيد النهائي. لا يمكن تسجيل غير المستوفين لشروط الأهلية.')+'</p></form>';
 $('view').innerHTML=panel(t('ELORA · Screening & Baseline','ELORA · الفحص والزيارة الأساسية'),html);
 $('view').querySelector('[name="firstName"]')?.focus();
}
function wizardStep(form){
 return Number(form.dataset.wizardStep||0);
}
function setWizardStep(form,index){
 const step=Math.max(0,Math.min(2,index));
 form.dataset.wizardStep=String(step);
 form.querySelectorAll('[data-wizard-step]').forEach(section=>{section.hidden=Number(section.dataset.wizardStep)!==step;});
 const next=form.querySelector('#wizardNext'),back=form.querySelector('#wizardBack'),save=form.querySelector('#wizardSave');
 if(next)next.hidden=step===2;
 if(back)back.hidden=step===0;
 if(save)save.hidden=step!==2;
 const text=form.querySelector('#wizardProgressText'),fill=form.querySelector('#wizardProgressFill');
 if(text)text.textContent=(step+1)+' / 3';
 if(fill)fill.style.width=((step+1)/3*100)+'%';
 form.querySelectorAll('[data-elora-progress]').forEach(item=>{
  const i=Number(item.dataset.eloraProgress);
  if(i===step)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
  item.classList.toggle('is-complete',i<step);
 });
 form.querySelector('[data-wizard-step="'+step+'"] input:not([type="hidden"]), [data-wizard-step="'+step+'"] textarea')?.focus();
}
function nextWizardStep(form){
 const currentStep=wizardStep(form);
 const section=form.querySelector('[data-wizard-step="'+currentStep+'"]');
 for(const input of section.querySelectorAll('input,textarea,select')){
  if(!input.checkValidity()){input.reportValidity();return}
 }
 if(currentStep===0){
  // Block progression if the participant fails an inclusion or exclusion criterion.
  for(const [key,english,arabic,expected] of ELORA_SCREENING){
   const choice=new FormData(form).get('sc_'+key);
   if(choice!==(expected?'yes':'no')){
    status(t('Screening not eligible or incomplete. To document a non-enrolled screening outcome, use the Screening outcomes tab. Failed criterion: ','الأهلية غير مستوفاة أو غير مكتملة. لتوثيق حالة لم يتم تسجيلها، استخدم تبويب نتائج الفحص. المعيار: ')+t(english,arabic),'error');
    return;
   }
  }
  const first=String(new FormData(form).get('firstName')||'').trim(),last=String(new FormData(form).get('lastName')||'').trim();
  const correct=/^[\p{L}][\p{L}\p{M}'-]{1,59}$/u;
  if(!correct.test(first)||!correct.test(last)){status(t('Enter exactly two name parts, without additional spaces.','أدخل الاسم الأول واسم العائلة دون فراغات داخل كل جزء.'),'error');return}
 }
 if(currentStep<2)setWizardStep(form,currentStep+1);
}
function openPatientNameForm(patient){
 if(!eligiblePatientWrite(patient))return;
 const existing=current.patientNames.get(patient.id)||{};
 $('view').innerHTML=panel(t('Patient name · clinic directory','اسم المريض · دليل العيادة'),
 '<p class="muted">'+t('Names are visible only to staff of the assigned clinic, not the study oversight dashboard or coded CSV.','الاسم متاح لعيادة المريض فقط، ولا يظهر في لوحة الإشراف أو تصدير سجلات الدراسة.')+'</p>'+
 '<form id="patientNameForm"><input type="hidden" name="patientId" value="'+esc(patient.id)+'">'+
 '<div class="field-grid"><label>'+t('First name','الاسم الأول')+'<input name="firstName" maxlength="60" value="'+esc(existing.firstName||'')+'" required></label>'+
 '<label>'+t('Last name','اسم العائلة')+'<input name="lastName" maxlength="60" value="'+esc(existing.lastName||'')+'" required></label></div>'+
 '<div class="actions"><button class="cta" type="submit">'+t('Save patient name','حفظ اسم المريض')+'</button>'+
 '<button class="secondary" type="button" data-patient="'+esc(patient.id)+'">'+t('Cancel','إلغاء')+'</button></div></form>');
}
async function savePatientName(form){
 if(!isClinic())throw Error('Clinic access required');
 const data=new FormData(form),patientId=String(data.get('patientId')||'');
 const patient=current.patients.find(p=>p.id===patientId);
 if(!patient||patient.clinicCode!==clinicKey())throw Error('Patient access denied');
 const firstName=String(data.get('firstName')||'').trim(),lastName=String(data.get('lastName')||'').trim();
 const pat=/^[\p{L}][\p{L}\p{M}'-]{1,59}$/u;
 if(!pat.test(firstName)||!pat.test(lastName))throw Error(t('Name must be two separate parts.','يجب أن يكون الاسم من مقطعين: اسم أول واسم عائلة.'));
 const reference=doc(db,directoryCollection(),patient.id),existing=current.patientNames.get(patient.id);
 if(existing){
  await updateDoc(reference,{firstName,lastName,updatedBy:current.user.uid,updatedAt:serverTimestamp()});
 }else{
  await setDoc(reference,{clinicCode:clinicKey(),firstName,lastName,createdBy:current.user.uid,createdAt:serverTimestamp()});
 }
 current.patient=patient.id;await loadRecords();
 status(t('Patient name updated in the private clinic directory.','تم حفظ اسم المريض في دليل العيادة الخاص.'));
}
function openMedicalProfileForm(patient){
 if(!eligiblePatientWrite(patient))return;
 $('view').innerHTML=panel(t('Edit medical history & baseline medicines','تعديل التاريخ المرضي والأدوية الأساسية'),
 '<div class="actions"><button class="secondary" type="button" data-patient="'+esc(patient.id)+'">'+t('← Back to patient history','← العودة لسجل المريض')+'</button></div>'+
 '<form id="medicalProfileForm"><input type="hidden" name="patientId" value="'+esc(patient.id)+'">'+
 medicalFields(patient)+
 '<div class="actions"><button type="submit" class="cta">'+t('Save medical profile','حفظ الملف الطبي')+'</button></div></form>');
}
function openVisitForm(patient,phase){
 if(patient?.elora?.version===ELORA_VERSION){
  if(!eligiblePatientWrite(patient)||!ELORA_PHASES.includes(phase))return;
  if(!current.screeningReady)return status(t('Visit recording temporarily unavailable. Refresh and try again.','تسجيل الزيارات غير متاح مؤقتًا. حدّث الصفحة وحاول مجددًا.'),'error');
  if(current.visitDocs?.has(phase))return status(t('This visit is already recorded.','هذه الزيارة مسجلة مسبقًا.'),'error');
  if(phase==='followup2'&&['Withdrawal','Lost to follow-up','Others'].includes(current.visitDocs?.get('followup1')?.elora?.finalStatus))return status(t('Month 3 is not applicable after documented early exit.','الشهر الثالث غير منطبق بعد توثيق الخروج المبكر.'),'error');
  const previous=prevPhase(patient,phase);
  if(previous&&!current.visitDocs?.has(previous))return status(t('Complete the preceding visit first.','أكمل الزيارة السابقة أولًا.'),'error');
  const prior=previous?current.visitDocs.get(previous):null;
  const form='<form id="visitForm"><input type="hidden" name="phase" value="'+phase+'">'+
   '<p class="muted">'+t('ELORA CRF · Follow-up 1 at Month 1, Follow-up 2 at Month 3. A missed visit can be documented without inventing laboratory results.','ELORA CRF · المتابعة الأولى في الشهر الأول والثانية في الشهر الثالث. يمكن توثيق الزيارة الفائتة دون اختلاق نتائج مخبرية.')+'</p>'+
   (prior?'<div class="security-note">'+t('Previous visit','الزيارة السابقة')+': '+visitLabel(previous)+' · '+showValue(prior.date)+'</div>':'')+
   '<div class="field-grid"><label>'+t('Assessment date','تاريخ التقييم')+'<input type="date" name="date" required></label></div>'+
   labsHtml(phase,current.language)+followupHtml(phase,current.language)+
   '<div class="actions"><button type="submit" class="cta">'+t('Save ELORA ','حفظ ELORA ')+visitLabel(phase)+'</button>'+
   '<button type="button" class="secondary" data-patient="'+esc(patient.id)+'">'+t('Cancel','إلغاء')+'</button></div></form>';
  $('view').innerHTML=panel(visitLabel(phase)+' · '+esc(patientName(patient)),form);
  return;
 }

 if(!eligiblePatientWrite(patient)||!VISIT_PHASES.includes(phase))return;
 const previous=phase==='month3'?'baseline':phase==='month6'?'month3':null;
 if(current.visitDocs?.has(phase))return status(t('This visit is already recorded.','هذه الزيارة مسجّلة مسبقًا.'),'error');
 if(previous&&!current.visitDocs?.has(previous))return status(t('Complete the previous scheduled visit first.','أكمل الزيارة السابقة أولًا.'),'error');
 const prior=previous?current.visitDocs.get(previous):null;
 const context='<div class="security-note">'+t('The patient’s recorded history and medication profile remain in the chart. Enter only results and changes relevant to this visit.','تُحفظ بيانات المريض والأدوية الأساسية في الملف. سجّل نتائج وتغييرات هذه الزيارة فقط.')+
 (prior?'<p>'+t('Previous visit: ','الزيارة السابقة: ')+visitLabel(previous)+' · '+showValue(prior.date)+' · HbA1c '+showValue(prior.hba1c)+'%</p>':'')+
 '</div>';
 const fields='<form id="visitForm"><input type="hidden" name="phase" value="'+phase+'">'+
 '<div class="field-grid"><label>'+t('Visit date','تاريخ الزيارة')+'<input type="date" name="date" required></label>'+
 '<label>HbA1c (%)<input type="number" min="3" max="20" step=".1" name="hba1c" required></label>'+
 '<label>'+t('Fasting glucose (mg/dL)','سكر صائم (ملغم/دل)')+'<input type="number" min="30" max="1000" step="1" name="fpg" required></label>'+
 '<label>eGFR (mL/min/1.73m²)<input type="number" min="0" max="200" step=".1" name="egfr"></label>'+
 '<label>'+t('Weight (kg)','الوزن (كغم)')+'<input type="number" min="1" max="400" step=".1" name="weight"></label>'+
 '<label>'+t('Glenpa strength','تركيز جلينبا')+'<select name="dose"><option value="10/5 mg">10/5 mg</option><option value="25/5 mg">25/5 mg</option></select></label>'+
 '<label class="span2">'+t('Adverse events (coded, no identifiers)','الأحداث الضارة (بدون معلومات تعريفية)')+'<textarea name="adverseEvent" maxlength="400" rows="2"></textarea></label>'+
 '<label class="span2">'+t('New, changed or stopped medicines','أدوية جديدة أو معدلة أو موقوفة')+'<textarea name="medicationChanges" maxlength="400" rows="2"></textarea></label>'+
 '<label class="span2">'+t('New diagnoses / comorbidities','التشخيصات أو الأمراض المصاحبة الجديدة')+'<textarea name="diagnosis" maxlength="400" rows="2"></textarea></label>'+
 '<label class="span2">'+t('Clinical notes','الملاحظات السريرية')+'<textarea name="notes" maxlength="400" rows="2"></textarea></label></div>'+
 '<div class="actions"><button class="cta" type="submit">'+t('Save '+visitLabel(phase),'حفظ '+visitLabel(phase))+'</button>'+
 '<button class="secondary" type="button" data-patient="'+esc(patient.id)+'">'+t('Cancel','إلغاء')+'</button></div></form>';
 $('view').innerHTML=panel(visitLabel(phase)+' · '+esc(patientName(patient)),context+fields);
}

async function createClinicAccount({username,clinicCode,password}){
 if(!isAdmin())throw Error('Not authorized');
 const u=parseCode(username),clinic=String(clinicCode||''),pin=String(password||'');
 const email=u+'@'+INTERNAL_CLINIC_DOMAIN;
 if(!/^[a-z0-9._-]{3,40}$/.test(u)||u==='msl.admin'||!validClinic(clinic)||
 !current.clinics.some(c=>c.id===clinic)||!/^[0-9]{6,32}$/.test(pin))throw Error(t('Invalid clinic account. Use 6–32 digits for PIN.','بيانات الحساب غير صحيحة. استخدم 6 إلى 32 رقمًا للرمز السري.'));
 if(current.users.some(user=>parseCode(user.username)===u))throw Error(t('Username already exists.','اسم المستخدم موجود مسبقًا.'));
 const existing=await getDoc(doc(db,'loginHandles',u));
 if(existing.exists())throw Error(t('Username already exists.','اسم المستخدم موجود مسبقًا.'));
 const second=initializeApp(firebaseConfig,'provision-'+crypto.randomUUID()),secondAuth=getAuth(second);
 let authUser=null;
 try{
  const result=await createUserWithEmailAndPassword(secondAuth,email,pin);
  authUser=result.user;
  const batch=writeBatch(db);
  batch.set(doc(db,'userProfiles',authUser.uid),{
   username:u,role:'clinic',clinicCode:clinic,active:true,createdBy:current.user.uid,createdAt:serverTimestamp()
  });
  batch.set(doc(db,'loginHandles',u),{email,userUid:authUser.uid});
  await batch.commit();
  await signOut(secondAuth);
  return authUser.uid;
 }catch(error){
  if(authUser)try{await deleteUser(authUser)}catch(cleanup){}
  throw error;
 }finally{await deleteApp(second)}
}
async function provisionUser(form){
 const values=new FormData(form);
 await createClinicAccount({username:values.get('username'),clinicCode:values.get('clinicCode'),password:values.get('password')});
 form.reset();await loadRecords();
 status(t('Clinic account created. Share credentials privately.','تم إنشاء حساب العيادة. سلّم البيانات بشكل خاص.'));
}
const clinicWorkbookColumns=['clinicCode','doctorName','specialty','area','username','password'];
function verifyClinicWorkbook(rows){
 if(!rows.length||rows.length>26)throw Error(t('Enter 1–26 clinic rows.','يجب إدخال 1 إلى 26 عيادة.'));
 const codes=new Set(),users=new Set();
 for(let i=0;i<rows.length;i++){
  const row=rows[i],clinic=String(row.clinicCode||'').trim().toLowerCase(),u=parseCode(row.username),pin=String(row.password||'');
  const doctor=String(row.doctorName||'').trim(),specialty=String(row.specialty||'').trim(),area=String(row.area||'').trim();
  if(!validClinic(clinic)||codes.has(clinic))throw Error(t('Duplicate or invalid clinic code in row ','رمز عيادة مكرر أو غير صحيح في السطر ')+(i+2));
  if(!/^[a-z0-9._-]{3,40}$/.test(u)||u==='msl.admin'||users.has(u))throw Error(t('Invalid or duplicate username in row ','اسم مستخدم غير صحيح أو مكرر في السطر ')+(i+2));
  if(!/^[0-9]{6,32}$/.test(pin))throw Error(t('Numeric PIN must have 6–32 digits, row ','الرقم السري يجب أن يتكوّن من 6 إلى 32 رقمًا، السطر ')+(i+2));
  if(!doctor||doctor.length>100||!specialty||specialty.length>80||!area||area.length>80)throw Error(t('Complete doctor, specialty, and area in row ','أكمل اسم الطبيب والتخصص والمنطقة في السطر ')+(i+2));
  codes.add(clinic);users.add(u);
 }
}
function workbookStatus(message,kind='info'){
 const box=$('clinicWorkbookStatus');
 if(box){
  box.textContent=message;
  box.style.color=kind==='error'?'#bd3b35':kind==='success'?'#257b69':'';
  box.setAttribute('role',kind==='error'?'alert':'status');
 }
}
function workbookImportState(working){
 const button=$('importClinicWorkbook');
 if(!button)return;
 button.disabled=working||!current.bulkRows?.length;
 button.textContent=working?t('Importing accounts…','جارٍ استيراد الحسابات…'):t('Import clinic accounts','استيراد حسابات العيادات');
}
async function prepareClinicWorkbook(file){
 if(!isAdmin())throw Error('Not authorized');
 if(current.bulkRows)for(const row of current.bulkRows)row.password='';
 current.bulkRows=null;
 workbookImportState(false);
 workbookStatus(t('Reading ','قراءة ')+file.name+'…');
 try{
  const rows=await readClinicTemplate(file);
  verifyClinicWorkbook(rows);
  current.bulkRows=rows;
  workbookImportState(false);
  workbookStatus(t('File ready: ','الملف جاهز: ')+file.name+' · '+rows.length+
   t(' clinic account(s). Click Import to create them.',' حساب عيادة. اضغط استيراد لإنشائها.'),'success');
 }catch(error){
  const detail=String(error?.message||'Unable to read workbook').slice(0,260);
  workbookStatus(t('Excel cannot be imported: ','تعذر قراءة Excel: ')+detail,'error');
  workbookImportState(false);
  throw error;
 }
}
async function importClinicWorkbook(){
 if(!isAdmin()||!current.bulkRows?.length){
  workbookStatus(t('Please choose a completed Excel file first.','اختر ملف Excel معبأً أولاً.'),'error');
  return;
 }
 const rows=current.bulkRows;
 workbookImportState(true);
 let created=0,skipped=0,failed=0;
 const errors=[],started=Date.now();
 const log=(msg,kind)=>workbookStatus(msg,kind);
 try{
  for(let index=0;index<rows.length;index++){
   const row=rows[index],clinicCode=String(row.clinicCode).trim().toLowerCase(),username=parseCode(row.username);
   log(t('Importing ','جارٍ إنشاء ')+(index+1)+' / '+rows.length+' · '+clinicCode+' · '+username+
     t('  (this may take a few seconds per account)','  (قد يستغرق كل حساب عدة ثوانٍ)'));
   // Yield to the UI frame before a Firestore/Auth network operation.
   await new Promise(resolve=>requestAnimationFrame(resolve));
   if(current.users.some(u=>parseCode(u.username)===username)){skipped++;continue}
   try{
    const details={doctorName:String(row.doctorName).trim(),specialty:String(row.specialty).trim(),area:String(row.area).trim()};
    const clinicDoc=doc(db,'clinics',clinicCode);
    const found=await getDoc(clinicDoc);
    if(found.exists())await updateDoc(clinicDoc,details);
    else await setDoc(clinicDoc,details);
    if(!current.clinics.some(c=>c.id===clinicCode))current.clinics.push({id:clinicCode,...details});
    await createClinicAccount({username,clinicCode,password:String(row.password)});
    current.users.push({username,id:'just-created-'+index,role:'clinic',clinicCode,active:true});
    created++;
   }catch(error){
    failed++;errors.push(clinicCode+' / '+username+': '+String(error.message||'Failed').slice(0,120));
    // A quota/rate-limit error cannot be fixed by trying the next 25 accounts.
    if(/too-many-requests|too-many-attempts|quota-exceeded|resource-exhausted/i.test(String(error.code||'')+' '+String(error.message||''))){
     errors.push(t('Firebase limit reached. Import remaining users later.','تم الوصول إلى حد Firebase. استكمل بقية المستخدمين لاحقاً.'));
     break;
    }
   }
  }
 }finally{
  for(const row of rows)row.password='';
  current.bulkRows=null;
  workbookImportState(false);
 }
 const elapsed=Math.round((Date.now()-started)/1000);
 const summary=t('Import completed. Created: ','اكتمل الاستيراد. تم إنشاء: ')+created+
  t(' · Already exists: ',' · موجود مسبقاً: ')+skipped+
  t(' · Failed: ',' · فشل: ')+failed+' · '+elapsed+'s';
 // Refresh the account directory, which recreates the Users panel.
 await loadRecords();
 workbookStatus(summary+(errors.length?'\n'+errors.join('\n'):''),errors.length?'error':'success');
 if(errors.length)status(summary+' '+errors.join(' | ').slice(0,600),'error');
 else status(summary);
}
async function updateSettings(form){
 if(!isAdmin())throw Error('Not authorized');
 const f=new FormData(form);const data={studyTitle:'ELORA',enrollmentEnabled:f.get('enrollmentEnabled')==='true',updatedBy:current.user.uid,updatedAt:serverTimestamp()};
 await setDoc(doc(db,'siteSettings','main'),data,{merge:true});
 await loadRecords();status(t('Study settings saved.','تم حفظ إعدادات الدراسة.'));
}
async function exportCodedCSV(){
 const screeningKeys=ELORA_SCREENING.map(s=>'screening_'+s[0]);
 const labs=ELORA_LABS.map(s=>'lab_'+s[0]);
 const cols=['crfVersion','clinicCode','patientCode','age','sex','diabetesYears','diabetesDurationUnknown',
  'consentDate','eligible',...screeningKeys,'relevantHistory','previousDiabetesTherapy',
  'treatmentMode','treatmentStartDate','prescribedStrength','concurrentTherapy',
  'legacyMedicalHistory','legacyComorbidities','legacyMedications','visit','visitDate',
  ...labs,'cPeptideCondition','baselineSamplingRelation','visitStatus',
  'investigatorCode','prescribedDoses','missedDosesReported','missedDoses','compliance','complianceCategory','missedReasons','missedReasonOther',
  'treatmentStatus','treatmentChangesStatus','treatmentChanges','treatmentChangeReason',
  'adrs','otherAdr','visitConcurrentTherapy','visitRelevantHistory','satisfaction',
  'finalStatus','lastContactDate','earlyExitReason','investigatorSignature','investigatorSignatureDate',
  'safetyPhysicianSignature','safetySignatureDate'];
 const rows=[cols];
 for(const p of current.patients){
  const visits=await getDocs(collection(db,patientCollection(),p.id,'visits'));
  const e=p.elora||{};
  const base={
   crfVersion:e.version||'Legacy CRF',clinicCode:p.clinicCode,patientCode:p.patientCode,
   age:p.age,sex:p.sex,diabetesYears:p.diabetesYears,diabetesDurationUnknown:e.diabetesDurationUnknown,
   consentDate:e.consentDate,eligible:e.eligible,
   relevantHistory:(e.relevantHistory||[]).join('; '),previousDiabetesTherapy:e.previousDiabetesTherapy,
   treatmentMode:e.treatmentMode,treatmentStartDate:e.treatmentStartDate,
   prescribedStrength:e.prescribedStrength,concurrentTherapy:e.concurrentTherapy,
   legacyMedicalHistory:p.history,legacyComorbidities:(p.diagnoses||[]).join('; '),
   legacyMedications:medicationLines(p).replace(/\r?\n/g,'; ')
  };
  for(const item of ELORA_SCREENING)base['screening_'+item[0]]=e.screening?.[item[0]]??'';
  const docs=visits.empty?[null]:visits.docs;
  for(const doc of docs){
   const v=doc?.data?.()||{},d=v.elora||{},obj={...base,visit:doc?.id||'',visitDate:v.date};
   for(const lab of ELORA_LABS)obj['lab_'+lab[0]]=d.labs?.[lab[0]]??'';
   for(const col of cols){
    if(col in obj)continue;
    if(col==='cPeptideCondition')obj[col]=d.labs?.cPeptideCondition;
    else if(col==='baselineSamplingRelation')obj[col]=d.baselineSamplingRelation;
    else if(col==='visitConcurrentTherapy')obj[col]=d.concurrentTherapy;
    else if(col==='visitRelevantHistory')obj[col]=d.relevantHistory;
    else obj[col]=d[col];
   }
   rows.push(cols.map(col=>{
    const val=obj[col];return Array.isArray(val)?val.join('; '):val??'';
   }));
  }
 }
 const csv=rows.map(row=>row.map(escapeCsv).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='ELORA-Complete-CRF-Coded-History.csv';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function downloadQR(){
 const canvas=$('qrCanvas');if(!canvas||typeof window.QRCode==='undefined')return status(t('QR generator is unavailable.','مولّد QR غير متاح.'),'error');
 const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='ELORA-QR.png';a.click();
}
async function safeAction(job){
 if(current.busy)return;current.busy=true;
 const show=job!==importClinicWorkbook;
 if(show)showLoader(t('Saving securely…','جارٍ الحفظ بشكل آمن…'));
 try{await job()}catch(e){status(errorMessage(e),'error')}finally{current.busy=false;if(show)hideLoader()}
}
async function handleClick(e){
 const nav=e.target.closest('[data-nav]');if(nav){current.view=nav.dataset.nav;current.patient=null;current.selectedClinic=null;current.visitDocs=new Map();render();return}
 const clinicButton=e.target.closest('[data-viewclinic]');
 if(clinicButton){
  if(!isAdmin())return;
  const clinicId=clinicButton.dataset.viewclinic;
  if(!current.clinics.some(c=>c.id===clinicId))return;
  current.selectedClinic=clinicId;current.patient=null;current.view='clinics';render();return;
 }
 if(e.target.closest('[data-backclinics]')){
  if(!isAdmin())return;
  current.selectedClinic=null;current.patient=null;current.view='clinics';render();return;
 }
 const patientBtn=e.target.closest('[data-patient]');if(patientBtn){current.patient=patientBtn.dataset.patient;current.visitDocs=new Map();current.view='patients';render();return}
 const editBtn=e.target.closest('[data-editclinic]');if(editBtn){
  if(!isAdmin())return;const c=current.clinics.find(x=>x.id===editBtn.dataset.editclinic);if(!c)return;
  $('view').innerHTML=panel(t('Edit clinic','تعديل العيادة'),'<form id="clinicForm"><input type="hidden" name="code" value="'+esc(c.id)+'"><div class="field-grid"><label>'+t('Doctor','الطبيب')+'<input name="doctorName" value="'+esc(c.doctorName||'')+'" required></label><label>'+t('Specialty','الاختصاص')+'<input name="specialty" value="'+esc(c.specialty||'')+'" required></label><label>'+t('Area','المنطقة')+'<input name="area" value="'+esc(c.area||'')+'" required></label></div><button class="cta" type="submit">'+t('Save changes','حفظ التعديلات')+'</button></form>');return}
 const resetClinic=e.target.closest('[data-resetclinicpin]');
 if(resetClinic){
  if(!isAdmin())return;
  const u=current.users.find(x=>x.id===resetClinic.dataset.resetclinicpin&&x.role==='clinic'&&x.removed!==true);
  if(!u||!/^[a-z0-9._-]{3,40}$/.test(u.username))return;
  $('view').innerHTML=panel(t('Clinic PIN recovery','استعادة الرقم السري للعيادة'),
   '<p>'+t('Clinic username','اسم مستخدم العيادة')+': <strong>'+esc(u.username)+'</strong></p>'+
   '<p>'+t('On your authorized computer, follow the local administrator guide and run this command in the admin-tools folder:','على الكمبيوتر المعتمد، اتبع دليل الأدمن المحلي ونفّذ الأمر في مجلد admin-tools:')+'</p>'+
   '<pre>node manage.cjs reset '+esc(u.username)+'</pre>'+
   '<p class="security-note">'+t('The tool requests the new numeric PIN privately. Do not send credentials or service-account keys through chat or upload them to GitHub. The account UID and patient records are preserved.','تطلب الأداة الرقم السري الجديد بشكل خاص. لا ترسل بيانات الدخول أو مفاتيح الخدمة عبر المحادثة ولا ترفعها إلى GitHub. يتم الحفاظ على معرف الحساب وسجلات المرضى.')+'</p>'+
   '<a href="https://github.com/Medical-DAD/REAL-GLENPA/blob/main/ADMIN_USERS_GUIDE_AR.md" target="_blank" rel="noopener noreferrer">'+t('Open full setup guide','فتح دليل الإعداد الكامل')+'</a>'+
   '<div class="actions"><button class="secondary" type="button" data-nav="users">'+t('Back to users','العودة للمستخدمين')+'</button></div>');
  return;
 }
 const remove=e.target.closest('[data-removeuser]');
 if(remove){
  if(!isAdmin())return;
  const user=current.users.find(x=>x.id===remove.dataset.removeuser);
  if(!user||user.role!=='clinic'||user.id===current.user.uid||user.removed===true)return;
  const confirmed=window.confirm(t(
   'Remove '+user.username+' from ELORA? Access to all study data will be revoked immediately. The underlying Firebase Authentication account must be deleted using the local administrator tool.',
   'إزالة '+user.username+' من ELORA؟ سيتم إيقاف وصوله إلى جميع بيانات الدراسة فورًا. حذف الحساب نهائيًا من Firebase Authentication يتطلب أداة الأدمن المحلية.'
  ));
  if(!confirmed)return;
  await safeAction(async()=>{
   await updateDoc(doc(db,'userProfiles',user.id),{
    active:false,removed:true,removedBy:current.user.uid,removedAt:serverTimestamp()
   });
   await loadRecords();
   status(t('Study access removed for ','تمت إزالة صلاحية الدراسة عن ')+user.username+
    t('. Permanent Firebase Authentication deletion is available in the local admin tool.','، والحذف النهائي من Firebase Authentication متاح عبر أداة الأدمن المحلية.'));
  });
  return;
 }
 const toggle=e.target.closest('[data-toggleuser]');if(toggle){if(!isAdmin())return;const u=current.users.find(x=>x.id===toggle.dataset.toggleuser);if(!u||u.id===current.user.uid)return;await safeAction(async()=>{await updateDoc(doc(db,'userProfiles',u.id),{active:!u.active});await loadRecords()});return}
 if(e.target.id==='downloadStudyReport'){await safeAction(()=>runStudyReport('html'));return}
 if(e.target.id==='runStudyQuality'){await safeAction(()=>runStudyReport('quality'));return}
 if(e.target.id==='downloadQualityCsv'){await safeAction(()=>runStudyReport('issues'));return}
 if(e.target.id==='downloadClinicSummary'){await safeAction(()=>runStudyReport('clinics'));return}
 if(e.target.id==='refreshClinicProgress'){if(isAdmin())await safeAction(loadRecords);return}
 if(e.target.id==='downloadClinicXlsx'){if(isAdmin())downloadClinicTemplate();return}
 if(e.target.id==='importClinicWorkbook'){await safeAction(importClinicWorkbook);return}
 if(e.target.id==='refreshEnrollment'){await safeAction(loadRecords);return}
 if(e.target.id==='newPatientBtn'){openEnrollForm();return}
 if(e.target.id==='newScreeningOutcome'){openScreeningOutcomeForm();return}
 if(e.target.id==='exportScreeningOutcomes'){exportScreeningOutcomes();return}
 if(e.target.id==='editMedicalProfile'){const p=current.patients.find(x=>x.id===current.patient);if(p)openMedicalProfileForm(p)}
 if(e.target.id==='editPatientName'){const p=current.patients.find(x=>x.id===current.patient);if(p)openPatientNameForm(p)}
 if(e.target.id==='wizardNext'){const form=$('view').querySelector('#enrollForm');if(form)nextWizardStep(form);return}
 if(e.target.id==='wizardBack'){const form=$('view').querySelector('#enrollForm');if(form)setWizardStep(form,wizardStep(form)-1);return}
 const nextVisit=e.target.closest('[data-addvisit]');
 if(nextVisit){const p=current.patients.find(x=>x.id===current.patient);if(p)openVisitForm(p,nextVisit.dataset.addvisit)}
 if(e.target.id==='backPatients'){current.patient=null;current.visitDocs=new Map();if(isAdmin()&&current.selectedClinic)current.view='clinics';render()}
 if(e.target.id==='exportCsvBtn')await safeAction(exportCodedCSV);
 if(e.target.id==='downloadQR')downloadQR();
}
// Navigation buttons live OUTSIDE #view. Without this listener every top tab is inert.
$('nav').addEventListener('click',handleClick);
$('view').addEventListener('click',handleClick);
$('view').addEventListener('keydown',e=>{
 if(e.key!=='Enter'||e.shiftKey||e.target.tagName==='TEXTAREA')return;
 const form=e.target.closest('#enrollForm');
 if(form&&wizardStep(form)<2){
  e.preventDefault();
  nextWizardStep(form);
 }
});
$('view').addEventListener('change',e=>{
 if(e.target.id!=='clinicWorkbookFile'||!isAdmin())return;
 const file=e.target.files?.[0];if(!file)return;
 e.target.value='';
 // Errors must appear where the user selected the file, not only at the top of the portal.
 safeAction(async()=>await prepareClinicWorkbook(file));
});
$('view').addEventListener('input',e=>{
 if(e.target.id!=='patientSearch')return;
 const term=normalizeSearch(e.target.value);
 let visible=0;
 $('view').querySelectorAll('.patient-list-row').forEach(row=>{
  const match=normalizeSearch(row.dataset.patientSearch).includes(term);
  row.hidden=!match;if(match)visible++;
 });
 const empty=$('patientSearchEmpty');if(empty)empty.classList.toggle('hidden',visible>0);
});
$('view').addEventListener('submit',e=>{
 e.preventDefault();const form=e.target;
 safeAction(async()=>{
  if(form.id==='enrollForm'){if(wizardStep(form)<2){nextWizardStep(form);return}await enrollPatient(form);}
  else if(form.id==='screeningOutcomeForm')await saveScreeningOutcome(form);
  else if(form.id==='patientNameForm')await savePatientName(form);
  else if(form.id==='visitForm'){const p=current.patients.find(x=>x.id===current.patient);if(p)await saveVisit(form,p)}
  else if(form.id==='medicalProfileForm'){const p=current.patients.find(x=>x.id===current.patient);if(p)await updateMedicalProfile(form,p)}
  else if(form.id==='createUserForm')await provisionUser(form);
  else if(form.id==='settingsForm')await updateSettings(form);
  else if(form.id==='clinicForm'){
   if(!isAdmin())throw Error('Unauthorized');
   const f=new FormData(form),code=String(f.get('code'));
   if(!current.clinics.some(x=>x.id===code))throw Error('Invalid clinic');
   await updateDoc(doc(db,'clinics',code),{doctorName:String(f.get('doctorName')).slice(0,100),specialty:String(f.get('specialty')).slice(0,80),area:String(f.get('area')).slice(0,80)});
   current.view='clinics';await loadRecords();
  }
 });
});
$('theme').onclick=themeNext;
$('language').onclick=()=>{current.language=current.language==='en'?'ar':'en';updateLanguage()};
$('signout').onclick=()=>safeAction(async()=>{await signOut(auth);current.profile=null;current.user=null;current.patient=null;current.selectedClinic=null;current.patients=[];current.users=[];current.clinics=[];current.patientNames=new Map();current.screeningOutcomes=[];current.screeningReady=false;current.settingsReady=false;status('');render()});
if(ADMIN_PAGE&&$('sendResetLink'))$('sendResetLink').onclick=requestAdminPasswordReset;
$('loginForm').onsubmit=e=>{
 e.preventDefault();
 safeAction(async()=>{setBusy('loginButton',true);try{
  showLoader(t('Verifying your credentials…','جارٍ التحقق من بيانات الدخول…'));
  await login($('username').value,$('password').value,ADMIN_PAGE);
  $('password').value='';$('authMessage').textContent='';
 }catch(err){$('authMessage').textContent=errorMessage(err)}finally{setBusy('loginButton',false)}});
};
$('brand').onclick=()=>{if(ADMIN_PAGE)window.location.assign('./index.html')};
onAuthStateChanged(auth,async user=>{
 current.user=user;current.profile=null;current.patient=null;current.patients=[];current.clinics=[];current.users=[];current.patientNames=new Map();current.nameDirectoryReady=false;current.screeningOutcomes=[];current.screeningReady=false;current.settingsReady=false;current.ready=false;
 if(!user){render();hideLoader();return}
 showLoader(t('Checking access permissions…','جارٍ التحقق من صلاحيات الدخول…'));
 try{
  const profile=await getDoc(doc(db,'userProfiles',user.uid));
  if(!profile.exists())throw Error('No study access profile has been provisioned for this account.');
  const p=profile.data();
  if(p.active!==true||!['clinic','study_oversight'].includes(p.role)||p.role==='clinic'&&!(validClinic(p.clinicCode)||(p.clinicCode==='clinicdemo'&&p.username==='clinicdemo'&&user.uid==='mvASWRzeXQSUKtbAfZ7oXdPuAY62'))||p.role==='study_oversight'&&p.username!=='msl.admin')throw Error('Inactive or invalid study access profile.');
  // Dedicated administrator route. Do not mix clinic and admin navigation.
  if(p.role==='study_oversight'&&!ADMIN_PAGE){window.location.replace('./admin.html');return}
  if(p.role==='clinic'&&ADMIN_PAGE){window.location.replace('./index.html');return}
  current.profile=p;current.view=isAdmin()?'overview':'patients';render();await loadRecords();
 }catch(e){await signOut(auth);status(errorMessage(e),'error');hideLoader()}
});
settingsTheme();updateLanguage();render();

/* Mobile installation retains the prior standalone app invitation. */
(function installShortcut(){
 if(ADMIN_PAGE)return;
 const invitation=$('installInvite'),guide=$('installGuide');
 const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||matchMedia('(max-width:819px) and (pointer:coarse)').matches;
 const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent);
 let deferred=null;
 function hide(){invitation.classList.add('hidden');try{sessionStorage.setItem('glenpa-install-dismissed','1')}catch(e){}}
 function guideOpen(){
  $('installGuideTitle').textContent=t('Install ELORA','تثبيت تطبيق ELORA');
  $('installGuideText').textContent=ios?t('Open in Safari → Share → Add to Home Screen → Add.','افتح الموقع عبر Safari ثم مشاركة ← إضافة إلى الشاشة الرئيسية ← إضافة.'):
   t('Open the browser menu (⋮), then choose Install App or Add to Home Screen.','افتح قائمة المتصفح (⋮) ثم اختر تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية.');
  $('installGuideClose').textContent=t('Got it','فهمت');
  guide.classList.remove('hidden');guide.setAttribute('aria-hidden','false');
 }
 if(mobile&&!installed){let dismissed=false;try{dismissed=sessionStorage.getItem('glenpa-install-dismissed')==='1'}catch(e){}if(!dismissed)invitation.classList.remove('hidden')}
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;if(mobile&&!installed)invitation.classList.remove('hidden')});
 $('installDismiss').onclick=hide;
 $('installButton').onclick=async()=>{
  if(deferred){const event=deferred;deferred=null;try{await event.prompt();if((await event.userChoice).outcome==='accepted'){hide();return}}catch(e){}}
  guideOpen();
 };
 $('installGuideClose').onclick=()=>{guide.classList.add('hidden');guide.setAttribute('aria-hidden','true')};
 guide.addEventListener('click',e=>{if(e.target===guide)$('installGuideClose').click()});
 window.addEventListener('appinstalled',hide);
})();

