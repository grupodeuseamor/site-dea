import { cn } from "@/lib/utils";

const BURST_POINTS =
  "50.0,1.0 56.0,8.4 63.8,3.0 67.4,11.8 76.5,8.8 77.5,18.3 87.0,17.9 85.3,27.3 94.6,29.6 90.3,38.2 98.5,43.0 92.0,50.0 98.5,57.0 90.3,61.8 94.6,70.4 85.3,72.7 87.0,82.1 77.5,81.7 76.5,91.2 67.4,88.2 63.8,97.0 56.0,91.6 50.0,99.0 44.0,91.6 36.2,97.0 32.6,88.2 23.5,91.2 22.5,81.7 13.0,82.1 14.7,72.7 5.4,70.4 9.7,61.8 1.5,57.0 8.0,50.0 1.5,43.0 9.7,38.2 5.4,29.6 14.7,27.3 13.0,17.9 22.5,18.3 23.5,8.8 32.6,11.8 36.2,3.0 44.0,8.4";

interface PriceSealProps {
  children: React.ReactNode;
  className?: string;
}

/** Selo de preço: estrela vermelha de muitas pontas com o valor em Fraunces. */
export function PriceSeal({ children, className }: PriceSealProps) {
  return (
    <p
      className={cn(
        "relative flex size-28 shrink-0 rotate-6 items-center justify-center text-center font-display text-base font-black font-soft text-dea-cream",
        className,
      )}
    >
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        focusable="false"
        className="absolute inset-0 size-full text-dea-heart"
      >
        <polygon points={BURST_POINTS} fill="currentColor" />
      </svg>
      <span className="relative px-1">{children}</span>
    </p>
  );
}
