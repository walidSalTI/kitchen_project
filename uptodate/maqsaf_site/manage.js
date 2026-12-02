// Catalog maintenance and paired accounting corrections. The caller saves the book once.
function activeIds(book=state){
  return Object.keys(book.catalog).filter(id=>!book.catalog[id].archived);
}
function referenced(book,id){
  return book.lots.some(l=>l.item===id)||book.events.some(e=>e.id===id||e.lines?.some(l=>l.item===id));
}
function usersOf(book,id){
  return Object.values(book.catalog).some(i=>Object.hasOwn(i.components||{},id));
}
function docActions(e){
  if(e.status!=='posted'||e.op==='reverse'||state.events.some(r=>r.source===e.doc))return '';
  if(isPos&&e.op!=='sale')return '';
  return '<button class="secondary" data-manage="correct" data-key="'+e.doc+'">تصحيح المستند</button> <button class="secondary" data-manage="void" data-key="'+e.doc+'">إلغاء المستند</button>';
}
function manageButton(action,id,label){
  return '<button class="lotlink" data-manage="'+action+'" data-key="'+id+'">'+label+'</button>';
}
function catalogActions(id){
  if(state.catalog[id].archived)return manageButton('restore',id,'استعادة');
  return manageButton('edit',id,'تعديل')+' '+manageButton('remove',id,referenced(state,id)?'أرشفة':'حذف');
}
function selectable(op,id){
  const i=state.catalog[id];
  return !i.archived&&(!['sale','prep'].includes(op)||Catalog.isSale(state,id))&&(op!=='prep'||i.type==='manufactured')&&(op!=='receive'||i.type!=='manufactured');
}
function manageForm(action,id){
  const financial=['correct','void'].includes(action);
  const src=state.events.find(e=>e.doc===id);
  if(financial?!src||!docActions(src):isPos)return;
  if(!isPos&&action==='correct'&&src.op==='receive')return purchaseForm('',src);
  const item=state.catalog[id];
  const titles={edit:'تعديل الصنف',remove:'حذف أو أرشفة الصنف',restore:'استعادة الصنف',correct:'تصحيح المستند',void:'إلغاء المستند',clearPrice:'إزالة سعر البيع',resetPolicy:'استعادة سياسة التسعير الافتراضية'};
  if(!Object.hasOwn(titles,action))return;
  mode='manage';
  const fields=$('fields');
  fields.dataset.action=action;fields.dataset.target=id;
  fields.dataset.start=JSON.stringify(action==='resetPolicy'?state.policy:action==='clearPrice'?state.prices[id]:item??null);
  let body='';
  if(action==='edit'){
    const locked=referenced(state,id)||usersOf(state,id);
    body='<label for="editName">اسم الصنف</label><input id="editName" maxlength="80" required><label for="editUnit">وحدة المخزون</label><input id="editUnit" maxlength="20" required '+(locked?'readonly':'')+'>'+
      (item.category?'<p class="note">المجموعة: '+catalogEsc(Catalog.path(state,item.category))+' · '+item.code+'</p>':'')+selectField('editType','نوع الصنف',types,item.type)+'<div id="editRecipe"></div>';
    if(locked)body+='<p class="note">الوحدة والنوع مرتبطان بحركات أو تركيبات مسجّلة.</p>';
  }else if(action==='correct'){
    body='<p>يُعكس المستند '+serial(id)+' ويُرحّل بديله معاً. يُقيَّم المستند البديل بالتكلفة والتركيبة الحاليتين.</p>';
    if(['receive','sale','prep','waste'].includes(src.op)){
      const ids=activeIds().filter(k=>selectable(src.op,k));
      body+='<label for="changeItem">الصنف</label><select id="changeItem">'+ids.map(k=>'<option value="'+k+'" '+(k===src.id?'selected':'')+'>'+items[k][0]+'</option>').join('')+'</select><label for="changeQty">الكمية</label><input id="changeQty" type="number" min="1" step="1" required value="'+src.q+'">';
    }
    if(src.op==='expense')body+=selectField('changeCategory','المصروف',Object.fromEntries(Books.categories.map(k=>[k,Books.accounts[k]])),src.id);
    if(['capital','expense','opening','receive','sale'].includes(src.op)){
      const price=src.op==='receive'?src.lines[0].cost:src.op==='opening'?src.openingCost:src.op==='sale'?(src.saleUnitPrice??src.amount/100/src.q):src.amount/100;
      body+=numberField('changeValue',src.op==='sale'?'سعر بيع الوحدة':src.op==='receive'||src.op==='opening'?'تكلفة الوحدة':'المبلغ',price);
    }
    if(['receive','sale','expense'].includes(src.op))body+=paymentField();
    if(src.op==='sale')body+='<div id="fallback"></div>';
  }else{
    const prompts={void:'سيُنشأ سند عكسي للمستند '+(financial?serial(id):'')+'.',remove:referenced(state,id)?'تُؤرشف المادة وتبقى حركاتها محفوظة.':'سيُحذف تعريف الصنف غير المستخدم.',restore:'سيعود الصنف إلى قائمة المواد المتاحة.',clearPrice:'تتوقف المبيعات الجديدة لهذا الصنف حتى تحديد سعر جديد.',resetPolicy:'إضافة ٢٥٪، وتقريب إلى ٠٫٠١، مع تحذير عند البيع بخسارة.'};
    body='<p>'+prompts[action]+'</p>';
  }
  $('dt').textContent=titles[action];$('submit').textContent=financial?'تأكيد الترحيل':'تأكيد';$('error').textContent='';fields.innerHTML=body;
  if(action==='edit'){
    $('editName').value=item.name;$('editUnit').value=item.unit;
    $('editType').disabled=!!item.category||referenced(state,id)||usersOf(state,id);
    const recipe=()=>$('editRecipe').innerHTML=$('editType').value==='manufactured'?componentFields(item.components||{}):'';
    $('editType').onchange=recipe;recipe();
  }
  if($('pay'))$('pay').value=src.payment;
  if(src?.op==='sale'&&action==='correct'){
    const preview=()=>lossControl(getPrice('changeValue'),Books.saleUnitCost(state,$('changeItem').value,Number($('changeQty').value)||1));
    $('changeValue').oninput=preview;$('changeItem').onchange=preview;$('changeQty').oninput=preview;preview();
  }
  if($('document').open)$('document').close();
  if(!$('modal').open)$('modal').showModal();
}
function applyManagement(book,action,id,v){
  const fail=msg=>{throw Error(msg)};
  if(['void','correct'].includes(action)){
    const src=book.events.find(e=>e.doc===id);
    if(!src||isPos&&src.op!=='sale')fail('المستند غير متاح لهذا الدور.');
    const undo=Books.post(book,'reverse',null,1,{source:id});
    if(action==='void')return undo;
    if(src.op==='receive'&&v.rows){const replacement=Books.post(book,'receive',v.rows[0]?.id,v.rows[0]?.q,{rows:v.rows,payment:v.payment||src.payment});replacement.corrects=id;undo.replacement=replacement.doc;return replacement;}
    if(src.purchaseRows)fail('استخدم نموذج تصحيح فاتورة الشراء متعددة المواد.');
    const target=v.item||src.id;
    if(book.catalog[target]?.archived)fail('استعد الصنف المؤرشف قبل ترحيل المستند.');
    const opts={amount:v.value,cost:v.value,payment:v.payment||src.payment,approved:v.approved};
    const price=book.prices[target];
    if(src.op==='sale'){if(!Number.isFinite(v.value)||v.value<0||v.value>1e10||Math.abs(v.value*100-Math.round(v.value*100))>0.0001)fail('سعر المبيع غير صالح.');book.prices[target]=v.value;}
    const replacement=Books.post(book,src.op,target,v.qty??src.q,opts);
    if(src.op==='sale')book.prices[target]=price;
    replacement.corrects=id;undo.replacement=replacement.doc;
    return replacement;
  }
  if(isPos)fail('هذه العملية متاحة للإدارة فقط.');
  const item=book.catalog[id];
  if(action==='resetPolicy'){Books.setPolicy(book,{kind:'markup',rate:25,step:0.01,loss:'warn'});return}
  if(!item)fail('الصنف غير موجود.');
  if(action==='clearPrice'){book.prices[id]=null;return}
  if(action==='restore'){delete item.archived;return}
  if(action==='remove'){
    if(book.stock[id]||usersOf(book,id))fail('يجب تصفير رصيد الصنف وفك ارتباطه بالتركيبات أولاً.');
    if(referenced(book,id)){item.archived=true;return}
    for(const key of ['catalog','stock','value','avg','lastAvg','pending','prices'])if(book[key])delete book[key][id];
    return;
  }
  if(action!=='edit')fail('عملية غير معروفة.');
  if(!v.name||v.name.length>80||!v.unit||v.unit.length>20||!Object.hasOwn(types,v.type))fail('راجع اسم الصنف ووحدته ونوعه.');
  if(item.category){Catalog.validateItem(book,v.name,item.category,id);if(v.type!==item.type)fail('نوع الصنف محدد حسب المجموعة.');}else if(Object.entries(book.catalog).some(([k,i])=>k!==id&&i.name===v.name))fail('اسم الصنف مستخدم.');
  if((referenced(book,id)||usersOf(book,id))&&(v.unit!==item.unit||v.type!==item.type))fail('لا يمكن تغيير وحدة أو نوع صنف مرتبط.');
  for(const e of book.events){
    if(e.id===id||e.lines?.some(l=>l.item===id)){e.labels??={};e.labels[id]??={name:item.name,unit:item.unit,type:item.type}}
  }
  Object.assign(item,{name:v.name,unit:v.unit,type:v.type});
  if(v.type==='manufactured')item.components=v.components;else delete item.components;
}
function submitManagement(book){
  const {action,target,start}=$('fields').dataset;
  const current=action==='resetPolicy'?book.policy:action==='clearPrice'?book.prices[target]:book.catalog[target]??null;
  if(JSON.stringify(current)!==start)throw Error('تغيّرت البيانات، افتح المستند أو الصنف مجدداً.');
  const v={item:$('changeItem')?.value||$('changeCategory')?.value,qty:getPrice('changeQty')??undefined,value:getPrice('changeValue'),payment:$('pay')?.value,approved:$('approveLoss')?.checked};
  if(action==='edit'){
    v.name=$('editName').value.trim();v.unit=$('editUnit').value.trim();v.type=$('editType').value;
    if(v.type==='manufactured')v.components=readComponents(book.catalog);
  }
  return applyManagement(book,action,target,v);
}

// Hierarchical catalog: stable internal item IDs, dotted display codes, independent root ranges.
const Catalog={
  kind(code){const n=Number(String(code).split('.')[0]);return n>=1&&n<=25?'sale':'stock'},
  sort(a,b){return a.localeCompare(b,'en',{numeric:true})},
  init(book){
    book.categories??={};book.catalogCounters??={sale:0,stock:25,children:{}};
    for(const item of Object.values(book.catalog)){
      if(item.type==='ready')item.type='manufactured';
      if(item.category&&book.categories[item.category])continue;
      const kind=item.type==='raw'?'stock':'sale';
      let root=Object.keys(book.categories).find(c=>book.categories[c].legacy&&this.kind(c)===kind);
      if(!root){root=this.add(book,kind==='stock'?'مواد مخزنية سابقة':'منتجات بيع سابقة','',kind);book.categories[root].legacy=true;}
      item.category=root;item.code=this.child(book,root);
    }
    return book;
  },
  child(book,parent){
    if(!book.categories[parent])throw Error('اختر مجموعة موجودة.');
    const all=[...Object.keys(book.categories),...Object.values(book.catalog).map(i=>i.code).filter(Boolean)];
    const max=Math.max(0,...all.filter(c=>c.startsWith(parent+'.')&&c.split('.').length===parent.split('.').length+1).map(c=>Number(c.split('.').at(-1))));
    const next=Math.max(max,book.catalogCounters.children[parent]||0)+1;
    book.catalogCounters.children[parent]=next;return parent+'.'+next;
  },
  add(book,name,parent='',kind='sale'){
    name=name.trim();if(!name||name.length>80)throw Error('أدخل اسم مجموعة صالحاً.');
    if(Object.values(book.categories).some(c=>c.parent===parent&&c.name===name))throw Error('اسم المجموعة موجود في هذا المستوى.');
    let code;
    if(parent)code=this.child(book,parent);
    else{
      if(!['sale','stock'].includes(kind))throw Error('نوع المجموعة غير صالح.');
      const roots=Object.keys(book.categories).filter(c=>!c.includes('.')&&this.kind(c)===kind).map(Number);
      const next=Math.max(kind==='sale'?0:25,book.catalogCounters[kind]||0,...roots)+1;
      if(kind==='sale'&&next>25)throw Error('تم استنفاد أكواد مجموعات البيع من 1 إلى 25.');
      book.catalogCounters[kind]=next;code=String(next);
    }
    book.categories[code]={code,name,parent};return code;
  },
  edit(book,code,name){const c=book.categories[code];name=name.trim();if(!c||!name||name.length>80)throw Error('اسم المجموعة غير صالح.');if(Object.values(book.categories).some(x=>x.code!==code&&x.parent===c.parent&&x.name===name))throw Error('اسم المجموعة موجود في هذا المستوى.');c.name=name;},
  remove(book,code){if(!book.categories[code])throw Error('المجموعة غير موجودة.');if(Object.values(book.categories).some(c=>c.parent===code)||Object.values(book.catalog).some(i=>i.category===code))throw Error('لا يمكن حذف مجموعة تحتوي مجموعات أو أصنافاً، بما فيها المؤرشفة.');delete book.categories[code];},
  isSale(book,id){const i=book.catalog?.[id];return !!i&&(i.category?this.kind(i.category)==='sale':true)},
  isStock(book,id){const i=book.catalog?.[id];return !!i&&(i.category?this.kind(i.category)==='stock':i.type==='raw')},
  path(book,code){const c=book.categories[code];return c?(c.parent?this.path(book,c.parent)+' / ':'')+c.name:''},
  validateItem(book,name,category,except){if(!book.categories[category])throw Error('اختر مجموعة للصنف.');if(Object.entries(book.catalog).some(([id,i])=>id!==except&&i.category===category&&i.name===name))throw Error('اسم الصنف موجود في هذه المجموعة.');},
  saleIds(book){return activeIds(book).filter(id=>this.isSale(book,id));}
};
const catalogEsc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
function catalogSelect(id,selected='',kind=''){
  const codes=Object.keys(state.categories).filter(c=>!kind||Catalog.kind(c)===kind).sort(Catalog.sort);
  return '<label for="'+id+'">المجموعة</label><select id="'+id+'" required><option value="">اختر مجموعة</option>'+codes.map(c=>'<option value="'+c+'" '+(c===selected?'selected':'')+'>'+c+' — '+catalogEsc(Catalog.path(state,c))+'</option>').join('')+'</select>';
}
function catalogBtn(action,code,label){return '<button type="button" class="lotlink" data-category-action="'+action+'" data-code="'+code+'">'+label+'</button>'}
const treeClosed=new Set();
function catalogPage(){
  function node(c){
    const children=Object.values(state.categories).filter(x=>x.parent===c.code).map(x=>({code:x.code,html:()=>node(x)}));
    for(const [id,i] of Object.entries(state.catalog).filter(([,i])=>i.category===c.code))children.push({code:i.code,html:()=>'<div class="tree-item"><div><bdi class="tree-code">'+i.code+'</bdi> <b>'+catalogEsc(i.name)+'</b> '+(i.archived?'<span class="note">مؤرشف</span>':'')+'<small class="note">'+(Catalog.isSale(state,id)?'سعر المبيع: '+digits(state.prices[id]):'الوحدة: '+catalogEsc(i.unit))+'</small></div><div class="tree-actions">'+catalogActions(id)+(Catalog.isSale(state,id)&&!i.archived?' '+button('price','السعر','secondary',id):'')+'</div></div>'});
    return '<details class="tree-branch" data-tree="'+c.code+'" '+(treeClosed.has(c.code)?'':'open')+'><summary><span class="tree-title"><bdi class="tree-code">'+c.code+'</bdi> '+catalogEsc(c.name)+'</span><span class="note">'+children.length+' عناصر مباشرة</span></summary><div class="tree-body"><div class="tree-actions">'+catalogBtn('child',c.code,'+ مجموعة فرعية')+catalogBtn('item',c.code,'+ صنف')+catalogBtn('rename',c.code,'تعديل المجموعة')+catalogBtn('delete',c.code,'حذف المجموعة')+'</div>'+children.sort((a,b)=>Catalog.sort(a.code,b.code)).map(x=>x.html()).join('')+'</div></details>';
  }
  return '<div class="pagehead"><h1>دليل المواد</h1></div><p class="note">المجموعات الرئيسية من 1 إلى 25 للبيع، ومن 26 فما فوق للمخزون. المجموعات لا تحمل رصيداً أو سعراً.</p>'+['sale','stock'].map(kind=>'<section class="panel catalog-panel"><div class="panelhead"><div><h2>'+(kind==='sale'?'مجموعات البيع · POS':'مجموعات المواد المخزنية')+'</h2><p class="note">'+(kind==='sale'?'الأكواد 1 – 25':'الأكواد 26 فما فوق')+'</p></div>'+catalogBtn(kind,'','+ مجموعة رئيسية')+'</div>'+ (Object.values(state.categories).filter(c=>!c.parent&&Catalog.kind(c.code)===kind).sort((a,b)=>Catalog.sort(a.code,b.code)).map(node).join('')||'<p class="empty">لا توجد مجموعات. أضف مجموعة رئيسية للبدء.</p>')+'</section>').join('');
}
function categoryForm(action,code){
  if(isPos)return;
  if(action==='item')return show('addItem',code);
  const c=state.categories[code];if(['child','rename','delete'].includes(action)&&!c)return;
  mode='category';const fields=$('fields');fields.dataset.action=action;fields.dataset.target=code;fields.dataset.start=JSON.stringify(c??null);
  $('dt').textContent=action==='delete'?'حذف المجموعة':action==='rename'?'تعديل المجموعة':'إضافة مجموعة '+(action==='child'?'فرعية':'رئيسية');$('submit').textContent=action==='delete'?'حذف':'حفظ';$('error').textContent='';
  fields.innerHTML=action==='delete'?'<p>حذف المجموعة '+catalogEsc(c.name)+'؟ يجب أن تكون فارغة.</p>':'<label for="categoryName">اسم المجموعة</label><input id="categoryName" required maxlength="80" value="'+catalogEsc(action==='rename'?c.name:'')+'"><p class="note">'+(action==='rename'?'الكود ثابت: '+code:action==='child'?'المجموعة الأم: '+code:'سيتم توليد الكود تلقائياً ضمن '+(action==='sale'?'1 – 25':'26 فما فوق'))+'</p>';
  $('modal').showModal();
}
function saveCategory(book){
  const {action,target,start}=$('fields').dataset;if(JSON.stringify(book.categories[target]??null)!==start)throw Error('تغيّرت المجموعة. افتحها مرة أخرى.');
  if(action==='delete')Catalog.remove(book,target);else if(action==='rename')Catalog.edit(book,target,$('categoryName').value);else Catalog.add(book,$('categoryName').value,action==='child'?target:'',action==='stock'?'stock':'sale');
}
function bindNewCatalogItem(){
  const cat=$('itemCategory')?.value,host=$('itemComponents'),type=$('itemType'),price=$('itemPriceFields');
  const sell=!!cat&&Catalog.kind(cat)==='sale';type.value=sell?'manufactured':'raw';host.hidden=!sell;price.hidden=!sell;
  host.innerHTML=sell?componentFields():'';
  price.innerHTML=sell?numberField('itemSell','سعر المبيع المحدد')+'<label class="confirmLoss"><input type="checkbox" id="itemApproveLoss"> أوافق إذا كان السعر أقل من التكلفة (حسب سياسة التسعير)</label>':'';
  specialPreview();
}
