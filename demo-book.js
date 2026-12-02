// A separate practice book, shared by the two role entry points.
const demoMode = /(?:^|[?&])demo=1(?:&|$)/.test(location.search || '');

function createDemoBook(){
  const book=Books.fresh();
  function child(parent,code,name,group,type,normalSide){
    Accounts.apply(book,'create','',{parentId:'coa-'+parent,code,name,group,type,normalSide});
    return book.financeAccounts.find(a=>a.code===code).id;
  }
  const supplier=child('261','261001','مخبز الحي','balance','liability','credit');
  const customer=child('161','161001','هيئة التدريس','balance','asset','debit');
  const expense=(parent,code,name)=>child(parent,code,name,'profit','expense','debit');
  const mappings={
    CashRoot:'coa-181',Capital:'coa-212001',RawMaterialInventory:'coa-131',FinishedGoodsInventory:'coa-133',
    SalesRevenue:'coa-412',AccountsPayable:'coa-261',AccountsReceivable:'coa-161',
    CostOfGoodsSold:child('34','349001','تكلفة مبيعات المقصف','trading','expense','debit'),
    ElectricityExpense:'coa-337001',GasExpense:expense('332','332001','غاز المطبخ'),
    AdminExpense:expense('339','339001','لوازم إدارية'),OtherExpense:expense('332','332002','مصاريف تشغيل أخرى'),
    InventoryLoss:expense('339','339002','تالف المواد')
  };
  for(const [role,id] of Object.entries(mappings)) AccountMappingService.set(book,role,id);
  const local='coa-181001';
  for(const [id,code] of [[local,Currencies.base],['coa-181002','USD'],['coa-181004','EUR']]) Currencies.assign(book,id,code);
  Currencies.setMainCash(book,local);
  const pantry=Catalog.add(book,'مكونات المطبخ','','stock'), meals=Catalog.add(book,'سندويشات','','sale');
  function item(id,name,unit,category,extra){
    book.catalog[id]={name,unit,category,code:Catalog.child(book,category),type:'raw',...extra};
    book.stock[id]=book.avg[id]=book.value[id]=0;
    book.prices[id]=null;
  }
  item('bread','خبز سندويش','رغيف',pantry);
  item('cheese','جبنة مقطعة','شريحة',pantry);
  item('sandwich','سندويشة جبنة','سندويشة',meals,{type:'manufactured',productionMode:'required',barcode:'2000000000015',components:{bread:1,cheese:2}});
  const selections={CashRoot:local,AccountsPayable:supplier,AccountsReceivable:customer};
  let at=Date.now()-7*60000;
  function post(op,id,q,options={}){
    Books.post(book,op,id,q,{at:at+=60000,accountSelections:selections,...options});
  }
  post('capital','capital',1,{amount:2000});
  post('receive','bread',40,{rows:[{id:'bread',q:40,cost:5},{id:'cheese',q:80,cost:4}],payment:'mixed',cashPaid:320});
  post('prep','sandwich',12);
  Books.setPrice(book,'sandwich',20);
  post('sale','sandwich',3);
  post('sale','sandwich',2,{payment:'credit'});
  post('expense','electricity',1,{amount:40});
  return book;
}
