/**
 * Переносит from[i] на позицию «перед to[at]», где at указан для списка до переноса.
 * Возвращает новый индекс элемента.
 */
export function moveItem<T>(from: T[], i: number, to: T[], at: number): number {
  const index = from === to && at > i ? at - 1 : at;
  const [item] = from.splice(i, 1);
  to.splice(index, 0, item);
  return index;
}
