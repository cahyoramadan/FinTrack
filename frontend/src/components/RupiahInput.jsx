import React, { useLayoutEffect, useRef, useState } from 'react';
import { formatDigits, parseRupiah } from '@/lib/rupiah';

function formatField(raw, allowNegative) {
  const negative = allowNegative && String(raw).trim().startsWith('-');
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return negative ? '-' : '';
  return (negative ? '-' : '') + formatDigits(Number(digits));
}

export function RupiahInput({
  id,
  name,
  value,
  defaultValue = '',
  onValueChange,
  required = false,
  allowNegative = false,
  placeholder = '0',
}) {
  const initial = value !== undefined
    ? (value === '' || value === null ? '' : formatField(value, allowNegative))
    : (defaultValue === '' || defaultValue === null ? '' : formatField(defaultValue, allowNegative));

  const [display, setDisplay] = useState(initial);
  const inputRef = useRef(null);
  const caretDigits = useRef(null);

  const controlled = value !== undefined;
  const shown = controlled
    ? (value === '' || value === null ? '' : formatField(value, allowNegative))
    : display;

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || caretDigits.current === null) return;
    const target = caretDigits.current;
    caretDigits.current = null;
    let seen = 0;
    let pos = 0;
    while (pos < el.value.length && seen < target) {
      if (/\d/.test(el.value[pos]) || (allowNegative && pos === 0 && el.value[pos] === '-')) {
        seen += 1;
      }
      pos += 1;
    }
    el.setSelectionRange(pos, pos);
  }, [shown, allowNegative]);

  function handleChange(e) {
    const raw = e.target.value;
    const cursor = e.target.selectionStart ?? raw.length;
    const before = raw.slice(0, cursor);
    const count = (before.match(/\d/g) || []).length + (allowNegative && before.startsWith('-') ? 1 : 0);
    caretDigits.current = count;

    const formatted = formatField(raw, allowNegative);
    if (!controlled) setDisplay(formatted);
    if (onValueChange) {
      if (!formatted || formatted === '-') {
        onValueChange(formatted === '-' ? '-' : '');
      } else {
        const numeric = parseRupiah(formatted);
        onValueChange(formatted.startsWith('-') ? -numeric : numeric);
      }
    }
  }

  const numericValue = !shown || shown === '-'
    ? ''
    : (shown.startsWith('-') ? -parseRupiah(shown) : parseRupiah(shown));

  return (
    <div className="rupiah-field">
      <span className="rupiah-prefix" aria-hidden="true">Rp</span>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={shown}
        onChange={handleChange}
        required={required}
      />
      {name && <input type="hidden" name={name} value={numericValue} />}
    </div>
  );
}
