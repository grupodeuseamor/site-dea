"use client";

import { Minus, Plus } from "lucide-react";
import { MAX_QUANTITY } from "@/components/providers/CartProvider";
import { Button } from "@/components/ui/button";

interface QuantityStepperProps {
  value: number;
  max?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  label: string;
}

export function QuantityStepper({
  value,
  max = MAX_QUANTITY,
  disabled = false,
  onChange,
  label,
}: QuantityStepperProps) {
  const ceiling = Math.max(1, Math.min(MAX_QUANTITY, Math.floor(max)));

  return (
    <fieldset className="flex items-center gap-1" disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => onChange(value - 1)}
        disabled={disabled || value <= 1}
        aria-label="Diminuir quantidade"
      >
        <Minus aria-hidden="true" />
      </Button>
      <output aria-live="polite" className="min-w-8 text-center font-semibold tabular-nums">
        {value}
      </output>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => onChange(value + 1)}
        disabled={disabled || value >= ceiling}
        aria-label="Aumentar quantidade"
      >
        <Plus aria-hidden="true" />
      </Button>
    </fieldset>
  );
}
