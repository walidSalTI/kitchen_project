let latestCurrencyQuotes = {};
let currencyDraft = null;
const currencySource = 'https://liraty.com/api/v1/latest?city=damascus';
const newMoney = value => value == null ? digits(null) : digits(value)+' '+Currencies.label(Currencies.base);
const bookMoney = amount => newMoney(amount/100);
function newMoneyField(id,label,value,{required=true}={}) {
  return `<label for="${id}">${label} (${Currencies.label(Currencies.base)})</label>${numberInput(id,value==null?'':Number(value.toFixed(2)),{precision:2,max:1e10,required})}`;
}

function currencyTag(book, code) {
  const currency=Currencies.list(book)[code];
  return `<span class="currency-chip" style="--currency:${currency?.color ?? '#a3a3a3'}">${accountEscape(currency?.name ?? code)} <bdi>${code}</bdi></span>`;
}
function currencyAmount(book, code, value, showSide=false) {
  const c=Currencies.list(book)[code];
  return `<span class="currency-chip" style="--currency:${c?.color ?? '#a3a3a3'}"><bdi>${amount(Math.abs(value))} ${accountEscape(Currencies.label(code))}</bdi>${showSide&&value?` <small>${value>0?'مدين':'دائن'}</small>`:''}</span>`;
}
function currencyBalance(book, values, fallback='SYP') {
  const entries=Object.entries(values ?? {}).filter(([,value])=>value!==0);
  return `<span class="currency-balances account-amount">${(entries.length?entries:[[fallback,0]]).map(([code,value])=>currencyAmount(book,code,value,true)).join('')}</span>`;
}
function currencyStatus() {
  const quote=latestCurrencyQuotes.USD;
  if(!quote)return '<span class="note">سعر السوق غير متاح حالياً. يمكن إدخال السعر يدوياً في العملية.</span>';
  return `<div class="currency-quotes"><div class="currency-quote"><span>${Currencies.label(Currencies.base)}</span><strong><bdi>${fmt(quote.rate)}</bdi></strong></div></div><small class="note">متوسط سوق دمشق · ليرتي · ${new Date(quote.at).toLocaleString('ar-SY')}</small>`;
}
let currencyLoading=false;
let currencyError=false;
function quoteMessage(){
  return currencyStatus()+(currencyError?'<p role="status">تعذّر تحديث السعر. يمكنك إعادة المحاولة.</p>':'');
}
function currencyDashboard() {
  return `<section class="panel currency-dashboard"><div class="panelhead"><h2>سعر صرف ١ دولار أمريكي</h2><button class="secondary" id="refreshQuote" ${currencyLoading?'disabled':''}>${currencyLoading?'جارٍ تحديث السعر…':'تحديث سعر الدولار'}</button></div><div id="currencyLive" aria-live="polite">${quoteMessage()}</div></section>`;
}
async function loadCurrencyQuotes() {
  if(typeof fetch!=='function'||currencyLoading)return;
  currencyLoading=true;
  const refresh=()=>{const button=$('refreshQuote');if(button){button.disabled=currencyLoading;button.textContent=currencyLoading?'جارٍ تحديث السعر…':'تحديث سعر الدولار';}};
  refresh();
  try{
    const response=await fetch(currencySource,{cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error();
    const quotes=Currencies.quotes(await response.json());
    if(!quotes.USD)throw Error();
    latestCurrencyQuotes=quotes;
    currencyError=false;
  }catch{
    currencyError=true;
  }finally{
    currencyLoading=false;
    refresh();
  }
  if($('currencyLive'))$('currencyLive').innerHTML=quoteMessage();
  if(currencyDraft)updateCurrencyPosting();
}
function currencyChoices(book) {
  return Object.fromEntries(Object.entries(Currencies.list(book)).map(([code,c])=>[code,(code===Currencies.base)?c.name:code+' — '+c.name]));
}
function currenciesPage() {
  const rows=Object.entries(Currencies.list(state)).map(([code,c])=>[
    `<bdi>${code}</bdi>`,accountEscape(c.name),
    `<span class="currency-chip" style="--currency:${c.color}">${c.color}</span>`,
    interfaceAction('edit','تعديل العملة',{'currency-action':'edit','currency-code':code})+
    ((code===Currencies.base)?'':interfaceAction('trash','حذف العملة',{'currency-action':'delete','currency-code':code}))
  ]);
  return `<div class="pagehead"><h1>العملات</h1>${interfaceAction('add','إضافة عملة',{'currency-action':'add'},{style:'primary',showLabel:true})}</div><section class="panel">${table(['الرمز','العملة','اللون','الإدارة'],rows)}</section>`;
}
function openCurrencyAction(action,id) {
  if(action==='mainCash'||action==='posCash'){
    const title=action==='mainCash'?'الصندوق الرئيسي':'صندوق قبض نقطة البيع';
    const choices=Object.fromEntries(AccountMappingService.eligible(state,'CashRoot').map(a=>[a.id,a.code+' — '+a.name]));
    mode='currency';
    $('fields').dataset.currencyAction=action;
    $('dt').textContent='تحديد '+title;
    $('fields').innerHTML='<label for="mainCash">'+title+'</label>'+accountNumberSearch('mainCash',choices,title)+
      '<select id="mainCash" required>'+accountOptions(choices,action==='mainCash'?state.mainCashId:state.posCashId,'اختر صندوقاً')+'</select>';
    $('submit').textContent='حفظ';$('error').textContent='';
    refreshPostingFields(true);$('modal').showModal();return;
  }
  const editing=action==='edit',removing=action==='delete',assigning=action==='assign';
  const c=Currencies.list(state)[id];
  mode='currency';
  Object.assign($('fields').dataset,{currencyAction:action,currencyId:id||''});
  $('dt').textContent=assigning?'عملة الصندوق':removing?'حذف عملة':editing?'تعديل عملة':'إضافة عملة';
  $('submit').textContent=removing?'حذف':'حفظ';
  $('error').textContent='';
  $('fields').innerHTML=assigning?
    selectField('currencyCode','العملة',currencyChoices(state),Currencies.cash(state,id)):
    removing?`<p>حذف عملة ${accountEscape(c.name)}؟</p>`:
    `<label for="currencyCode">رمز العملة</label><input id="currencyCode" maxlength="3" pattern="[A-Za-z]{3}" value="${id||''}" ${editing?'readonly':'required'}>
     <label for="currencyName">الاسم</label><input id="currencyName" maxlength="60" required value="${accountEscape(c?.name||'')}" ${(id===Currencies.base)?'readonly':''}>
     <label for="currencyColor">اللون</label><input type="color" id="currencyColor" value="${c?.color||'#22c55e'}">`;
  refreshPostingFields(true);
  $('modal').showModal();
}
function saveCurrencyAction(book) {
  const {currencyAction:action,currencyId:id}=$('fields').dataset;
  if(action==='mainCash')Currencies.setMainCash(book,$('mainCash').value);
  else if(action==='posCash')book.posCashId=AccountMappingService.resolve(book,'CashRoot',$('mainCash').value).id;
  else if(action==='assign')Currencies.assign(book,id,$('currencyCode').value);
  else Currencies.save(book,id,action==='delete'?null:{
    code:$('currencyCode').value,name:$('currencyName').value,color:$('currencyColor').value
  });
}
function refreshCurrencyPosting(op,payment,initial,src,previous) {
  const host=$('currencyPosting');
  if(!['receive','sale','transfer','capital','expense'].includes(op)){
    currencyDraft=null;
    host.innerHTML='';
    return false;
  }
  if(initial||currencyDraft?.op!==op){
    currencyDraft={op,payment,invoice:src?.invoiceCurrency||Currencies.base,
      rates:{...src?.fx}, inputs:{}, rows:src?.cashPayments?.map(p=>({
        id:p.id,amount:src.cashPayments.length===1&&src.payment==='cash'?'':digits(p.amount/100)
      })) ?? [{id:previous.CashRoot||'',amount:src?.payment==='mixed'?digits(src.cashPaid/100):''}]};
    host.innerHTML='<div id="fxPayments"></div><div id="fxRates"></div><div id="fxPreview" class="note" aria-live="polite"></div>';
  }
  currencyDraft.payment=payment;
  return (op==='receive'||op==='sale')&&payment!=='credit';
}
function rateInput(code) {
  const d=currencyDraft;
  const quote=d.rates[code]||latestCurrencyQuotes[code];
  const display=d.inputs[code]??(quote?quote.rate.toFixed(8).replace(/\.?0+$/,''):'');
  return `<div><label for="fx-${code}">سعر ١ ${code} بالليرة السورية</label>${numberInput('fx-'+code,display,{precision:8,min:0.00000001,max:1e7,attributes:`data-fx-rate="${code}"`})}${quote?.source==='Liraty'?'<small class="note">متوسط سوق دمشق · ليرتي · '+new Date(quote.at).toLocaleString('ar-SY')+'</small>':''}</div>`;
}
function readCurrencyPosting() {
  const d=currencyDraft;
  if(!d)return {};
  const fx={};
  for(const field of $('fxRates').querySelectorAll('[data-fx-rate]')){
    const code=field.dataset.fxRate,rate=readNumber(field.value), quote=d.rates[code]||latestCurrencyQuotes[code];
    if(rate!==null){
      fx[code]=rate===quote?.rate ? quote : {rate,source:'manual'};
    }
  }
  const selected=readPostingSelections();
  const cashCodes=Object.fromEntries(['CashRoot','CashDestination'].filter(role=>selected[role])
    .map(role=>[role,Currencies.cash(state,selected[role])]));
  return {fx,cashCodes,invoiceCurrency:d.op==='receive'?d.invoice:undefined,
    cashPayments:['receive','sale'].includes(d.op)&&d.payment!=='credit'?d.rows.map(r=>({
      id:r.id,amount:readNumber(r.amount),code:Currencies.cash(state,r.id)
    })):undefined};
}
function postingBalanceHints() {
  if(currencyDraft?.op!=='receive')return;
  const accounts=Accounts.list(state);
  const {legacyBalance,accountBalance}=Books.report(state);
  const {direct}=Accounts.balances(accounts,legacyBalance,accountBalance);
  const balances=Currencies.balances(state,direct);
  for(const host of [$('accountPostingFields'),$('currencyPosting')]){
    for(const field of host.querySelectorAll('[data-posting-role], [data-fx-cash]')){
      const hint=field.parentElement.querySelector('.posting-balance-hint');
      const account=accounts.find(a=>a.id===field.value);
      hint.textContent=account?.normalSide==='debit'?
        'الرصيد '+Object.entries(balances.get(account.id)??{[Currencies.cash(state,account.id)]:0})
          .filter(([,value],_,entries)=>value||entries.length===1)
          .map(([code,value])=>amount(value)+' '+Currencies.label(code)).join(' · '):'';
    }
  }
}
function currencyPreview() {
  const d=currencyDraft;
  if(!d||!$('fxPreview'))return;
  const base=Currencies.base, options=readCurrencyPosting(), selections=readPostingSelections();
  const convert=(value,from,to=base)=>Currencies.convert(value,from,to,options.fx);
  const billInput=mode==='manage'?'changeValue':'bill';
  const nativeBill=Books.cents(getPrice(billInput)||0);
  let message='';
  try{
    if(d.op==='transfer'&&selections.CashRoot&&selections.CashDestination){
      const from=Currencies.cash(state,selections.CashRoot),to=Currencies.cash(state,selections.CashDestination);
      const total=Books.cents(getPrice(billInput)||0);
      if(total)message=bookMoney(total)+' · خصم '+amount(convert(total,base,from))+' '+Currencies.label(from)+' · إضافة '+amount(convert(total,base,to))+' '+Currencies.label(to);
    }else if(['receive','sale'].includes(d.op)){
      const invoice=d.op==='receive'?d.invoice:base;
      let nativeTotal;
      const correction=mode==='manage'?state.events.find(e=>e.doc===$('fields').dataset.target):null;
      if(d.op==='receive'&&typeof purchaseDraft!=='undefined'){
        nativeTotal=purchaseDraft?.rows.reduce((total,r)=>total+Books.cents((readNumber(r.cost)||0)*(readNumber(r.q)||0)),0);
      }else if(d.op==='sale'&&mode==='sale'&&typeof cartCheckout!=='undefined'&&cartCheckout){
        nativeTotal=cartTotal();
      }else if(correction?.saleRows){
        nativeTotal=correction.saleRows.reduce((total,row,i)=>{
          const qty=getPrice(i?'saleQty'+i:'changeQty')||0, price=getPrice(i?'salePrice'+i:'changeValue')||0;
          return total+Books.cents(qty*price);
        },0);
      }else{
        const price=mode==='manage'?getPrice('changeValue'):state.prices[$('choice')?.value];
        nativeTotal=Books.cents((price||0)*(getPrice(mode==='manage'?'changeQty':'amount')||0));
      }
      if(nativeTotal){
        const total=convert(nativeTotal,invoice);
        const rows=options.cashPayments;
        message='إجمالي العملية '+bookMoney(total)+(invoice===Currencies.base||d.op==='sale'?'':' · '+amount(nativeTotal)+' '+Currencies.label(invoice));
        if(rows?.length===1&&rows[0].id&&rows[0].amount===null&&d.payment==='cash'){
          const code=Currencies.cash(state,rows[0].id);
          message+=' · مبلغ الصندوق '+amount(convert(total,base,code))+' '+Currencies.label(code);
        }else if(rows?.some(r=>r.amount>0)){
          const paid=rows.reduce((sum,row)=>sum+convert(Books.cents(row.amount||0),Currencies.cash(state,row.id)),0);
          message+=' · المدفوع '+bookMoney(paid);
          if(paid>total)message+=' · الدفعات تتجاوز الإجمالي بـ '+bookMoney(paid-total);
          else if(paid<total)message+=' · '+(d.payment==='mixed'?'المتبقي على الحساب':'الفرق')+' '+bookMoney(total-paid);
          else message+=' · تم تغطية كامل الفاتورة';
        }
      }
    }else if(nativeBill&&selections.CashRoot){
      const code=Currencies.cash(state,selections.CashRoot);
      message='المبلغ بعملة الصندوق '+amount(nativeBill)+' '+Currencies.label(code);
    }
  }catch(error){message=error.message;}
  $('fxPreview').textContent=message;
}
function updateCurrencyPosting() {
  const d=currencyDraft;
  if(!d)return;
  const selections=readPostingSelections();
  if(d.op==='capital'||d.op==='expense'){
    const label=$('fields').querySelector(`label[for="${mode==='manage'?'changeValue':'bill'}"]`);
    const code=d.payment==='credit'?Currencies.base:Currencies.cash(state,selections.CashRoot);
    if(label)label.textContent=(d.op==='capital'?'مبلغ الإيداع':'قيمة المصروف')+' ('+Currencies.label(code)+')';
  }
  const cashboxes=AccountMappingService.eligible(state,'CashRoot');
  const split=['receive','sale'].includes(d.op)&&d.payment!=='credit';
  if(split&&cashboxes.length===1&&!d.rows[0].id)d.rows[0].id=cashboxes[0].id;
  const signature=JSON.stringify([split,d.payment,d.rows.map(r=>r.id),cashboxes.map(a=>[a.id,a.name,Currencies.cash(state,a.id)])]);
  if(d.paymentSignature!==signature){
    d.paymentSignature=signature;
    $('fxPayments').innerHTML=!split?'':!cashboxes.length?'<p class="note">اربط وظيفة الصناديق حتى تظهر خيارات الدفع النقدي.</p>':
      '<fieldset><legend>دفعات الصناديق</legend>'+d.rows.map((r,i)=>{
        const choices=Object.fromEntries(cashboxes.filter(a=>a.id===r.id||!d.rows.some(p=>p.id===a.id)).map(a=>[a.id,a.code+' — '+a.name+' · '+Currencies.label(Currencies.cash(state,a.id))]));
        return `<div class="currency-grid">
        <div class="posting-balance"><label for="fx-cash-${i}">الصندوق</label>${accountNumberSearch('fx-cash-'+i,choices,'الصندوق')}<select id="fx-cash-${i}" data-fx-cash="${i}" aria-describedby="cash-balance-${i}" required>${accountOptions(choices,r.id,'اختر صندوقاً')}</select><small class="posting-balance-hint" id="cash-balance-${i}"></small></div>
        <div><label for="fx-paid-${i}">المبلغ ${r.id?Currencies.label(Currencies.cash(state,r.id)):''}</label>${numberInput('fx-paid-'+i,r.amount,{min:0.01,required:d.payment!=='cash'||d.rows.length>1,attributes:`data-fx-paid="${i}" placeholder="${d.payment==='cash'&&d.rows.length===1?'كامل الفاتورة':''}"`})}</div>
        ${d.rows.length>1?interfaceAction('trash','إزالة دفعة',{'fx-remove':String(i)}):''}</div>`;}).join('')+
      (d.rows.length<cashboxes.length?interfaceAction('add','إضافة صندوق للدفع',{'fx-add':''},{style:'secondary',showLabel:true}):'')+'</fieldset>';
  }
  const used=[d.invoice,...(split?d.rows.map(r=>Currencies.cash(state,r.id)):[
    Currencies.cash(state,selections.CashRoot),Currencies.cash(state,selections.CashDestination)
  ])];
  const codes=[...new Set(used)].filter(code=>code!==Currencies.base&&Object.hasOwn(Currencies.list(state),code));
  const rateSignature=JSON.stringify(codes.map(code=>[code,d.rates[code]||latestCurrencyQuotes[code]]));
  if(d.rateSignature!==rateSignature){
    d.rateSignature=rateSignature;
    $('fxRates').innerHTML=codes.length?`<fieldset><legend>أسعار الصرف عند الترحيل</legend><div class="currency-grid">${codes.map(rateInput).join('')}</div></fieldset>`:'';
  }
  postingBalanceHints();
  currencyPreview();
}
function bindCurrencyPosting() {
  $('main').addEventListener('click',event=>{if(event.target.closest('#refreshQuote'))loadCurrencyQuotes();});
  bindAccountNumbers($('form'));
  bindAccountNumbers($('main'));
  $('modal').addEventListener('close',()=>{if(!$('modal').open)currencyDraft=null;});
  $('form').addEventListener('input',event=>{
    const d=currencyDraft,t=event.target;
    if(!d)return;
    if(t.dataset.fxRate)d.inputs[t.dataset.fxRate]=t.value;
    if(t.dataset.fxPaid!==undefined)d.rows[Number(t.dataset.fxPaid)].amount=t.value;
    currencyPreview();
  });
  $('form').addEventListener('change',event=>{
    const d=currencyDraft,t=event.target;
    if(!d)return;
    if(t.dataset.fxCash!==undefined){
      const row=d.rows[Number(t.dataset.fxCash)];
      if(row.id!==t.value)row.amount='';
      row.id=t.value;
    }
    if(t.id==='invoiceCurrency'){
      d.invoice=t.value;
      purchaseDraft.invoiceCurrency=t.value;
      purchaseTotals();
    }
    updateCurrencyPosting();
  });
  $('currencyPosting').addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(!b||!currencyDraft)return;
    if(b.dataset.fxAdd!==undefined)currencyDraft.rows.push({id:'',amount:''});
    if(b.dataset.fxRemove!==undefined)currencyDraft.rows.splice(Number(b.dataset.fxRemove),1);
    updateCurrencyPosting();
  });
  loadCurrencyQuotes();
  if(typeof window.setInterval==='function')window.setInterval(loadCurrencyQuotes,5*60*1000);
}
function invoiceCurrencyDetails(book,e) {
  let result='';
  if(e.invoiceCurrency)result+=line('الإجمالي بعملة الفاتورة',currencyAmount(book,e.invoiceCurrency,e.invoiceTotal));
  for(const [code,quote] of Object.entries(e.fx??{})){
    result+=line('سعر الصرف عند الترحيل',`<bdi>1 ${code} = ${fmt(quote.rate)} ${Currencies.label(Currencies.base)}</bdi> <small>${quote.source==='Liraty'?'ليرتي · '+new Date(quote.at).toLocaleString('ar-SY'):'يدوي'}</small>`);
  }
  const names=new Map(Accounts.list(book).map(a=>[a.id,a.name]));
  for(const p of e.cashPayments??[]){
    result+=line('الصندوق · '+accountEscape(names.get(p.id)||p.id),currencyAmount(book,p.code,p.amount));
  }
  if(e.transfer){
    const {sent,received,source,destination}=e.transfer;
    result+=line('الصندوق المصدر · '+accountEscape(names.get(source)||source),currencyAmount(book,sent.code,sent.amount));
    result+=line('صندوق الوجهة · '+accountEscape(names.get(destination)||destination),currencyAmount(book,received.code,received.amount));
  }
  return result;
}
