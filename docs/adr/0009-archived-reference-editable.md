# 9. Referência/Fonte arquivada editável

## Status

Proposto → Aprovado → Implementado → Suportado

## Contexto

Na tela de edição de Movimentação (modal), o usuário pode trocar o Tipo (Entrada, Saída, Transferência). O serviço `MovementsService.update()` rejeita qualquer referência (Receita, Envelope, Fonte de Destino) ou Fonte que esteja **arquivada**, mesmo que o usuário não a tenha alterado.

Isso causa frustração: um usuário pode editar apenas a descrição de uma Saída que tem um Envelope arquivado após a criação, e o save falha com "O Envelope está arquivado." Mesmo cancelando a mudança de tipo, a validação continua rejeitando.

O comportamento atual é:
- `MovementsService.update()` → `validateReferences(type, base, input)` → sempre valida Fonte/Receita/Envelope com `requireActiveSource`/`findActiveSource`.
- Fonte, Receita ou Envelope arquivados → `ValidationError` → save recusado.

## Decisão

No `update()`, a Fonte, Receita e Fonte de Destino são aceitos se o **id enviado for igual ao persistido**. A comparação acontece no nível do serviço:

1. Carregar o registro existente (` findById(id)`).
2. Comparar os ids recebidos com os persistidos.
3. Só chamar `requireActiveSource`/`validateReferences` se o id **mudou**.

Isso permite que o usuário edite uma Movimentação sem mexer nas referências arquivadas, enquanto impedi a criação de novas dependências com itens arquivados.

Implementação (em `moviments-service.ts`):

```typescript
private async validateReferencesIfChanged(
  type: FinancialTransaction['type'],
  base: ValidBase,
  input: MovementInput,
  current: FinancialTransaction,
): Promise<Partial<FinancialTransaction>> {
  const sourceChanged = input.sourceId !== current.sourceId
  // ... similar for other references
  if (sourceChanged) {
    await this.validateReferences(type, base, input)
  }
  return this.extractReferences(input, type)
}
```

## Consequências

- O modal `Editar` pode salvar Movimentações cujas referências estejam arquivadas (desde que não alteradas).
- Trocar a Fonte/Receita/Envelope para um item arquivado continua sendo rejeitado com mensagem clara.
- O comportamento fica coerente com a intenção: "editar é permitido, mas não cria dependências inválidas".

## Alternativas

1. **Manter o comportamento atual** — simples, mas gera frustração de usuário.
2. **Desativar referências arquivadas das opções do select** — já fazemos isso no intake; no modal o item atualmente vinculado não aparece na lista (ele é adicionado dinamicamente); mas o usuário pode digitar o nome no buscador se o componente usar `<datalist>` — risco menor, mas ainda pode ter inconsistência visual.