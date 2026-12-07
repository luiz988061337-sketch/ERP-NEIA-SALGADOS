type Pagina<T> = { data: T[] | null; error: { message: string } | null };
export async function lerPaginas<T>(
  consultar: (inicio: number, fim: number) => PromiseLike<Pagina<T>>,
) {
  const linhas: T[] = [];
  const tamanho = 200;
  for (;;) {
    const { data, error } = await consultar(linhas.length, linhas.length + tamanho - 1);
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Página de dados indisponível.");
    if (!data.length) return linhas;
    linhas.push(...data);
  }
}
