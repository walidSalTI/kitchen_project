let cart=new Map(),cartGroup='',cartSearch='',cartMethod='',cartError='',cartCheckout=false,cartBusy=false;
function cartTotal(){
  return [...cart.values()].reduce((sum,r)=>sum+Books.cents(r.q*r.price),0);
}
function clearSoldCart(){
  cart.clear();cartCheckout=false;cartError='';cartMethod='';
}
function tiles(){
  const ids=Catalog.saleIds(state).filter(id=>{
    const i=state.catalog[id];
    return (!cartGroup||i.category===cartGroup||i.category?.startsWith(cartGroup+'.'))&&
      [i.name,i.code,i.barcode].some(v=>v&&v.toLowerCase().includes(cartSearch.trim().toLowerCase()));
  }).sort((a,b)=>Catalog.sort(state.catalog[a].code,state.catalog[b].code));
  return ids.map(id=>{
    const i=state.catalog[id],available=Books.saleAvailable(state,id),price=state.prices[id];
    const reason=price==null?'بانتظار التسعير':available<1?'نفد المخزون':'';
    return '<button class="product-tile" data-product="'+catalogEsc(id)+'" '+(reason?'disabled':'')+'><span class="tile-art"><small>'+catalogEsc(state.categories[i.category]?.name||'')+'</small>'+icon('box')+'</span><strong>'+catalogEsc(i.name)+'</strong><span>'+(reason||newMoney(price))+'</span></button>';
  }).join('')||'<p class="empty">لا توجد أصناف مطابقة.</p>';
}
function cartRows(){
  return [...cart].map(([id,r])=>'<div class="basket-row"><div><strong>'+catalogEsc(r.name)+'</strong><small>'+newMoney(r.price)+'</small></div><div class="qty-control"><button aria-label="زيادة الكمية" data-more="'+catalogEsc(id)+'">+</button><b>'+fmt(r.q)+'</b><button aria-label="تنقيص الكمية" data-less="'+catalogEsc(id)+'">−</button></div><b>'+bookMoney(Books.cents(r.q*r.price))+'</b><button aria-label="حذف الصنف" data-remove="'+catalogEsc(id)+'">×</button></div>').join('')||'<p class="empty">أضف صنفاً أو امسح الباركود.</p>';
}
function posPage(){
  if(page==='receipts')return '<div class="pagehead"><h1>فواتير البيع</h1><a class="primary" href="#home">بيع جديد</a></div><section class="panel">'+logList(state.events.filter(e=>e.op==='sale').slice().reverse(),true)+'</section>';
  const classes=Object.values(state.categories).filter(g=>Catalog.kind(g.code)==='sale').sort((a,b)=>Catalog.sort(a.code,b.code));
  const groups=[{code:'',name:'الكل'},...classes].map(g=>'<button data-group="'+catalogEsc(g.code)+'" aria-pressed="'+(cartGroup===g.code)+'">'+catalogEsc(g.name)+'</button>').join('');
  const box=posCashBox(state),quick=box&&Currencies.cash(state,box.id)===Currencies.base;
  const method=cartMethod||(quick?'cash':'advanced');
  const needsApproval=[...cart].some(([id,r])=>state.catalog[id]&&Books.saleUnitCost(state,id,r.q)>r.price);
  return '<div class="register"><section class="shelf"><div class="register-head"><h1>نقطة البيع</h1><form id="barcodeSearch"><input type="search" id="posBarcode" autocomplete="off" placeholder="ابحث عن صنف أو امسح الباركود" aria-label="بحث بالاسم أو الباركود" value="'+catalogEsc(cartSearch)+'"></form></div><div class="sale-groups">'+groups+'</div><div id="productTiles">'+tiles()+'</div></section>'+
    '<aside class="basket"><div class="basket-head"><h2>السلة <small>'+fmt([...cart.values()].reduce((n,r)=>n+r.q,0))+'</small></h2><button data-clear '+(!cart.size?'disabled':'')+'>تفريغ</button></div><div class="basket-items">'+cartRows()+'</div>'+
    '<div class="basket-fields"><fieldset disabled><legend>بيانات الطالب · للعرض فقط</legend><label>نوع الزبون<select><option>طالب</option></select></label><label>NFC / باركود الطالب<input placeholder="امسح بطاقة الطالب"></label><label>الطالب<select><option>اختر طالباً</option></select></label><label>المحفظة<input value="غير مفعّلة"></label></fieldset>'+
    '<label for="basketMethod">طريقة الدفع</label><select id="basketMethod">'+(quick?'<option value="cash">نقداً · '+catalogEsc(box.name)+'</option>':'')+'<option value="credit" '+(method==='credit'?'selected':'')+'>على الحساب</option><option value="advanced" '+(method==='advanced'||!quick&&method==='cash'?'selected':'')+'>صندوق آخر أو تقسيم الدفعة</option></select>'+
    (needsApproval&&state.policy.loss==='warn'?'<label><input id="basketLoss" type="checkbox"> أوافق على البيع بأقل من التكلفة</label>':'')+'</div><footer><div class="basket-total"><strong>الإجمالي</strong><strong>'+bookMoney(cartTotal())+'</strong></div><p id="basketError" role="alert">'+catalogEsc(cartError)+'</p><button class="primary" data-checkout '+(!cart.size?'disabled':'')+'>إتمام البيع · '+bookMoney(cartTotal())+'</button></footer></aside></div>';
}
function addToCart(id){
  const i=state.catalog[id],q=(cart.get(id)?.q||0)+1;
  if(!i||state.prices[id]==null||q>Books.saleAvailable(state,id)){
    cartError='الكمية المطلوبة غير متاحة أو سعر الصنف غير محدد.';
  }else{
    cart.set(id,{id,q,name:i.name,price:state.prices[id]});cartError='';
  }
}
function postCart(book){
  const rows=[...cart.values()];
  if(!rows.length)throw Error('السلة فارغة.');
  for(const r of rows){
    if(book.prices[r.id]!==r.price)throw Error('تغيّر سعر '+r.name+'، احذف الصنف وأضفه مجدداً.');
  }
  const quick=cartMethod==='cash', selections=quick?{}:readPostingSelections();
  if(quick){
    const box=posCashBox(book);
    if(!box||box.id!==posCashBox(state)?.id||Currencies.cash(book,box.id)!==Currencies.base)throw Error('تغيّر صندوق القبض. راجع طريقة الدفع.');
    selections.CashRoot=box.id;
  }
  return Books.post(book,'sale',rows[0].id,rows[0].q,{saleRows:rows,accountSelections:selections,payment:cartMethod==='credit'?'credit':'cash',
    approved:$('basketLoss')?.checked,...(quick?{}:readCurrencyPosting())});
}
async function checkout(){
  if(!cart.size||cartBusy)return;
  cartMethod=$('basketMethod').value;
  mode='sale';cartCheckout=true;cartError='';
  if(cartMethod!=='cash'){
    const first=cart.values().next().value;
    $('dt').textContent=cartMethod==='credit'?'البيع على الحساب':'توزيع دفعات البيع';
    $('submit').textContent='تأكيد البيع';$('error').textContent='';
    $('fields').innerHTML=line('إجمالي الفاتورة',bookMoney(cartTotal()))+
      '<input type="hidden" id="choice" value="'+catalogEsc(first.id)+'"><input type="hidden" id="amount" value="'+first.q+'"><input type="hidden" id="posPayment" value="'+cartMethod+'"><input type="hidden" id="pay" value="'+(cartMethod==='credit'?'credit':'cash')+'">';
    refreshPostingFields(true);$('modal').showModal();return;
  }
  cartBusy=true;
  try{
    if(navigator.locks)await navigator.locks.request(key,save);else save();
  }catch(err){cartError=err.message;$('basketError').textContent=cartError;}
  finally{cartBusy=false;}
}
function bindCart(){
  $('document').addEventListener('close',()=>{if(page==='home')$('posBarcode')?.focus();});
  $('main').addEventListener('input',e=>{
    if(e.target.id!=='posBarcode')return;
    cartSearch=e.target.value;$('productTiles').innerHTML=tiles();
  });
  $('main').addEventListener('change',e=>{if(e.target.id==='basketMethod')cartMethod=e.target.value;});
  $('main').addEventListener('submit',e=>{
    if(e.target.id!=='barcodeSearch')return;
    e.preventDefault();
    const id=Catalog.findByBarcode(state,$('posBarcode').value);
    if(id){addToCart(id);cartSearch='';}
    else cartError='اختر الصنف من نتائج البحث أو امسح باركوداً مسجلاً.';
    render();$('posBarcode').focus();$('posBarcode').select();
  });
  $('main').addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||page!=='home')return;
    const d=b.dataset;
    if(d.checkout!==undefined){checkout();return;}
    if(d.group!==undefined)cartGroup=d.group;
    else if(d.product||d.more)addToCart(d.product||d.more);
    else if(d.remove)cart.delete(d.remove);
    else if(d.less){const r=cart.get(d.less);if(r&&--r.q===0)cart.delete(d.less);}
    else if(d.clear!==undefined)cart.clear();
    else return;
    if(!d.more&&!d.product)cartError='';
    render();
    if(d.product)$('posBarcode').focus({preventScroll:true});
  });
}
