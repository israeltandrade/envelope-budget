# Divergências visuais do WebKitGTK no desktop (anotação para a Fase 4)

Anotação feita na validação humana do `.deb` da Fase 2 (#202), conforme o critério "divergências do WebKitGTK (cosméticas) anotadas como observações para a Fase 4 — sem corrigir".

## `select` nativos

- **Modo escuro:** o `<select>` fechado mantém um fundo marrom do tema nativo do GTK, ignorando `dark:bg-[#1E293B]` aplicado no elemento (o mesmo `<select>` no navegador/Chromium fica com o fundo slate esperado).
- **Altura/padding:** todos os `<select>` (claro e escuro) aparecem verticais e maiores que na versão web, divergindo da altura dos `<input>` vizinhos.
- **Suspeita técnica:** o WebKitGTK pinta `<select>` com a aparência nativa (`appearance: auto`) e não respeita padding/background do CSS como o Chromium. Candidato de correção na Fase 4: `appearance: none` + seta desenhada por CSS, alinhando altura e superfícies entre os dois runtimes.

## Contexto relacionado (já tratado fora da matriz visual)

- Em janela não maximizada, a altura padrão de 800 px podia ultrapassar a área útil de telas baixas e esconder a barra inferior; o app passou a abrir maximizado por padrão (`src-tauri/tauri.conf.json`).
