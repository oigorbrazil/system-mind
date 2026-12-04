/** Junta classes CSS ignorando valores vazios (equivalente simples ao `cn` do shadcn, sem Tailwind). */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
