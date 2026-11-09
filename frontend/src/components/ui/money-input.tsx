"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";

type MoneyInputProps = Omit<React.ComponentProps<"input">, "value" | "onChange" | "id"> & {
  id: string;
  value: number;
  onChange: (paise: number) => void;
};

function format(paise: number) {
  return ((Number(paise) || 0) / 100).toFixed(2);
}

export function MoneyInput({ value, onChange, ...props }: MoneyInputProps) {
  const [text, setText] = React.useState(format(value));
  const lastValue = React.useRef(value);

  React.useEffect(() => {
    if (value !== lastValue.current) {
      lastValue.current = value;
      setText(format(value));
    }
  }, [value]);

  return (
    <Input
      inputMode="decimal"
      value={text}
      onChange={(event) => {
        const raw = event.target.value;
        if (!/^\d*(\.\d{0,2})?$/.test(raw)) return;
        setText(raw);
        const paise = raw === "" ? 0 : Math.round(Number(raw) * 100);
        lastValue.current = paise;
        onChange(paise);
      }}
      onBlur={() => setText(format(value))}
      {...props}
    />
  );
}
