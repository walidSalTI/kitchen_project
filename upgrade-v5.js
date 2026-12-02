// Read-only import of the previous storage format. The active book is saved separately.
function upgradeV5(book) {
  const local = 'SYP';
  const currentCode = code => code === 'SYP_NEW' ? local : code;
  const minor = value => Math.round(value / 100);
  function scaleFields(object, fields, convert = value => value / 100) {
    for (const field of fields) if (typeof object?.[field] === 'number') object[field] = convert(object[field]);
  }
  function native(value) {
    if (!value) return;
    if (value.code === local) value.amount = minor(value.amount);
    value.code = currentCode(value.code);
  }
  function allocate(lines, total) {
    const sum = lines.reduce((n, line) => n + line.amount, 0);
    let used = 0, assigned = 0;
    for (const line of lines) {
      used += line.amount;
      const cumulative = sum ? Math.round((used / sum) * total) : 0;
      line.amount = cumulative - assigned;
      assigned = cumulative;
    }
  }
  const amounts = {...book.value};
  for (const event of book.events) {
    for (const [id, delta] of Object.entries(event.values ?? {})) amounts[id] -= delta;
  }
  const carrying = {...amounts};
  scaleFields(carrying, Object.keys(carrying), minor);
  const documents = new Map();
  for (const event of book.events) {
    const source = documents.get(event.source);
    const currency = event.invoiceCurrency ?? source?.originalCurrency ?? local;
    documents.set(event.doc, {event, originalCurrency:currency});
    if (event.invoiceCurrency) event.invoiceCurrency = currentCode(currency);
    if (currency === local) {
      scaleFields(event, ['invoiceTotal'], minor);
      for (const row of event.purchaseRows ?? []) scaleFields(row, ['cost']);
    }
    for (const quote of Object.values(event.fx ?? {})) scaleFields(quote, ['rate']);
    for (const payment of event.cashPayments ?? []) native(payment);
    native(event.transfer?.sent);
    native(event.transfer?.received);
    scaleFields(event, ['saleUnitPrice','openingCost','productionUnitCost','suggestedPrice']);
    scaleFields(event.avcoAfter, Object.keys(event.avcoAfter ?? {}));
    event.amount = minor(event.amount);
    const converted = {};
    let issued = 0, received = 0;
    for (const [index, line] of (event.lines ?? []).entries()) {
      scaleFields(line, ['cost','sell','unit_cost','unit_price']);
      const id = line.item;
      amounts[id] += line.dir * line.value;
      let value = minor(line.value);
      if (source) value = source.event.lines[index].value;
      else if (line.dir < 0) value = amounts[id] === 0 ? carrying[id] : Math.min(carrying[id],value);
      else if (event.op === 'prep') value = issued;
      line.value = value;
      carrying[id] += line.dir * value;
      converted[id] = (converted[id] ?? 0) + line.dir * value;
      if (line.dir < 0) issued += value;
      else received += value;
    }
    for (const [id, original] of Object.entries(event.values ?? {})) {
      if (Object.hasOwn(converted,id)) continue;
      amounts[id] += original;
      converted[id] = source ? -source.event.values[id] : minor(original);
      carrying[id] += converted[id];
    }
    event.values = converted;
    if (source) event.amount = source.event.amount;
    else if (event.op === 'receive' || event.op === 'prep') event.amount = received;
    else if (event.op === 'waste') event.amount = issued;
    if (event.op === 'sale') event.cogs = issued;
    const journal = event.journal ?? [];
    if (source) journal.forEach((line,i) => {line.amount = source.event.journal[i].amount;});
    else {
      allocate(journal.filter(line => line.dr !== 'cogs'), event.amount);
      allocate(journal.filter(line => line.dr === 'cogs'), issued);
    }
    for (const line of journal) {
      native(line.debitNative);
      native(line.creditNative);
    }
    const cashLines = journal.filter(line => line.dr === 'cash' || line.cr === 'cash');
    for (const payment of event.cashPayments ?? []) {
      const line = cashLines.find(line => line.debitAccountId === payment.id || line.creditAccountId === payment.id);
      payment.baseAmount = line?.amount ?? minor(payment.baseAmount);
    }
    if (event.cashPaid != null) event.cashPaid = cashLines.reduce((n,line) => n + line.amount,0);
  }
  book.value = carrying;
  for (const lot of book.lots) scaleFields(lot,['cost','sell']);
  for (const values of [book.avg,book.lastAvg,book.prices]) scaleFields(values,Object.keys(values ?? {}));
  if (book.policy) book.policy.step = Math.max(0.01, minor(book.policy.step * 100) / 100);
  for (const [id,code] of Object.entries(book.cashCurrencies ?? {})) book.cashCurrencies[id] = currentCode(code);
  if (book.currencies) {
    book.currencies.SYP = {name:'ليرة سورية',color:book.currencies.SYP_NEW?.color ?? '#14b8a6'};
    delete book.currencies.SYP_NEW;
  }
  book.defaultCurrency = local;
  book.version = 6;
  return book;
}
