"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatSizeLabel } from "@/lib/formatters";
import { PRODUCT_SIZE_TYPES, type ProductSizeType } from "@/types/product";

export interface DraftSize {
  size: ProductSizeType;
  stockQuantity: number;
  active: boolean;
}

interface SizeMatrixEditorProps {
  sizes: DraftSize[];
  onChange: (sizes: DraftSize[]) => void;
}

export function SizeMatrixEditor({ sizes, onChange }: SizeMatrixEditorProps) {
  const usedSizes = new Set(sizes.map((item) => item.size));
  const availableToAdd = PRODUCT_SIZE_TYPES.filter((size) => !usedSizes.has(size));

  function addSize() {
    const next = availableToAdd[0];
    if (!next) return;
    onChange([...sizes, { size: next, stockQuantity: 0, active: true }]);
  }

  function updateRow(index: number, patch: Partial<DraftSize>) {
    onChange(sizes.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  function removeRow(index: number) {
    if (sizes.length <= 1) return;
    onChange(sizes.filter((_, idx) => idx !== index));
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-dea-ink">Tamanhos e estoque *</p>
        <Button
          type="button"
          variant="outline"
          onClick={addSize}
          disabled={availableToAdd.length === 0}
        >
          <Plus aria-hidden="true" />
          Adicionar tamanho
        </Button>
      </div>

      <ul className="flex flex-col gap-2">
        {sizes.map((row, index) => (
          <li
            key={row.size}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-dea-line bg-dea-paper p-3"
          >
            <label className="flex flex-col gap-1 text-xs font-semibold text-dea-muted">
              Tamanho
              <select
                value={row.size}
                onChange={(event) =>
                  updateRow(index, { size: event.target.value as ProductSizeType })
                }
                className="min-h-11 rounded-lg border border-dea-line bg-dea-cream px-3 text-sm font-semibold text-dea-ink outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
              >
                {PRODUCT_SIZE_TYPES.map((option) => (
                  <option
                    key={option}
                    value={option}
                    disabled={option !== row.size && usedSizes.has(option)}
                  >
                    {formatSizeLabel(option)}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-dea-muted">
              Estoque
              <input
                type="number"
                min={0}
                step={1}
                value={row.stockQuantity}
                onChange={(event) => {
                  const parsed = Number.parseInt(event.target.value, 10);
                  updateRow(index, {
                    stockQuantity: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                  });
                }}
                className="min-h-11 w-28 rounded-lg border border-dea-line bg-dea-cream px-3 text-sm font-normal text-dea-ink tabular-nums outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
              />
            </label>

            <label className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-dea-ink">
              <input
                type="checkbox"
                checked={row.active}
                onChange={(event) => updateRow(index, { active: event.target.checked })}
                className="size-4 accent-dea-blue"
              />
              Ativo
            </label>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={sizes.length <= 1}
              onClick={() => removeRow(index)}
              aria-label={`Remover tamanho ${row.size}`}
              className="mt-4 ml-auto text-dea-heart"
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-dea-muted">
        Use &ldquo;Único&rdquo; quando o produto não tiver grade de tamanhos. Todo produto exige ao
        menos 1 tamanho.
      </p>
    </div>
  );
}
