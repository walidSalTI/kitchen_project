const interfaceGlyphs = {
  add: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L20 8l-4-4L4 16zM13 7l4 4',
  price: 'M3 4h8l10 10-7 7L3 10zM7 8h.01',
  clearPrice: 'M3 4h8l10 10-7 7L3 10zM7 8h.01M10 14l5-5',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  archive: 'M3 4h18v5H3zM5 9v11h14V9m-7 3v5m-3-2 3 3 3-3',
  restore: 'M3 10h5V5M4 10a8 8 0 1 1 1 7',
  folder: 'M3 19V5h6l3 3h9v11zm9-9v6m-3-3h6',
  boxAdd: 'M3 8l9-5 9 5-9 5zM3 8v9l9 5 9-5V8m-9 5v9m4-6h4m-2-2v4',
  listAdd: 'M4 5h16M4 10h16M4 15h7m5-2v8m-4-4h8',
  file: 'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
  preview: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  back: 'M3 12h17m-6-6 6 6-6 6',
  composition: 'M5 3h12a2 2 0 0 1 2 2v16H5zM8 3v18m3-13h5m-5 4h5m-5 4h5',
  reverse: 'M4 10h6M4 10l4-4m-4 4 4 4m1-4h6a5 5 0 0 1 0 10h-2',
  dismiss: 'M6 6l12 12M18 6 6 18'
};

for (const dialog of document.querySelectorAll('dialog')) {
  let startedOutside = false;
  const outside = event => {
    if (event.target !== dialog) return false;
    const box = dialog.getBoundingClientRect();
    return event.clientX < box.left || event.clientX >= box.right ||
      event.clientY < box.top || event.clientY >= box.bottom;
  };
  dialog.addEventListener('pointerdown', event => {startedOutside = outside(event);});
  dialog.addEventListener('click', event => {
    if (startedOutside && outside(event)) dialog.close();
    startedOutside = false;
  });
}

function interfaceIcon(symbol) {
  return `<svg class="ui-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${interfaceGlyphs[symbol]}"/></svg>`;
}

function interfaceAction(symbol, label, attributes, { style = 'lotlink', showLabel = false, disabled = false } = {}) {
  const name = catalogEsc(label);
  const data = Object.entries(attributes).map(([key, value]) => ` data-${key}="${catalogEsc(String(value))}"`).join('');
  return `<button type="button" class="${style} ui-action${showLabel ? '' : ' ui-action-compact'}" aria-label="${name}" title="${name}"${data}${disabled ? ' disabled' : ''}>${interfaceIcon(symbol)}${showLabel ? `<span>${name}</span>` : ''}</button>`;
}
