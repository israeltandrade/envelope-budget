import { useEffect, useState } from 'react'

import type {
  BalanceSourceInput,
  BalanceSourcesService,
} from '../application/balance-sources-service'
import type { BalanceSourceSummary } from '../core/balance'
import type { BalanceSource } from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { BalanceSourceForm } from './BalanceSourceForm'

interface BalanceSourcesPageProps {
  service: BalanceSourcesService
}

function distanceClass(distance: number): string {
  if (distance < 0) {
    return 'text-rose-600'
  }
  if (distance > 0) {
    return 'text-emerald-600'
  }
  return 'text-slate-500'
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Não foi possível concluir a operação.'
}

export function BalanceSourcesPage({ service }: BalanceSourcesPageProps) {
  const [summaries, setSummaries] = useState<BalanceSourceSummary[]>([])
  const [includeArchived, setIncludeArchived] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editing, setEditing] = useState<BalanceSource | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)

    service
      .list({ includeArchived })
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
  }, [service, includeArchived, refreshToken])

  function refresh() {
    setRefreshToken((token) => token + 1)
  }

  async function handleSubmit(input: BalanceSourceInput) {
    if (editing === null) {
      await service.create(input)
    } else {
      await service.update(editing.id, input)
    }
    setEditing(null)
    setActionError(null)
    refresh()
  }

  async function handleArchive(source: BalanceSource) {
    const confirmed = window.confirm(
      `Arquivar "${source.name}"? O histórico de Movimentações será preservado.`,
    )
    if (!confirmed) {
      return
    }

    try {
      await service.archive(source.id)
      setActionError(null)
      if (editing?.id === source.id) {
        setEditing(null)
      }
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Fontes de Saldo
          </h2>
          <p className="text-sm text-slate-500">
            Onde o dinheiro está. Saldo atual = Saldo Inicial + movimentação
            líquida.
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => setIncludeArchived(event.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Mostrar arquivadas
        </label>
      </div>

      <BalanceSourceForm
        editing={editing}
        onSubmit={handleSubmit}
        onCancel={() => setEditing(null)}
      />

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
        ) : summaries.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            Nenhuma Fonte de Saldo cadastrada ainda. Adicione a primeira acima.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Fonte
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Saldo inicial
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Saldo mínimo
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Saldo atual
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Distância ao mínimo
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summaries.map(({ source, currentBalance, distanceToMinimum }) => (
                  <tr
                    key={source.id}
                    className={source.isArchived ? 'bg-slate-50/60' : undefined}
                  >
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-900">
                          {source.name}
                        </span>
                        {source.isArchived && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
                            Arquivada
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                      {formatBRL(source.initialBalance)}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                      {formatBRL(source.minimumBalance)}
                    </td>
                    <td className="px-5 py-4 text-right font-semibold tabular-nums text-slate-900">
                      {formatBRL(currentBalance)}
                    </td>
                    <td
                      className={`px-5 py-4 text-right font-semibold tabular-nums ${distanceClass(distanceToMinimum)}`}
                    >
                      {formatBRL(distanceToMinimum)}
                      {distanceToMinimum < 0 && (
                        <span className="ml-2 text-xs font-medium text-rose-600">
                          abaixo do mínimo
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        {!source.isArchived && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditing(source)}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleArchive(source)}
                              className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                            >
                              Arquivar
                            </button>
                          </>
                        )}
                        {source.isArchived && (
                          <span className="text-xs text-slate-400">
                            Somente leitura
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
