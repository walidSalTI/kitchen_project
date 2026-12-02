// A draft is deliberately separate from the persisted ledger. Only saving the invoice creates materials.
let purchaseDraft=null;
const purchaseNormalize=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase();
function purchaseItems(book){return Object.entries(book.catalog).filter(([id,i])=>!i.archived&&i.type==='raw'&&Catalog.isStock(book,id));}
function createPurchaseItem(book,def){
 const name=String(def.name??'').trim(),unit=String(def.unit??'').trim();let category=def.category;
 if(!name||name.length>80||!unit||unit.length>20)throw Error('أدخل اسم المادة ووحدة المخزون.');
 if(def.rootName){const n=def.rootName.trim();category=Object.values(book.categories).find(c=>!c.parent&&Catalog.kind(c.code)==='stock'&&purchaseNormalize(c.name)===purchaseNormalize(n))?.code||Catalog.add(book,n,'','stock');}
 if(!book.categories[category]||Catalog.kind(category)!=='stock')throw Error('اختر مجموعة مخزنية موجودة.');
 if(Object.values(book.catalog).some(i=>i.category===category&&purchaseNormalize(i.name)===purchaseNormalize(name)))throw Error('المادة موجودة في هذه المجموعة (قد تكون مؤرشفة). اخترها أو استعدها من الدليل.');
 Catalog.validateItem(book,name,category);
 book.itemSerial=Math.max(book.itemSerial||0,...Object.keys(book.catalog).map(k=>Number(k.split('-')[1])||0))+1;
 const id='item-'+book.itemSerial;
 book.catalog[id]={name,unit,type:'raw',category,code:Catalog.child(book,category)};
 book.stock[id]=book.value[id]=book.avg[id]=0;book.prices[id]=null;return id;
}
function postPurchaseDraft(book,draft){
 // The caller commits the returned changes only after all rows succeed.
 const next=JSON.parse(JSON.stringify(book));
 const created=new Map();
 if(!draft.rows.length)throw Error('أضف مادة واحدة على الأقل.');
 const rows=draft.rows.map(r=>{
   let id=r.id;
   if(draft.newItems[id]){if(!created.has(id))created.set(id,createPurchaseItem(next,draft.newItems[id]));id=created.get(id);}
   if(!id||readNumber(r.q)===null||readNumber(r.cost)===null)throw Error('اختر المادة وأدخل الكمية وتكلفة الوحدة لكل سطر.');
   return {id,q:readNumber(r.q),cost:readNumber(r.cost)};
 });
 const options={rows,payment:draft.payment,cashPaid:readNumber(draft.cashPaid),accountSelections:draft.accountSelections,
   fx:draft.fx,cashCodes:draft.cashCodes,invoiceCurrency:draft.invoiceCurrency,cashPayments:draft.cashPayments};
 const event=draft.corrects?applyManagement(next,'correct',draft.corrects,options):
   Books.post(next,'receive',rows[0].id,rows[0].q,options);
 Object.assign(book,next);return event;
}
function purchaseForm(selected='',source=null){
 mode='receive';purchaseDraft={rows:source?(source.purchaseRows||source.lines.filter(l=>l.dir===1).map(l=>({id:l.item,q:l.q,cost:l.cost}))).map(r=>({...r,q:String(r.q),cost:String(r.cost),search:''})):[{id:selected||'',q:'1',cost:'',search:''}],newItems:{},serial:0,payment:source?.payment||'cash',corrects:source?.doc||null,quick:null};
 purchaseDraft.cashPaid=source?.payment==='mixed'?String(source.cashPaid/100):'';
 purchaseDraft.invoiceCurrency=source?.invoiceCurrency??Currencies.base;
 $('dt').textContent=source?'تصحيح فاتورة شراء':'فاتورة شراء';$('submit').textContent=source?'ترحيل الفاتورة المصححة':'ترحيل الفاتورة';$('error').textContent='';
 $('modal').classList.add('purchase-modal');if($('document').open)$('document').close();purchaseRender();refreshPostingFields(source?.accountSelections||true);if(!$('modal').open)$('modal').showModal();
}
function purchaseOptions(row){
 const all=[...purchaseItems(state),...Object.entries(purchaseDraft.newItems).map(([id,i])=>[id,{...i,code:'جديدة'}])];
 const search=purchaseNormalize(row.search);
 return '<option value="">اختر المادة</option>'+all.filter(([id,i])=>id===row.id||!search||purchaseNormalize(i.name+' '+i.code+' '+(Catalog.path(state,i.category)||i.rootName||'')).includes(search)).map(([id,i])=>'<option value="'+catalogEsc(id)+'" '+(id===row.id?'selected':'')+'>'+catalogEsc(i.code+' — '+i.name+' · '+i.unit+(i.category&&state.categories[i.category]?' / '+Catalog.path(state,i.category):i.rootName?' / '+i.rootName:''))+'</option>').join('');
}
function purchaseQuickHtml(q){
 const groups=Object.values(state.categories).filter(c=>Catalog.kind(c.code)==='stock').sort((a,b)=>Catalog.sort(a.code,b.code));
 return '<div class="purchase-quick"><strong>تعريف مادة مخزنية جديدة</strong><p class="note">تُحفظ المادة فقط عند ترحيل الفاتورة. اختر المجموعة ووحدة المخزون بعناية.</p><div class="purchase-quick-grid"><div><label>اسم المادة</label><input id="pq-name" maxlength="80" value="'+catalogEsc(q.name)+'"></div><div><label>المجموعة المخزنية</label><select id="pq-category"><option value="">اختر مجموعة</option>'+groups.map(c=>'<option value="'+c.code+'" '+(q.category===c.code?'selected':'')+'>'+c.code+' — '+catalogEsc(Catalog.path(state,c.code))+'</option>').join('')+'<option value="new-root" '+(q.category==='new-root'?'selected':'')+'>+ مجموعة مخزنية رئيسية جديدة</option></select></div><div><label>وحدة المخزون</label><input id="pq-unit" maxlength="20" placeholder="قطعة، غرام..." value="'+catalogEsc(q.unit)+'"></div></div><div id="pq-root-wrap" '+(q.category==='new-root'?'':'hidden')+'><label>اسم المجموعة الرئيسية الجديدة</label><input id="pq-root" maxlength="80" value="'+catalogEsc(q.rootName)+'"></div><div id="pq-match" class="note"></div><div class="purchase-quick-error" id="pq-error" role="alert"></div><div class="actions"><button type="button" class="primary" data-purchase="create">اعتماد المادة في الفاتورة</button>'+interfaceAction('dismiss','إلغاء تعريف المادة',{purchase:'cancel'},{style:'secondary'})+'</div></div>';
}
function purchaseRender(){
 const d=purchaseDraft;
 $('fields').innerHTML=(d.corrects?'<p class="note">سيتم عكس الفاتورة الأصلية وترحيل البديل معاً، إن لم توجد حركات لاحقة تمنع العكس.</p>':'')+selectField('invoiceCurrency','عملة الفاتورة',currencyChoices(state),d.invoiceCurrency)+'<div class="purchase-tools"><strong>مواد الفاتورة</strong><span class="note">المواد المخزنية فقط · 26 فما فوق</span></div>'+d.rows.map((r,i)=>'<section class="purchase-row" data-purchase-row="'+i+'"><div class="purchase-grid"><input class="purchase-search" data-pfield="search" aria-label="بحث عن المادة '+(i+1)+'" placeholder="بحث بالاسم أو الكود" value="'+catalogEsc(r.search)+'"><div class="purchase-item-cell"><label for="purchase-item-'+i+'">المادة '+(i+1)+'</label><div class="purchase-item-select"><select id="purchase-item-'+i+'" data-pfield="id" required>'+purchaseOptions(r)+'</select>'+interfaceAction('boxAdd','مادة جديدة',{purchase:'quick'})+'</div></div><div><label for="purchase-qty-'+i+'">الكمية</label>'+numberInput('purchase-qty-'+i,r.q,{min:1,precision:0,attributes:'data-pfield="q"'})+'<small class="note purchase-unit" data-punit></small></div><div><label for="purchase-cost-'+i+'">تكلفة الوحدة</label>'+numberInput('purchase-cost-'+i,r.cost,{max:10000000000,attributes:'data-pfield="cost"'})+'</div><div><label>الإجمالي</label><div class="purchase-line-total" data-ptotal></div></div>'+interfaceAction('trash','حذف السطر '+(i+1),{purchase:'remove'},{style:'secondary purchase-remove',disabled:d.rows.length===1})+'</div>'+(d.quick?.index===i?purchaseQuickHtml(d.quick):'')+'</section>').join('')+''+interfaceAction('listAdd','إضافة سطر مادة',{purchase:'add'},{style:'secondary'})+paymentField(true)+'<div class="summary purchase-total" id="purchaseTotal"></div>';
 $('pay').value=d.payment;purchaseTotals();purchaseMatch();
}
function purchaseTotals(){
 const code=purchaseDraft.invoiceCurrency??Currencies.base;
 let total=0,complete=true;
 for(const el of $('fields').querySelectorAll('[data-purchase-row]')){
   const r=purchaseDraft.rows[Number(el.dataset.purchaseRow)],item=state.catalog[r.id]||purchaseDraft.newItems[r.id];
   const quantity=readNumber(r.q),cost=readNumber(r.cost);
   const valid=!!item&&Number.isSafeInteger(quantity)&&quantity>0&&Number.isFinite(cost)&&cost>=0;
   const v=valid?Books.cents(quantity*cost):0;total+=v;if(!valid)complete=false;
   el.querySelector('[data-punit]').textContent=item?(item.unit+(purchaseDraft.newItems[r.id]?' · مادة جديدة':'') ) : '';
   el.querySelector('[data-ptotal]').textContent=valid?amount(v)+' '+Currencies.label(code):'—';
 }
 $('purchaseTotal').innerHTML=line('إجمالي الفاتورة'+(complete?'':' (السطور المكتملة)'),currencyAmount(state,code,total));
}
function purchaseMatch(){
 const q=purchaseDraft?.quick,host=$('pq-match');if(!q||!host)return;
 const n=purchaseNormalize(q.name);const matches=n?[...purchaseItems(state),...Object.entries(purchaseDraft.newItems)].filter(([id,i])=>purchaseNormalize(i.name).includes(n)||n.includes(purchaseNormalize(i.name))):[];
 host.innerHTML=matches.length?'مواد مشابهة موجودة: '+matches.map(([id,i])=>'<button type="button" class="lotlink" data-purchase="match" data-match="'+catalogEsc(id)+'">'+catalogEsc((i.code||'جديدة')+' — '+i.name+' / '+(Catalog.path(state,i.category)||i.rootName||'')+' / '+i.unit)+'</button>').join(' '):'';
}
function purchaseRefresh(){if(purchaseDraft){purchaseRender();$('error').textContent='تم تحديث المخزون من الواجهة الأخرى. راجع المواد قبل الترحيل.';}}
function purchaseInput(e){
 if(mode!=='receive'||!purchaseDraft)return;const t=e.target,d=purchaseDraft;
 if(t.id==='pay'){
   d.payment=t.value;
   purchaseTotals();return;
 }
 if(t.id.startsWith('pq-')&&d.quick){const field={'pq-name':'name','pq-category':'category','pq-unit':'unit','pq-root':'rootName'}[t.id];if(field)d.quick[field]=t.value;if(field==='category')$('pq-root-wrap').hidden=t.value!=='new-root';purchaseMatch();return;}
 const el=t.closest('[data-purchase-row]');if(!el||!t.dataset.pfield)return;const r=d.rows[Number(el.dataset.purchaseRow)];r[t.dataset.pfield]=t.value;
 if(t.dataset.pfield==='search')el.querySelector('[data-pfield="id"]').innerHTML=purchaseOptions(r);purchaseTotals();
}
function purchaseClick(e){
 if(mode!=='receive'||!purchaseDraft)return;const b=e.target.closest('[data-purchase]');if(!b)return;const d=purchaseDraft,a=b.dataset.purchase,index=Number(b.closest('[data-purchase-row]')?.dataset.purchaseRow);
 if(a==='add'||a==='remove'||a==='quick'){
   if(d.quick){$('pq-error').textContent='اعتمد المادة الجديدة أو ألغِ تعريفها قبل المتابعة.';return;}
   if(a==='add')d.rows.push({id:'',q:'1',cost:'',search:''});
   if(a==='remove'&&d.rows.length>1)d.rows.splice(index,1);
   if(a==='quick'){d.quick={index,name:d.rows[index].search,category:'',unit:'',rootName:''};}
 }else if(a==='cancel')d.quick=null;
 else if(a==='match'&&d.quick){d.rows[d.quick.index].id=b.dataset.match;d.rows[d.quick.index].search='';d.quick=null;}
 else if(a==='create'&&d.quick){
   try{const q=d.quick;const def={name:q.name.trim(),unit:q.unit.trim(),category:q.category,rootName:q.category==='new-root'?q.rootName.trim():''};if(q.category==='new-root'&&!def.rootName)throw Error('أدخل اسم المجموعة الجديدة.');
     const probe=JSON.parse(JSON.stringify(state));for(const old of Object.values(d.newItems))createPurchaseItem(probe,old);createPurchaseItem(probe,def);
     const id='draft-'+(++d.serial);d.newItems[id]=def;d.rows[q.index].id=id;d.rows[q.index].search='';d.quick=null;
   }catch(err){$('pq-error').textContent=err.message;return;}
 }
 purchaseRender();
}
function savePurchase(book){if(purchaseDraft.quick)throw Error('اعتمد المادة الجديدة أو ألغِ تعريفها أولاً.');return postPurchaseDraft(book,{...purchaseDraft,...readCurrencyPosting(),accountSelections:readPostingSelections()});}
// Called after the admin DOM has loaded, without overriding existing form handlers.
function bindPurchase(){const f=$('fields');f.addEventListener('input',purchaseInput);f.addEventListener('change',purchaseInput);f.addEventListener('click',purchaseClick);$('modal').addEventListener('close',()=>{if(!$('modal').open){$('modal').classList.remove('purchase-modal');purchaseDraft=null;}});}
