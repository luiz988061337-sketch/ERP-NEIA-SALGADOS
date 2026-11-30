/** Cliente Supabase em memória para o banco de ensaio do modal H02. */
function construtor() {
  const api: Record<string, (...args: unknown[]) => unknown> = {
    select: () => api,
    eq: () => api,
    in: () => api,
    gte: () => api,
    order: () => api,
    limit: () => api,
    abortSignal: () => api,
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    single: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve({ data: [], error: null }).then(resolve, reject),
  };
  return api;
}

export const supabase = {
  from: () => construtor(),
  async rpc() {
    return { data: { status: "editado" }, error: null };
  },
};
