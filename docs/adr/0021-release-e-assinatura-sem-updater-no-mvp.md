# 21. Release e assinatura: sem updater automático e sem assinatura formal no MVP; reavaliação na Fase 4

## Status

Proposto → **Aprovado** — decisão registrada na Fase 0 (ticket #186);
reavaliação condicionada à Fase 4.

Fonte: observação 002, §9 (decisão Q12) e tabela §11 (tema ADR-0021).

## Contexto

O MVP desktop distribui **um `.deb`** (Debian/MX Linux e derivados;
ADR 0015) por instalação manual. O atualizador Tauri e a assinatura
formal (Authenticode no Windows, Developer ID + notarização no macOS)
exigem infraestrutura de release **estável** e chave de assinatura
**protegida** — que não existe hoje: Windows/macOS só entram nas
Fases 3–4, não há pipeline de release nem canal público de
distribuição. Assinar agora seria custo sem benefício mensurável.

## Decisão

- **MVP sem updater automático e sem assinatura formal**:
  distribuição por instalação manual do `.deb`; os alertas de
  "aplicativo não verificado" que o sistema exibir são **documentados**
  na documentação de instalação, não "corrigidos".
- **Assinatura formal** (Authenticode / Developer ID + notarização) e
  **updater com chave protegida** entram na **Fase 4**,
  **condicionados** à existência de pipeline de release estável:
  assinar os artefatos de atualização; manter a chave privada **fora**
  do repositório e dos artefatos públicos; publicar metadados de
  versão/plataforma corretos; validar o update em instalação limpa e
  em instalação existente; verificar comportamento offline e de falha
  de download; fazer backup antes de migrações potencialmente
  destrutivas.
- **Proteção de rollback**: `DATABASE_SCHEMA_VERSION` + **migrações
  aditivas** protegem o rollback — um binário antigo não compreende
  schema novo; declarar compatibilidade entre versão do aplicativo e
  `DATABASE_SCHEMA_VERSION` (observação 002, §9; triplo versionamento
  da Fase 2, observação 002, §8).

## Alternativas consideradas

1. **Updater automático já no MVP** — descartada: exige chave
  protegida, pipeline de publicação previsível e metadados de versão
  corretos; sem pipeline, o updater é risco (atualização incompleta
  sobre base financeira local) sem benefício.
2. **Assinatura/notarização formal no MVP** — descartada: não há
  canal público nem multiplataforma no MVP; macOS exige Developer ID +
  notarização para distribuição direta, mas macOS é Fase 4; assinar o
  `.deb` Linux não tem equivalente obrigatório no canal atual
  (instalação local).
3. **Canal público multiplataforma desde o início** — descartada:
  contradiz a ordem de validação de plataformas (Linux primeiro,
  ADR 0015) e empurraria assinatura/updater antes da infra mínima.

## Consequências / riscos

- O usuário do MVP vê alertas de "aplicativo não verificado"
  (documentados na documentação de instalação da Fase 3); a confiança
  vem do canal de entrega (`.deb` local/empacotado pelo mantenedor).
- Atualizações no MVP são **manuais**: reinstalar o `.deb` da versão
  nova; o backup JSON versionado (ADR 0019) é a via de escape em
  qualquer atualização.
- O risco de rollback de binário é mitigado por migrações **aditivas**
  e compatibilidade declarada app ↔ `DATABASE_SCHEMA_VERSION` — um
  rollback de binário **não** implica rollback do banco.
- A chave de atualização do updater (quando existir, Fase 4) fica fora
  do repositório e dos artefatos públicos, desde a sua criação.

## Condição de reavaliação

Reabre na **Fase 4** — assinatura formal (Authenticode / Developer ID
+ notarização) e updater com chave protegida são **condicionados** à
existência de pipeline de release estável (observação 002, §9). Até
então, o MVP permanece sem updater e sem assinatura formal; a decisão
é reavaliada a cada nova plataforma de distribuição, com ADR próprio
registrando os pré-requisitos atendidos.
