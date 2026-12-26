import { WashiTape } from "@/components/decor/WashiTape";
import { cn } from "@/lib/utils";

interface PolaroidProps {
  children: React.ReactNode;
  className?: string;
}

/** Moldura de fotografia impressa presa com fita. */
export function Polaroid({ children, className }: PolaroidProps) {
  return (
    <div className={cn("relative bg-dea-cream p-2 shadow-polaroid sm:p-3", className)}>
      <WashiTape className="top-0 left-1/2 -translate-y-1/2" />
      {children}
    </div>
  );
}
