const Currencies = (() => {
  const base = 'SYP';
  const defaults = {
    SYP: { name:'ليرة سورية', color:'#14b8a6' },
    USD: { name:'دولار أمريكي', color:'#22c55e' },
    EUR: { name:'يورو', color:'#60a5fa' }
  };
  function list(book) {
    const currencies=book.currencies ?? defaults;
    return {...currencies,SYP:{...defaults.SYP,color:currencies.SYP?.color ?? defaults.SYP.color}};
  }
  const label = code => code===base ? defaults.SYP.name : code;
  const cash = (book, id) => book.cashCurrencies?.[id] ?? book.defaultCurrency ?? base;
  function save(book, key, values) {
    const currencies = { ...list(book) };
    if (key && !Object.hasOwn(currencies,key)) throw Error('العملة غير موجودة.');
    if (!values) {
      if (key===base) throw Error('الليرة السورية هي العملة الأساسية.');
      if (Object.values(book.cashCurrencies ?? {}).includes(key) || book.events.some(e =>
        e.invoiceCurrency === key || Object.hasOwn(e.fx ?? {},key) || e.journal?.some(l =>
          l.debitNative?.code === key || l.creditNative?.code === key))) throw Error('العملة مستخدمة في صندوق أو مستند محفوظ.');
      delete currencies[key];
    } else {
      const code = key || String(values.code).trim().toUpperCase();
      const name = String(values.name).trim();
      if (!/^[A-Z]{3}$/.test(code) || !name || name.length > 60 || !/^#[0-9a-f]{6}$/i.test(values.color))
        throw Error('أدخل رمزاً من ثلاثة أحرف واسم العملة ولونها.');
      if (!key && Object.hasOwn(currencies,code)) throw Error('رمز العملة موجود مسبقاً.');
      currencies[code] = { name, color:values.color };
    }
    book.currencies = currencies;
  }
  function assign(book, id, code) {
    AccountMappingService.resolve(book,'CashRoot',id);
    if (!id || !Object.hasOwn(list(book),code)) throw Error('اختر صندوقاً وعملة موجودة.');
    book.cashCurrencies = { ...book.cashCurrencies, [id]:code };
  }
  function setMainCash(book,id){
    if(!id)throw Error('اختر الصندوق الرئيسي.');
    book.mainCashId=AccountMappingService.resolve(book,'CashRoot',id).id;
  }
  function checkCashFunds(book,event){
    if(!event.journal.some(line=>line.creditAccountId))return;
    const accounts=new Map(AccountMappingService.eligible(book,'CashRoot').map(a=>[a.id,a]));
    const changes=new Map();
    function accumulate(line,side,sign,target){
      const id=line[side+'AccountId'];
      if(!id||(!accounts.has(id)&&line[side==='credit'?'cr':'dr']!=='cash'))return;
      const native=line[side+'Native'];
      const code=native?.code??base;
      const key=id+'|'+code;
      const change=target.get(key)??{id,code,amount:0};
      change.amount+=sign*(native?.amount??line.amount);
      target.set(key,change);
    }
    for(const line of event.journal){
      accumulate(line,'debit',1,changes);
      accumulate(line,'credit',-1,changes);
    }
    for(const change of changes.values()){
      if(change.amount>=0)continue;
      let available=0;
      const later=[];
      for(const existing of book.events){
        let delta=0;
        for(const line of existing.journal??[]){
          if(line.debitAccountId===change.id&&(line.debitNative?.code??base)===change.code)
            delta+=line.debitNative?.amount??line.amount;
          if(line.creditAccountId===change.id&&(line.creditNative?.code??base)===change.code)
            delta-=line.creditNative?.amount??line.amount;
        }
        if(existing.at<=event.at)available+=delta;
        else if(delta)later.push({at:existing.at,delta});
      }
      let lowest=available;
      for(const movement of later.sort((a,b)=>a.at-b.at)){
        available+=movement.delta;
        lowest=Math.min(lowest,available);
      }
      if(lowest+change.amount<0){
        const name=accounts.get(change.id)?.name??change.id;
        throw Error('رصيد «'+name+'» غير كافٍ. المتاح للصرف '+digits(Math.max(0,lowest)/100)+' '+label(change.code)+'، والمطلوب '+digits(-change.amount/100)+' '+label(change.code)+'.');
      }
    }
  }
  function snapshot(book, rates = {}) {
    const result = {};
    for (const [code, quote] of Object.entries(rates)) {
      if (code===base) continue;
      if (!Object.hasOwn(list(book),code) || !Number.isFinite(quote?.rate) || quote.rate <= 0 || quote.rate > 1e9)
        throw Error('أدخل سعر صرف صالحاً للعملة '+code+'.');
      result[code] = {...quote};
    }
    return result;
  }
  function rate(rates, code) {
    if (code === base) return 1;
    if (!rates?.[code]?.rate) throw Error('أدخل سعر صرف '+code+' بالليرة السورية.');
    return rates[code].rate;
  }
  function convert(amount, from, to, rates) {
    const value = from === to ? amount : Math.round(amount * rate(rates,from) / rate(rates,to));
    if (!Number.isSafeInteger(value) || value < 0 || (amount > 0 && value === 0))
      throw Error('المبلغ المحوّل خارج النطاق أو أقل من أصغر وحدة للعملة.');
    return value;
  }
  function balances(book, mapped) {
    const byId = new Map();
    function add(id, code, amount) {
      if (!byId.has(id)) byId.set(id,{});
      const values = byId.get(id);
      values[code] = (values[code] ?? 0) + amount;
    }
    for (const e of book.events) for (const l of e.journal ?? []) {
      for (const [id,native,sign] of [[l.debitAccountId,l.debitNative,1],[l.creditAccountId,l.creditNative,-1]]) {
        if (!id || !native || native.code === base) continue;
        add(id,base,-sign*l.amount);
        add(id,native.code,sign*native.amount);
      }
    }
    for (const [id, amount] of mapped) if (amount) add(id,base,amount);
    return byId;
  }
  function totals(book, accounts, mapped) {
    const direct=balances(book,mapped);
    const total=new Map([...direct].map(([id,values])=>[id,{...values}]));
    for(const {account} of Accounts.rows(accounts,{showInactive:true}).reverse()){
      if(!account.parentId || !total.has(account.id))continue;
      const parent=total.get(account.parentId)??{};
      for(const [code,value] of Object.entries(total.get(account.id)))parent[code]=(parent[code]??0)+value;
      total.set(account.parentId,parent);
    }
    return {direct,total};
  }
  function quotes(payload) {
    const { rates, unit, updated_at:at } = payload;
    if(!Array.isArray(rates)||!Number.isFinite(Date.parse(at)))throw Error('بيانات سعر الصرف غير مكتملة.');
    if(unit!=='new')throw Error('سعر الصرف غير متاح بوحدة الدفاتر.');
    return Object.fromEntries(rates
      .filter(q=>/^[A-Z]{3}$/.test(q.code)&&[q.buy,q.sell].every(n=>Number.isFinite(n)&&n>0))
      .map(q=>[q.code,{rate:Number(((q.buy+q.sell)/2).toFixed(6)),at,source:'Liraty'}]));
  }
  return {base,label,list,cash,save,assign,setMainCash,checkCashFunds,snapshot,convert,balances,totals,quotes};
})();
