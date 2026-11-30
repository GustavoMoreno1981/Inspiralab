"use client";

import { useEffect, useRef, type FocusEvent, type FormEvent, type KeyboardEvent } from "react";

const fieldClass =
  "box-border w-full min-w-0 max-w-full resize-none overflow-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere]";

function fit(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export function AutoGrowTextarea({
  value,
  defaultValue,
  onChange,
  onBlur,
  onKeyDown,
  ariaLabel,
  className = "",
  placeholder,
  required,
}: {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onBlur?: (event: FocusEvent<HTMLTextAreaElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  ariaLabel?: string;
  className?: string;
  placeholder?: string;
  required?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (ref.current) fit(ref.current);
  }, [value, defaultValue]);

  function onInput(event: FormEvent<HTMLTextAreaElement>) {
    fit(event.currentTarget);
  }

  const shared = {
    ref,
    rows: 1,
    "aria-label": ariaLabel,
    placeholder,
    onInput,
    onBlur: (event: FocusEvent<HTMLTextAreaElement>) => {
      onBlur?.(event);
      fit(event.currentTarget);
    },
    onKeyDown,
    required,
    className: `${fieldClass} ${className}`,
  };

  if (value !== undefined) {
    return <textarea {...shared} value={value} onChange={(event) => onChange?.(event.target.value)} />;
  }

  return <textarea {...shared} defaultValue={defaultValue} />;
}
