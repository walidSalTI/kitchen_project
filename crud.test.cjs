const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
for(const role of ['admin','pos']){
 const nodes=new Map(),storage=new Map([['maqsaf-workbench-v4','{"events":[{"doc":"PREVIOUS"}]}'],['maqsaf-workbench-v6','{"events":[{"doc":"TEST-V6"}]}']]);
 const get=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:'',textContent:'',dataset:{},value:'',addEventListener(){},querySelectorAll(){return []},classList:{add(){},remove(){}},showModal(){this.open=true},close(){this.open=false}});return nodes.get(id)};
 const ctx=vm.createContext({Event,window:{addEventListener(){}},document:{getElementById:get,querySelector(){return null},querySelectorAll(){return []}},location:{hash:'#home'},localStorage:{getItem:k=>storage.get(k),removeItem:k=>storage.delete(k),setItem:(k,v)=>storage.set(k,v)},clearTimeout(){},setTimeout(){},assert,console});
 vm.runInContext(source('upgrade-v5.js'),ctx);
 for(const [, src, inline] of source(role+'/index.html').matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)){
  vm.runInContext(src ? source(path.join(role,src)) : inline,ctx);
 }
 vm.runInContext(`{
 assert.equal(key,BOOK_STORAGE_KEY);
 {
   const demo=createDemoBook(), report=Books.report(demo);
   assert.equal(demo.stock.sandwich,7);
   assert.equal(demo.stock.bread,28);
   assert.equal(demo.stock.cheese,56);
   assert.equal(report.accountBalance[demo.mainCashId],170000);
   assert.equal(Object.keys(demo.accountMappings).length,Object.keys(AccountMappingService.roles).length);
   assert.ok(demo.events.every(e=>e.journal.every(l=>l.debitAccountId&&l.creditAccountId)));
   const testBook=JSON.parse(JSON.stringify(demo));
   for(const id of ['roll','toast']){
     testBook.catalog[id]={...demo.catalog.sandwich,name:id,code:Catalog.child(testBook,demo.catalog.sandwich.category),components:{bread:1},productionMode:'direct'};
     testBook.stock[id]=testBook.avg[id]=testBook.value[id]=0;testBook.prices[id]=10;
   }
   const saleOptions={accountSelections:{CashRoot:demo.mainCashId},saleRows:[{id:'roll',q:15},{id:'toast',q:15}]};
   const beforeSale=JSON.stringify(testBook);
   assert.throws(()=>Books.post(testBook,'sale','roll',15,saleOptions));
   assert.equal(JSON.stringify(testBook),beforeSale);
   saleOptions.saleRows[1].q=13;
   const sold=Books.post(testBook,'sale','roll',15,saleOptions);
   assert.equal(sold.amount,28000);assert.equal(sold.cogs,14000);assert.equal(sold.saleRows.length,2);
   assert.equal(testBook.stock.bread,0);assert.equal(testBook.events.length,demo.events.length+1);
   Books.post(testBook,'reverse',null,1,{source:sold.doc});assert.equal(testBook.stock.bread,28);
   const original=state;
   state=demo;items=displayItems(demo.catalog);
   for(const route of Object.keys(pages)){
     location.hash='#'+route;render();
     assert.ok($('main').innerHTML.length>100,route);
   }
   state=original;items=displayItems(state.catalog);
   location.hash='#home';render();

 }
 assert.equal(state.events.length,0);
 assert.equal(state.lots.length,0);
 assert.equal(Object.keys(state.catalog).length,0);
 assert.match(localStorage.getItem('maqsaf-workbench-v4'),/PREVIOUS/);
 assert.equal(Currencies.cash(state,'unassigned'),Currencies.base);
 {
   const handlers={};
   bindAccountNumbers({addEventListener:(name,handler)=>{handlers[name]=handler;}});
   const field=$('sampleAccount');
   field.options=[{value:'',textContent:'اختر حساباً'},{value:'cash-a',textContent:' 160002 — الصندوق'}];
   field.dispatchEvent=()=>{};
   const input={value:'١٦٠٠٠٢',dataset:{numberFor:'sampleAccount'},setCustomValidity(message){this.message=message;}};
   handlers.input({target:input});
   assert.equal(input.value,'160002');assert.equal(input.message,'');
   handlers.change({target:input});
   assert.equal(field.value,'cash-a');
   input.value='999';handlers.input({target:input});
   assert.ok(input.message);
 }
 assert.equal(Currencies.list(state)[Currencies.base].name,'ليرة سورية');
 Currencies.save(state,Currencies.base,{name:'ليرة سورية',color:'#123456'});
 assert.equal(Currencies.list(state)[Currencies.base].color,'#123456');
 assert.equal(fmt(1000000),'1,000,000');
 assert.equal(digits(1234567.25),'1,234,567.25');
 assert.equal(readNumber('١٬٢٣٤٬٥٦٧٫٢٥'),1234567.25);
 assert.equal(readNumber(''),null);
 assert.ok(Number.isNaN(readNumber('1,000 apples')));
 const numericField={value:'1234567.25',selectionStart:7,matches:()=>true,dataset:{precision:'2',min:'0',max:''},
   setSelectionRange(start){this.caret=start},setCustomValidity(error){this.error=error}};
 formatNumberInput({target:numericField});
 assert.equal(numericField.value,'1,234,567.25');assert.equal(numericField.caret,9);assert.equal(numericField.error,'');
 numericField.dataset.precision='0';formatNumberInput({target:numericField});assert.ok(numericField.error);
 const mapped=Books.empty({});
 mapped.catalog={beans:{type:'raw',name:'فاصوليا',unit:'قطعة'},meal:{type:'manufactured',name:'وجبة',unit:'قطعة',components:{beans:1}}};
 for(const id of ['beans','meal']){mapped.stock[id]=mapped.avg[id]=mapped.value[id]=0;mapped.prices[id]=20;}
 const account=(id,code,parentId=null,active=true)=>({id,code,name:id,parentId,active,group:'balance',type:'asset',normalSide:'debit'});
 mapped.financeAccounts=[account('cash-root','80'),account('cash-a','80001','cash-root'),account('deep','80002','cash-root'),
   account('cash-b','80002001','deep'),account('inactive','80002002','deep',false),account('raw','81'),account('capital','82'),
   account('finished','83'),account('income','84'),account('cost','85'),account('supplier','86'),account('loss','87'),account('customer','88')];
 mapped.accountMappings={};
 assert.throws(()=>Books.post(mapped,'capital','capital',1,{amount:500000}),/لا يوجد حساب/);
 for(const [role,id] of Object.entries({CashRoot:'cash-root',RawMaterialInventory:'raw',FinishedGoodsInventory:'finished',
   Capital:'capital',SalesRevenue:'income',CostOfGoodsSold:'cost',AccountsPayable:'supplier',InventoryLoss:'loss',AccountsReceivable:'customer'})){
   AccountMappingService.set(mapped,role,id);
 }
 const choices=()=>AccountMappingService.eligible(mapped,'CashRoot').map(a=>a.id).join(',');
 assert.equal(choices(),'cash-a,cash-b');
 {
   const book=JSON.parse(JSON.stringify(mapped)), fx={USD:{rate:100}};
   Currencies.assign(book,'cash-b','USD');
   Books.post(book,'capital','capital',1,{amount:1500,accountSelections:{CashRoot:'cash-a'}});
   Books.post(book,'capital','capital',1,{amount:10,fx,accountSelections:{CashRoot:'cash-b'}});
   Currencies.setMainCash(book,'cash-a');
   if(!isPos){
     const previous=state;state=book;
     const card=mainCashCard(Books.report(book));
     assert.match(card,/cash-a/);assert.match(card,/1,500/);assert.doesNotMatch(card,/2,500|cash-b/);
     Currencies.setMainCash(book,'cash-b');
     assert.match(mainCashCard(Books.report(book)),/10 USD/);
     state=previous;
   }
   const before=JSON.stringify(book);
   const purchase=payments=>Books.post(book,'receive','beans',1,{cost:2000,fx,cashPayments:payments});
   assert.throws(()=>purchase([{id:'cash-a',amount:2000}]),/cash-a.*1,500/);
   assert.throws(()=>purchase([{id:'cash-a',amount:500},{id:'cash-b',amount:15}]),/cash-b.*10 USD/);
   assert.equal(JSON.stringify(book),before);
   purchase([{id:'cash-a',amount:1500},{id:'cash-b',amount:5}]);
   const balances=Currencies.balances(book,Object.entries(Books.report(book).accountBalance));
   assert.equal(balances.get('cash-a')?.SYP??0,0);
   assert.equal(balances.get('cash-b').USD,500);
   assert.throws(()=>Books.post(book,'transfer','capital',1,{amount:1,fx,accountSelections:{CashRoot:'cash-a',CashDestination:'cash-b'}}),/غير كاف/);
 }
 const fxBook=JSON.parse(JSON.stringify(mapped));
 const rates=Currencies.quotes({unit:'new',redenomination_factor:100,updated_at:'2026-11-30T10:00:00Z',rates:[{code:'USD',buy:149,sell:151}]});
 assert.equal(rates.USD.rate,150);
 Currencies.save(fxBook,'',{code:'gbp',name:'جنيه إسترليني',color:'#7a10cf'});
 Currencies.save(fxBook,'GBP',{name:'جنيه',color:'#7300cb'});
 assert.equal(Currencies.list(fxBook).GBP.name,'جنيه');
 Currencies.save(fxBook,'GBP',null);
 assert.equal(Currencies.list(fxBook).GBP,undefined);
 Currencies.assign(fxBook,'cash-b','USD');
 assert.throws(()=>Currencies.assign(fxBook,'deep','USD'),/خارج الربط/);
 assert.throws(()=>Currencies.save(fxBook,'USD',null),/مستخدمة/);
 Books.post(fxBook,'capital','capital',1,{amount:300,accountSelections:{CashRoot:'cash-a'}});
 Books.post(fxBook,'capital','capital',1,{amount:2,fx:rates,accountSelections:{CashRoot:'cash-b'}});
 const foreignBill=Books.post(fxBook,'receive','beans',6,{
   rows:[{id:'beans',q:6,cost:1}],invoiceCurrency:'USD',fx:rates,payment:'mixed',
   cashPayments:[{id:'cash-a',amount:150},{id:'cash-b',amount:2}]
 });
 assert.equal(foreignBill.amount,90000);
 assert.equal(foreignBill.invoiceTotal,600);
 assert.equal(foreignBill.cashPaid,45000);
 assert.equal(foreignBill.journal[2].creditNative.amount,300);
 assert.equal(fxBook.avg.beans,150);
 fxBook.prices.meal=300;
 const foreignSale=Books.post(fxBook,'sale','meal',1,{
   fx:rates,cashPayments:[{id:'cash-a',amount:150},{id:'cash-b',amount:1}]
 });
 assert.equal(foreignSale.journal[1].debitNative.amount,100);
 const fxTransfer=Books.post(fxBook,'transfer','capital',1,{
   amount:300,fx:rates,accountSelections:{CashRoot:'cash-a',CashDestination:'cash-b'}
 });
 assert.equal(fxTransfer.transfer.received.amount,200);
 assert.equal(fxTransfer.amount,30000);
 const fxBefore=JSON.stringify(fxBook);
 assert.throws(()=>Books.post(fxBook,'transfer','capital',1,{
   amount:1,accountSelections:{CashRoot:'cash-b',CashDestination:'cash-a'}
 }),/سعر صرف/);
 assert.throws(()=>Books.post(fxBook,'sale','meal',1,{fx:rates,cashPayments:[
   {id:'cash-a',amount:100},{id:'cash-b',amount:1}
 ]}),/يساوي إجمالي البيع/);
 assert.equal(JSON.stringify(fxBook),fxBefore);
 const inverted=Books.post(fxBook,'reverse',null,1,{source:fxTransfer.doc});
 assert.equal(inverted.journal[0].creditNative.code,'USD');
 assert.equal(inverted.journal[0].creditNative.amount,200);
 const fxReport=Books.report(fxBook);
 assert.equal(Object.values(fxReport.accountBalance).reduce((sum,v)=>sum+v,0),0);
 const fxTree=Currencies.totals(fxBook,Accounts.list(fxBook),Object.entries(fxReport.accountBalance));
 assert.equal(fxTree.total.get('cash-root').USD,100);
 assert.equal(fxTree.total.get('cash-root').SYP,30000);
 const localBill=Books.post(fxBook,'receive','beans',1,{
   cost:150,invoiceCurrency:'SYP',fx:{USD:{rate:150,source:'manual'}},payment:'credit'
 });
 assert.equal(localBill.amount,15000);
 assert.equal(localBill.fx.USD.rate,150);
 const newBook=JSON.parse(JSON.stringify(mapped));
 newBook.defaultCurrency=state.defaultCurrency;
 newBook.currencies={SYP:{name:'ليرة سورية',color:'#facc15'},USD:{name:'دولار',color:'#22c55e'}};
 const current=Currencies.base;
 assert.equal(Currencies.list(newBook)[current].name,'ليرة سورية');
 assert.throws(()=>Currencies.save(newBook,current,null),/الأساسية/);
 Currencies.assign(newBook,'cash-a',current);
 Currencies.assign(newBook,'cash-b','USD');
 const screenshotRates={USD:{rate:157}};
 const draftPayments=[{id:'cash-a',amount:10},{id:'cash-b',amount:6}];
 const newPurchase={invoiceCurrency:current,fx:screenshotRates,payment:'mixed',cashPayments:draftPayments};
 assert.throws(()=>Books.post(newBook,'receive','beans',1,{...newPurchase,cost:100}),/أكبر من إجمالي الفاتورة/);
 assert.equal(newBook.events.length,0);
 Books.post(newBook,'capital','capital',1,{amount:324,accountSelections:{CashRoot:'cash-a'}});
 Books.post(newBook,'capital','capital',1,{amount:6,fx:screenshotRates,accountSelections:{CashRoot:'cash-b'}});
 const paidInTwoCurrencies=Books.post(newBook,'receive','beans',1,{...newPurchase,cost:1000});
 assert.equal(paidInTwoCurrencies.invoiceTotal,100000);
 assert.equal(paidInTwoCurrencies.cashPaid,95200);
 assert.equal(paidInTwoCurrencies.journal[2].creditAccountId,'supplier');
 assert.equal(paidInTwoCurrencies.journal[2].amount,4800);
 const newTransfer=Books.post(newBook,'transfer','capital',1,{
   amount:314,amountCurrency:current,fx:screenshotRates,accountSelections:{CashRoot:'cash-a',CashDestination:'cash-b'}
 });
 assert.equal(newTransfer.transfer.sent.amount,31400);
 assert.equal(newTransfer.transfer.received.amount,200);
 assert.equal(bookMoney(newTransfer.amount),'314 ليرة سورية');
 const defaultInvoice=Books.post(newBook,'receive','beans',1,{cost:10,payment:'credit'});
 assert.equal(defaultInvoice.invoiceCurrency,current);
 assert.equal(defaultInvoice.amount,1000);
 {
   const previousItems=items;
   const previous=JSON.parse(JSON.stringify(mapped));
   previous.version=5;
   previous.defaultCurrency='SYP_NEW';
   previous.currencies={SYP:{name:'سابقة'},SYP_NEW:{name:'ليرة سورية',color:'#14b8a6'},USD:{name:'دولار',color:'#22c55e'}};
   previous.cashCurrencies={'cash-a':'SYP_NEW','cash-b':'USD'};
   previous.stock.beans=1;
   previous.value.beans=10000000;
   previous.avg.beans=100000;
   previous.prices.meal=120000;
   previous.lots=[{item:'beans',code:'LOT-0001',received:1,left:1,cost:100000}];
   previous.events=[{doc:'INV-0001',status:'posted',at:1,id:'beans',op:'receive',q:1,payment:'mixed',
     invoiceCurrency:'SYP_NEW',invoiceTotal:100000,amount:10000000,cashPaid:9520000,
     fx:{USD:{rate:15700}},delta:{beans:1},values:{beans:10000000},avcoAfter:{beans:100000},
     purchaseRows:[{id:'beans',q:1,cost:1000}],
     cashPayments:[{id:'cash-a',code:'SYP_NEW',amount:1000,baseAmount:100000},{id:'cash-b',code:'USD',amount:600,baseAmount:9420000}],
     lines:[{item:'beans',dir:1,lot:'LOT-0001',q:1,value:10000000,cost:100000,unit_cost:100000}],
     journal:[
       {dr:'inventory',cr:'cash',debitAccountId:'raw',creditAccountId:'cash-a',amount:100000,creditNative:{code:'SYP_NEW',amount:1000}},
       {dr:'inventory',cr:'cash',debitAccountId:'raw',creditAccountId:'cash-b',amount:9420000,creditNative:{code:'USD',amount:600}},
       {dr:'inventory',cr:'ap',debitAccountId:'raw',creditAccountId:'supplier',amount:480000,creditNative:{code:'SYP_NEW',amount:4800}}
     ]}];
   localStorage.setItem('maqsaf-workbench-v5',JSON.stringify(previous));
   assert.equal(read().events.length,0);
   const upgraded=Catalog.init(upgradeV5(JSON.parse(localStorage.getItem('maqsaf-workbench-v5'))));
   assert.equal(upgraded.version,6);
   assert.equal(JSON.stringify(upgraded).includes('SYP_NEW'),false);
   const event=upgraded.events[0];
   assert.equal(event.invoiceTotal,event.amount);
   assert.equal(event.amount,100000);
   assert.equal(event.cashPaid,95200);
   assert.equal(event.fx.USD.rate,157);
   assert.equal(event.cashPayments[1].amount,600);
   assert.equal(event.purchaseRows[0].cost,1000);
   assert.equal(upgraded.prices.meal,1200);
   assert.equal(Books.report(upgraded).balance.inventory,upgraded.value.beans);
   assert.equal(Books.report(upgraded).balance.ap,-4800);
   Books.post(upgraded,'reverse',null,1,{source:event.doc});
   assert.equal(upgraded.value.beans,0);
   assert.equal(Books.report(upgraded).balance.inventory,0);
   localStorage.setItem(key,JSON.stringify(upgraded));
   assert.equal(read().events[0].amount,100000);
   localStorage.removeItem(key);
   localStorage.removeItem('maqsaf-workbench-v5');
   items=previousItems;
 }
 const originalBill=JSON.stringify(foreignBill);
 Currencies.assign(fxBook,'cash-b','EUR');
 assert.equal(JSON.stringify(foreignBill),originalBill);
 assert.equal(Currencies.balances(fxBook,Object.entries(Books.report(fxBook).accountBalance)).get('cash-b').USD,100);
 assert.throws(()=>AccountMappingService.resolve(mapped,'CashRoot','raw'),/خارج الربط/);
 assert.throws(()=>AccountMappingService.resolve(mapped,'CashRoot','deep'),/خارج الربط/);
 assert.throws(()=>AccountMappingService.resolve(mapped,'CashRoot','inactive'),/خارج الربط/);
 assert.throws(()=>Books.post(mapped,'capital','capital',1,{amount:500000}),/اختر حساباً/);
 const receipt=Books.post(mapped,'capital','capital',1,{amount:500000,description:'تمويل',date:'2026-11-29',accountSelections:{CashRoot:'cash-a'}});
 assert.equal(receipt.journal[0].debitAccountId,'cash-a');assert.equal(receipt.journal[0].creditAccountId,'capital');
 const transfer=Books.post(mapped,'transfer','capital',1,{amount:200000,accountSelections:{CashRoot:'cash-a',CashDestination:'cash-b'}});
 assert.equal(transfer.journal[0].debitAccountId,'cash-b');assert.equal(transfer.journal[0].creditAccountId,'cash-a');
 assert.throws(()=>Books.post(mapped,'transfer','capital',1,{amount:10,accountSelections:{CashRoot:'cash-a',CashDestination:'cash-a'}}),/يختلف/);
 const stock=Books.post(mapped,'receive','beans',10,{cost:5,payment:'credit'});
 assert.equal(stock.journal[0].debitAccountId,'raw');assert.equal(stock.journal[0].creditAccountId,'supplier');
 const production=Books.post(mapped,'prep','meal',1);
 assert.equal(production.journal[0].debitAccountId,'finished');assert.equal(production.journal[0].creditAccountId,'raw');
 const sale=Books.post(mapped,'sale','meal',2,{payment:'credit'});
 assert.equal(sale.journal[0].debitAccountId,'customer');assert.equal(sale.journal[0].creditAccountId,'income');
 assert.equal(sale.journal.slice(1).map(line=>line.creditAccountId).join(','),'finished,raw');
 const waste=Books.post(mapped,'waste','beans',1);
 assert.equal(waste.journal[0].debitAccountId,'loss');
 const actual=Books.report(mapped);
 assert.equal(actual.accountBalance['cash-a'],30000000);assert.equal(actual.accountBalance['cash-b'],20000000);
 assert.equal(actual.legacyBalance.cash,0);assert.equal(Object.values(actual.accountBalance).reduce((sum,v)=>sum+v,0),0);
 assert.equal(actual.gross,3000);
 AccountMappingService.set(mapped,'CashRoot','cash-b');
 assert.equal(AccountMappingService.resolve(mapped,'CashRoot').id,'cash-b');
 const reversal=Books.post(mapped,'reverse',null,1,{source:transfer.doc});
 assert.equal(reversal.journal[0].debitAccountId,'cash-a');assert.equal(reversal.journal[0].creditAccountId,'cash-b');
 assert.throws(()=>Accounts.apply(mapped,'delete','cash-b',{},JSON.stringify(mapped.financeAccounts.find(a=>a.id==='cash-b'))),/الربط/);
 const firstBranch={code:'80001001',name:'فرع جديد',parentId:'cash-a',group:'balance',type:'asset',normalSide:'debit'};
 assert.equal(Accounts.nextCode(Accounts.list(mapped),'cash-a'),'80001');
 assert.throws(()=>Accounts.apply(mapped,'create',undefined,{...firstBranch,code:'80001'}),/أكمل رقم الفرع/);
 Accounts.apply(mapped,'create',undefined,firstBranch);
 assert.equal(mapped.financeAccounts.at(-1).code,'80001001');
 AccountMappingService.set(mapped,'CashRoot','cash-root');
 assert.equal(choices(),'acct-1,cash-b');
 const tree=Accounts.balances(Accounts.list(mapped),Books.report(mapped).legacyBalance,Books.report(mapped).accountBalance);
 assert.equal(tree.direct.get('cash-a'),50000000);assert.equal(tree.total.get('cash-root'),50000000);
 assert.throws(()=>Books.post(mapped,'reverse',null,1,{source:receipt.doc}),/تجميعي/);
 AccountMappingService.set(mapped,'RawMaterialInventory','');
 const before=JSON.stringify(mapped);
 assert.throws(()=>Books.post(mapped,'receive','beans',2,{cost:5,payment:'credit'}),/لا يوجد حساب/);
 assert.equal(JSON.stringify(mapped),before);
 }`,ctx);
 if(role==='admin')vm.runInContext(`
 {
   const account=(id,code,parentId=null)=>({id,code,name:id,parentId,active:true});
   const movement=(doc,date,dr,cr,amount)=>({doc,op:'transfer',status:'posted',at:new Date(date+'T12:00:00').getTime(),
     journal:[{dr:'cash',cr:'cash',debitAccountId:dr,creditAccountId:cr,amount}]});
   const ledgerBook={financeAccounts:[account('parent','16'),account('a','16001','parent'),account('b','16002','parent'),account('outside','18')],
     events:[movement('INV-2','2026-11-02','b','a',2500),movement('INV-1','2026-11-01','a','outside',10000)]};
   fromDay='2026-11-02';toDay=fromDay;
   const data=generalLedger(ledgerBook,new Date(fromDay+'T00:00:00').getTime(),endTime());
   assert.equal(data.records.get('a').opening,10000);
   assert.equal(data.records.get('a').lines[0].credit,2500);
   ledgerAccountId='parent';
   const combined=generalLedgerReport(ledgerBook);
   assert.match(combined,/100 مدين/);assert.match(combined,/INV-2/);assert.doesNotMatch(combined,/INV-1/);
   ledgerAccountId='a';assert.match(generalLedgerReport(ledgerBook),/75 مدين/);
   ledgerAccountId='';fromDay='';toDay='';
   const seed=Accounts.list(state);
   assert.equal(Accounts.nextCode(seed,'coa-12'),'12');
   const siblings=[{id:'parent',code:'16'},{id:'last',parentId:'parent',code:'160002'}];
   assert.equal(Accounts.nextCode(siblings,'parent'),'160003');
   handleAccountAction('create','coa-12');
   assert.ok($('fields').innerHTML.includes('value="12" required'));
   const before=state.events;
   state.events=['2026-11-28T23:59:59','2026-11-29T00:00:00','2026-11-29T23:59:59','2026-11-30T00:00:00']
     .map((date,i)=>({at:new Date(date).getTime(),op:'capital',doc:'DATE-'+i,amount:100}));
   historyFrom=historyTo='2026-11-29';
   const filtered=historyPage();
   assert.match(filtered,/DATE-1/);assert.match(filtered,/DATE-2/);assert.doesNotMatch(filtered,/DATE-0|DATE-3/);
   historyFrom='';historyTo='';
   assert.match(historyPage(),/DATE-3/);
   state.events=before;
 }
 const financeBook={events:[{doc:'INV-0001',journal:[{dr:'cash',cr:'sales',amount:150}]}]};
 assert.equal(Accounts.list(financeBook).length,119);
 assert.equal(Accounts.rows(Accounts.list(financeBook)).length,119);
 for(const [id,[oldName,newName]] of Object.entries(ACCOUNT_NAME_CORRECTIONS)){
  const seedAccount=Accounts.list(financeBook).find(a=>a.id===id);
  assert.equal(seedAccount.name,newName);
  assert.equal(Accounts.list({financeAccounts:[{...seedAccount,name:oldName}]})[0].name,newName);
  assert.equal(Accounts.list({financeAccounts:[{...seedAccount,name:'اسم مخصص'}]})[0].name,'اسم مخصص');
 }
 const treeBalances=Accounts.balances(Accounts.list(financeBook),{electricity:3500,sales:-6000,ar:2200,cash:7500});
 assert.equal(treeBalances.total.get('coa-337001'),3500);
 assert.equal(treeBalances.total.get('coa-337'),3500);
 assert.equal(treeBalances.total.get('coa-33'),3500);
 assert.equal(treeBalances.total.get('coa-41'),-6000);
 assert.equal(treeBalances.unlinked.get('cash'),7500);
 assert.equal(Accounts.rows(Accounts.list(financeBook),{query:'٣٣٧٠٠١'}).at(-1).account.id,'coa-337001');
 const accountValues={code:'990',name:'حساب تجريبي',group:'profit',type:'expense',normalSide:'debit'};
 const getAccount=id=>Accounts.list(financeBook).find(a=>a.id===id);
 const updateAccount=(action,id,values={})=>Accounts.apply(financeBook,action,id,values,JSON.stringify(getAccount(id)));
 const eventsBefore=JSON.stringify(financeBook.events);
 updateAccount('create',undefined,accountValues);
 const isGroup=id=>Accounts.rows(Accounts.list(financeBook)).find(row=>row.account.id===id).groupAccount;
 assert.equal(isGroup('acct-1'),false);
 assert.throws(()=>updateAccount('create',undefined,{...accountValues,code:'٩٩٠'}),/مستخدم/);
 const branch={...accountValues,parentId:'acct-1',code:'9901'};
 updateAccount('create',undefined,branch);
 assert.equal(isGroup('acct-1'),true);
 assert.throws(()=>updateAccount('edit','acct-1',{...accountValues,parentId:'acct-2'}),/فروعه/);
 assert.throws(()=>updateAccount('delete','acct-1'),/الفروع/);
 assert.throws(()=>updateAccount('delete','coa-412'),/حركات مالية/);
 updateAccount('delete','acct-2');
 assert.equal(isGroup('acct-1'),false);
 updateAccount('create',undefined,branch);
 assert.equal(isGroup('acct-1'),true);
 updateAccount('create',undefined,{...branch,code:'9902'});
 updateAccount('delete','acct-4');
 updateAccount('toggle','acct-3');
 assert.equal(isGroup('acct-1'),true);
 assert.ok(!Accounts.rows(Accounts.list(financeBook),{query:'9901'}).length);
 assert.equal(Accounts.rows(Accounts.list(financeBook),{query:'9901',showInactive:true}).length,2);
 const stale=JSON.stringify(getAccount('acct-3'));
 updateAccount('toggle','acct-3');
 assert.throws(()=>Accounts.apply(financeBook,'toggle','acct-3',{},stale),/تغيّر/);
 assert.equal(JSON.stringify(financeBook.events),eventsBefore);
 assert.deepEqual(JSON.parse(JSON.stringify(financeBook)).financeAccounts.length,121);
 location.hash='#accounts';render();
 assert.ok($('main').innerHTML.includes('إضافة حساب'));
 assert.ok(!$('main').innerHTML.includes('>الحالة</th>'));
 assert.match($('main').innerHTML,/aria-label="تعديل الحساب"><svg/);
 handleAccountAction('tree');
 assert.match($('main').innerHTML,/class="account-tree"/);
 assert.ok(!$('main').innerHTML.includes(' open>'));
 rememberAccountBranch({target:{dataset:{accountBranch:'coa-33'},open:true}});
 assert.match(accountTree(),/data-account-branch="coa-33" open>/);
 assert.match(accountTree(),/data-account-branch="coa-337" >/);
 AccountMappingService.set(state,'ElectricityExpense','coa-337001');
 AccountMappingService.set(state,'CashRoot','coa-181001');
 AccountMappingService.set(state,'Capital','coa-212001');
 Books.post(state,'capital','capital',1,{amount:35});
 const electricityExpense=Books.post(state,'expense','electricity',1,{amount:35});
 const electricitySummary=accountTree().split('data-account-branch="coa-337"')[1].split('</summary>')[0];
 assert.equal(electricityExpense.journal[0].creditNative.code,Currencies.base);
 assert.ok(electricitySummary.includes('<bdi>'+fmt(35)+' '+Currencies.label(Currencies.base)+'</bdi> <small>مدين</small>'));
 assert.doesNotMatch(accountTree(),/أرصدة بانتظار ربطها بدليل الحسابات/);
 Books.post(state,'reverse',null,1,{source:electricityExpense.doc});
 assert.doesNotMatch(accountTree(),/أرصدة بانتظار ربطها بدليل الحسابات/);
 handleAccountAction('create','coa-337');
 $('financeAccountCode').value='337003';
 $('financeAccountName').value='الغاز';
 $('financeAccountParent').value='coa-337';
 $('financeAccountGroup').value='profit';
 $('financeAccountType').value='expense';
 $('financeAccountSide').value='debit';
 save();
 assert.equal(read().financeAccounts.find(a=>a.code==='337003').parentId,'coa-337');
 location.hash='#accountReport';render();
 assert.ok($('main').innerHTML.includes('معاينة الطباعة'));
 assert.ok(!$('main').innerHTML.includes('data-account-action="edit"'));
 updateAccountFilter({target:{dataset:{accountFilter:'query'},value:'٣٣٧٠٠٣'}});
 assert.match($('accountResults').innerHTML,/الغاز/);
 assert.doesNotMatch($('accountResults').innerHTML,/فواتير مياه/);
 handleAccountAction('print');
 assert.ok($('document').open);
 assert.match($('paper').innerHTML,/الغاز/);
 $('document').close();
 location.hash='#accountMappings';render();
 assert.match($('main').innerHTML,/إعدادات الربط المحاسبي/);
 assert.ok($('nav').innerHTML.endsWith('التقارير</a>'));
 handleAccountAction('map','CashRoot');
 $('mappingAccount').value='coa-181';
 save();
 assert.equal(read().accountMappings.CashRoot,'coa-181');
 AccountMappingService.set(state,'Capital','coa-212001');
 Books.post(state,'capital','capital',1,{amount:1000000,accountSelections:{CashRoot:'coa-181001'}});
 location.hash='#cash';render();
 assert.match($('main').innerHTML,/إيداع بالصندوق/);
 assert.match($('main').innerHTML,/تحويل بين الصناديق/);
 assert.match($('main').innerHTML,/1,000,000/);
 assert.doesNotMatch(reportsPage(),/data-op="capital"|data-op="transfer"/);
 assert.match(numberField('bill','المبلغ',1000000),/value="1,000,000"/);
 location.hash='#home';render();
 `,ctx);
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
 Catalog.remove(tree,'3');
 assert.equal(Catalog.add(tree,'مجموعة بيع بديلة','','sale'),'3');
 Catalog.remove(tree,'2');
 assert.equal(Catalog.add(tree,'مجموعة بيع جديدة','','sale'),'4');
 Catalog.remove(tree,'4');
 assert.equal(Catalog.add(tree,'باردة','1'),'1.1');
 tree.catalog.raw={name:'سيفين أب',unit:'قطعة',type:'raw',category:'26',code:Catalog.child(tree,'26')};
 tree.catalog.product={name:'سيفين أب',unit:'قطعة',type:'manufactured',category:'1.1',code:Catalog.child(tree,'1.1'),components:{raw:1}};
 assert.equal(tree.catalog.product.code,'1.1.1');assert.equal(tree.catalog.raw.code,'26.1');
 assert.equal(JSON.stringify(Catalog.saleIds(tree)),JSON.stringify(['product']));
 assert.throws(()=>Catalog.remove(tree,'26'));assert.throws(()=>Catalog.remove(tree,'1'));
 Catalog.validateItem(tree,'سيفين أب','1');assert.throws(()=>Catalog.validateItem(tree,'سيفين أب','26'));
 assert.equal(Catalog.add(tree,'فرع ثانٍ','1.1'),'1.1.2');
 Catalog.remove(tree,'1.1.2');
 assert.equal(Catalog.add(tree,'فرع بديل','1.1'),'1.1.2');
 assert.equal(Catalog.child(tree,'1.1'),'1.1.3');
 for(let i=4;i<=25;i++)assert.equal(Catalog.add(tree,'مجموعة '+i,'','sale'),String(i));
 assert.throws(()=>Catalog.add(tree,'تجاوز الحد','','sale'));
 Catalog.remove(tree,'25');
 assert.equal(Catalog.add(tree,'مجموعة البيع الأخيرة','','sale'),'25');
 assert.equal(Catalog.add(tree,'مواد تنظيف','','stock'),'27');
 Catalog.remove(tree,'27');
 assert.equal(Catalog.add(tree,'مستلزمات','','stock'),'27');
 assert.equal(Catalog.add(tree,'مواد أخرى','','stock'),'28');
 Catalog.remove(tree,'27');
 assert.equal(Catalog.add(tree,'بديل المخزون','','stock'),'27');
 assert.equal(Catalog.add(tree,'داخل المخزون','26'),'26.2');
 assert.equal(Catalog.add(tree,'مجموعة مخزنية ثالثة','26'),'26.3');
 delete tree.catalog.raw;
 assert.equal(Catalog.child(tree,'26'),'26.1');
 Catalog.remove(tree,'26.2');
 tree.catalog.archived={code:'26.1',category:'26',archived:true};
 assert.equal(Catalog.add(tree,'بديل داخل المخزون','26'),'26.2');
 tree.catalog.product.barcode=Catalog.validateBarcode(tree,' 000123 ');
 assert.equal(Catalog.findByBarcode(tree,'000123'),'product');
 assert.equal(Catalog.findByBarcode(tree,'123'),undefined);
 assert.throws(()=>Catalog.validateBarcode(tree,'000123'),/مسجّل لصنف آخر/);
 assert.equal(Catalog.validateBarcode(tree,'000123','product'),'000123');
 tree.catalog.product.archived=true;
 assert.equal(Catalog.findByBarcode(tree,'000123'),undefined);
 const legacy=Catalog.init({catalog:{a:{name:'خبز',type:'raw'},b:{name:'عصير',type:'ready'}}});
 assert.equal(legacy.catalog.a.category,'26');assert.equal(legacy.catalog.b.category,'1');assert.equal(Catalog.init(legacy).catalog.a.code,'26.1');
 `,ctx);
 if(role==='admin')vm.runInContext(`{
 const book=Books.fresh();
 const rawGroup=Catalog.add(book,'مواد','','stock');
 const saleGroup=Catalog.add(book,'منتجات','','sale');
 const component=createPurchaseItem(book,{name:'مادة',unit:'قطعة',category:rawGroup});
 mode='addItem';
 const fields=$('fields'), query=fields.querySelectorAll;
 fields.querySelectorAll=()=>[{dataset:{component}}];
 $('qty-'+component).value='1';
 $('itemName').value='صنف بلا سعر';
 $('itemUnit').value='قطعة';
 $('itemType').value='manufactured';
 $('itemCategory').value=saleGroup;
 $('itemSell').value='';
 $('itemBarcode').value='001234';
 $('itemProductionMode').value='auto';
 assert.doesNotMatch(newMoneyField('itemSell','سعر',null,{required:false}),/ required[ >]/);
 saveSpecial(book);
 const id=Catalog.findByBarcode(book,'001234');
 assert.ok(id);
 assert.equal(book.prices[id],null);
 applyManagement(book,'edit',id,{...book.catalog[id],barcode:'007890'});
 assert.equal(Catalog.findByBarcode(book,'007890'),id);
 applyManagement(book,'edit',id,{...book.catalog[id],barcode:''});
 assert.equal(Catalog.findByBarcode(book,'007890'),undefined);
 fields.querySelectorAll=query;
 }`,ctx);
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
 assert.equal(Books.saleAvailable(direct,'sandwich'),0);
 assert.throws(()=>Books.post(direct,'sale','sandwich',2),/رصيد المنتج الجاهز/);
 const beforeShortage=JSON.stringify(direct);
 assert.throws(()=>Books.post(direct,'prep','sandwich',9),/المواد الأولية غير كافية/);
 assert.equal(JSON.stringify(direct),beforeShortage);
 const batch=Books.post(direct,'prep','sandwich',2);assert.equal(direct.stock.sandwich,2);assert.equal(direct.stock.cheese,400);assert.equal(direct.stock.bread,6);
 assert.equal(Books.saleAvailable(direct,'sandwich'),2);
 assert.throws(()=>Books.post(direct,'sale','sandwich',3),/رصيد المنتج الجاهز/);
 const meal=Books.post(direct,'sale','sandwich',2);assert.equal(direct.stock.sandwich,0);assert.equal(direct.stock.cheese,400);assert.equal(direct.stock.bread,6);assert.equal(meal.cogs,24000);
 applyManagement(direct,'void',meal.doc,{});assert.equal(direct.stock.sandwich,2);
 if(!isPos){applyManagement(direct,'void',batch.doc,{});assert.equal(direct.stock.cheese,500);assert.equal(direct.stock.bread,8);}
 const revised=applyManagement(direct,'correct',receipt.doc,{item:'drink',qty:4,value:160,payment:'cash'});assert.equal(direct.stock.soda,46);assert.equal(revised.amount,64000);assert.equal(direct.prices.drink,150);
 applyManagement(direct,'void',revised.doc,{});assert.equal(direct.stock.soda,50);
 Books.post(direct,'prep','drink',2);assert.equal(direct.stock.soda,48);assert.equal(Books.saleAvailable(direct,'drink'),50);
 Books.post(direct,'sale','drink',3);assert.equal(direct.stock.drink,0);assert.equal(direct.stock.soda,47);
 assert.equal(Books.report(direct).balance.inventory,Object.values(direct.value).reduce((a,b)=>a+b,0));
 if(isPos){assert.equal(allows('prep'),false);state=direct;assert.ok(!posPage().includes('تصنيع'));}
 else {state=direct;const html=componentFields({soda:1,bread:1});assert.ok(html.includes('componentRoot'));assert.ok(html.includes('data-stock-root="26"'));assert.ok(html.includes('data-stock-root="27"'));assert.equal(allows('prep'),true);assert.equal(selectable('prep','sandwich'),true);assert.equal(selectable('prep','drink'),false);assert.match(productionPage(),/أمر جديد/);}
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
 if(role==='admin')vm.runInContext(`{
 const ledger=Catalog.init({...Books.empty({}),catalog:{},accountMappings:{}});
 const group=Catalog.add(ledger,'مواد','','stock');
 const material=createPurchaseItem(ledger,{name:'مادة أولية',unit:'قطعة',category:group});
 const newItems={quick:{name:'مادة إضافية',unit:'قطعة',category:group}};
 AccountMappingService.set(ledger,'RawMaterialInventory','coa-131');
 AccountMappingService.set(ledger,'CashRoot','coa-181');
 AccountMappingService.set(ledger,'AccountsPayable','coa-261');
 AccountMappingService.set(ledger,'Capital','coa-212001');
 const funding=Books.post(ledger,'capital','capital',1,{amount:500000,accountSelections:{CashRoot:'coa-181001'}});
 const mixed={rows:[{id:material,q:'3',cost:'250,000'},{id:'quick',q:'1',cost:'250,000'}],newItems,payment:'mixed',
   cashPaid:'500,000',accountSelections:{CashRoot:'coa-181001'}};
 const before=JSON.stringify(ledger);
 for(const cashPaid of ['', '0', '1,000,000', '1,000,001', '99.001']){
   assert.throws(()=>postPurchaseDraft(ledger,{...mixed,cashPaid}));
   assert.equal(JSON.stringify(ledger),before);
 }
 assert.throws(()=>postPurchaseDraft(ledger,{...mixed,accountSelections:{}}),/اختر حساباً/);
 assert.equal(JSON.stringify(ledger),before);
 const invoice=postPurchaseDraft(ledger,mixed);
 assert.equal(invoice.amount,100000000);assert.equal(invoice.cashPaid,50000000);
 assert.equal(ledger.events.length,2);assert.equal(ledger.stock[material],3);assert.equal(ledger.lots.length,2);
 assert.equal(invoice.journal.map(line=>line.debitAccountId).join(','),'coa-131,coa-131');
 assert.equal(invoice.journal.map(line=>line.creditAccountId).join(','),'coa-181001,coa-261');
 assert.equal(invoice.journal.map(line=>line.amount).join(','),'50000000,50000000');
 const roles=AccountMappingService.operationRoles(ledger,'receive',material,3,'mixed');
 assert.equal(roles.join(','),'RawMaterialInventory,CashRoot,AccountsPayable');
 const stored=JSON.stringify(ledger);
 const correctedRows=invoice.purchaseRows.map(row=>({...row,q:String(row.q),cost:String(row.cost)}));
 const correction={...mixed,corrects:invoice.doc,rows:correctedRows,newItems:{}};
 assert.throws(()=>postPurchaseDraft(ledger,{...correction,cashPaid:'2,000,000'}));
 assert.equal(JSON.stringify(ledger),stored);
 const replacement=postPurchaseDraft(ledger,{...correction,cashPaid:'250,000'});
 const balances=Books.report(ledger).accountBalance;
 assert.equal(balances['coa-131'],100000000);assert.equal(balances['coa-181001'],25000000);assert.equal(balances['coa-261'],-75000000);
 assert.equal(cashText(replacement),'نقداً وعلى الحساب');
 const reversal=applyManagement(ledger,'void',replacement.doc,{});
 assert.equal(reversal.cashPaid,replacement.cashPaid);assert.equal(ledger.stock[material],0);
 applyManagement(ledger,'void',funding.doc,{});
 assert.ok(Object.values(Books.report(ledger).accountBalance).every(value=>value===0));
 }`,ctx);
 console.log(role+' passed (accounting CRUD + hierarchical catalog)');
}
