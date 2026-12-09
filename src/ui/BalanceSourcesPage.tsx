import { useEffect, useState } from 'react'

import type {
  BalanceSourceInput,
  BalanceSourcesService,
} from '../application/balance-sources-service'
import type { BalanceSourceSummary } from '../core/balance'
import type { BalanceSource } from '../domain/balance-source'
import { BalanceSourceForm } from './BalanceSourceForm'
import { BalanceSourcesTable } from './BalanceSourcesTable'

interface BalanceSourcesPageProps {
  service: BalanceSourcesService
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Não foi possível concluir a operação.'
}

export function BalanceSourcesPage({ service }: BalanceSourcesPageProps) {
  const [summaries, setSummaries] = useState<BalanceSourceSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)

    service
      .list({ includeArchived: true })
      .then((rows) => {
        if (!cancelled) {
          setSummaries(rows)
          setLoadError(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(errorMessage(error))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [service, refreshToken])

  const activeSources = summaries.filter(({ source }) => !source.isArchived)
  const archivedSources = summaries.filter(({ source }) => source.isArchived)

  function refresh() {
    setRefreshToken((token) => token + 1)
  }

  async function handleCreate(input: BalanceSourceInput) {
    await service.create(input)
    setActionError(null)
    refresh()
  }

  async function handleSave(sourceId: string, input: BalanceSourceInput) {
    await service.update(sourceId, input)
    setEditingId(null)
    setActionError(null)
    refresh()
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
      if (editingId === source.id) {
        setEditingId(null)
      }
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleUnarchive(source: BalanceSource) {
    try {
      await service.unarchive(source.id)
      setActionError(null)
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Fontes de Saldo
        </h2>
        <p className="text-sm text-slate-500">
          Onde o dinheiro está. Saldo atual = Saldo Inicial + movimentação
          líquida.
        </p>
      </div>

      <BalanceSourceForm onSubmit={handleCreate} />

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
        <div className="border-b border-slate-200 px-5 py-4">
          <h3
            id="balance-sources-list-title"
            className="text-lg font-semibold text-slate-900"
          >
            Suas Fontes
          </h3>
        </div>

        {isLoading ? (
          <p className="px-5 py-8 text-sm text-slate-500">Carregando…</p>
        ) : loadError !== null ? (
          <p role="alert" className="px-5 py-8 text-sm text-rose-700">
            {loadError}
          </p>
        ) : activeSources.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            Nenhuma Fonte de Saldo ativa. Adicione a primeira acima.
          </p>
        ) : (
          <BalanceSourcesTable
            summaries={activeSources}
            mode="active"
            editingId={editingId}
            onEdit={(source) => setEditingId(source.id)}
            onSave={handleSave}
            onCancelEdit={() => setEditingId(null)}
            onArchive={(source) => void handleArchive(source)}
          />
        )}
      </section>

      {archivedSources.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <details className="group">
            <summary className="cursor-pointer list-none px-5 py-4 transition hover:bg-slate-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    Fontes arquivadas ({archivedSources.length})
                  </h3>
                  <p className="text-sm text-slate-500">
                    Desativadas, com histórico preservado. Desarquive para
                    voltar a usá-las.
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  <span className="group-open:hidden">Mostrar</span>
                  <span className="hidden group-open:inline">Ocultar</span>
                </span>
              </div>
            </summary>

            <div className="border-t border-slate-200">
              <BalanceSourcesTable
                summaries={archivedSources}
                mode="archived"
                onUnarchive={(source) => void handleUnarchive(source)}
              />
            </div>
          </details>
        </section>
      )}
    </div>
  )
}
