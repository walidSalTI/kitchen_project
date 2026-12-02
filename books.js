// Shared inventory valuation, financial posting and reporting for administration and POS.
const BOOK_STORAGE_KEY = 'maqsaf-workbench-v7';
const Books = (() => {
  const accounts = {cash:'الصندوق', ar:'العملاء', inventory:'المخزون', ap:'الموردون', capital:'رأس المال والأرصدة الافتتاحية', sales:'إيراد المبيعات', cogs:'تكلفة البضاعة المباعة', electricity:'الكهرباء', gas:'الغاز', admin:'مصاريف إدارية', other:'مصاريف تشغيل أخرى', waste:'تكلفة التالف'};
  const categories=['electricity','gas','admin','other'];
  const zeros=()=>Object.fromEntries(Object.keys(items).map(k=>[k,0]));
  const cents=v=>Math.round((v+Number.EPSILON)*100);
  function check(ok,msg){if(!ok)throw Error(msg)}
  function money(v,max=1e10){check(Number.isFinite(v)&&v>=0&&v<=max&&Math.abs(v*100-Math.round(v*100))<0.0001,'أدخل مبلغاً صالحاً بمنزلتين عشريتين كحد أقصى.');return v}
  function empty(recipes){
    return {version:3,stock:zeros(),value:zeros(),avg:zeros(),prices:Object.fromEntries(Object.keys(items).map(k=>[k,null])),lots:[],events:[],pending:{},recipes,
      policy:{kind:'markup',rate:25,step:0.01,loss:'warn'}};
  }
  function fresh(){
    return Catalog.init({...empty({}),version:6,catalog:{},accountMappings:{},defaultCurrency:Currencies.base});
  }
  function setPolicy(s,p){
    check(['markup','margin'].includes(p.kind)&&Number.isFinite(p.rate)&&p.rate>=0&&p.rate<=10000&&(p.kind!=='margin'||p.rate<100),'الهامش يجب أن يكون أقل من ١٠٠٪ ونسبة الإضافة غير سالبة.');
    check(money(p.step)>0&&['warn','block'].includes(p.loss),'تحقّق من التقريب وسياسة الخسارة.');
    s.policy={...p};
  }
  function beforeRounding(avg,p){
    return p.kind==='margin'?avg/(1-p.rate/100):avg*(1+p.rate/100);
  }
  function suggest(avg,p){
    if(avg==null)return null;
    const raw=beforeRounding(avg,p);
    return cents(Math.ceil(raw/p.step-1e-10)*p.step)/100;
  }
  function averageCost(s,item) {
    if (s.catalog?.[item]?.type === 'manufactured') return Ledger.manufacturedCost(s,item);
    return s.pending?.[item] ? null : (s.avg?.[item] ?? null);
  }
  function productionQuote(s,item,quantity){
    check(s.catalog?.[item]?.type==='manufactured','اختر مادة مصنّعة مسجّلة في المخزون.');
    check(Number.isSafeInteger(quantity)&&quantity>0&&quantity<=1000000,'أدخل عدد وحدات تصنيع صحيحاً أكبر من صفر.');
    const parts=Object.entries(s.catalog[item].components||{});
    check(parts.length>0,'هذه المادة ليس لها تركيبة. حدّد مكوّناتها من إدارة المخزون.');
    const lines=[];let estimated=0, missingCost=false, enough=true;
    for(const [id,units] of parts){
      check(s.catalog?.[id]?.type==='raw'&&!s.catalog[id].archived&&Catalog.isStock(s,id),'التركيبة تحتوي مكوّناً غير صالح؛ اختر مواد أولية نشطة.');
      const needed=Ledger.qround(Number(units)*quantity);
      check(Ledger.validQuantity(Number(units))&&Ledger.validQuantity(needed),'كمية المكوّن غير صالحة أو تتجاوز دقة المخزون.');
      const available=s.stock[id]||0;
      const cost=averageCost(s,id);
      if(s.pending?.[id] || cost===null)missingCost=true;
      if(available+1e-7<needed)enough=false;
      estimated+=cost===null?0:needed*cost;
      lines.push({id,name:s.catalog[id].name,unit:s.catalog[id].unit,needed,available,cost,shortage:Math.max(0,Ledger.qround(needed-available))});
    }
    return {lines,estimated:missingCost?null:Math.round((estimated+Number.EPSILON)*100)/100,enough,missingCost};
  }
  // Only one-for-one direct-sale products can draw from raw stock at checkout.
  function saleAvailable(s,item){
    const product=s.catalog?.[item];
    if(!product||product.archived||!Catalog.isSale(s,item))return 0;
    const own=s.pending?.[item]?0:Math.floor(s.stock[item]||0);
    if(product.type!=='manufactured'||Catalog.requiresProduction(s,item))return own;
    const parts=Object.entries(product.components||{});
    if(!parts.length)return own;
    let possible=Infinity;
    for(const [id,units] of parts){
      if(!Ledger.validQuantity(units)||s.catalog?.[id]?.type!=='raw'||!Catalog.isStock(s,id)||s.catalog[id].archived||s.pending?.[id])return own;
      possible=Math.min(possible,Math.floor(((s.stock[id]||0)+1e-8)/units));
    }
    return own+Math.max(0,possible);
  }
  function saleUnitCost(s,item,q=1){
    const own=s.pending?.[item]?0:Math.min(q,Math.floor(s.stock[item]||0));
    if(s.catalog?.[item]?.type!=='manufactured'||Catalog.requiresProduction(s,item)||own===q)return s.avg[item]??null;
    const recipe=Ledger.manufacturedCost(s,item);
    return recipe===null?null:(own*(s.avg[item]||0)+(q-own)*recipe)/q;
  }
  function loss(s,item,price,approved,actualCost=averageCost(s,item)){
    const avg = actualCost;
    if(avg!==null&&price<avg-1e-10){
      check(s.policy.loss!=='block','سياسة التسعير تمنع سعراً أقل من متوسط التكلفة.');
      check(approved,'أكّد التحذير قبل اعتماد السعر الخاسر.');
    }
  }
  function setPrice(s,item,value,approved=false){
    if(s.catalog?.[item]?.category)check(Catalog.isSale(s,item),'المواد المخزنية لا تملك سعر مبيع.');
    money(value);loss(s,item,value,approved);s.prices[item]=value;
  }
  function post(s,op,item,q,o={}){
    const e={doc:'INV-'+String(s.events.length+1).padStart(4,'0'),op,id:item,q,at:o.at??Date.now(),status:'posted',lines:[],delta:{},values:{},journal:[],payment:o.payment??'cash',amount:0};
    const cash=e.payment==='cash';
    const mixed=op==='receive'&&e.payment==='mixed';
    check(cash||e.payment==='credit'||mixed,'طريقة الدفع غير صالحة.');
    const selectedAccounts=o.accountSelections||{};
    const mapping=AccountMappingService;
    if(s.accountMappings)e.accountSelections={};
    const rates=Currencies.snapshot(s,o.fx);
    if(Object.keys(rates).length)e.fx=rates;
    const base=Currencies.base;
    const native=(code,amount)=>({code,amount});
    const cashAccount=(role,id=selectedAccounts[role])=>{
      const account=mapping.resolve(s,role,id);
      check(!o.cashCodes?.[role]||o.cashCodes[role]===Currencies.cash(s,account.id),'تغيّرت عملة الصندوق. راجع المبلغ وحاول مجدداً.');
      return account.id;
    };
    const convert=(amount,from,to=base)=>Currencies.convert(amount,from,to,rates);
    function entry(dr,cr,amount,debitRole=mapping.ledgerRoles[dr],creditRole=mapping.ledgerRoles[cr],options={}){
      check(Number.isSafeInteger(amount)&&amount>=0,'المبلغ يتجاوز النطاق المتاح.');
      if(!amount&&s.accountMappings)return;
      const line=mapping.entry(s,{...selectedAccounts,...options.selections},dr,cr,amount,debitRole,creditRole);
      if(options.debitNative)line.debitNative=options.debitNative;
      if(options.creditNative)line.creditNative=options.creditNative;
      if(line.debitAccountId){
        e.accountSelections[debitRole]=line.debitAccountId;
        e.accountSelections[creditRole]=line.creditAccountId;
      }
      e.journal.push(line);
    }
    function allocations(total,legacyPaid){
      if(!s.accountMappings)return [{baseAmount:legacyPaid??total}];
      const rows=o.cashPayments;
      if(rows===undefined){
        if(!(legacyPaid??total))return [];
        const id=cashAccount('CashRoot'),code=Currencies.cash(s,id),baseAmount=legacyPaid??total;
        return [{id,code,amount:convert(baseAmount,base,code),baseAmount}];
      }
      check(Array.isArray(rows)&&rows.length>0,'اختر صندوقاً واحداً على الأقل.');
      const seen=new Set();
      return rows.map(row=>{
        const id=cashAccount('CashRoot',row.id),code=Currencies.cash(s,id);
        check(!row.code||row.code===code,'تغيّرت عملة الصندوق. راجع المبلغ وحاول مجدداً.');
        check(!seen.has(id),'اختر صندوقاً مختلفاً لكل دفعة.');seen.add(id);
        if(rows.length===1&&cash&&row.amount==null)
          return {id,code,amount:convert(total,base,code),baseAmount:total};
        const amount=cents(money(row.amount));
        check(amount>0,'أدخل مبلغاً موجباً لكل صندوق.');
        return {id,code,amount,baseAmount:convert(amount,code)};
      });
    }
    function priced(k){check(!Object.hasOwn(s.pending,k),'سجّل التقييم الافتتاحي لهذا الصنف من صفحة التسعير أولاً.')}
    function addLine(k,dir,lot,count,cost,sell,value){
      e.lines.push({item:k,dir,lot,q:count,cost,sell,quantity:count,unit_cost:cost,unit_price:sell,value});
      e.delta[k]=(e.delta[k]||0)+dir*count;e.values[k]=(e.values[k]||0)+dir*value;
    }
    // Reserve shared ingredients and FIFO lots across lines before committing the invoice.
    const working=op==='sale'&&o.saleRows?{...s,stock:{...s.stock},value:{...s.value},lots:s.lots.map(l=>({...l}))}:s;
    function issue(k,n,selected){
      priced(k);const alloc=Ledger.plan(working,k,n,selected);
      const cost=s.avg[k], total=Math.max(0,Math.min(working.value[k], working.value[k]-(Math.abs(n-working.stock[k])<1e-7?0:cents(Ledger.qround(working.stock[k]-n)*cost))));
      let remaining=total;
      alloc.forEach((l,i)=>{
        const part=i===alloc.length-1?remaining:Math.min(remaining,cents(l.q*cost));remaining-=part;
        addLine(k,-1,l.lot,l.q,cost,s.prices[k],part);
        if(working!==s){const lot=working.lots.find(b=>b.code===l.lot);lot.left=Ledger.qround(lot.left-l.q);}
      });
      if(working!==s){
        working.stock[k]=Ledger.qround(working.stock[k]-n);
        working.value[k]-=total;
      }
      return total;
    }
    function intake(k,n,cost,value){
      priced(k);addLine(k,1,'LOT-'+String(s.lots.length+1+e.lines.filter(l=>l.dir===1).length).padStart(4,'0'),n,cost,s.prices[k],value);
    }
    if(['receive','sale','waste','prep'].includes(op)){
      check(!s.catalog?.[item]?.archived,'الصنف مؤرشف.');
      check(Object.hasOwn(s.stock,item)&&Number.isSafeInteger(q)&&q>0,'أدخل كمية صحيحة موجبة.');
    }
    if(['sale','prep'].includes(op)&&s.catalog?.[item]?.category)check(Catalog.isSale(s,item),'الصنف غير مخصص لنقطة البيع.');
    if(op==='receive'){
      const rows=o.rows??[{id:item,q,cost:o.cost}];
      check(Array.isArray(rows)&&rows.length>0,'أضف مادة واحدة على الأقل.');
      const invoiceCurrency=o.invoiceCurrency||s.defaultCurrency||base;
      check(Object.hasOwn(Currencies.list(s),invoiceCurrency),'اختر عملة فاتورة موجودة.');
      if(o.invoiceCurrency||s.defaultCurrency)e.invoiceCurrency=invoiceCurrency;
      const used=new Set();
      let invoiceTotal=0;
      for(const row of rows){
        const k=row.id;
        check(s.catalog?.[k]?.type==='raw'&&!s.catalog[k].archived&&Catalog.isStock(s,k),'اختر مادة مخزنية نشطة.');
        check(!used.has(k),'لا تكرر المادة في الفاتورة؛ عدّل كمية السطر الموجود.');used.add(k);
        check(Object.hasOwn(s.stock,k)&&Number.isSafeInteger(row.q)&&row.q>0,'أدخل كمية صحيحة موجبة لكل مادة.');
        const cost=money(row.cost), rowTotal=cents(row.q*cost);
        invoiceTotal+=rowTotal;
        check(Number.isSafeInteger(invoiceTotal),'المبلغ يتجاوز النطاق المتاح.');
        const value=convert(invoiceTotal,invoiceCurrency)-e.amount;
        check(Number.isSafeInteger(value)&&Number.isSafeInteger(e.amount+value),'المبلغ يتجاوز النطاق المتاح.');
        e.amount+=value;intake(k,row.q,value/100/row.q,value);
      }
      e.id=rows[0].id;e.q=rows[0].q;
      if(o.rows)e.purchaseRows=rows.map(r=>({id:r.id,q:r.q,cost:r.cost}));
      if(e.invoiceCurrency)e.invoiceTotal=invoiceTotal;
      const legacyPaid=mixed&&o.cashPayments===undefined?cents(money(o.cashPaid,Number.MAX_SAFE_INTEGER/100)):undefined;
      const payments=cash||mixed?allocations(e.amount,legacyPaid):[];
      const paid=payments.reduce((sum,p)=>sum+p.baseAmount,0);
      check(paid<=e.amount,'مجموع الدفعات بعد التحويل أكبر من إجمالي الفاتورة. خفّض إحدى الدفعات.');
      if(cash)check(paid===e.amount,'الدفعات أقل من الإجمالي. أكمل الدفع أو اختر «نقداً وعلى الحساب».');
      if(mixed){
        check(paid>0,'أدخل دفعة نقدية موجبة.');
        check(paid<e.amount,'الدفعات تغطي كامل الفاتورة. اختر الدفع نقداً.');
        e.cashPaid=paid;
      }
      if(payments.some(p=>p.id))e.cashPayments=payments;
      for(const p of payments)entry('inventory','cash',p.baseAmount,'RawMaterialInventory','CashRoot',{
        selections:{CashRoot:p.id},creditNative:p.code?native(p.code,p.amount):undefined
      });
      if(!cash){
        const due=e.amount-paid;
        entry('inventory','ap',due,'RawMaterialInventory','AccountsPayable',{
          creditNative:invoiceCurrency!==base?native(invoiceCurrency,paid?convert(due,base,invoiceCurrency):invoiceTotal):undefined
        });
      }
    }else if(op==='prep'){
      const quote=productionQuote(s,item,q);
      check(!quote.missingCost,'تكلفة أحد المكونات غير مسجّلة؛ راجع مسؤول المخزون.');
      check(quote.enough,'المواد الأولية غير كافية: '+quote.lines.filter(l=>l.shortage>0).map(l=>l.name+' (ناقص '+l.shortage+' '+l.unit+')').join('، '));
      let consumed=0;
      // Consume FIFO lots, but book consumption using each item's moving average.
      for(const line of quote.lines) consumed+=issue(line.id,line.needed);
      e.amount=consumed;
      e.recipe=Object.fromEntries(quote.lines.map(l=>[l.id,l.needed]));
      e.productionUnitCost=consumed/100/q;
      intake(item,q,e.productionUnitCost,consumed);
      if(s.accountMappings)entry('inventory','inventory',consumed,'FinishedGoodsInventory','RawMaterialInventory');
    }else if(op==='sale'){
      const rows=o.saleRows??[{id:item,q}];
      check(Array.isArray(rows)&&rows.length,'السلة فارغة.');
      if(o.saleRows)e.saleRows=[];
      e.cogs=0;
      const used=new Set();
      for(const row of rows){
        const {id:item,q}=row;
        check(!used.has(item)&&Object.hasOwn(s.stock,item)&&!s.catalog?.[item]?.archived&&(!s.catalog?.[item]?.category||Catalog.isSale(s,item)),'صنف البيع غير متاح أو مكرر.');
        check(Number.isSafeInteger(q)&&q>0,'أدخل كمية صحيحة موجبة.');
        used.add(item);
        const price=row.price??s.prices[item];check(price!=null,'حدّد سعر مبيع للصنف من صفحة التسعير.');
        money(price);
        let cost=0;
        if(s.catalog?.[item]?.type==='manufactured'){
          check(q<=saleAvailable(working,item),Catalog.requiresProduction(s,item)?'رصيد المنتج الجاهز غير كافٍ للبيع: '+s.catalog[item].name:'الكمية المتاحة للبيع غير كافية: '+s.catalog[item].name);
          const own=s.pending?.[item]?0:Math.min(q,Math.floor(working.stock[item]||0));
          cost=own?issue(item,own):0;
          const remaining=q-own;
          if(remaining){
            const quote=productionQuote(working,item,remaining);
            check(quote.enough&&!quote.missingCost,'المخزون أو تقييمه غير كافٍ للبيع.');
            for(const line of quote.lines)cost+=issue(line.id,line.needed);
            e.recipe??={};
            for(const line of quote.lines)e.recipe[line.id]=Ledger.qround((e.recipe[line.id]||0)+line.needed);
          }
          loss(s,item,price,o.approved,cost/100/q);
        }else{loss(s,item,price,o.approved);cost=issue(item,q,o.selected);}
        e.cogs+=cost;
        e.amount+=cents(price*q);
        if(o.saleRows)e.saleRows.push({id:item,q,price,name:s.catalog[item].name,unit:s.catalog[item].unit});
        else e.saleUnitPrice=price;
      }
      check(Number.isSafeInteger(e.amount),'إجمالي الفاتورة يتجاوز النطاق المتاح.');
      if(cash){
        const payments=allocations(e.amount),paid=payments.reduce((sum,p)=>sum+p.baseAmount,0);
        check(paid===e.amount,'مجموع الدفعات بعد التحويل لازم يساوي إجمالي البيع بالليرة.');
        if(payments.some(p=>p.id))e.cashPayments=payments;
        for(const p of payments)entry('cash','sales',p.baseAmount,'CashRoot','SalesRevenue',{
          selections:{CashRoot:p.id},debitNative:p.code?native(p.code,p.amount):undefined
        });
      }else entry('ar','sales',e.amount);
      if(s.accountMappings){
        const costByRole = {};
        for(const row of e.lines){
          const role=mapping.inventoryRole(s.catalog[row.item]?.type);
          costByRole[role]=(costByRole[role]||0)+row.value;
        }
        for(const [role,cost] of Object.entries(costByRole))entry('cogs','inventory',cost,'CostOfGoodsSold',role);
      }else entry('cogs','inventory',e.cogs);
    }else if(op==='waste'){
      e.amount=issue(item,q,o.selected);entry('waste','inventory',e.amount,'InventoryLoss',mapping.inventoryRole(s.catalog[item]?.type));
    }else if(['expense','capital','transfer'].includes(op)){
      check(money(o.amount)>0,'أدخل مبلغاً أكبر من صفر.');e.amount=cents(o.amount);
      if(op==='expense')check(categories.includes(item),'اختر نوع المصروف.');
      if((op==='capital'||op==='expense'&&cash)&&s.accountMappings){
        const id=cashAccount('CashRoot'),code=Currencies.cash(s,id),amount=e.amount;
        e.amount=convert(amount,code);
        if(op==='capital')entry('cash','capital',e.amount,'CashRoot','Capital',{debitNative:native(code,amount)});
        else entry(item,'cash',e.amount,mapping.ledgerRoles[item],'CashRoot',{creditNative:native(code,amount)});
      }else if(op==='capital')entry('cash','capital',e.amount);
      else if(op==='expense')entry(item,cash?'cash':'ap',e.amount);
      else {
        check(s.accountMappings,'أعد فتح الواجهة لتفعيل الربط المحاسبي.');
        const source=cashAccount('CashRoot'), destination=cashAccount('CashDestination');
        const from=Currencies.cash(s,source),to=Currencies.cash(s,destination);
        const entered=o.amountCurrency??from;
        const sent=convert(e.amount,entered,from);
        const received=convert(e.amount,entered,to);
        e.amount=convert(e.amount,entered);
        e.transfer={source,destination,sent:native(from,sent),received:native(to,received)};
        entry('cash','cash',e.amount,'CashDestination','CashRoot',{debitNative:e.transfer.received,creditNative:e.transfer.sent});
      }
      if(op!=='expense'){
        const description=String(o.description??'').trim();
        check(description.length<=240,'البيان يجب ألا يتجاوز ٢٤٠ حرفاً.');
        e.description=description;
        if(o.date){
          const at=new Date(o.date+'T12:00:00');
          check(/^\d{4}-\d{2}-\d{2}$/.test(o.date)&&Number.isFinite(at.getTime())&&
            [at.getFullYear(),String(at.getMonth()+1).padStart(2,'0'),String(at.getDate()).padStart(2,'0')].join('-')===o.date,'أدخل تاريخاً صحيحاً.');
          e.at=at.getTime();
        }
      }
    }else if(op==='opening'){
      check(Object.hasOwn(s.pending,item),'التقييم الافتتاحي مسجّل مسبقاً.');
      const cost=o.cost;check(Number.isFinite(cost)&&cost>=0,'أدخل تكلفة افتتاحية صالحة.');
      e.amount=cents(s.stock[item]*cost);e.openingQty=s.stock[item];e.openingCost=cost;e.values[item]=e.amount;
      entry('inventory','capital',e.amount,mapping.inventoryRole(s.catalog[item]?.type));
    }else if(op==='reverse'){
      const src=s.events.find(d=>d.doc===o.source);
      check(src?.status==='posted'&&src.op!=='reverse'&&!s.events.some(d=>d.source===src.doc),'لا يمكن عكس هذا المستند.');
      // Unwind dependent stock movements before reversing their receipt or production.
      if(['receive','prep','opening'].includes(src.op)){
        const touched=Object.keys(src.values);
        const later=s.events.slice(s.events.indexOf(src)+1);
        const reversed=new Set(later.map(d=>d.source).filter(Boolean));
        check(!later.some(d=>d.op!=='reverse'&&!reversed.has(d.doc)&&Object.keys(d.values||{}).some(k=>touched.includes(k))),'اعكس الحركات اللاحقة على الصنف أولاً للحفاظ على تقييم المخزون.');
      }
      if(src.op==='opening'){e.openingUndo=true;e.openingQty=src.openingQty;e.values[src.id]=-src.amount}
      e.source=src.doc;e.id=src.id;e.q=src.q;e.amount=src.amount;e.payment=src.payment;
      if(src.payment==='mixed')e.cashPaid=src.cashPaid;
      if(src.saleRows)e.saleRows=src.saleRows.map(r=>({...r}));
      if(src.purchaseRows)e.purchaseRows=src.purchaseRows.map(r=>({...r}));
      if(src.fx)e.fx=src.fx;
      e.journal=src.journal.map(line=>mapping.reverse(s,line));
      for(const l of src.lines)addLine(l.item,-l.dir,l.lot,l.q,l.cost,l.sell,l.value);
    }else throw Error('نوع حركة غير معروف.');
    Currencies.checkCashFunds(s,e);
    for(const [k,d] of Object.entries(e.values)){
      const quantity=s.stock[k]+(e.delta[k]||0), value=s.value[k]+d;
      check(Number.isFinite(quantity)&&quantity>=-1e-7&&Number.isSafeInteger(value)&&value>=0&&(quantity>1e-7||value===0),'الرصيد أو القيمة لا يسمحان بترحيل الحركة.');
    }
    for(const l of e.lines){
      const lot=s.lots.find(b=>b.code===l.lot);
      check(!lot||lot.left+l.dir*l.q>=-1e-7,'رصيد الدفعة لا يكفي لعكس الحركة.');
    }
    for(const l of e.lines){
      const lot=s.lots.find(b=>b.code===l.lot);
      if(lot)lot.left=Ledger.qround(lot.left+l.dir*l.q);
      else s.lots.push({code:l.lot,item:l.item,received:l.q,left:l.q,cost:l.cost,sell:l.sell,doc:e.doc,at:e.at});
    }
    e.avcoAfter={};
    for(const [k,d] of Object.entries(e.values)){
      const qty=e.delta[k]||0;
      s.lastAvg??={};
      if(s.stock[k]>1e-7&&!s.pending?.[k])s.lastAvg[k]=s.avg[k];
      s.stock[k]=Ledger.qround(s.stock[k]+qty);s.value[k]+=d;
      if(s.stock[k]===0)s.avg[k]=0;
      else if(qty>0||op==='opening'||op==='reverse')s.avg[k]=s.value[k]/100/s.stock[k];
      if(s.stock[k]>0&&!s.pending?.[k])s.lastAvg[k]=s.avg[k];
      e.avcoAfter[k]=s.avg[k];
    }
    if(op==='receive'&&!e.purchaseRows)e.suggestedPrice=suggest(averageCost(s,item),s.policy);
    if(op==='opening')delete s.pending[item];
    if(e.openingUndo)s.pending[e.id]=true;
    s.events.push(e);return e;
  }
  function migrate(v2){
    const s=empty(v2.recipes);s.stock={...v2.stock};s.lots=v2.lots;s.events=v2.events;
    for(const k of Object.keys(s.stock)){
      const all=s.lots.filter(l=>l.item===k),live=all.filter(l=>l.left);
      s.prices[k]=all.filter(l=>l.sell!==null).at(-1)?.sell??null;
      if(!s.stock[k])continue;
      s.pending[k]=true;
      if(live.every(l=>l.cost!==null))post(s,'opening',k,s.stock[k],{cost:live.reduce((a,l)=>a+l.left*l.cost,0)/s.stock[k]});
    }
    return s;
  }
  function report(s,from=-Infinity,to=Infinity){
    const balance=Object.fromEntries(Object.keys(accounts).map(k=>[k,0]));
    const period={...balance}, legacyBalance={...balance}, accountBalance={}, accountMovement={}, quantities=zeros(), values=zeros(), movements=[], entries=[];
    let purchases=0,opening=0,beginning=0;
    for(const e of s.events){
      if(e.status!=='posted'||e.at>to)continue;
      const inside=e.at>=from;
      for(const j of e.journal){
        balance[j.dr]+=j.amount;balance[j.cr]-=j.amount;
        if(j.debitAccountId){
          accountBalance[j.debitAccountId]=(accountBalance[j.debitAccountId]||0)+j.amount;
          accountBalance[j.creditAccountId]=(accountBalance[j.creditAccountId]||0)-j.amount;
          if(inside){
            const debit=accountMovement[j.debitAccountId]??={dr:0,cr:0};
            const credit=accountMovement[j.creditAccountId]??={dr:0,cr:0};
            debit.dr+=j.amount;credit.cr+=j.amount;
          }
        }else{
          legacyBalance[j.dr]+=j.amount;legacyBalance[j.cr]-=j.amount;
        }
        if(inside){period[j.dr]+=j.amount;period[j.cr]-=j.amount;entries.push({...j,e})}
        else beginning+=((j.dr==='inventory')-(j.cr==='inventory'))*j.amount;
      }
      for(const [k,v] of Object.entries(e.values))values[k]+=v;
      for(const [k,q] of Object.entries(e.delta))quantities[k]+=q;
      if(e.op==='opening')quantities[e.id]+=e.openingQty;
      if(e.openingUndo)quantities[e.id]-=e.openingQty;
      if(!inside)continue;
      movements.push(e);
      if(e.op==='receive')purchases+=e.amount;
      if(e.op==='reverse'&&s.events.find(d=>d.doc===e.source)?.op==='receive')purchases-=e.amount;
      if(e.op==='opening')opening+=e.amount;
      if(e.openingUndo)opening-=e.amount;
    }
    const costs=b=>categories.reduce((n,k)=>n+b[k],b.waste);
    const gross=-period.sales-period.cogs,net=gross-costs(period);
    const assets=balance.cash+balance.ar+balance.inventory, liabilities=-balance.ap, equity=-balance.capital-balance.sales-balance.cogs-costs(balance);
    const inventoryDiff=beginning+opening+purchases-period.cogs-period.waste-balance.inventory;
    return {balance,legacyBalance,accountBalance,accountMovement,period,quantities,values,movements,entries,purchases,opening,beginning,gross,net,expenses:costs(period),assets,liabilities,equity,inventoryDiff};
  }
  function sample(recipes){
    const s=empty(recipes);setPrice(s,'bread',100);
    post(s,'capital','capital',1,{amount:10000});post(s,'receive','bread',100,{cost:50});
    post(s,'sale','bread',20);post(s,'receive','bread',80,{cost:75,payment:'credit'});
    setPrice(s,'bread',125);post(s,'sale','bread',40,{payment:'credit'});
    post(s,'expense','electricity',1,{amount:300});post(s,'expense','gas',1,{amount:150,payment:'credit'});return s;
  }
  return {accounts,categories,empty,fresh,setPolicy,beforeRounding,suggest,averageCost,productionQuote,saleAvailable,saleUnitCost,setPrice,post,migrate,report,sample,cents};
})();
