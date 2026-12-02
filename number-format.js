const quantityFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
const amountFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });
const fmt = value => quantityFormatter.format(Number(value) || 0);
const digits = value => value === null ? 'غير مسجّل' : amountFormatter.format(Number(value) || 0);

function plainNumber(value) {
  return String(value ?? '').replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) - (digit <= '٩' ? 1632 : 1776)))
    .replace(/[٬,]/g, '').replaceAll('٫', '.');
}

function readNumber(value) {
  const raw = plainNumber(value).trim();
  if (raw === '') return null;
  return /^(?:\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : NaN;
}

function groupedNumberText(value) {
  const raw = plainNumber(value);
  if (!/^\d*\.?\d*$/.test(raw)) return String(value ?? '');
  const [whole, fraction] = raw.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

function numberInput(id, value, { min = 0, max = '', precision = 2, required = true, attributes = '' } = {}) {
  return `<input type="text" id="${catalogEsc(id)}" inputmode="${precision ? 'decimal' : 'numeric'}" dir="ltr" data-grouped-number data-min="${min}" data-max="${max}" data-precision="${precision}"${required ? ' required' : ''} value="${catalogEsc(groupedNumberText(value))}" ${attributes}>`;
}

function formatNumberInput(event) {
  const input = event.target;
  if (!input.matches('[data-grouped-number]') || event.isComposing) return;
  const original = input.value;
  const characterCount = plainNumber(original.slice(0, input.selectionStart)).length;
  const grouped = groupedNumberText(original);
  if (grouped !== original) {
    input.value = grouped;
    let caret = 0;
    for (let remaining = characterCount; remaining > 0 && caret < grouped.length; caret++) {
      if (grouped[caret] !== ',') remaining--;
    }
    input.setSelectionRange(caret, caret);
  }
  const value = readNumber(grouped);
  const precision = Number(input.dataset.precision);
  const decimalPlaces = plainNumber(grouped).split('.')[1]?.length ?? 0;
  const invalid = value !== null && (!Number.isFinite(value) || value < Number(input.dataset.min) ||
    (input.dataset.max !== '' && value > Number(input.dataset.max)) || decimalPlaces > precision);
  input.setCustomValidity(invalid ? 'أدخل رقماً صالحاً ضمن حدود الحقل.' : '');
}
