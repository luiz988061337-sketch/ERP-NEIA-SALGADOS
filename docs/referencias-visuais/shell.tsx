import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Bell, CircleHelp, Search, UserRound } from "lucide-react";
import { AdminShell } from "../../src/components/admin/admin-shell";

export function renderShell(aba: string, content: string) {
  return renderToStaticMarkup(
    <AdminShell aba={aba} usuario="Equipe de gestão" menuCentralAtendente
      onAba={() => {}} onRefresh={() => {}} onSair={() => {}}>
      <div className="neia-a01 referencia">
        <header className="neia-a01-topo">
          <label className="neia-a01-busca">
            <Search size={20} aria-hidden />
            <input className="mock-search" placeholder="Buscar no sistema" aria-label="Buscar no sistema" readOnly />
          </label>
          <div className="neia-a01-controles">
            <button type="button"><Bell size={17} aria-hidden /> Alertas</button>
            <button type="button"><CircleHelp size={17} aria-hidden /> Ajuda</button>
            <button type="button"><UserRound size={17} aria-hidden /> <span>Perfil<span className="neia-a01-perfil-papel">Administrador</span></span></button>
          </div>
        </header>
        <div dangerouslySetInnerHTML={{ __html: content }} />
      </div>
    </AdminShell>,
  );
}
