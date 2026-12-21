export function move<T>(items: T[], from: number, to: number) {
  if (
    from < 0 ||
    from >= items.length ||
    from === to ||
    to < 0 ||
    to >= items.length
  )
    return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function ordered<T extends { id: string | number }>(
  items: T[],
  ids: string[],
) {
  const rank = new Map(ids.map((id, i) => [id, i]));
  return [...items].sort(
    (a, b) =>
      (rank.get(String(a.id)) ?? ids.length) -
      (rank.get(String(b.id)) ?? ids.length),
  );
}
