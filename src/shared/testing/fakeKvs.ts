// In-memory stand-in for @forge/kvs in unit tests: vi.mock('@forge/kvs', () => fakeKvsModule())
export function fakeKvsModule() {
  const data = new Map<string, unknown>();
  const query = (prefix = '', size = 10, after?: string) => ({
    where: (_field: 'key', cond: { prefix: string }) => query(cond.prefix, size, after),
    limit: (n: number) => query(prefix, n, after),
    cursor: (c: string) => query(prefix, size, c),
    getMany: async () => {
      const keys = [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = after ? keys.indexOf(after) + 1 : 0;
      const page = keys.slice(start, start + size);
      const more = start + size < keys.length;
      return { results: page.map((key) => ({ key, value: data.get(key) })), nextCursor: more ? page[page.length - 1] : undefined };
    },
  });
  return {
    kvs: {
      get: async (k: string) => data.get(k),
      set: async (k: string, v: unknown) => void data.set(k, structuredClone(v)),
      delete: async (k: string) => void data.delete(k),
      query: () => query(),
    },
    WhereConditions: { beginsWith: (prefix: string) => ({ prefix }) },
    __data: data,
  };
}
