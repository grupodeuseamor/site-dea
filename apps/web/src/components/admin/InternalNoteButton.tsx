"use client";

import { StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function InternalNoteButton({ productName, note }: { productName: string; note: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Nota interna de ${productName}`}
          title="Nota interna"
          className="shrink-0 bg-dea-postit text-dea-text"
        >
          <StickyNote aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="bg-dea-postit">
        <p className="max-h-60 overflow-y-auto text-sm break-words whitespace-pre-wrap text-dea-text">
          {note}
        </p>
      </PopoverContent>
    </Popover>
  );
}
