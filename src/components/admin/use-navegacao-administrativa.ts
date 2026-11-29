import { useSession, useRoles } from "@/lib/session";

/**
 * Fonte única das decisões de navegação do menu lateral.
 *
 * Nenhuma rota habilita itens manualmente: AdminShell consulta a sessão e os
 * papéis aqui, e repassa o resultado para o menu aprovado. A Central da
 * Atendente existe para admin ou atendente; Pedidos do atendente é a variante
 * do atendente sem papel de admin.
 */
export function useNavegacaoAdministrativa() {
  const { user } = useSession();
  const { data: papeis } = useRoles(user?.id);
  const lista = papeis ?? [];
  const admin = lista.includes("admin");
  const atendente = lista.includes("atendente");

  return {
    admin,
    atendente,
    centralAtendente: admin || atendente,
    pedidosAtendente: atendente && !admin,
    papeisProntos: papeis !== undefined,
  };
}
