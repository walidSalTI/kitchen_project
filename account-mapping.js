const AccountMappingService = (() => {
  const roles = {
    CashRoot: 'الصناديق', RawMaterialInventory: 'مخزون المواد الأولية', FinishedGoodsInventory: 'مخزون المواد المصنّعة',
    AccountsPayable: 'ذمم الموردين', AccountsReceivable: 'ذمم العملاء', SalesRevenue: 'إيرادات المبيعات',
    CostOfGoodsSold: 'تكلفة البضاعة المباعة', Capital: 'رأس المال', InventoryLoss: 'خسائر المخزون والتالف',
    ElectricityExpense: 'مصروف الكهرباء', GasExpense: 'مصروف الغاز', AdminExpense: 'المصاريف الإدارية',
    OtherExpense: 'مصاريف التشغيل الأخرى'
  };
  const ledgerRoles = { cash:'CashRoot', ap:'AccountsPayable', ar:'AccountsReceivable', sales:'SalesRevenue',
    cogs:'CostOfGoodsSold', capital:'Capital', waste:'InventoryLoss', electricity:'ElectricityExpense',
    gas:'GasExpense', admin:'AdminExpense', other:'OtherExpense' };
  const inventoryRole = type => type === 'manufactured' ? 'FinishedGoodsInventory' : 'RawMaterialInventory';
  const role = key => key === 'CashDestination' ? 'CashRoot' : key;

  function eligible(book, key) {
    const accounts = Accounts.list(book);
    const root = book.accountMappings?.[role(key)];
    const children = new Map();
    for (const account of accounts) {
      if (!children.has(account.parentId)) children.set(account.parentId, []);
      children.get(account.parentId).push(account);
    }
    function leaves(account) {
      if (!account?.active) return [];
      const branches = children.get(account.id);
      return branches ? branches.flatMap(leaves) : [account];
    }
    return leaves(accounts.find(account => account.id === root)).sort((a,b) => a.code.localeCompare(b.code, 'en', { numeric:true }));
  }

  function resolve(book, key, id) {
    const title = key === 'CashDestination' ? 'صندوق الوجهة' : roles[key];
    const options = eligible(book, key);
    if (!options.length) throw Error('لا يوجد حساب فعال قابل للترحيل لوظيفة «' + title + '». راجع إعدادات الربط المحاسبي.');
    if (!id && options.length === 1) return options[0];
    if (!id && key==='CostOfGoodsSold') throw Error('ربط تكلفة البضاعة المباعة يشمل عدة فروع. من المحاسبة ← إعدادات الربط المحاسبي، عدّل الربط واختر حساب ترحيل التكلفة ثم احفظ.');
    if (!id) throw Error('اختر حساباً لوظيفة «' + title + '».');
    const selected = options.find(account => account.id === id);
    if (!selected) throw Error('الحساب المختار لوظيفة «' + title + '» غير صالح أو خارج الربط الحالي.');
    return selected;
  }

  function set(book, key, accountId) {
    if (!Object.hasOwn(roles, key)) throw Error('وظيفة الربط غير مدعومة.');
    const mappings = { ...book.accountMappings };
    if (!accountId) delete mappings[key];
    else {
      if (!Accounts.list(book).some(account => account.id === accountId && account.active)) throw Error('اختر حساباً فعالاً موجوداً في الدليل.');
      mappings[key] = accountId;
    }
    book.accountMappings = mappings;
  }

  function entry(book, selections, dr, cr, amount, debitRole, creditRole) {
    const line = { dr, cr, amount };
    if (!amount || !book.accountMappings) return line;
    const debit = resolve(book, debitRole, selections?.[debitRole]);
    const credit = resolve(book, creditRole, selections?.[creditRole]);
    if (debit.id === credit.id) throw Error('يجب أن يختلف الحساب المدين عن الحساب الدائن.');
    return { ...line, debitAccountId:debit.id, creditAccountId:credit.id };
  }

  function reverse(book, line) {
    if (!line.debitAccountId) return { dr:line.cr, cr:line.dr, amount:line.amount };
    const accounts = Accounts.list(book);
    for (const id of [line.debitAccountId,line.creditAccountId]) {
      if (!accounts.find(account => account.id === id)?.active || accounts.some(account => account.parentId === id)) {
        throw Error('تعذّر العكس لأن أحد حسابات القيد الأصلي معطّل أو تجميعي.');
      }
    }
    const reversed={dr:line.cr,cr:line.dr,amount:line.amount,debitAccountId:line.creditAccountId,creditAccountId:line.debitAccountId};
    if(line.creditNative)reversed.debitNative=line.creditNative;
    if(line.debitNative)reversed.creditNative=line.debitNative;
    return reversed;
  }

  function operationRoles(book, op, item, quantity, payment) {
    const cash = payment !== 'credit';
    const type = book.catalog[item]?.type;
    if (op === 'receive') return payment === 'mixed' ? ['RawMaterialInventory','CashRoot','AccountsPayable'] :
      ['RawMaterialInventory', cash ? 'CashRoot' : 'AccountsPayable'];
    if (op === 'sale') {
      const result = [cash ? 'CashRoot' : 'AccountsReceivable','SalesRevenue','CostOfGoodsSold'];
      if (type !== 'manufactured') return [...result,'RawMaterialInventory'];
      const finished = book.pending?.[item] ? 0 : Math.floor(book.stock[item] || 0);
      if (finished > 0) result.push('FinishedGoodsInventory');
      if (quantity > finished && !Catalog.requiresProduction(book,item)) result.push('RawMaterialInventory');
      return result;
    }
    if (op === 'prep') return ['RawMaterialInventory','FinishedGoodsInventory'];
    if (op === 'waste') return ['InventoryLoss',inventoryRole(type)];
    if (op === 'opening') return [inventoryRole(type),'Capital'];
    if (op === 'expense') return [ledgerRoles[item],cash ? 'CashRoot' : 'AccountsPayable'].filter(Boolean);
    if (op === 'capital') return ['CashRoot','Capital'];
    if (op === 'transfer') return ['CashRoot','CashDestination'];
    return [];
  }

  return { roles, ledgerRoles, inventoryRole, eligible, resolve, set, entry, reverse, operationRoles };
})();

function readPostingSelections() {
  return Object.fromEntries([...$('accountPostingFields').querySelectorAll('select[data-posting-role]')]
    .map(select => [select.dataset.postingRole,select.value]));
}

function refreshPostingFields(initial) {
  const host = $('accountPostingFields');
  const src = mode === 'manage' && $('fields').dataset.action === 'correct' ?
    state.events.find(event => event.doc === $('fields').dataset.target) :
    mode === 'receive' && typeof purchaseDraft !== 'undefined' && purchaseDraft?.corrects ?
      state.events.find(event => event.doc === purchaseDraft.corrects) : null;
  const op = src?.op ?? mode;
  const item = src ? $('changeItem')?.value || $('changeCategory')?.value || src.id :
    op === 'expense' ? $('category')?.value : op === 'opening' ? $('fields').dataset.target : $('choice')?.value;
  const quantity = getPrice(src ? 'changeQty' : 'amount') || src?.q || 1;
  const roles = AccountMappingService.operationRoles(state, op, item, quantity, $('pay')?.value || src?.payment);
  const previous = initial === true ? src?.accountSelections ?? {} : initial ?? readPostingSelections();
  const checkout=isPos&&mode==='sale'&&$('posPayment')?.value;
  const quick=checkout==='cash';
  if(quick||checkout==='credit'){
    currencyDraft=null;
    $('currencyPosting').innerHTML='';
  }
  const split=quick||checkout==='credit'||refreshCurrencyPosting(op,$('pay')?.value || src?.payment || 'cash',initial,src,previous);
  host.innerHTML = roles.filter(role=>checkout?role==='AccountsReceivable':role!=='CashRoot'||!split).map(role => {
    const label = role === 'CashDestination' ? 'صندوق الوجهة' : role === 'CashRoot' && op === 'transfer' ?
      'الصندوق المصدر' : AccountMappingService.roles[role];
    const options = AccountMappingService.eligible(state, role);
    if (!options.length) return `<p class="note">${label} · لا يوجد حساب مؤهل. راجع إعدادات الربط المحاسبي.</p>`;
    const selected = options.length === 1 ? options[0].id : previous[role];
    const values = Object.fromEntries(options.map(account => [account.id, `${account.code} — ${account.name}${['CashRoot','CashDestination'].includes(role)?' · '+Currencies.label(Currencies.cash(state,account.id)):''}`]));
    return `<div class="posting-balance"><label for="posting-${role}">${label}</label>${accountNumberSearch('posting-'+role,values,label)}<select id="posting-${role}" data-posting-role="${role}" aria-describedby="balance-${role}">${accountOptions(values, selected, 'اختر الحساب')}</select><small id="balance-${role}" class="posting-balance-hint"></small></div>`;
  }).join('');
  updateCurrencyPosting();
}

function postingLabel(book, line, side) {
  const id = side === 'dr' ? line.debitAccountId : line.creditAccountId;
  const account = id && Accounts.list(book).find(candidate => candidate.id === id);
  return accountEscape(account ? `${account.code} — ${account.name}` : Books.accounts[line[side]] || line[side]);
}
