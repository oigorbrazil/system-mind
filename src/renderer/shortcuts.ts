/**
 * Atalhos que valem em qualquer lugar do editor, até com o cursor num campo de texto
 * (salvar, novo, abrir, início, lista, painel). Os demais ficam com o campo.
 */
export function isGlobalShortcut(e: KeyboardEvent): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
  const k = e.key.toLowerCase();
  if (k === 's' || k === 'n' || k === 'i') return true;
  if (k === 'o') return true; // Ctrl+O abre; Ctrl+Shift+O alterna mapa/lista
  if (k === 'h' && e.shiftKey) return true;
  return false;
}
