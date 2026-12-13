import { useState } from 'react'

import type {
  BalanceSourceInput,
  BalanceSourcesService,
} from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type { BalanceSource } from '../domain/balance-source'
import { BalanceSourceDialog } from './BalanceSourceDialog'
import { BalanceSourcesTable } from './BalanceSourcesTable'
import { ArchivedSection } from './ArchivedSection'
import { errorMessage } from './errors'
import { InfoHint } from './InfoHint'
import { useCascadeDelete } from './useCascadeDelete'
import { useEntityList } from './useEntityList'

interface BalanceSourcesPageProps {
  service: BalanceSourcesService
  deletionService: DeletionService
}

type DialogState =
  | { mode: 'create' }
  | { mode: 'edit'; source: BalanceSource }
  | null

export function BalanceSourcesPage({
  service,
  deletionService,
}: BalanceSourcesPageProps) {
  const [actionError, setActionError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState>(null)

  const { data, isLoading, loadError, refetch } = useEntityList(
    () => service.list({ includeArchived: true }),
    [service],
  )
  const summaries = data ?? []
  const deletion = useCascadeDelete(deletionService, refetch)

  const activeSources = summaries.filter(({ source }) => !source.isArchived)
  const archivedSources = summaries.filter(({ source }) => source.isArchived)

  async function handleCreate(input: BalanceSourceInput) {
    await service.create(input)
    setActionError(null)
    setDialog(null)
    refetch()
  }

  async function handleSave(sourceId: string, input: BalanceSourceInput) {
    await service.update(sourceId, input)
    setActionError(null)
    setDialog(null)
    refetch()
  }

  async function handleArchive(source: BalanceSource) {
    const confirmed = window.confirm(
      `Arquivar "${source.name}"? Ela sai da lista ativa, mas o histórico de Movimentações é preservado.`,
    )
    if (!confirmed) {
      return
    }

    try {
      await service.archive(source.id)
      setActionError(null)
      if (dialog?.mode === 'edit' && dialog.source.id === source.id) {
        setDialog(null)
      }
      refetch()
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleUnarchive(source: BalanceSource) {
    try {
      await service.unarchive(source.id)
      setActionError(null)
      refetch()
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleRequestDelete(source: BalanceSource) {
    try {
      await deletion.requestDelete({ kind: 'balanceSource', id: source.id })
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Fontes de Saldo
          </h2>
          <InfoHint label="Sobre Fontes de Saldo">
            <p>Onde o dinheiro está: banco, carteira ou conta digital.</p>
            <p>
              O Saldo Mínimo dispara um alerta no Dashboard quando o saldo fica
              abaixo dele.
            </p>
          </InfoHint>
        </div>
      </div>

      {actionError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {actionError}
        </p>
      )}

      <section
        aria-labelledby="balance-sources-list-title"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3
              id="balance-sources-list-title"
              className="text-lg font-semibold text-slate-900"
            >
              Suas Fontes
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setDialog({ mode: 'create' })}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 shrink-0 min-w-[140px]"
          >
            Nova Fonte
          </button>
        </div>

        {isLoading ? (
          <p className="px-5 py-8 text-sm text-slate-500">Carregando…</p>
        ) : loadError !== null ? (
          <p role="alert" className="px-5 py-8 text-sm text-rose-700">
            {loadError}
          </p>
        ) : activeSources.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            Nenhuma Fonte de Saldo ativa. Use <strong>Nova Fonte</strong> para adicionar a primeira.
          </p>
        ) : (
          <BalanceSourcesTable
            summaries={activeSources}
            mode="active"
            onEdit={(source) => setDialog({ mode: 'edit', source })}
            onArchive={(source) => void handleArchive(source)}
          />
        )}
      </section>

      {archivedSources.length > 0 && (
        <ArchivedSection
          label="Fontes arquivadas"
          count={archivedSources.length}
          hint="Desativadas, com histórico preservado. Desarquive para voltar a usá-las."
        >
          <BalanceSourcesTable
            summaries={archivedSources}
            mode="archived"
            onUnarchive={(source) => void handleUnarchive(source)}
            onDelete={(source) => void handleRequestDelete(source)}
          />
        </ArchivedSection>
      )}

      {dialog !== null && (
        <BalanceSourceDialog
          source={dialog.mode === 'edit' ? dialog.source : undefined}
          onCancel={() => setDialog(null)}
          onSubmit={async (input) => {
            if (dialog.mode === 'create') {
              await handleCreate(input)
            } else {
              await handleSave(dialog.source.id, input)
            }
          }}
        />
      )}

      {deletion.dialog}
    </div>
  )
}
