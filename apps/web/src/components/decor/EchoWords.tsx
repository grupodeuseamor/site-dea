const ROWS = ["first", "second", "third"];

interface EchoWordsProps {
  /** Frase repetida no fundo. É enfeite: não é para ler. */
  phrase: string;
}

/** Palavras repetidas bem clarinhas no fundo de uma faixa (o pai precisa de `relative isolate`). */
export function EchoWords({ phrase }: EchoWordsProps) {
  const line = `${phrase} `.repeat(6);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 flex flex-col justify-center gap-1 overflow-hidden font-display text-5xl leading-none font-black font-soft whitespace-nowrap text-dea-cream/5 uppercase select-none sm:text-7xl"
    >
      {ROWS.map((row, index) => (
        <span key={row} className={index === 1 ? "-ml-8" : undefined}>
          {line}
        </span>
      ))}
    </div>
  );
}
