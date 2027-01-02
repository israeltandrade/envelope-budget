---
title: "Envelope Budget — Arquitetura Desktop com Tauri 2"
project: "envelope-budget"
date: "2026-12-29"
status: "Consolidado — portado para a main"
language: "pt-BR"
---

# Envelope Budget — Arquitetura Desktop com Tauri 2

> [!IMPORTANT]
> **Errata (emenda de reconciliação, pós-#203).** Este documento foi escrito
> antes da execução da Fase 2 (ticket #201, PR #203) e parte do estado do
> branch naquele momento. Parte do que ele propõe como futuro **já foi
> implementado de fato** e hoje existe na `main`:
>
> - **`BackupFilePort`** já implementado (`src/runtime/ports.ts`), com
>   adaptadores browser e Tauri — ver ADR-0018.
> - **Exportação/restauração transacional:** a restauração de backup executa
>   wipe + load em transação única (`importAll` no repositório Dexie) —
>   all-or-nothing, decisão Q13.
> - **Triplo versionamento** (`APP_VERSION` / `DATABASE_SCHEMA_VERSION` /
>   `BACKUP_SCHEMA_VERSION`) já definido com fonte única e sanity check.
> - **`RuntimeInfoPort`** já existe (`src/runtime/ports.ts`), com adaptadores
>   browser e Tauri — sem painel de UI, pendência da Fase 3.
> - **Janela desktop abre maximizada por padrão** (`"maximized": true` em
>   `src-tauri/tauri.conf.json`, desde a #202).
>
> As fases do roadmap (§15) foram reconciliadas com esse estado: o diálogo
> nativo de salvar/abrir (antes listado na Fase 1) foi realizado na Fase 2, e
> os builds iniciais de Windows e macOS saíram da Fase 3 para a Fase 4.

> **Proposta técnica:** transformar o Envelope Budget em um aplicativo desktop multiplataforma, preservando React, TypeScript e o domínio financeiro existente. Tauri será a camada de execução nativa; os ports manterão a aplicação independente de plataforma; Dexie/IndexedDB continuará sendo a persistência inicial. SQLite fica como evolução condicionada a evidências, não como requisito para empacotar o aplicativo.

## 1. Resumo executivo

A direção recomendada é:

- **Frontend:** manter React + TypeScript + Tailwind CSS e o build SPA do Vite.
- **Shell desktop:** Tauri 2, com backend Rust deliberadamente pequeno.
- **Domínio e aplicação:** continuar em TypeScript, sem dependência de React, Tauri, navegador ou banco de dados.
- **Persistência inicial:** manter os repositórios Dexie/IndexedDB, inclusive no WebView do Tauri.
- **Acesso a arquivos:** introduzir um `BackupFilePort`, com adaptadores para navegador e Tauri. No desktop, utilizar diálogos nativos e escrita/leitura controladas.
- **Distribuição web:** PWA como modalidade complementar, não como substituta obrigatória do desktop.
- **SQLite:** considerar somente depois de definir requisitos concretos de integridade, inspeção, volume, transações, backup ou interoperabilidade que justifiquem a migração.

A estratégia evita combinar três mudanças arriscadas em um único release: novo shell, novo banco e expansão do domínio financeiro. Primeiro removemos a fricção de execução; depois evoluímos investimentos e cartões; por último, se houver justificativa, substituímos o adaptador de persistência.

## 2. Contexto e premissas

Esta proposta considera as seguintes características do produto:

- Aplicação de finanças pessoais por envelopes, em pt-BR e BRL.
- Interface React, TypeScript e Tailwind CSS.
- Camadas já existentes ou planejadas para `domain`, `application`, `infra` e `ui`.
- Serviços de aplicação e ports de repositório.
- Persistência local, sem backend obrigatório.
- Backup/restauração JSON versionado e exportação CSV por entidade.
- Testes automatizados com Vitest e Testing Library, em volume aproximado de 933 testes informado durante o planejamento.
- Alvos de desktop: Linux (KDE Plasma/Wayland e XFCE), Windows e macOS.

### 2.1. Verificação antes de implementar

Antes de alterar diretórios ou contratos, confirmar no branch de trabalho:

1. Qual é a implementação efetiva dos repositórios: `localStorage`, IndexedDB/Dexie ou uma combinação.
2. Onde está o composition root atual e como os serviços recebem suas dependências.
3. Como o backup completo coleta, valida, migra e restaura os dados.
4. Se já existe `UnitOfWork` ou equivalente para operações que envolvem vários repositórios.
5. Como o build do Vite é configurado e se depende de recursos de servidor/SSR.
6. Quais contratos e formatos são efetivamente públicos e precisam de compatibilidade.

A documentação pública do repositório e o estado local de desenvolvimento podem divergir. A implementação deve partir do código e dos testes do branch atual, não de uma suposição sobre sua estrutura.

## 3. Por que Tauri 2

Tauri combina uma interface web com um shell nativo. A UI é renderizada pelo WebView fornecido pelo sistema operacional, enquanto o núcleo da aplicação desktop é compilado em Rust. A comunicação entre frontend e backend ocorre por IPC (inter-process communication), por APIs e plugins expostos de forma controlada.

Isso permite aproveitar a aplicação React sem distribuir um navegador Chromium completo com cada cópia do aplicativo.

### 3.1. WebView por plataforma

| Plataforma | WebView utilizado | Consequência arquitetural |
|---|---|---|
| Linux | WebKitGTK | Dependências do WebKitGTK e validação por distribuição/ambiente gráfico. |
| Windows | Microsoft Edge WebView2 | Runtime WebView2 necessário; em versões modernas do Windows normalmente já está disponível. |
| macOS | WKWebView | Utiliza o framework WebKit fornecido pelo macOS. |

O shell é comum, mas o mecanismo de renderização não é idêntico nos três sistemas. Portanto, não se deve presumir que tipografia, formulários, foco, rolagem, seleção de texto, diálogos e comportamento de CSS serão rigorosamente iguais sem testes.

### 3.2. O que Tauri resolve

- Abre uma janela de aplicativo própria, sem aba externa do navegador.
- Elimina Node.js e npm como dependências de execução para o usuário final.
- Permite distribuir instaladores e pacotes desktop.
- Integra menus, janelas, ícones e diálogos nativos.
- Expõe acesso controlado ao sistema de arquivos.
- Oferece caminho para atualizações assinadas.
- Permite adicionar SQLite futuramente sem reescrever a UI ou o domínio.

### 3.3. O que Tauri não resolve automaticamente

- Não torna o IndexedDB um banco de dados externo e universal.
- Não sincroniza dados entre dispositivos.
- Não elimina diferenças entre WebKitGTK, WebView2 e WKWebView.
- Não elimina a necessidade de assinatura/notarização dos pacotes quando exigida pela plataforma.
- Não transforma automaticamente o backend Rust em um domínio financeiro compartilhado.
- Não torna qualquer acesso ao sistema de arquivos seguro por padrão: permissões e escopos precisam ser mínimos.

## 4. Arquitetura proposta

### 4.1. Visão de alto nível

```mermaid
flowchart TB
    subgraph UI[UI — React + TypeScript]
      NAV[Planejamento · Movimentações · Investimentos · Dashboard]
      PREF[Configurações · Atalhos]
      ACTIONS[Toolbar · Backup]
    end

    subgraph APP[Application — casos de uso e serviços]
      USE[Use cases / Application Services]
      BACKUP[Backup Service]
      PORTS[Ports / Contracts]
      UOW[Unit of Work]
    end

    subgraph DOMAIN[Domain + Core — regras puras]
      MONEY[Money / Datas / IDs]
      BUDGET[Fontes · Receitas · Envelopes · Movimentações]
      FUTURE[Cartões · Faturas · Investimentos]
      RULES[Invariantes e cálculos]
    end

    subgraph ADAPTERS[Infrastructure — adaptadores]
      DEXIE[Dexie / IndexedDB]
      PREFS[Preferences Adapter]
      WEBFILES[Browser Backup Files]
      TAURIFILES[Tauri Dialog + File Access]
      CLOCK[Clock / Runtime / UUID]
    end

    NAV --> USE
    PREF --> USE
    ACTIONS --> BACKUP
    USE --> PORTS
    BACKUP --> PORTS
    USE --> DOMAIN
    PORTS --> UOW
    PORTS --> DEXIE
    PORTS --> PREFS
    PORTS --> WEBFILES
    PORTS --> TAURIFILES
    PORTS --> CLOCK
    DOMAIN --> RULES
```

A direção das dependências deve apontar para dentro: UI e infraestrutura dependem dos contratos e das regras do núcleo; o domínio não conhece as tecnologias externas.

### 4.2. Responsabilidades por camada

| Camada | Responsabilidade | Pode conhecer | Não deve conhecer |
|---|---|---|---|
| `ui` | Apresentação, interação, acessibilidade e estado transitório | Serviços de aplicação, view models, tipos de UI | SQL, Dexie, caminhos de arquivo, APIs Rust diretamente |
| `application` | Casos de uso, coordenação, validação de fluxo e transações | Domínio e ports | React, Tauri, IndexedDB, WebView |
| `domain` / `core` | Entidades, value objects, políticas, cálculos e invariantes | Tipos puros e funções determinísticas | React, DOM, Tauri, filesystem, Dexie, SQL |
| `infra` | Implementações concretas dos ports | Dexie, APIs do browser, plugins Tauri, SQLite futuro | Decisões de negócio que deveriam estar no domínio |
| `src-tauri` | Inicialização desktop, capabilities e integração nativa mínima | Tauri, Rust e APIs específicas do host | Regras financeiras duplicadas já implementadas em TypeScript |

### 4.3. Regra de dependência

O domínio não deve importar:

- `react` ou bibliotecas de UI;
- `@tauri-apps/*`;
- `window`, `document`, `localStorage`, `indexedDB` ou `navigator`;
- Dexie;
- APIs de filesystem;
- SQL ou drivers de banco.

A aplicação também não deve realizar verificações de plataforma espalhadas, como `if (window.__TAURI__)` dentro de serviços financeiros. A escolha do runtime deve ocorrer uma única vez na composição inicial.

## 5. Estrutura de diretórios sugerida

A estrutura deve adaptar-se ao repositório real. Não é necessário reorganizar tudo apenas para atingir uma árvore ideal.

```text
envelope-budget/
├── src/
│   ├── domain/
│   │   ├── money/
│   │   ├── dates/
│   │   ├── balance-sources/
│   │   ├── income-categories/
│   │   ├── expense-envelopes/
│   │   ├── transactions/
│   │   ├── credit-cards/          # evolução futura
│   │   └── investments/           # evolução futura
│   ├── application/
│   │   ├── ports/
│   │   ├── services/
│   │   ├── use-cases/
│   │   └── dto/
│   ├── infra/
│   │   ├── persistence/
│   │   │   └── dexie/
│   │   ├── files/
│   │   │   ├── browser-backup-file.adapter.ts
│   │   │   └── tauri-backup-file.adapter.ts
│   │   ├── preferences/
│   │   └── runtime/
│   ├── ui/
│   │   ├── components/
│   │   ├── sections/
│   │   ├── settings/
│   │   └── commands/
│   ├── app/
│   │   ├── create-web-runtime.ts
│   │   ├── create-tauri-runtime.ts
│   │   └── bootstrap.tsx
│   └── main.tsx
├── src-tauri/
│   ├── src/
│   │   └── lib.rs
│   ├── capabilities/
│   │   └── default.json
│   ├── icons/
│   ├── Cargo.toml
│   ├── build.rs
│   └── tauri.conf.json
├── public/
├── tests/
│   ├── contracts/
│   ├── integration/
│   └── e2e/
├── package.json
└── vite.config.ts
```

`src-tauri` deve permanecer pequeno. Não se deve migrar módulos de domínio para Rust apenas para “usar melhor” Tauri.

## 6. Ports e contratos de infraestrutura

Os ports devem representar capacidades que realmente variam entre ambientes. Evitar uma abstração genérica para cada função trivial.

### 6.1. Repositórios

Os contratos atuais devem ser preservados sempre que já estiverem adequados. Em termos conceituais:

```ts
interface BalanceSourceRepository { /* operações de Fontes de Saldo */ }
interface IncomeCategoryRepository { /* operações de categorias */ }
interface ExpenseEnvelopeRepository { /* operações de Envelopes */ }
interface TransactionRepository { /* operações de movimentações */ }
interface ToolboxNoteRepository { /* notas da toolbox */ }

// Introduzir quando os respectivos domínios forem implementados:
interface CreditCardRepository { /* cartões, compras e ciclos/faturas */ }
interface InvestmentRepository { /* ativos, posições e operações */ }
```

Os serviços de aplicação devem depender das interfaces, não dos repositórios Dexie concretos.

### 6.2. Unit of Work

Operações que alteram mais de um agregado ou repositório precisam de uma fronteira transacional explícita.

```ts
interface UnitOfWork {
  execute<T>(work: () => Promise<T>): Promise<T>;
}
```

O exemplo é conceitual: a assinatura final deve respeitar o mecanismo transacional do adaptador e garantir que as operações de repositório executadas dentro do bloco participem da mesma transação.

Casos que precisarão dessa garantia:

- Registrar uma movimentação que afeta mais de um registro.
- Criar compra parcelada e todas as suas parcelas.
- Fechar fatura e consolidar os itens do ciclo.
- Pagar uma fatura e registrar a saída da Fonte de Saldo e a liquidação da obrigação.
- Realizar aporte ou resgate com atualização de caixa e posição de investimento.
- Restaurar um backup completo.

Se a implementação atual não possuir `UnitOfWork`, criar apenas a abstração necessária à consistência real. Não introduzir uma camada transacional fictícia que não seja respeitada pelos repositórios.

### 6.3. Port de arquivos para backup e exportação

A limitação atual de `downloadTextFile` deve ser resolvida pela abstração do caso de uso, não por condicionais espalhadas na UI.

```ts
type FileOperationResult<T> =
  | { status: "completed"; value: T }
  | { status: "cancelled" };

interface BackupFilePort {
  saveTextFile(input: {
    suggestedName: string;
    mimeType: string;
    contents: string;
    extension: string;
  }): Promise<FileOperationResult<{ fileName?: string }>>;

  openTextFile(input: {
    extensions: string[];
  }): Promise<FileOperationResult<{ contents: string; fileName?: string }>>;
}
```

O contrato distingue explicitamente sucesso de cancelamento. Um erro de leitura ou escrita deve ser lançado/retornado como erro operacional, não confundido com cancelamento.

Adaptadores:

- `BrowserBackupFileAdapter`: usa as APIs disponíveis no navegador; quando `showSaveFilePicker` não existir, usa o fallback de download e informa que o navegador não fornece confirmação confiável de conclusão/cancelamento.
- `TauriBackupFileAdapter`: abre diálogo nativo e executa a leitura/escrita por uma API nativa permitida.

No Tauri, `save()` do plugin de diálogo pode retornar um caminho ou `null` quando o usuário cancela. Essa informação deve chegar ao caso de uso e à UI sem inferência por evento de download.

### 6.4. Outros ports úteis

| Port | Uso | Implementação web | Implementação desktop |
|---|---|---|---|
| `PreferencesPort` | Preferências duráveis | Dexie ou armazenamento web | Inicialmente Dexie; opção de arquivo/chave-valor no futuro |
| `ClockPort` | Data/hora atual | `Date` do browser, encapsulado | Relógio do sistema, encapsulado |
| `IdGeneratorPort` | IDs | UUID compatível com browser | UUID compatível com desktop |
| `RuntimeInfoPort` | Versão e capacidades do ambiente | Browser/PWA | Informações do Tauri |
| `BackupFilePort` | Abrir/salvar arquivo | File System Access API ou download/upload | Dialog nativo + filesystem |

Não criar ports para funcionalidades que não variam ou que ainda não possuem caso de uso concreto.

## 7. Composition root: escolher o runtime uma vez

O composition root instancia os adaptadores e injeta as dependências nos serviços.

### 7.1. Runtime web

```text
createWebRuntime()
  ├── Dexie repositories
  ├── Dexie UnitOfWork
  ├── BrowserBackupFileAdapter
  ├── BrowserPreferencesAdapter
  ├── BrowserRuntimeInfo
  └── Application services
```

### 7.2. Runtime Tauri

```text
createTauriRuntime()
  ├── Dexie repositories (primeira versão desktop)
  ├── Dexie UnitOfWork
  ├── TauriBackupFileAdapter
  ├── Preferences adapter
  ├── TauriRuntimeInfo
  └── Application services
```

### 7.3. Bootstrap conceitual

```ts
async function bootstrap() {
  const runtime = isTauriEnvironment()
    ? await createTauriRuntime()
    : await createWebRuntime();

  const services = createApplicationServices(runtime);
  renderApplication({ services, runtime });
}
```

O detector de ambiente deve ficar confinado a `bootstrap`/composition root. O restante da aplicação recebe serviços e capacidades já resolvidos.

Evitar:

```ts
// Não fazer em cada componente ou serviço financeiro.
if (window.__TAURI__) {
  // regra especial de negócio
}
```

O estado da interface pode receber um `RuntimeInfo` para decidir se exibe determinada ação, mas não deve escolher uma implementação de repositório por conta própria.

## 8. Persistência: Dexie primeiro, SQLite opcional

### 8.1. Primeira versão desktop com IndexedDB

Manter Dexie dentro do WebView é a opção de menor risco para o MVP desktop:

- Não exige reescrever repositórios.
- Preserva os testes e a lógica atuais.
- Evita uma migração de banco no mesmo release do shell.
- Permite validar Tauri, arquivos, empacotamento e usabilidade isoladamente.

**Atenção:** IndexedDB é associado à origem/contexto de armazenamento do WebView. Os dados do navegador externo não serão compartilhados automaticamente com o aplicativo Tauri. A instalação desktop terá sua própria base e exigirá migração explícita.

IndexedDB também não é um arquivo de banco convencional que o usuário possa copiar/inspecionar diretamente. O backup JSON continua sendo essencial.

### 8.2. Quando considerar SQLite

Migrar para SQLite somente quando ao menos um requisito concreto justificar o custo, por exemplo:

- Necessidade de inspecionar/recuperar o banco por ferramentas convencionais.
- Exigência de transações e constraints que não sejam bem atendidas pelo adaptador atual.
- Necessidade de cópias de segurança consistentes em arquivo.
- Crescimento de volume ou consultas que demonstrem limitação real do IndexedDB.
- Requisitos operacionais de integridade, exportação ou interoperabilidade.

SQLite não melhora automaticamente o modelo de domínio nem corrige regras financeiras equivocadas.

### 8.3. Adaptação sem reescrever a aplicação

```text
Application Services
        |
   Repository Ports
      /       \
 Dexie       SQLite
 Adapter     Adapter
```

Os dois adaptadores devem implementar os mesmos contratos e passar pela mesma suíte de testes de contrato.

### 8.4. Versões independentes

Manter três números distintos:

- `APP_VERSION`: versão distribuída do aplicativo.
- `DATABASE_SCHEMA_VERSION`: versão estrutural do banco de dados.
- `BACKUP_SCHEMA_VERSION`: versão do formato JSON de intercâmbio.

Eles não devem ser tratados como equivalentes. Uma atualização do layout pode não alterar o banco; uma migração do banco pode não alterar o formato do backup; e um novo formato de backup pode suportar mais de uma versão de aplicativo.

## 9. Backup, restauração e migração navegador → desktop

### 9.1. Backup como contrato de portabilidade

O JSON versionado deve ser o formato de intercâmbio oficial, independente de Dexie ou SQLite.

Fluxo de exportação:

1. Serviço de backup coleta snapshots consistentes dos repositórios.
2. Serializador gera o formato de backup e inclui `BACKUP_SCHEMA_VERSION`.
3. Validador verifica estrutura e invariantes básicas.
4. `BackupFilePort` solicita destino ao usuário.
5. A UI informa sucesso, cancelamento ou falha de gravação.

Fluxo de restauração:

1. Usuário escolhe o arquivo.
2. Leitura ocorre sem modificar a base.
3. Schema é identificado.
4. Migrações de formato são aplicadas em memória.
5. Dados são validados estrutural e semanticamente.
6. A UI apresenta um resumo do que será importado/substituído.
7. O serviço executa a gravação de forma atômica, conforme a capacidade do adaptador.
8. O resultado é verificado e apresentado.

Nunca limpar a base atual antes de validar integralmente o arquivo. Em caso de falha, os dados anteriores devem permanecer intactos.

### 9.2. Migração de dados do navegador para Tauri

O IndexedDB do navegador e o IndexedDB do WebView desktop são armazenamentos distintos. A migração deve ser explícita:

```mermaid
flowchart TD
  A[Aplicação no navegador] --> B[Exportar backup JSON]
  B --> C[Validar schema e conteúdo]
  C --> D{Backup válido?}
  D -->|Não| E[Exibir erros; não alterar dados]
  D -->|Sim| F[Aplicativo Tauri: importar]
  F --> G[Aplicar migrações de formato]
  G --> H[Validar invariantes]
  H --> I[Gravar atomicamente]
  I --> J[Conferir contagens e totais]
  J --> K[Confirmar migração]
```

Recomendação: manter a versão web disponível durante a transição. Não apagar os dados do navegador depois da importação. Orientar o usuário a manter um backup externo até confirmar que a aplicação desktop contém todos os registros esperados.

### 9.3. Exportação CSV

A exportação CSV por entidade pode compartilhar o `BackupFilePort`, mas deve manter serializadores separados do backup JSON. CSV é formato de intercâmbio tabular, não substituto do backup completo.

## 10. Integração nativa Tauri

### 10.1. Escopo inicial do backend Rust

O backend Rust deve ser pequeno e limitado a:

- Configuração e ciclo de vida da janela.
- Registro de plugins necessários.
- Diálogos e acesso a arquivos autorizados.
- Informações do runtime.
- Integrações nativas que não tenham alternativa adequada no frontend.

Não duplicar nele:

- Cálculos de saldo.
- Regras de envelope.
- Regras de cartão/fatura.
- Regras de investimento.
- Validação de movimentações.
- Serialização de domínio que pertence à aplicação TypeScript.

### 10.2. Diálogos e filesystem

Para o primeiro release, usar o plugin de diálogo do Tauri e um mecanismo de filesystem com escopo restrito, ou um comando Rust próprio que receba o caminho selecionado e o conteúdo validado.

A escolha entre plugin de filesystem e comando próprio deve ser feita após revisar a API e as permissões necessárias. Em ambos os casos:

- Não conceder acesso irrestrito ao disco.
- Não habilitar leitura/escrita de diretórios inteiros sem necessidade.
- Não confiar em nome de arquivo, extensão ou MIME type como validação de conteúdo.
- Tratar cancelamento separadamente de falha.
- Não executar dados importados como código.

### 10.3. Capabilities e permissões

Tauri 2 utiliza capabilities para controlar quais comandos e plugins podem ser chamados por cada janela/WebView.

Princípios:

1. Começar com a menor lista possível de permissões.
2. Ativar somente os plugins necessários.
3. Definir scopes explícitos para caminhos, quando aplicável.
4. Não conceder acesso amplo a `$HOME` sem necessidade comprovada.
5. Separar permissões de leitura e escrita.
6. Revisar as capabilities sempre que um plugin novo for adicionado.
7. Nunca considerar a UI como fronteira de segurança suficiente: o backend deve validar entradas e caminhos.

### 10.4. CSP e recursos remotos

Configurar uma Content Security Policy restritiva. Evitar carregar scripts de CDN ou código remoto na aplicação desktop. A aplicação distribuída deve utilizar os assets versionados dentro do pacote.

O funcionamento financeiro essencial deve permanecer offline. Recursos externos opcionais, se existirem no futuro, não podem impedir abertura, consulta ou edição dos dados locais.

## 11. UX e navegação previstas para o desktop

### 11.1. Navegação principal

A navegação principal recomendada:

1. Planejamento.
2. Movimentações.
3. Investimentos.
4. Dashboard.

Backup deixa de ser uma seção de primeiro nível e passa a ser uma ação da toolbar. Configurações também fica fora da navegação principal, acessível por ícone/botão próprio.

### 11.2. Toolbar

A toolbar deve conter somente ações de contexto geral:

- Ação principal contextual, como “Nova movimentação”, quando pertinente.
- Backup, com opções de exportar/restaurar e exportações CSV.
- Configurações.

Não misturar operações perigosas, como reset total, com ações frequentes sem confirmação e explicação claras.

### 11.3. Configurações

Agrupar preferências em seções:

- Aparência: tema e densidade.
- Exibição: ocultação de valores e formato de apresentação.
- Atalhos: personalização, conflito e restauração dos padrões.
- Dados: backup, restauração e diagnóstico.
- Aplicativo: versão, ambiente e informações de armazenamento.

A moeda do domínio continua BRL. Preferências de apresentação não devem introduzir suporte a múltiplas moedas sem modelagem explícita de câmbio e arredondamento.

### 11.4. Atalhos

Implementar um registro central de comandos, em vez de listeners independentes por componente.

Cada comando deve ter:

- ID estável.
- Rótulo e descrição.
- Atalho padrão.
- Escopo (global dentro do aplicativo, seção ou modal).
- Handler.
- Política de repetição, quando aplicável.

Regras de ergonomia e prevenção de conflitos:

- Não executar atalhos quando o foco estiver em `input`, `textarea`, `select` ou elemento `contenteditable`, salvo exceções explícitas.
- Não interferir em composição IME.
- Evitar repetir operações destrutivas em `keydown` contínuo.
- Respeitar escopo de modal e permitir `Esc` para fechamento quando apropriado.
- Detectar colisões entre comandos configurados.
- Evitar combinações reservadas por navegador ou sistema operacional.
- Não implementar atalhos globais do sistema operacional no MVP.

As combinações padrão precisam ser testadas em KDE Plasma, XFCE, Windows e macOS. `Ctrl+1..9` deve ser evitado como padrão por conflito com a troca de abas dos navegadores.

## 12. Cartões e investimentos: fronteiras de domínio futuras

A inclusão de Tauri não deve ditar o modelo de negócio. Os novos subdomínios devem entrar na camada de domínio e ser persistidos por novos repositórios, sem regras em Rust ou na UI.

### 12.1. Cartões de crédito

Cartão não deve ser modelado como Fonte de Saldo. Fonte representa dinheiro custodiado; cartão representa um instrumento de crédito e uma obrigação.

Entidades futuras possíveis:

- `CreditCard`: limite, emissor opcional, últimos quatro dígitos, dia de fechamento e vencimento.
- `CardPurchase`: compra original, data, descrição, valor e vínculo com Envelope.
- `Installment`: parcela, número, valor e ciclo/fatura correspondente.
- `Invoice`: período, fechamento, vencimento e composição.
- `CardPayment`: liquidação total ou parcial vinculada à Fonte de Saldo.
- `CardRefund`: estorno/devolução associado à compra original.

Invariantes fundamentais:

1. Compra no cartão não debita imediatamente a Fonte de Saldo.
2. Compra gera obrigação e registra consumo orçamentário conforme a política adotada.
3. Pagamento de fatura debita a Fonte de Saldo e reduz a obrigação.
4. Pagamento de fatura não gera uma segunda despesa no Envelope.
5. A soma das parcelas deve ser exatamente igual ao total da compra.
6. Faturas fechadas não devem mudar silenciosamente por alteração posterior dos parâmetros do cartão.
7. Limite disponível não é dinheiro disponível em conta.

A política de reconhecimento das compras parceladas precisa ser decidida explicitamente: gasto integral na data da compra; reconhecimento por parcela; ou indicadores separados para gasto realizado e compromissos futuros. A recomendação é exibir separadamente gasto integral, valor da fatura do período, parcelas futuras e limite comprometido, evitando misturar grandezas.

### 12.2. Investimentos

Investimentos devem ter modelo próprio para ativos, classes, posições e operações. A integração com Fontes de Saldo ocorre por operações explícitas de aporte e resgate.

- Aporte: reduz caixa e aumenta posição investida.
- Resgate: reduz posição e aumenta caixa, separando principal e resultado quando necessário.
- Provento: deve ser classificado como rendimento/provento, não como valorização não realizada.
- Valorização de mercado: altera valor patrimonial, não caixa nem Envelope.

Evitar dupla contagem de dinheiro em conta de corretora e ativos custodiados pela mesma instituição. O Dashboard deve distinguir caixa, dívida, patrimônio investido e patrimônio líquido.

## 13. Distribuição e ciclo de build

### 13.1. Artefatos iniciais

| Plataforma | Formato inicial sugerido | Observações |
|---|---|---|
| Linux | `.deb` | Bom primeiro alvo para Debian/MX Linux e ambientes derivados; dependências do WebKitGTK precisam estar disponíveis. |
| Linux (alternativo) | AppImage | Distribuição portátil, mas tende a ser maior e tem requisitos de compatibilidade com glibc/WebKitGTK. Validar em distros-alvo. |
| Windows | MSI ou NSIS EXE | Escolher um formato principal para o MVP; adicionar WinGet posteriormente. |
| macOS | `.app` dentro de DMG | Para distribuição pública direta, prever Developer ID, assinatura e notarização. |

Não tentar publicar todos os formatos possíveis no primeiro release. A prioridade é produzir um artefato confiável por plataforma, validar instalação, atualização e persistência e depois ampliar os canais.

### 13.2. CI multiplataforma

Construir cada artefato no runner nativo correspondente:

- Ubuntu para `.deb`/AppImage.
- Windows para MSI/NSIS.
- macOS para `.app`/DMG.

A esteira deve executar:

1. Instalação reprodutível de dependências.
2. Lint e verificação de tipos.
3. Testes unitários e de integração.
4. Build web de produção.
5. Build Tauri por plataforma.
6. Verificação de artefatos e metadados.
7. Assinatura/notarização quando habilitadas.
8. Publicação como release de teste antes da distribuição pública.

O desenvolvimento pode continuar usando Node/npm. A meta é retirar Node da máquina do usuário final, não eliminar Node da cadeia de desenvolvimento.

### 13.3. Assinatura e notarização

Separar conceitos:

- **Assinatura do aplicativo/instalador:** identidade do publicador e confiança do sistema operacional.
- **Assinatura do update:** validação criptográfica do pacote recebido pelo atualizador Tauri.
- **Integridade dos dados:** garantia de que atualizações e migrações não corrompem a base financeira.

No macOS, distribuição direta normalmente exige assinatura Developer ID e notarização. No Windows, considerar assinatura Authenticode para reduzir alertas e estabelecer identidade do publicador. No Linux, a estratégia é diferente e depende do canal/pacote utilizado.

### 13.4. Atualizações e rollback

O atualizador Tauri deve ser habilitado somente quando houver infraestrutura mínima de releases, chave de assinatura protegida e processo de publicação previsível.

Requisitos:

- Assinar os artefatos de atualização.
- Manter a chave privada fora do repositório e dos artefatos públicos.
- Publicar metadados de versão e plataforma corretamente.
- Validar update em instalação limpa e instalação existente.
- Verificar comportamento offline e falha de download.
- Fazer backup antes de migrações de dados potencialmente destrutivas.

Rollback de binário não implica rollback automático do banco. Uma versão anterior do aplicativo pode não compreender um schema novo. Preferir migrações aditivas e declarar compatibilidade entre versão do aplicativo e `DATABASE_SCHEMA_VERSION`.

## 14. Testes e qualidade

A suíte existente é patrimônio do projeto. A introdução de Tauri não justifica reduzir cobertura ou mover regras financeiras para o backend nativo.

### 14.1. Testes por camada

| Camada | Testes necessários |
|---|---|
| Domain | Invariantes, cálculos, centavos, datas e regras determinísticas. |
| Application | Casos de uso, erros, cancelamentos, coordenação e atomicidade. |
| Infra/Dexie | Contratos de repositório, transações e migrações IndexedDB. |
| Files | Contrato comum dos adaptadores web e Tauri, incluindo cancelamento e falha. |
| Tauri | Inicialização, diálogos, capabilities, persistência após reinicialização e build empacotado. |
| E2E | Fluxos reais de backup, restauração, navegação e movimentação nos ambientes-alvo. |

### 14.2. Testes de contrato dos repositórios

Criar uma suíte compartilhada para cada interface de repositório. Toda implementação concreta (Dexie hoje, SQLite se vier a existir) deve passar pelos mesmos cenários.

### 14.3. Casos críticos

- Fechar e reabrir a aplicação sem perder dados.
- Executar sem internet.
- Exportar e cancelar o diálogo.
- Exportar e confirmar gravação.
- Selecionar arquivo incompatível.
- Restaurar backup válido.
- Restaurar backup inválido sem alterar dados atuais.
- Interromper uma operação composta e confirmar rollback.
- Abrir o aplicativo em KDE Plasma/Wayland e XFCE.
- Validar escala, fontes, foco, rolagem e atalhos em WebKitGTK, WebView2 e WKWebView.

### 14.4. Testes financeiros futuros

Exemplos de propriedades:

```text
Soma das parcelas = valor original da compra.
Transferência entre fontes não cria receita/despesa.
Compra no cartão não debita a Fonte de Saldo imediatamente.
Pagamento de fatura não cria nova despesa no Envelope.
Aporte reduz caixa e aumenta posição pelo valor correspondente.
Valorização não realizada não altera o caixa.
```

## 15. Roadmap de implementação

### Fase 0 — Auditoria e decisões arquiteturais

**Objetivo:** conhecer o estado real e congelar as fronteiras antes de criar o shell.

Entregas:

- Mapa dos diretórios e dependências atuais.
- Mapa dos repositórios e services.
- Identificação do composition root.
- Auditoria de backup e migrações.
- Decisão sobre a abstração `BackupFilePort`.
- ADRs aprovados.

Critério de saída: não existem dúvidas sobre quais partes da arquitetura atual serão reaproveitadas e quais contratos precisam ser introduzidos.

### Fase 1 — Spike Tauri 2 no Linux

**Objetivo:** provar que a aplicação atual roda como janela desktop sem reescrita.

Entregas:

- Adicionar Tauri 2 ao projeto.
- Configurar Vite como frontend SPA estático.
- Abrir a aplicação em janela própria.
- Manter Dexie/IndexedDB.
- Validar persistência após fechar e abrir.
- Testar execução offline.

> **Nota (emenda de reconciliação):** o item "integrar um diálogo nativo de
> salvar/abrir em protótipo" foi removido desta fase — o diálogo nativo foi
> realizado de fato na Fase 2 (ticket #201, PR #203), via `BackupFilePort`
> (ADR-0018), e não em protótipo.

Critério de saída: o build empacotado abre sem terminal, sem Node instalado na máquina-alvo e sem aba externa; dados continuam disponíveis após reinicialização.

### Fase 2 — Portabilidade de arquivos e backup

**Objetivo:** resolver exportação/restauração de maneira consistente em web e desktop.

Entregas:

- Implementar `BackupFilePort`.
- Implementar adaptador browser.
- Implementar adaptador Tauri.
- Propagar cancelamento explicitamente.
- Testar restauração atômica.
- Criar migração navegador → desktop por JSON.

Critério de saída: o usuário migra os dados sem acesso manual ao banco e consegue validar que os registros foram importados.

### Fase 3 — MVP desktop

**Objetivo:** preparar uma experiência de produto, não somente uma janela de teste.

Entregas:

- Ícones, nome, identificador e metadados de aplicativo.
- Toolbar com Backup.
- Painel de Configurações.
- Registro central de atalhos.
- Navegação principal revisada.
- `.deb` como primeiro pacote Linux.
- Documentação de instalação e backup.

> **Nota (emenda de reconciliação):** "Build inicial Windows e macOS" saiu
> desta fase e passou para a Fase 4 — Windows e macOS são fora de escopo da
> Fase 3, que entrega apenas Linux `.deb` (conforme #185).

Critério de saída: fluxos diários funcionam sem terminal; pacote é instalável; backup e restauração são confiáveis; testes existentes permanecem verdes.

### Fase 4 — Distribuição estável

**Objetivo:** endurecer a experiência nos três sistemas.

Entregas:

- Testes em Linux KDE/Wayland e XFCE.
- Build de Windows e macOS (transferido da Fase 3; fora de escopo da Fase 3
  conforme #185).
- Testes em Windows e macOS.
- Assinatura/notarização conforme canal de distribuição.
- Pipeline de release.
- Atualizador somente quando houver processo de assinatura e publicação estável.

Critério de saída: instalação, abertura, armazenamento, exportação, restauração e atualização estão validados em ambientes limpos.

### Fase 5 — Evolução do domínio

**Objetivo:** incorporar Investimentos e Cartões sem contaminar o núcleo existente.

Ordem sugerida:

1. Modelagem e ADR de investimentos.
2. Aportes/resgates integrados às Fontes de Saldo.
3. Visão de carteira e alocação.
4. Modelagem e ADR de cartões/faturas.
5. Compras à vista e parceladas.
6. Pagamentos e estornos.
7. Dashboard com caixa, obrigações e patrimônio.

Critério de saída: cada operação mantém invariantes financeiras e não duplica receitas/despesas.

### Fase 6 — SQLite, se justificado

**Objetivo:** trocar a persistência desktop sem reescrever o domínio.

Pré-requisitos:

- Benefício mensurável ou requisito operacional claro.
- ADR específico.
- Mapeamento de schema e migrações.
- Adaptador SQLite implementando os ports atuais.
- Testes de contrato compartilhados.
- Migração a partir de backup JSON.
- Backup/restore e recuperação testados.

Sem esses pré-requisitos, permanecer com Dexie é a decisão correta.

## 16. Critérios de aceite do MVP desktop

O MVP só deve ser considerado concluído quando todos os pontos abaixo forem demonstrados em um build empacotado:

- [ ] Abre por menu/lançador do sistema operacional.
- [ ] Não exige Node/npm na máquina do usuário.
- [ ] Não abre uma aba de navegador externo.
- [ ] Funciona sem conexão com a internet.
- [ ] Persiste dados após encerrar e reiniciar o aplicativo.
- [ ] Não mistura os dados do navegador automaticamente com os dados desktop.
- [ ] Permite migração explícita pelo backup JSON.
- [ ] Diálogo nativo distingue confirmação e cancelamento.
- [ ] Falha de leitura/escrita é apresentada como erro, não como cancelamento.
- [ ] Backup inválido não altera a base atual.
- [ ] Restauração é atômica ou possui mecanismo equivalente de proteção.
- [ ] A UI não importa APIs Tauri diretamente fora dos adaptadores/composition root previstos.
- [ ] O domínio não depende de Tauri, DOM, IndexedDB ou SQL.
- [ ] Capabilities concedem somente permissões necessárias.
- [ ] Testes existentes continuam passando.
- [ ] Build foi validado no ambiente de destino.

## 17. Riscos e mitigação

| Risco | Consequência | Mitigação |
|---|---|---|
| Divergência de WebViews | Diferenças de layout e interação | Matriz de testes por sistema; evitar dependência de comportamento não padronizado. |
| Perda na migração do browser | Dados ausentes no desktop | Backup JSON, validação prévia, comparação de contagens e manutenção da origem intacta. |
| Permissões excessivas | Aumento da superfície de ataque | Capabilities mínimas, scopes restritos e revisão de plugins. |
| Atualização incompatível com banco | Aplicativo antigo não abre dados novos | Versionar app/schema, migrações aditivas e backup antes de mudanças estruturais. |
| Dependência Linux ausente | Aplicativo não inicia em certas distros | Testar WebKitGTK e escolher baseline de distribuição. |
| Reescrita prematura em Rust | Duplicação e custo de manutenção | Manter domínio TypeScript; exigir justificativa mensurável para qualquer reescrita. |
| Mistura de shell e domínio | Acoplamento difícil de testar | Ports e composition root; proibir imports Tauri em domínio/aplicação. |
| Backup confundido com CSV | Restauração incompleta | JSON como backup integral; CSV apenas para exportação tabular. |

## 18. Decisões que precisam ser confirmadas

1. **Persistência do MVP:** manter Dexie/IndexedDB no Tauri e deixar SQLite para uma fase posterior condicionada a evidências?
2. **Primeiro ambiente de validação:** Linux KDE/Wayland e XFCE primeiro, depois Windows/macOS, ou exigir paridade nos três desde o primeiro protótipo?
3. **Distribuição inicial:** uso pessoal/beta antes de assumir assinatura e notarização públicas, ou lançamento público multiplataforma desde o início?
4. **Sincronização:** manter o produto estritamente local-first, sem backend, ou preservar requisitos explícitos para sincronização futura?
5. **Política de compra parcelada:** reconhecer o gasto integral na data da compra, reconhecer por parcela ou apresentar gasto e compromisso futuro como indicadores distintos?

## 19. ADRs recomendados

Registrar as decisões em documentos curtos e versionados, por exemplo:

- `ADR-001-desktop-shell-tauri.md` — adoção de Tauri 2 e razões para não usar Electron.
- `ADR-002-domain-typescript.md` — domínio permanece em TypeScript; sem reescrita Rust/WASM no escopo atual.
- `ADR-003-persistence-dexie-first.md` — manter Dexie/IndexedDB no MVP desktop.
- `ADR-004-backup-file-port.md` — contrato de arquivos e tratamento de cancelamento.
- `ADR-005-browser-to-desktop-migration.md` — migração via backup versionado.
- `ADR-006-tauri-capabilities.md` — permissões mínimas e limites de filesystem.
- `ADR-007-release-and-signing.md` — canais, assinatura e atualização.

Cada ADR deve conter contexto, decisão, alternativas consideradas, consequências, riscos e condição de reavaliação.

## 20. Referências oficiais

Documentação consultada para esta proposta. Confirmar versões e requisitos novamente na implementação, pois plugins, toolchains e formatos de distribuição evoluem.

- [Tauri 2 — Arquitetura](https://v2.tauri.app/concept/architecture/)
- [Tauri 2 — Configuração do frontend](https://v2.tauri.app/start/frontend/)
- [Tauri 2 — Pré-requisitos por sistema operacional](https://v2.tauri.app/start/prerequisites/)
- [Tauri 2 — Segurança](https://v2.tauri.app/security/)
- [Tauri 2 — Capabilities](https://v2.tauri.app/security/capabilities/)
- [Tauri 2 — Content Security Policy](https://v2.tauri.app/security/csp/)
- [Tauri 2 — Plugin Dialog](https://v2.tauri.app/plugin/dialog/)
- [Tauri 2 — Plugin File System](https://v2.tauri.app/plugin/file-system/)
- [Tauri 2 — Plugin SQL e migrações](https://v2.tauri.app/plugin/sql/)
- [Tauri 2 — Plugin Updater](https://v2.tauri.app/plugin/updater/)
- [Tauri 2 — Distribuição](https://v2.tauri.app/distribute/)
- [Tauri 2 — AppImage](https://v2.tauri.app/distribute/appimage/)
- [Tauri 2 — Instalador Windows](https://v2.tauri.app/distribute/windows-installer/)

---

## Conclusão

A arquitetura recomendada é **React + TypeScript + Tauri 2 + Dexie/IndexedDB inicialmente**, sustentada por ports explícitos e por um composition root que seleciona os adaptadores conforme o ambiente.

O Tauri deve ser infraestrutura de execução e integração nativa, não um motivo para reescrever o domínio. SQLite deve ser uma opção de persistência futura, intercambiável por contrato. O backup JSON deve continuar sendo o formato durável de portabilidade.

Essa abordagem remove a fricção de `npm run dev` e da aba solta do navegador, mantém o aplicativo local-first, permite distribuir para Linux/Windows/macOS e preserva a liberdade de evoluir o modelo financeiro sem acoplar o produto a uma tecnologia de desktop ou banco de dados.
