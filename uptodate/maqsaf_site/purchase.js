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
   if(!id||r.q===''||r.cost==='')throw Error('اختر المادة وأدخل الكمية وتكلفة الوحدة لكل سطر.');
   return {id,q:Number(r.q),cost:Number(r.cost)};
 });
 let event;
 if(draft.corrects)event=applyManagement(next,'correct',draft.corrects,{rows,payment:draft.payment});
 else event=Books.post(next,'receive',rows[0].id,rows[0].q,{rows,payment:draft.payment});
 Object.assign(book,next);return event;
}
function purchaseForm(selected='',source=null){
 mode='receive';purchaseDraft={rows:source?(source.purchaseRows||source.lines.filter(l=>l.dir===1).map(l=>({id:l.item,q:l.q,cost:l.cost}))).map(r=>({...r,q:String(r.q),cost:String(r.cost),search:''})):[{id:selected||'',q:'1',cost:'',search:''}],newItems:{},serial:0,payment:source?.payment||'cash',corrects:source?.doc||null,quick:null};
 $('dt').textContent=source?'تصحيح فاتورة شراء':'فاتورة شراء';$('submit').textContent=source?'ترحيل الفاتورة المصححة':'ترحيل الفاتورة';$('error').textContent='';
 $('modal').classList.add('purchase-modal');if($('document').open)$('document').close();purchaseRender();if(!$('modal').open)$('modal').showModal();
}
function purchaseOptions(row){
 const all=[...purchaseItems(state),...Object.entries(purchaseDraft.newItems).map(([id,i])=>[id,{...i,code:'جديدة'}])];
 const search=purchaseNormalize(row.search);
 return '<option value="">اختر المادة</option>'+all.filter(([id,i])=>id===row.id||!search||purchaseNormalize(i.name+' '+i.code+' '+(Catalog.path(state,i.category)||i.rootName||'')).includes(search)).map(([id,i])=>'<option value="'+catalogEsc(id)+'" '+(id===row.id?'selected':'')+'>'+catalogEsc(i.code+' — '+i.name+' · '+i.unit+(i.category&&state.categories[i.category]?' / '+Catalog.path(state,i.category):i.rootName?' / '+i.rootName:''))+'</option>').join('');
}
function purchaseQuickHtml(q){
 const groups=Object.values(state.categories).filter(c=>Catalog.kind(c.code)==='stock').sort((a,b)=>Catalog.sort(a.code,b.code));
 return '<div class="purchase-quick"><strong>تعريف مادة مخزنية جديدة</strong><p class="note">تُحفظ المادة فقط عند ترحيل الفاتورة. اختر المجموعة ووحدة المخزون بعناية.</p><div class="purchase-quick-grid"><div><label>اسم المادة</label><input id="pq-name" maxlength="80" value="'+catalogEsc(q.name)+'"></div><div><label>المجموعة المخزنية</label><select id="pq-category"><option value="">اختر مجموعة</option>'+groups.map(c=>'<option value="'+c.code+'" '+(q.category===c.code?'selected':'')+'>'+c.code+' — '+catalogEsc(Catalog.path(state,c.code))+'</option>').join('')+'<option value="new-root" '+(q.category==='new-root'?'selected':'')+'>+ مجموعة مخزنية رئيسية جديدة</option></select></div><div><label>وحدة المخزون</label><input id="pq-unit" maxlength="20" placeholder="قطعة، غرام..." value="'+catalogEsc(q.unit)+'"></div></div><div id="pq-root-wrap" '+(q.category==='new-root'?'':'hidden')+'><label>اسم المجموعة الرئيسية الجديدة</label><input id="pq-root" maxlength="80" value="'+catalogEsc(q.rootName)+'"></div><div id="pq-match" class="note"></div><div class="purchase-quick-error" id="pq-error" role="alert"></div><div class="actions"><button type="button" class="primary" data-purchase="create">اعتماد المادة في الفاتورة</button><button type="button" class="secondary" data-purchase="cancel">إلغاء</button></div></div>';
}
function purchaseRender(){
 const d=purchaseDraft;
 $('fields').innerHTML=(d.corrects?'<p class="note">سيتم عكس الفاتورة الأصلية وترحيل البديل معاً، إن لم توجد حركات لاحقة تمنع العكس.</p>':'')+'<div class="purchase-tools"><strong>مواد الفاتورة</strong><span class="note">المواد المخزنية فقط · 26 فما فوق</span></div>'+d.rows.map((r,i)=>'<section class="purchase-row" data-purchase-row="'+i+'"><div class="purchase-grid"><div class="purchase-item-cell"><label>المادة '+(i+1)+'</label><input class="purchase-search" data-pfield="search" placeholder="بحث بالاسم أو الكود" value="'+catalogEsc(r.search)+'"><select data-pfield="id" required>'+purchaseOptions(r)+'</select><button type="button" class="lotlink" data-purchase="quick">+ مادة جديدة</button></div><div><label>الكمية</label><input data-pfield="q" type="number" min="1" step="1" required value="'+catalogEsc(r.q)+'"><small class="note purchase-unit" data-punit></small></div><div><label>تكلفة الوحدة</label><input data-pfield="cost" type="number" min="0" max="10000000000" step="0.01" required value="'+catalogEsc(r.cost)+'"></div><div><label>الإجمالي</label><div class="purchase-line-total" data-ptotal></div></div><button type="button" class="secondary purchase-remove" data-purchase="remove" '+(d.rows.length===1?'disabled':'')+'>حذف</button></div>'+(d.quick?.index===i?purchaseQuickHtml(d.quick):'')+'</section>').join('')+'<button class="secondary" type="button" data-purchase="add">+ إضافة سطر مادة</button>'+paymentField()+'<div class="summary purchase-total" id="purchaseTotal"></div>';
 $('pay').value=d.payment;purchaseTotals();purchaseMatch();
}
function purchaseTotals(){
 let total=0,complete=true;
 for(const el of $('fields').querySelectorAll('[data-purchase-row]')){
   const r=purchaseDraft.rows[Number(el.dataset.purchaseRow)],item=state.catalog[r.id]||purchaseDraft.newItems[r.id];
   const valid=!!item&&r.q!==''&&r.cost!==''&&Number.isSafeInteger(Number(r.q))&&Number(r.q)>0&&Number.isFinite(Number(r.cost))&&Number(r.cost)>=0;
   const v=valid?Books.cents(Number(r.q)*Number(r.cost)):0;total+=v;if(!valid)complete=false;
   el.querySelector('[data-punit]').textContent=item?(item.unit+(purchaseDraft.newItems[r.id]?' · مادة جديدة':'') ) : '';
   el.querySelector('[data-ptotal]').textContent=valid?amount(v):'—';
 }
 $('purchaseTotal').innerHTML=line('إجمالي الفاتورة'+(complete?'':' (السطور المكتملة)'),amount(total));
}
function purchaseMatch(){
 const q=purchaseDraft?.quick,host=$('pq-match');if(!q||!host)return;
 const n=purchaseNormalize(q.name);const matches=n?[...purchaseItems(state),...Object.entries(purchaseDraft.newItems)].filter(([id,i])=>purchaseNormalize(i.name).includes(n)||n.includes(purchaseNormalize(i.name))):[];
 host.innerHTML=matches.length?'مواد مشابهة موجودة: '+matches.map(([id,i])=>'<button type="button" class="lotlink" data-purchase="match" data-match="'+catalogEsc(id)+'">'+catalogEsc((i.code||'جديدة')+' — '+i.name+' / '+(Catalog.path(state,i.category)||i.rootName||'')+' / '+i.unit)+'</button>').join(' '):'';
}
function purchaseRefresh(){if(purchaseDraft){purchaseRender();$('error').textContent='تم تحديث المخزون من الواجهة الأخرى. راجع المواد قبل الترحيل.';}}
function purchaseInput(e){
 if(mode!=='receive'||!purchaseDraft)return;const t=e.target,d=purchaseDraft;
 if(t.id==='pay'){d.payment=t.value;return;}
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
function savePurchase(book){if(purchaseDraft.quick)throw Error('اعتمد المادة الجديدة أو ألغِ تعريفها أولاً.');return postPurchaseDraft(book,purchaseDraft);}
// Called after the admin DOM has loaded, without overriding existing form handlers.
function bindPurchase(){const f=$('fields');f.addEventListener('input',purchaseInput);f.addEventListener('change',purchaseInput);f.addEventListener('click',purchaseClick);$('modal').addEventListener('close',()=>{if(!$('modal').open){$('modal').classList.remove('purchase-modal');purchaseDraft=null;}});}
