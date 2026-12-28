type Answer<T> = { data: T[] | null; error: { message: string } | null };

/** One request returns at most a thousand rows and says nothing about the rest, whatever limit it asks for. */
const PAGE = 1000;

/**
 * Reads past the thousand rows one request returns. The read must sort by something that never ties (end with the id),
 * or a row can fall between two pages.
 */
export async function everyRow<T>(read: (from: number, to: number) => PromiseLike<Answer<T>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = await read(from, from + PAGE - 1);
    if (page.error) throw page.error;
    rows.push(...(page.data ?? []));
    if ((page.data?.length ?? 0) < PAGE) return rows;
  }
}

/** The same, in the shape a single request answers in, for reads that sit beside others in one Promise.all. */
export const everyAnswer = async <T>(read: (from: number, to: number) => PromiseLike<Answer<T>>): Promise<{ data: T[]; error: null }> => ({ data: await everyRow(read), error: null });

/** Every row for a long list of ids. The ids travel in the web address, which is refused past a couple of hundred. */
export async function everyRowFor<T>(ids: readonly string[], read: (some: string[], from: number, to: number) => PromiseLike<Answer<T>>): Promise<T[]> {
  const slices = Array.from({ length: Math.ceil(ids.length / 150) }, (_, index) => ids.slice(index * 150, (index + 1) * 150));
  return (await Promise.all(slices.map((some) => everyRow((from, to) => read(some, from, to))))).flat();
}
