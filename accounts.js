const Accounts = (() => {
  const groups = { balance: 'ميزانية', trading: 'متاجرة', operating: 'تشغيل', profit: 'أرباح وخسائر' };
  const types = { asset: 'أصل', liability: 'التزام', equity: 'حقوق ملكية', revenue: 'إيراد', expense: 'مصروف' };
  const sides = { debit: 'مدين', credit: 'دائن' };
  const legacyLinks = { ar: 'coa-161', ap: 'coa-261', sales: 'coa-412', electricity: 'coa-337001' };
  const normalizeDigits = value => value.replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776));

  function list(book) {
    if (book.financeAccounts) return book.financeAccounts.map(account => {
      const correction = ACCOUNT_NAME_CORRECTIONS[account.id];
      return correction && account.name === correction[0] ? { ...account, name: correction[1] } : account;
    });
    return ACCOUNT_SEED.trim().split('\n').map(row => {
      const [code, parent, group, name] = row.split('\t');
      return { id: `coa-${code}`, code, name, parentId: parent ? `coa-${parent}` : null,
        group, type: '', normalSide: '', active: true };
    });
  }

  function balances(accounts, legacy, mapped = {}) {
    const ids = new Set(accounts.map(account => account.id));
    const direct = new Map(Object.entries(mapped));
    const unlinked = new Map();
    for (const [key, amount] of Object.entries(legacy)) {
      const id = legacyLinks[key];
      if (ids.has(id)) direct.set(id, (direct.get(id) ?? 0) + amount);
      else if (amount) unlinked.set(key, amount);
    }
    const total = new Map(direct);
    for (const { account } of rows(accounts, { showInactive: true }).reverse()) {
      if (!account.parentId) continue;
      total.set(account.parentId, (total.get(account.parentId) ?? 0) + (total.get(account.id) ?? 0));
    }
    return { direct, total, unlinked };
  }

  function nextCode(accounts, parentId) {
    const used = new Set(accounts.map(account => account.code));
    const parent = accounts.find(account => account.id === parentId);
    if (parent) {
      const siblings=accounts.filter(account=>account.parentId===parentId)
        .sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}));
      if(!siblings.length)return parent.code;
      const last=siblings.at(-1).code;
      const prefix=last.startsWith(parent.code)&&last.length>parent.code.length?parent.code:'';
      const suffix=last.slice(prefix.length);
      let number=BigInt(suffix)+1n;
      const candidate=()=>prefix+String(number).padStart(suffix.length,'0');
      while(used.has(candidate()))number++;
      return candidate();
    }
    let number = accounts.filter(account => !account.parentId)
      .reduce((max, account) => BigInt(account.code) > max ? BigInt(account.code) : max, 0n) + 1n;
    while (used.has(String(number))) number++;
    return String(number);
  }

  function apply(book, action, id, values, expected) {
    const accounts = list(book);
    const current = accounts.find(account => account.id === id);
    if (action !== 'create' && (!current || JSON.stringify(current) !== expected)) {
      throw Error('تغيّر الحساب في نافذة أخرى. أعد فتحه وحاول مجدداً.');
    }
    const children = current ? accounts.filter(account => account.parentId === id) : [];
    const parentId = action === 'create' || action === 'edit' ? values.parentId || null : null;
    if (action === 'delete') {
      if (children.length) throw Error('احذف الفروع أو انقلها أولاً.');
      if (Object.values(book.accountMappings ?? {}).includes(id)) throw Error('غيّر إعدادات الربط المحاسبي المرتبطة بهذا الحساب قبل حذفه.');
      const linkedKey = Object.keys(legacyLinks).find(key => legacyLinks[key] === id);
      if (book.events?.some(event => event.journal?.some(line => line.debitAccountId === id || line.creditAccountId === id ||
        (linkedKey && !line.debitAccountId && (line.dr === linkedKey || line.cr === linkedKey))))) {
        throw Error('الحساب مرتبط بحركات مالية. يمكنك تعطيله مع الاحتفاظ بتاريخه.');
      }
      book.financeAccounts = accounts.filter(account => account.id !== id);
      if(book.cashCurrencies)delete book.cashCurrencies[id];
      return;
    }
    if (action === 'toggle') {
      if (current.active && children.some(child => child.active)) throw Error('عطّل الحسابات الفرعية أولاً.');
      const parent = accounts.find(account => account.id === current.parentId);
      if (!current.active && parent && !parent.active) throw Error('فعّل الحساب الأب أولاً.');
      book.financeAccounts = accounts.map(account => account === current ? { ...account, active: !account.active } : account);
      return;
    }

    const code = normalizeDigits(values.code.trim()) || (action === 'create' ? nextCode(accounts,parentId) : '');
    const name = values.name.trim();
    if(action==='create'&&parentId&&!accounts.some(a=>a.parentId===parentId)){
      const prefix=accounts.find(a=>a.id===parentId)?.code;
      if(prefix&&(code===prefix||!code.startsWith(prefix)))throw Error('أكمل رقم الفرع بعد رقم الحساب الأب '+prefix+'.');
    }
    if (!/^\d{1,24}$/.test(code)) throw Error('أدخل رمزاً رقمياً من خانة إلى ٢٤ خانة.');
    if (!name || name.length > 120) throw Error('أدخل اسماً للحساب بطول لا يتجاوز ١٢٠ حرفاً.');
    if (accounts.some(account => account.id !== id && account.code === code)) throw Error('رمز الحساب مستخدم.');
    if (!Object.hasOwn(groups, values.group) || !Object.hasOwn(types, values.type) || !Object.hasOwn(sides, values.normalSide)) {
      throw Error('حدد العائدية ونوع الحساب وطبيعته.');
    }
    if (parentId) {
      const parent = accounts.find(account => account.id === parentId);
      if (!parent || (!parent.active && parent.id !== current?.parentId)) throw Error('اختر حساباً أباً فعالاً.');
      for (let ancestor = parent; ancestor; ancestor = accounts.find(account => account.id === ancestor.parentId)) {
        if (ancestor.id === id) throw Error('لا يمكن وضع الحساب تحت نفسه أو أحد فروعه.');
      }
    }
    const account = { id, code, name, parentId, group: values.group, type: values.type,
      normalSide: values.normalSide, active: current?.active ?? true };
    if (current) {
      book.financeAccounts = accounts.map(candidate => candidate === current ? account : candidate);
    } else {
      book.financeAccountSerial = (book.financeAccountSerial ?? 0) + 1;
      account.id = `acct-${book.financeAccountSerial}`;
      book.financeAccounts = [...accounts, account];
    }
  }

  function rows(accounts, { query = '', group = '', showInactive = false, accountId = '' } = {}) {
    const term = normalizeDigits(query.trim().normalize('NFKC')).toLocaleLowerCase('ar');
    const children = new Map();
    for (const account of [...accounts].sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }))) {
      if (!children.has(account.parentId)) children.set(account.parentId, []);
      children.get(account.parentId).push(account);
    }
    function branch(parentId, depth) {
      return (children.get(parentId) ?? []).flatMap(account => {
        const descendants = branch(account.id, depth + 1);
        const matches = (!accountId || account.id === accountId) && (showInactive || account.active) && (!group || group === account.group) &&
          (!term || `${account.code} ${account.name}`.normalize('NFKC').toLocaleLowerCase('ar').includes(term));
        return matches || descendants.length ? [{ account, depth, groupAccount: children.has(account.id) }, ...descendants] : [];
      });
    }
    return branch(null, 0);
  }

  return { list, apply, rows, balances, groups, types, sides, nextCode, legacyLinks };
})();

const accountFilters = { accounts: {}, accountReport: {} };
const openAccountBranches = new Set();
let accountView = 'list';
let accountEdit;
const accountEscape = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

function accountOptions(values, selected, placeholder) {
  return `<option value="">${placeholder}</option>` + Object.entries(values).map(([value, label]) =>
    `<option value="${accountEscape(value)}" ${value === selected ? 'selected' : ''}>${accountEscape(label)}</option>`).join('');
}

function accountNumberSearch(id,values,label){
  const options=Object.values(values).map(text=>{
    const code=text.trim().split(/\s+/)[0];
    return `<option value="${accountEscape(code)}" label="${accountEscape(text.trim())}"></option>`;
  }).join('');
  return `<input type="search" class="account-number-search" data-number-for="${id}" list="${id}-numbers" inputmode="numeric" autocomplete="off" placeholder="اكتب رقم الحساب" aria-label="بحث بالرقم · ${accountEscape(label)}"><datalist id="${id}-numbers">${options}</datalist>`;
}

function bindAccountNumbers(host){
  function match(input){
    const field=$(input.dataset.numberFor);
    const value=plainNumber(input.value.trim());
    return [...field.options].find(option=>option.value&&option.textContent.trim().split(/\s+/)[0]===value);
  }
  function commit(input){
    const option=match(input);
    if(!option)return;
    const field=$(input.dataset.numberFor);
    input.value='';
    field.value=option.value;
    field.dispatchEvent(new Event('change',{bubbles:true}));
  }
  host.addEventListener('input',event=>{
    const input=event.target;
    if(!input.dataset.numberFor)return;
    const normalized=plainNumber(input.value);
    if(normalized!==input.value)input.value=normalized;
    input.setCustomValidity(input.value&&!match(input)?'اختر حساباً من نتائج البحث.':'');
  });
  host.addEventListener('change',event=>{
    const input=event.target;
    if(input.dataset.numberFor)commit(input);
    else if(input.tagName==='SELECT'){
      const search=host.querySelector(`[data-number-for="${input.id}"]`);
      if(search){search.value='';search.setCustomValidity('');}
    }
  });
  host.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.target.dataset.numberFor){
      event.preventDefault();
      if(event.target.reportValidity())commit(event.target);
    }
  });
}

function accountIcon(name) {
  const paths = {
    folder: 'M3 19h18V7h-9L9 4H3z', file: 'M6 3h8l4 4v14H6z M14 3v5h4',
    money: 'M2 6h20v12H2z M5 12h1m12 0h1 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    edit: 'm4 16 12-12 4 4L8 20H4z M14 6l4 4', add: 'M12 5v14M5 12h14',
    pause: 'M9 5v14m6-14v14', play: 'm8 5 11 7-11 7z',
    delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v6m4-6v6',
    list: 'M4 6h16M4 12h16M4 18h16', tree: 'M5 4v14h5M5 9h5m0-3h10v6H10zm0 9h10v6H10z',
    chevron: 'm9 5 7 7-7 7'
  };
  return `<svg class="account-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}

function accountKindIcon(groupAccount) {
  const label = groupAccount ? 'حساب تجميعي' : 'حساب قابل للترحيل';
  return `<span class="account-kind ${groupAccount ? 'account-folder' : ''}" title="${label}" role="img" aria-label="${label}">${accountIcon(groupAccount ? 'folder' : 'file')}</span>`;
}

function accountActionButton(action, id, symbol, label) {
  return `<button type="button" class="lotlink account-action" data-account-action="${action}" data-account-id="${id}" title="${label}" aria-label="${label}">${accountIcon(symbol)}</button>`;
}

function accountAmount(amount) {
  const side = amount > 0 ? 'مدين' : amount < 0 ? 'دائن' : '';
  return `<span class="account-amount">${accountIcon('money')} <bdi>${fmt(Math.abs(amount) / 100)}</bdi>${side ? ` <small>${side}</small>` : ''}</span>`;
}

function accountTree() {
  const accounts = Accounts.list(state);
  const filters = accountFilters.accounts;
  const rows = Accounts.rows(accounts, filters);
  const report = Books.report(state);
  const { direct:baseBalances, unlinked } = Accounts.balances(accounts, report.legacyBalance, report.accountBalance);
  const { total, direct } = Currencies.totals(state,accounts,baseBalances);
  const children = new Map();
  for (const row of rows) {
    const parent = row.account.parentId;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(row);
  }
  const filtering = Boolean(filters.query?.trim() || filters.group || filters.accountId);
  function branch(parent) {
    return (children.get(parent) ?? []).map(({ account, groupAccount }) => {
      const id = accountEscape(account.id);
      const own = direct.get(account.id);
      const balance = currencyBalance(state,total.get(account.id),Currencies.cash(state,account.id));
      const line = `<span class="account-node-label">${accountKindIcon(groupAccount)}<bdi class="tree-code">${accountEscape(account.code)}</bdi>
        <span>${accountEscape(account.name)}${account.active ? '' : ' <small>(معطّل)</small>'}</span>${groupAccount ? '' : balance}</span>${groupAccount ? balance : ''}`;
      const target=`data-tree-account="${id}" aria-haspopup="menu"`;
      if (!children.has(account.id)) return `<div class="account-node" tabindex="0" ${target}>${line}</div>`;
      const historical = Object.values(own??{}).some(Boolean) ? `<div class="account-node account-historical"><span>الرصيد المباشر التاريخي</span>${currencyBalance(state,own)}</div>` : '';
      return `<details class="account-branch" data-account-branch="${id}" ${filtering || openAccountBranches.has(account.id) ? 'open' : ''}>
        <summary class="account-node" ${target}>${accountIcon('chevron')}${line}</summary>
        <div class="account-children">${historical}${branch(account.id)}</div></details>`;
    }).join('');
  }
  const pending = unlinked.size ? `<details class="account-unlinked"><summary>أرصدة بانتظار ربطها بدليل الحسابات (${fmt(unlinked.size)})</summary>
    ${Array.from(unlinked, ([key, amount]) => `<div class="account-node"><span>${accountEscape(Books.accounts[key] ?? key)}</span>${accountAmount(amount)}</div>`).join('')}</details>` : '';
  return `<div class="account-tree"><h2>شجرة الحسابات</h2>${rows.length ? branch(null) : '<p class="empty">لا توجد حسابات مطابقة.</p>'}${pending}<div id="accountMenu" popover="auto" role="menu" aria-label="إدارة الحساب"></div></div>`;
}

function openAccountMenu(event,node,x,y){
  const account=Accounts.list(state).find(a=>a.id===node.dataset.treeAccount);
  if(!account)return;
  event.preventDefault();
  const menu=$('accountMenu');
  const actions=[['view','عرض الحساب'],...(account.active?[['create','إضافة حساب فرعي']]:[]),
    ['edit','تعديل الحساب'],['toggle',account.active?'تعطيل الحساب':'تفعيل الحساب'],['delete','حذف الحساب']];
  menu.innerHTML=actions.map(([action,label])=>`<button type="button" role="menuitem" data-account-action="${action}" data-account-id="${accountEscape(account.id)}">${label}</button>`).join('');
  menu.showPopover();
  menu.style.left=Math.max(0,Math.min(x,window.innerWidth-menu.offsetWidth))+'px';
  menu.style.top=Math.max(0,Math.min(y,window.innerHeight-menu.offsetHeight))+'px';
  menu.querySelector('button').focus();
}

function accountTable(report) {
  const accounts = Accounts.list(state);
  const rows = Accounts.rows(accounts, accountFilters[report ? 'accountReport' : 'accounts']);
  const ledger=Books.report(state);
  const {direct,total:bookBalances}=Accounts.balances(accounts,ledger.legacyBalance,ledger.accountBalance);
  const {total}=Currencies.totals(state,accounts,direct);
  if (!rows.length) return '<p class="empty">لا توجد حسابات مطابقة.</p>';
  return `<div class="tablewrap"><table class="account-table"><thead><tr>
    <th scope="col">رقم الحساب</th><th scope="col">اسم الحساب</th><th scope="col">العائدية</th><th scope="col">الرصيد</th>
    ${report ? '' : '<th scope="col">نوع الحساب وطبيعته</th><th scope="col">الإدارة</th>'}
    </tr></thead><tbody>${rows.map(({ account, depth, groupAccount }) => {
      const id = accountEscape(account.id);
      const classification = account.type ? `${Accounts.types[account.type]} / ${Accounts.sides[account.normalSide]}` : 'بحاجة للمراجعة';
      const actions = report ? '' : `<td>${classification}</td><td class="account-row-actions">
        ${accountActionButton('edit', id, 'edit', 'تعديل الحساب')}
        ${account.active ? accountActionButton('create', id, 'add', 'إضافة فرع') : ''}
        ${accountActionButton('toggle', id, account.active ? 'pause' : 'play', account.active ? 'تعطيل الحساب' : 'تفعيل الحساب')}
        ${accountActionButton('delete', id, 'delete', 'حذف الحساب')}</td>`;
      return `<tr><td><bdi class="tree-code">${accountEscape(account.code)}</bdi></td>
        <th scope="row" style="padding-inline-start:${12 + Math.min(depth, 8) * 14}px">${accountKindIcon(groupAccount)} ${accountEscape(account.name)}
        ${account.active ? '' : '<small class="note">(معطّل)</small>'}</th>
        <td>${Accounts.groups[account.group]}</td><td>${report?currencyAmount(state,Currencies.base,bookBalances.get(account.id)??0,true):currencyBalance(state,total.get(account.id),Currencies.cash(state,account.id))}</td>${actions}</tr>`;
    }).join('')}</tbody></table></div>`;
}

function accountContent(report) {
  return !report && accountView === 'tree' ? accountTree() : accountTable(report);
}

function accountPage(report) {
  const filters = accountFilters[report ? 'accountReport' : 'accounts'];
  return `<div class="pagehead"><h1>${report ? 'جدول دليل الحسابات' : 'دليل الحسابات'}</h1><div class="actions">
    ${report ? '<a class="secondary link" href="#accounts">إدارة الحسابات</a>' + interfaceAction('preview','معاينة الطباعة',{'account-action':'print'},{style:'primary'}) :
    '<a class="secondary link" href="#accountMappings">إعدادات الربط المحاسبي</a><a class="secondary link" href="#accountReport">جدول دليل الحسابات</a><button class="primary" data-account-action="create">إضافة حساب</button>'}</div></div>
    <section class="panel"><div class="reportcontrols">
    <div><label for="accountSearch">بحث بالاسم أو الرقم</label><input id="accountSearch" data-account-filter="query" type="search" value="${accountEscape(filters.query ?? '')}"></div>
    <div><label for="accountPicker">اختيار حساب من القائمة</label><select id="accountPicker" data-account-filter="accountId">${accountPickerOptions(filters)}</select></div>
    <div><label for="accountGroupFilter">العائدية</label><select id="accountGroupFilter" data-account-filter="group">${accountOptions(Accounts.groups, filters.group, 'الكل')}</select></div>
    <label class="account-inactive"><input data-account-filter="showInactive" type="checkbox" ${filters.showInactive ? 'checked' : ''}> عرض الحسابات المعطّلة</label>
    </div>${report ? '' : `<div class="account-views" aria-label="طريقة عرض الحسابات">
      <button type="button" class="secondary" data-account-action="list" aria-pressed="${accountView === 'list'}">${accountIcon('list')} جدول الحسابات</button>
      <button type="button" class="secondary" data-account-action="tree" aria-pressed="${accountView === 'tree'}">${accountIcon('tree')} عرض شجرة الحسابات</button>
    </div>`}<div id="accountResults">${accountContent(report)}</div></section>`;
}

function accountPickerOptions(filters){
  const accounts=Accounts.list(state).filter(a=>(filters.showInactive||a.active)&&(!filters.group||a.group===filters.group));
  accounts.sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}));
  return accountOptions(Object.fromEntries(accounts.map(a=>[a.id,a.code+' — '+a.name])),filters.accountId,'عرض الكل');
}

function handleAccountAction(action, id) {
  if (action === 'map') return accountMappingForm(id);
  if (action === 'list' || action === 'tree') {
    accountView = action;
    render();
    document.querySelector(`[data-account-action="${action}"]`)?.focus();
    return;
  }
  if (action === 'print') {
    paper(`<div class="paperbar"><span>التقارير</span>${closePaper}</div><div class="invoice">
      <h2 id="paperTitle">جدول دليل الحسابات</h2>${accountTable(true)}
      <div class="paperactions">${interfaceAction('print','طباعة',{print:''},{style:'primary'})}</div></div>`);
    return;
  }
  const accounts = Accounts.list(state);
  const selected = accounts.find(account => account.id === id);
  if (id && !selected) return;
  if(action==='view'&&selected){
    const parent=accounts.find(a=>a.id===selected.parentId);
    const children=accounts.filter(a=>a.parentId===id);
    const info=[['الحساب الأب',parent?parent.code+' — '+parent.name:'حساب رئيسي'],
      ['العائدية',Accounts.groups[selected.group]],['نوع الحساب',Accounts.types[selected.type]||'غير محدد'],
      ['الطبيعة',Accounts.sides[selected.normalSide]||'غير محددة'],['الحالة',selected.active?'فعّال':'معطّل'],
      ['الفروع المباشرة',String(children.length)]];
    paper(`<div class="paperbar"><span>دليل الحسابات</span>${closePaper}</div><div class="invoice"><h2 id="paperTitle">${accountEscape(selected.code+' — '+selected.name)}</h2>${info.map(([key,value])=>line(key,accountEscape(value))).join('')}</div>`);
    return;
  }
  const account = action === 'edit' ? selected : {};
  const parentId = action === 'create' ? id : account.parentId;
  const title = { create: id ? 'إضافة حساب فرعي' : 'إضافة حساب', edit: 'تعديل الحساب',
    toggle: selected?.active ? 'تعطيل الحساب' : 'تفعيل الحساب', delete: 'حذف الحساب' }[action];
  accountEdit = { action, id: action === 'create' ? undefined : id, expected: JSON.stringify(selected) };
  mode = 'financeAccount';
  refreshPostingFields(true);
  $('dt').textContent = title;
  $('submit').textContent = action === 'delete' ? 'حذف الحساب' : 'حفظ';
  $('error').textContent = '';
  const parents = Object.fromEntries(Accounts.rows(accounts, { showInactive: true })
    .filter(({ account: parent }) => parent.id !== account.id && (parent.active || parent.id === parentId))
    .map(({ account: parent }) => [parent.id, `${parent.code} — ${parent.name}`]));
  $('fields').innerHTML = action === 'toggle' || action === 'delete' ?
    `<p>${title} <bdi>${accountEscape(selected.code)}</bdi> ${accountEscape(selected.name)}؟</p>` : `
    <label for="financeAccountCode">رقم الحساب</label><input id="financeAccountCode" maxlength="24" inputmode="numeric" dir="ltr" value="${accountEscape(account.code ?? Accounts.nextCode(accounts,parentId))}" required>
    <label for="financeAccountName">اسم الحساب</label><input id="financeAccountName" maxlength="120" value="${accountEscape(account.name ?? '')}" required>
    <label for="financeAccountParent">الحساب الأب</label>${accountNumberSearch('financeAccountParent',parents,'الحساب الأب')}<select id="financeAccountParent">${accountOptions(parents, parentId, 'حساب رئيسي')}</select>
    <label for="financeAccountGroup">العائدية</label><select id="financeAccountGroup" required>${accountOptions(Accounts.groups, account.group ?? selected?.group, 'اختر العائدية')}</select>
    <label for="financeAccountType">نوع الحساب</label><select id="financeAccountType" required>${accountOptions(Accounts.types, account.type, 'اختر النوع')}</select>
    <label for="financeAccountSide">طبيعة الحساب</label><select id="financeAccountSide" required>${accountOptions(Accounts.sides, account.normalSide, 'اختر الطبيعة')}</select>`;
  $('modal').showModal();
  if(action==='create'){
    $('financeAccountParent').onchange=()=>{
      $('financeAccountCode').value=Accounts.nextCode(accounts,$('financeAccountParent').value);
    };
    if(id){
      const field=$('financeAccountCode');
      field.focus?.();
      field.setSelectionRange?.(field.value.length,field.value.length);
    }
  }
}

function accountMappingForm(role) {
  const accounts = Accounts.list(state);
  const current = state.accountMappings[role];
  const options = Object.fromEntries(Accounts.rows(accounts, { showInactive:true })
    .filter(({account}) => account.active || account.id === current)
    .map(({account,depth}) => [account.id, `${' '.repeat(depth)}${account.code} — ${account.name}`]));
  mode = 'accountMapping';
  $('fields').dataset.mappingRole = role;
  $('fields').dataset.mappingStart = current ?? '';
  $('dt').textContent = 'ربط ' + AccountMappingService.roles[role];
  $('error').textContent = '';
  $('submit').textContent = 'حفظ الربط';
  $('fields').innerHTML = `<label for="mappingAccount">الحساب المرتبط</label>${accountNumberSearch('mappingAccount',options,'الحساب المرتبط')}<select id="mappingAccount">${accountOptions(options,current,'بدون ربط')}</select>`;
  if(role==='CostOfGoodsSold'){
    $('fields').insertAdjacentHTML('beforeend','<div id="costPostingChoice"></div>');
    const update=()=>{
      const root=$('mappingAccount').value;
      const preview={...state,accountMappings:{...state.accountMappings,[role]:root}};
      const leaves=AccountMappingService.eligible(preview,role);
      const host=$('costPostingChoice');
      host.innerHTML='';
      if(!root||leaves.length===1)return;
      if(!leaves.length){host.textContent='اختر حساباً تحته فرع فعّال قابل للترحيل.';return;}
      const options=Object.fromEntries(leaves.map(a=>[a.id,a.code+' — '+a.name]));
      host.innerHTML='<label for="costPostingAccount">حساب ترحيل التكلفة</label>'+
        accountNumberSearch('costPostingAccount',options,'حساب ترحيل التكلفة')+
        '<select id="costPostingAccount" required>'+accountOptions(options,'','اختر الفرع الذي ستُرحّل عليه تكلفة المبيعات')+'</select>';
    };
    $('mappingAccount').addEventListener('change',update);
    update();
  }
  refreshPostingFields(true);
  $('modal').showModal();
}

function saveAccountMapping(book) {
  const {mappingRole,mappingStart} = $('fields').dataset;
  if ((book.accountMappings[mappingRole] ?? '') !== mappingStart) throw Error('تغيّر الربط. افتح الإعداد مجدداً.');
  let id=$('mappingAccount').value;
  if(mappingRole==='CostOfGoodsSold'&&id){
    const preview={...book,accountMappings:{...book.accountMappings,[mappingRole]:id}};
    id=AccountMappingService.resolve(preview,mappingRole,$('costPostingAccount')?.value).id;
  }
  AccountMappingService.set(book,mappingRole,id);
}

function accountMappingsPage() {
  const accounts = Accounts.list(state);
  const rows = Object.entries(AccountMappingService.roles).map(([role,label]) => {
    const account = accounts.find(candidate => candidate.id === state.accountMappings[role]);
    const count = AccountMappingService.eligible(state,role).length;
    return [label, account ? accountEscape(`${account.code} — ${account.name}`) : 'غير مربوط', fmt(count),
      accountActionButton('map',role,'edit','تعديل ربط ' + label)];
  });
  return `<div class="pagehead"><h1>إعدادات الربط المحاسبي</h1><a class="secondary link" href="#accounts">دليل الحسابات</a></div>
    <section class="panel">${table(['الوظيفة','الحساب المرتبط','الحسابات المؤهلة','الإدارة'],rows)}</section>`;
}

function saveFinanceAccount(book) {
  const { action, id, expected } = accountEdit;
  const values = action === 'create' || action === 'edit' ? {
    code: $('financeAccountCode').value, name: $('financeAccountName').value,
    parentId: $('financeAccountParent').value, group: $('financeAccountGroup').value,
    type: $('financeAccountType').value, normalSide: $('financeAccountSide').value
  } : {};
  Accounts.apply(book, action, id, values, expected);
  if(action==='create'&&values.parentId)openAccountBranches.add(values.parentId);
}

function updateAccountFilter(event) {
  const field = event.target.dataset.accountFilter;
  if (!field) return;
  const filters=accountFilters[page];
  filters[field] = field === 'showInactive' ? event.target.checked : event.target.value;
  if(field==='accountId'){
    filters.query='';
    $('accountSearch').value='';
  }else if(field==='query'){
    filters.accountId='';
    $('accountPicker').value='';
  }else{
    filters.accountId='';
    $('accountPicker').innerHTML=accountPickerOptions(filters);
  }
  $('accountResults').innerHTML = accountContent(page === 'accountReport');
}

function rememberAccountBranch(event) {
  const id = event.target.dataset.accountBranch;
  if (!id || accountFilters.accounts.query?.trim() || accountFilters.accounts.group || accountFilters.accounts.accountId) return;
  if (event.target.open) openAccountBranches.add(id);
  else openAccountBranches.delete(id);
}

// Draft catalog transcribed in docs/accounting_chart_of_accounts.md, section 3.
const ACCOUNT_SEED = `
11		balance	الأصول الثابتة
112	11	balance	المباني
113	11	balance	عدد وتجهيزات
114	11	balance	وسائل النقل
115	11	balance	العدد والأدوات
116	11	balance	الأثاث والمفروشات
117	11	balance	نفقات التأسيس
118	11	balance	موجودات ثابتة معنوية
119	11	balance	نفقات تأسيس
12		balance	مشروعات تحت التنفيذ
13		balance	المخزون
131	13	balance	مخزن مستلزمات الإنتاج
132	13	balance	مخزن إنتاج غير تام
133	13	balance	مخزن إنتاج تام
134	13	balance	مخزن بضائع لدى الغير
135	13	balance	مخزن بضائع للبيع
136	13	balance	اعتمادات مستندية
139	13	balance	ضريبة القيمة المضافة
15		balance	قروض للغير
16		balance	المدينون
161	16	balance	الزبائن
162	16	balance	أوراق القبض
163	16	balance	سلف عمال
164	16	balance	سلفة مشتريات صندوق
164001	164	balance	سلف مشتريات عهدة
17		balance	حسابات مدينة مختلفة
171	17	balance	مدينون مختلفون
172	17	balance	أرصدة مدينة أخرى
173	17	balance	إيرادات مستحقة
174	17	balance	مصروفات مدفوعة مقدماً
174001	174	balance	دفعة إيجار المطعم مقدماً
175	17	balance	حسابات جارية
179	17	balance	الخسائر الصافية
179001	179	balance	الخسارة الصافية
18		balance	الأموال الجاهزة
181	18	balance	الصندوق
182	18	balance	حساب جاري
183	18	balance	السلف
184	18	balance	شيكات برسم التحصيل
21		balance	رأس المال
212	21	balance	أموال التشغيل
213	21	balance	حصة الشركاء من تقييم المطعم
22		balance	احتياطيات وأرباح
221	22	balance	ارتفاع أسعار أصول ثابتة
227	22	balance	الربح الصافي
23		balance	الإهتلاكات
231	23	balance	اهتلاك تأسيس
232	23	balance	اهتلاك عدد وأدوات
233	23	balance	اهتلاك وسائط نقل
234	23	balance	اهتلاك الأدوات
235	23	balance	اهتلاك الأثاث
24		balance	ضريبة قيمة مضافة / دائن
241	24	balance	ضريبة قيمة مضافة
25		balance	قروض من الغير
26		balance	الدائنون
261	26	balance	الموردون
262	26	balance	أوراق الدفع
263	26	balance	الدائنون المتنوعون
27		balance	حسابات دائنة أخرى
271	27	balance	مستحقات
28		balance	أرباح مستحقة شركاء
29		balance	اهتلاك / الشركاء
31		profit	الأجور
311	31	profit	الرواتب
312	31	profit	المزايا العينية
313	31	profit	مدفوعات حجوزات مسبقة
32		operating	مستلزمات الإنتاج
33		profit	المصاريف المختلفة
331	33	profit	مصاريف الصيانة
332	33	profit	مصاريف تشغيل
333	33	profit	فروق وتسوية صرف
334	33	profit	الدعاية والإعلان
334001	334	profit	إعلان مجلات
334002	334	profit	إعلان موقع
334003	334	profit	إعلان فيسبوك
335	33	profit	تعويض انتقال
336	33	profit	إيجارات فعلية
337	33	profit	الإنارة والمياه
338	33	profit	بريد وبرق وهاتف
339	33	profit	مصاريف أخرى
34		trading	مشتريات البضائع
341	34	trading	مشتريات بغرض البيع
35		profit	مصاريف واستهلاكات
351	35	profit	استهلاك المباني
352	35	profit	استهلاك وسائط النقل
353	35	profit	استهلاك الآلات
354	35	profit	استهلاك عدد وأدوات
355	35	profit	استهلاك الأثاث
356	35	profit	استهلاك نفقات التأسيس
36		profit	مصاريف تخصيصية
37		trading	البضائع
371	37	trading	بضاعة أول المدة
372	37	trading	بضاعة آخر المدة
41		trading	الموارد
414	41	trading	مصاريف نقل المبيعات
415	41	trading	مرتجع المبيعات
417	41	trading	فرق تصريف الدولار
418	41	trading	اخراجات مواد أولية
43		profit	ايرادات تحويلية
431	43	profit	حسم المدفوعات
431001	431	profit	الحسم المكتسب
181001	181	balance	صندوق السوري
181002	181	balance	صندوق الدولار
181004	181	balance	صندوق اليورو
212001	212	balance	رأس مال الشركة
271006	271	balance	رواتب + إيجار + مالية + تأمينات
271007	271	balance	مستحقات إيجار
311002	311	profit	رواتب مستحقة شهرياً
336003	336	profit	استثمار 2026/2027
337001	337	profit	فواتير كهرباء
337002	337	profit	فواتير مياه
338001	338	profit	فواتير هاتف
338002	338	profit	فواتير الإنترنت
338003	338	profit	فواتير موبايل
341001	341	trading	مشتريات غذائية
341002	341	trading	مشتريات مشروبات
412	41	trading	مبيعات بغرض البيع
413	41	trading	حسم + ضيافات المقبوضات
413001	413	trading	الحسم الممنوح
`;

// Update stored seed names while preserving names edited by the user.
const ACCOUNT_NAME_CORRECTIONS = {
  "coa-431001": ["[اسم غير واضح]", "الحسم المكتسب"],
  "coa-431": ["[اسم غير واضح]", "حسم المدفوعات"],
  "coa-43": ["إيرادات تحويلية [من رأس تقرير الأرصدة]", "ايرادات تحويلية"],
  "coa-418": ["[الاسم غير واضح؛ يبدو مرتبطاً بالمواد الأولية]", "اخراجات مواد أولية"],
  "coa-417": ["فرق تصريف دولار [قراءة مرجحة]", "فرق تصريف الدولار"],
  "coa-414": ["مصاريف نقل المبيعات [قراءة مرجحة]", "مصاريف نقل المبيعات"],
  "coa-41": ["الموارد [كما يظهر في تقرير الأرصدة؛ يحتاج تأكيداً]", "الموارد"],
  "coa-413": ["حسم + ضيافات المقبوضات [قراءة تحتاج تأكيداً]", "حسم + ضيافات المقبوضات"],
  "coa-36": ["مصاريف تخصيصية [قراءة تحتاج تأكيداً]", "مصاريف تخصيصية"],
  "coa-356": ["استهلاك نفقات التأسيس [قراءة مرجحة]", "استهلاك نفقات التأسيس"],
  "coa-29": ["اهتلاك / الشركاء [قراءة تحتاج تأكيداً]", "اهتلاك / الشركاء"],
  "coa-24": ["[اسم غير واضح؛ يحتاج تأكيداً]", "ضريبة قيمة مضافة / دائن"]
};
