import { useEffect, useState } from "react";
import {
  carregarConfiguracaoModalidades,
  carregarConfiguracoesProdutos,
  EVENTO_CATALOGO_LOCAL,
} from "./configuracao-comercial";
import { carregarCombosLocais, carregarVinculos } from "./vinculos-operacionais";

function ler() {
  return {
    configuracoesProdutos: carregarConfiguracoesProdutos(),
    configuracaoModalidades: carregarConfiguracaoModalidades(),
    combos: carregarCombosLocais(),
    vinculos: carregarVinculos(),
  };
}

/** Mesma fonte local de conferência usada por Admin, PDV e cardápio. */
export function useCatalogoComercialLocal() {
  const [estado, setEstado] = useState(ler);
  useEffect(() => {
    const sincronizar = () => setEstado(ler());
    window.addEventListener(EVENTO_CATALOGO_LOCAL, sincronizar);
    window.addEventListener("storage", sincronizar);
    return () => {
      window.removeEventListener(EVENTO_CATALOGO_LOCAL, sincronizar);
      window.removeEventListener("storage", sincronizar);
    };
  }, []);
  return estado;
}
