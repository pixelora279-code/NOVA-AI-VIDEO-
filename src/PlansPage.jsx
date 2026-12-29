import React,{useState}from'react';
import{Crown,Sparkles,Check,CreditCard,Wallet,Smartphone,ArrowLeft,ShieldCheck,FlaskConical,Clock3}from'lucide-react';
import{supabase}from'./supabase.js';
const tiers=[
{id:'free',name:'مجانية',price:'0',period:'دائمًا',features:['تجربة أدوات NOVA الأساسية','عدد محدود من المحاولات','العلامة المائية على التصدير','المكتبة المحلية']},
{id:'plus',name:'Plus',price:'يحدد لاحقًا',period:'شهريًا',features:['حدود استخدام أعلى','أولوية في معالجة الطلبات','أدوات الصور المتقدمة','تصدير بدون علامة مائية بعد تفعيل الاشتراك']},
{id:'pro',name:'Pro',price:'يحدد لاحقًا',period:'شهريًا',features:['كل مزايا Plus','استخدام موسع لأدوات الصور والفيديو','تصدير بجودة أعلى حسب المحرك','أولوية دعم']},
{id:'vip',name:'VIP',price:'يحدد لاحقًا',period:'شهريًا',features:['كل مزايا Pro','أعلى حدود استخدام متاحة','مزايا حصرية وتجربة مبكرة للأدوات','أولوية دعم خاصة']}
];
const methods=[['card','بطاقة بنكية'],['vodafone_cash','Vodafone Cash'],['instapay','InstaPay'],['bank_transfer','تحويل بنكي']];
export default function PlansPage({session}){
 const[selected,S]=useState('plus'),[method,M]=useState('card'),[note,N]=useState(''),[busy,B]=useState(false),[history,H]=useState([]);
 const tier=tiers.find(t=>t.id===selected);
 async function saveRequest(test=false){
  if(!session?.user?.id){N('سجّلي الدخول أولًا.');return}
  if(selected==='free'){N('الباقة المجانية لا تحتاج إلى دفع.');return}
  B(true);N('');
  try{
   const payload={user_id:session.user.id,plan_id:selected,payment_method:method,amount:null,currency:'EGP',status:test?'test':'pending',is_test:test};
   const {data,error}=await supabase.from('nova_payment_requests').insert(payload).select('id,plan_id,payment_method,status,is_test,created_at').single();
   if(error)throw error;
   H(x=>[data,...x]);
   N(test?'نجح اختبار تسجيل طلب الدفع التجريبي في قاعدة البيانات. لم يتم خصم أي مبلغ ولم تتفعّل الباقة المدفوعة.':'تم تسجيل طلب الباقة كطلب دفع معلّق. لا يوجد تحصيل فعلي حتى الآن، ولن تتفعّل الباقة قبل ربط بوابة دفع والتحقق من إشعارها.');
  }catch(e){N('تعذر تسجيل الطلب: '+(e.message||'خطأ غير معروف'))}
  finally{B(false)}
 }
 return <div className="plans-wrap"><div className="plans-hero"><small>✦ NOVA MEMBERSHIPS</small><h1>اختاري خطتك، وابدئي <em>بلا حدود</em></h1><p>الباقات جاهزة للاختبار. الأسعار النهائية ستضاف قبل إطلاق الدفع الحقيقي.</p></div>
 <div className="plans-grid">{tiers.map(t=><article key={t.id} className={'plan-card '+(t.id==='vip'?'vip-card ':'')+(selected===t.id?'selected':'')}><div className="plan-top">{t.id==='vip'?<Crown/>:<Sparkles/>}<b>{t.name}</b>{t.id==='vip'&&<span className="vip-label">VIP</span>}</div><div className="plan-price">{t.price==='0'?'مجانية':t.price}<small>{t.period}</small></div><ul>{t.features.map(x=><li key={x}><Check size={15}/>{x}</li>)}</ul><button className="plan-select" onClick={()=>{S(t.id);N('')}}>{selected===t.id?'تم اختيارها':'اختيار الباقة'}</button></article>)}</div>
 <section className="pay-card"><h2><Wallet/> الدفع وطلب الاشتراك</h2><p>اختاري طريقة الدفع لتسجيل طلبك. لا تدخلي بيانات البطاقة أو كلمة المرور أو رمز OTP في NOVA.</p>
 <div className="pay-methods">{methods.map(([id,label])=><button key={id} className={method===id?'pay-active':''} onClick={()=>M(id)}>{id==='card'?<CreditCard/>:id==='vodafone_cash'?<Smartphone/>:id==='instapay'?<Wallet/>:<ArrowLeft/>}{label}</button>)}</div>
 <div className="pay-summary"><b>الباقة المختارة: {tier.name}</b><span>السعر: {tier.price==='0'?'مجانية':'سيُعلن قبل تفعيل الدفع'}</span></div>
 <button className="plan-select pay-submit" disabled={busy||selected==='free'} onClick={()=>saveRequest(false)}>{busy?'جارٍ التسجيل...':'إرسال طلب الاشتراك'}</button>
 <div className="test-pay"><div><FlaskConical/><b>اختبار تجريبي — بدون أموال حقيقية</b></div><p>يسجل عملية اختبار في قاعدة البيانات فقط. لا يفعّل Plus أو Pro أو VIP ولا يخصم أي مبلغ.</p><button className="video-secondary" disabled={busy||selected==='free'} onClick={()=>saveRequest(true)}>تشغيل اختبار الدفع</button></div>
 {note&&<div className="pay-note">{note}</div>}
 {history.length>0&&<div className="test-history"><b><Clock3/> سجل الاختبارات والطلبات في هذه الجلسة</b>{history.map(x=><div key={x.id}>{x.plan_id.toUpperCase()} · {x.payment_method} · {x.is_test?'TEST':'PENDING'} · {new Date(x.created_at).toLocaleString('ar-EG')}</div>)}</div>}
 <div className="pay-safety"><ShieldCheck size={17}/> تفعيل الباقات المدفوعة سيظل مغلقًا حتى نربط مزود دفع رسميًا ونتحقق من إشعار الدفع من جهة الخادم. لا نثق في نتيجة دفع يرسلها المتصفح وحده.</div></section></div>
}