import React, { useEffect, useRef, useState } from 'react';

// Campo numerico che accetta la virgola italiana ("22,5") su ogni tastiera.
// Con type="number" alcune tastiere Android (Samsung) non lasciano scrivere
// la virgola e Safari la scarta: qui è testo con tastierino numerico.

interface NumberFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onValueChange: (value: number) => void;
  decimals?: boolean;
  emptyWhenZero?: boolean;
}

function format(v: number, emptyWhenZero: boolean): string {
  if (emptyWhenZero && v === 0) return '';
  return String(v).replace('.', ',');
}

export function parseDecimal(text: string): number {
  const n = parseFloat(text.replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export const NumberField: React.FC<NumberFieldProps> = ({
  value,
  onValueChange,
  decimals = true,
  emptyWhenZero = true,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [text, setText] = useState(() => format(value, emptyWhenZero));
  const focused = useRef(false);

  // Se il valore cambia da fuori (es. "copia dall'ultima volta"), si aggiorna
  useEffect(() => {
    if (!focused.current) setText(format(value, emptyWhenZero));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      {...rest}
      type="text"
      inputMode={decimals ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={text}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
        onFocus?.(e);
      }}
      onBlur={(e) => {
        focused.current = false;
        setText(format(value, emptyWhenZero));
        onBlur?.(e);
      }}
      onChange={(e) => {
        let t = e.target.value.replace('.', ',');
        t = decimals ? t.replace(/[^\d,]/g, '').replace(/,(?=.*,)/g, '') : t.replace(/\D/g, '');
        setText(t);
        onValueChange(decimals ? parseDecimal(t) : parseInt(t, 10) || 0);
      }}
    />
  );
};
