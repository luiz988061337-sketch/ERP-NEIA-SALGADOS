/** Sessão e papéis fictícios para o banco de ensaio do PDV. */
export const USUARIO_PDV_TESTE = "funcionario-pdv-teste";

export function useSession() {
  return {
    session: { user: { id: USUARIO_PDV_TESTE } },
    user: { id: USUARIO_PDV_TESTE },
    loading: false,
  };
}

export function useRoles() {
  return {
    data: ["admin"],
    isError: false,
    isFetching: false,
    refetch: async () => ({ data: ["admin"] }),
  };
}

export function usePerfil() {
  return { data: { id: USUARIO_PDV_TESTE }, isError: false, isFetching: false };
}

export function useStaffOnly() {
  return { staffOnly: false, painel: null, rolesPronto: true, roles: ["admin"] };
}
