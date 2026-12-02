let ledgerAccountId='';

function generalLedger(book,from,to){
  const accounts=Accounts.list(book);
  const names=new Map(accounts.map(a=>[a.id,a.code+' — '+a.name]));
  const records=new Map();
  let journalOrder=0;
  const entries=book.events.filter(e=>e.status==='posted'&&e.at<=to).sort((a,b)=>a.at-b.at);
  for(const event of entries){
    for(const journal of event.journal){
      const idFor=(id,key)=>id||(names.has(Accounts.legacyLinks[key])?Accounts.legacyLinks[key]:'legacy-'+key);
      const dr=idFor(journal.debitAccountId,journal.dr);
      const cr=idFor(journal.creditAccountId,journal.cr);
      for(const [id,key] of [[dr,journal.dr],[cr,journal.cr]]){
        if(!names.has(id))names.set(id,Books.accounts[key]||key);
      }
      for(const [id,other,debit,credit] of [[dr,cr,journal.amount,0],[cr,dr,0,journal.amount]]){
        if(!records.has(id))records.set(id,{opening:0,lines:[]});
        const record=records.get(id);
        if(event.at<from)record.opening+=debit-credit;
        else record.lines.push({event,id,other,debit,credit,order:journalOrder++});
      }
    }
  }
  return {accounts,names,records};
}

function generalLedgerReport(book){
  const from=fromDay?new Date(fromDay+'T00:00:00').getTime():-Infinity;
  const {accounts,names,records}=generalLedger(book,from,endTime());
  const ordered=Accounts.rows(accounts,{showInactive:true}).map(({account})=>account.id);
  const ids=ordered.concat([...names.keys()].filter(id=>!ordered.includes(id)));
  const choices=Object.fromEntries(ids.map(id=>[id,names.get(id)]));
  const picker=`<div class="filters"><label for="ledgerAccount">الحساب</label>${accountNumberSearch('ledgerAccount',Object.fromEntries(ordered.map(id=>[id,names.get(id)])),'دفتر الأستاذ')}<select id="ledgerAccount">${accountOptions(choices,ledgerAccountId,'كل الحسابات')}</select></div>`;
  function statement(id,members){
    let opening=0;
    const movements=[];
    for(const member of members){
      const data=records.get(member);
      if(data){opening+=data.opening;movements.push(...data.lines);}
    }
    let balance=opening,debits=0,credits=0;
    const signed=n=>amount(Math.abs(n))+(n>0?' مدين':n<0?' دائن':'');
    const rows=movements.sort((a,b)=>a.order-b.order).map(({event,id:postingId,other,debit,credit})=>{
      balance+=debit-credit;debits+=debit;credits+=credit;
      return [dateTime(event.at),serial(event.doc)+' '+invoiceLink(event.doc),
        accountEscape([ops[event.op]?.[2],event.description||eventLabel(event)].filter(Boolean).join(' · ')),
        accountEscape(names.get(postingId)),accountEscape(names.get(other)),debit?amount(debit):'—',credit?amount(credit):'—',signed(balance)];
    });
    return '<section class="ledger-account"><h3>'+accountEscape(names.get(id))+'</h3>'+
      line('الرصيد الافتتاحي',signed(opening))+
      (rows.length?table(['التاريخ','المستند','البيان','حساب الحركة','الحساب المقابل','مدين','دائن','الرصيد'],rows):'<p class="note">لا توجد حركات خلال الفترة.</p>')+
      line('إجمالي المدين',amount(debits))+line('إجمالي الدائن',amount(credits))+line('الرصيد الختامي',signed(balance))+'</section>';
  }
  if(ledgerAccountId&&names.has(ledgerAccountId)){
    const members=new Set([ledgerAccountId]);
    const accountsById=new Map(accounts.map(account=>[account.id,account]));
    for(const id of ordered)if(members.has(accountsById.get(id)?.parentId))members.add(id);
    return picker+statement(ledgerAccountId,members);
  }
  const active=ids.filter(id=>records.get(id)?.opening||records.get(id)?.lines.length);
  return picker+(active.length?active.map(id=>statement(id,[id])).join(''):'<p class="empty">لا توجد أرصدة أو حركات خلال الفترة.</p>');
}
