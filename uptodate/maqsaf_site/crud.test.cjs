const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
for(const role of ['admin','pos']){
 const nodes=new Map(),storage=new Map();
 const get=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:'',textContent:'',dataset:{},value:'',addEventListener(){},querySelectorAll(){return []},classList:{add(){},remove(){}},showModal(){this.open=true},close(){this.open=false}});return nodes.get(id)};
 const ctx=vm.createContext({window:{addEventListener(){}},document:{getElementById:get,querySelectorAll(){return []}},location:{hash:'#home'},localStorage:{getItem:k=>storage.get(k),removeItem:k=>storage.delete(k),setItem:(k,v)=>storage.set(k,v)},clearTimeout(){},setTimeout(){},assert,console});
 vm.runInContext(source('manage.js'),ctx);
 if(role==='admin')vm.runInContext(source('purchase.js'),ctx);
 for(const m of source(role+'/index.html').matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],ctx);
 vm.runInContext(`
 const book=Books.empty({});book.catalog={};book.catalog.a={name:'خبز',unit:'قطعة',type:'raw'};
 book.avg.a=book.value.a=book.stock.a=0;book.prices.a=100;
 const receive=Books.post(book,'receive','a',10,{cost:50});
 const sale=Books.post(book,'sale','a',3);
 const corrected=applyManagement(book,'correct',sale.doc,{item:'a',qty:2,value:95,payment:'credit'});
 assert.equal(book.stock.a,8);assert.equal(book.prices.a,100);assert.equal(corrected.amount,19000);
 assert.equal(corrected.corrects,sale.doc);assert.equal(Books.report(book).balance.ar,19000);
 assert.throws(()=>applyManagement(book,'void',sale.doc,{}));
 applyManagement(book,'void',corrected.doc,{});
 assert.equal(book.stock.a,10);assert.equal(Books.report(book).balance.ar,0);
 if(!isPos){
 applyManagement(book,'edit','a',{name:'خبز جديد',unit:'قطعة',type:'raw'});
 assert.equal(sale.labels.a.name,'خبز');
 assert.throws(()=>applyManagement(book,'remove','a',{}));
 const expense=Books.post(book,'expense','gas',1,{amount:20});
 applyManagement(book,'correct',expense.doc,{item:'electricity',value:30,payment:'cash'});
 assert.equal(Books.report(book).expenses,3000);
 applyManagement(book,'void',receive.doc,{});
 applyManagement(book,'remove','a',{});assert.equal(book.catalog.a.archived,true);
 applyManagement(book,'restore','a',{});assert.ok(!book.catalog.a.archived);
 }
 else assert.throws(()=>applyManagement(book,'edit','a',{name:'wrong'}));
 `,ctx);
 vm.runInContext(`
 const tree=Catalog.init({...Books.empty({}),catalog:{}});
 assert.equal(Catalog.add(tree,'مشروبات','','sale'),'1');
 assert.equal(Catalog.add(tree,'سندويشات','','sale'),'2');
 assert.equal(Catalog.add(tree,'مواد غذائية','','stock'),'26');
 assert.equal(Catalog.add(tree,'شيبسات','','sale'),'3');
 assert.equal(Catalog.add(tree,'باردة','1'),'1.1');
 tree.catalog.raw={name:'سيفين أب',unit:'قطعة',type:'raw',category:'26',code:Catalog.child(tree,'26')};
 tree.catalog.product={name:'سيفين أب',unit:'قطعة',type:'manufactured',category:'1.1',code:Catalog.child(tree,'1.1'),components:{raw:1}};
 assert.equal(tree.catalog.product.code,'1.1.1');assert.equal(tree.catalog.raw.code,'26.1');
 assert.equal(JSON.stringify(Catalog.saleIds(tree)),JSON.stringify(['product']));
 assert.throws(()=>Catalog.remove(tree,'26'));assert.throws(()=>Catalog.remove(tree,'1'));
 Catalog.validateItem(tree,'سيفين أب','1');assert.throws(()=>Catalog.validateItem(tree,'سيفين أب','26'));
 assert.equal(Catalog.add(tree,'فرع ثانٍ','1.1'),'1.1.2');
 for(let i=4;i<=25;i++)assert.equal(Catalog.add(tree,'مجموعة '+i,'','sale'),String(i));
 assert.throws(()=>Catalog.add(tree,'تجاوز الحد','','sale'));
 assert.equal(Catalog.add(tree,'مواد تنظيف','','stock'),'27');
 const legacy=Catalog.init({catalog:{a:{name:'خبز',type:'raw'},b:{name:'عصير',type:'ready'}}});
 assert.equal(legacy.catalog.a.category,'26');assert.equal(legacy.catalog.b.category,'1');assert.equal(Catalog.init(legacy).catalog.a.code,'26.1');
 `,ctx);
 vm.runInContext(`
 const direct=Catalog.init({...Books.empty({}),catalog:{}});
 const sr=Catalog.add(direct,'مشروبات','','sale'), rr=Catalog.add(direct,'غذائية','','stock'), br=Catalog.add(direct,'خبز','','stock');
 for(const [id,category,type,components] of [['soda',rr,'raw'],['cheese',rr,'raw'],['bread',br,'raw'],['drink',sr,'manufactured',{soda:1}],['sandwich',sr,'manufactured',{cheese:50,bread:1}]]){
   direct.catalog[id]={name:id,category,code:Catalog.child(direct,category),type,unit:'قطعة',components};direct.stock[id]=direct.avg[id]=direct.value[id]=0;direct.prices[id]=null;
 }
 items=displayItems(direct.catalog);
 Books.post(direct,'receive','soda',50,{cost:100});Books.post(direct,'receive','cheese',500,{cost:2});Books.post(direct,'receive','bread',8,{cost:20});
 Books.setPrice(direct,'drink',150);Books.setPrice(direct,'sandwich',200);
 assert.equal(Books.saleAvailable(direct,'drink'),50);
 const receipt=Books.post(direct,'sale','drink',3);
 assert.equal(direct.stock.soda,47);assert.equal(direct.stock.drink,0);assert.equal(receipt.cogs,30000);assert.equal(receipt.amount,45000);
 assert.throws(()=>Books.post(direct,'sale','drink',48));assert.equal(direct.stock.soda,47);
 assert.equal(Books.saleAvailable(direct,'sandwich'),8);
 const meal=Books.post(direct,'sale','sandwich',2);assert.equal(direct.stock.cheese,400);assert.equal(direct.stock.bread,6);assert.equal(meal.cogs,24000);
 applyManagement(direct,'void',meal.doc,{});assert.equal(direct.stock.cheese,500);assert.equal(direct.stock.bread,8);
 const revised=applyManagement(direct,'correct',receipt.doc,{item:'drink',qty:4,value:160,payment:'cash'});assert.equal(direct.stock.soda,46);assert.equal(revised.amount,64000);assert.equal(direct.prices.drink,150);
 applyManagement(direct,'void',revised.doc,{});assert.equal(direct.stock.soda,50);
 Books.post(direct,'prep','drink',2);assert.equal(direct.stock.soda,48);assert.equal(Books.saleAvailable(direct,'drink'),50);
 Books.post(direct,'sale','drink',3);assert.equal(direct.stock.drink,0);assert.equal(direct.stock.soda,47);
 assert.equal(Books.report(direct).balance.inventory,Object.values(direct.value).reduce((a,b)=>a+b,0));
 if(isPos){assert.equal(allows('prep'),false);state=direct;assert.ok(!posPage().includes('تصنيع'));}
 else {state=direct;const html=componentFields({soda:1,bread:1});assert.ok(html.includes('componentRoot'));assert.ok(html.includes('data-stock-root="26"'));assert.ok(html.includes('data-stock-root="27"'));}
 `,ctx);
 if(role==='admin')vm.runInContext(`
 const multi=Catalog.init({...Books.empty({}),catalog:{}});
 const root=Catalog.add(multi,'مخزون','','stock');
 const a=createPurchaseItem(multi,{name:'سيفين أب',unit:'قطعة',category:root});
 const draft={rows:[{id:a,q:'50',cost:'100'},{id:'draft-1',q:'500',cost:'2'}],newItems:{'draft-1':{name:'جبنة',unit:'غرام',category:root}},payment:'credit'};
 const before=JSON.stringify(multi);assert.throws(()=>postPurchaseDraft(multi,{...draft,rows:[...draft.rows,{id:a,q:'1',cost:'1'}]}));assert.equal(JSON.stringify(multi),before);
 const e=postPurchaseDraft(multi,draft);const cheese=Object.keys(multi.catalog).find(k=>multi.catalog[k].name==='جبنة');
 assert.equal(multi.events.length,1);assert.equal(e.lines.length,2);assert.equal(new Set(e.lines.map(l=>l.lot)).size,2);assert.equal(e.amount,600000);assert.equal(multi.stock[a],50);assert.equal(multi.stock[cheese],500);assert.equal(Books.report(multi).balance.ap,-600000);assert.equal(multi.avg[cheese],2);
 const multiCorrected=postPurchaseDraft(multi,{rows:[{id:a,q:'40',cost:'120'},{id:cheese,q:'200',cost:'3'}],newItems:{},payment:'cash',corrects:e.doc});
 assert.equal(multi.stock[a],40);assert.equal(multi.stock[cheese],200);assert.equal(multi.avg[a],120);assert.equal(multi.avg[cheese],3);assert.equal(Books.report(multi).balance.ap,0);assert.equal(Books.report(multi).balance.inventory,540000);
 applyManagement(multi,'void',multiCorrected.doc,{});assert.equal(multi.stock[a],0);assert.equal(multi.stock[cheese],0);assert.equal(Books.report(multi).balance.inventory,0);
 assert.throws(()=>createPurchaseItem(multi,{name:' سيفين   أب ',unit:'قطعة',category:root}));
 const nr=postPurchaseDraft(multi,{rows:[{id:'new',q:'2',cost:'10'}],newItems:{new:{name:'ملح',unit:'غرام',rootName:'بهارات'}},payment:'cash'});assert.equal(multi.catalog[nr.id].category,'27');
 `,ctx);
 console.log(role+' passed (accounting CRUD + hierarchical catalog)');
}
