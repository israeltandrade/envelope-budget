import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RuntimeInfo, RuntimeInfoPort } from '../runtime/ports'
import { DiagnosticPanel } from './DiagnosticPanel'
import { RuntimeInfoContext } from './runtimeInfoContext'

/**
 * Valores ARBITRÁRIOS e distintos dos reais (0.0.0 / 4 / 2): se o painel
 * exibisse qualquer número hardcoded, este teste falharia. O painel deve
 * exibir exclusivamente o que o port expõe (fonte única — T6).
 */
const ARBITRARY_INFO: RuntimeInfo = {
  appVersion: '9.9.9-test',
  databaseSchemaVersion: 42,
  backupSchemaVersion: 7,
  environment: 'tauri',
}

function makeRuntimeInfoPort(
  info: RuntimeInfo = ARBITRARY_INFO,
): RuntimeInfoPort {
  return { getInfo: () => info }
}

function renderPanel(
  info: RuntimeInfo = ARBITRARY_INFO,
  onClose: () => void = () => {},
) {
  return render(
    <RuntimeInfoContext.Provider
      value={{ runtimeInfo: makeRuntimeInfoPort(info) }}
    >
      <DiagnosticPanel onClose={onClose} />
    </RuntimeInfoContext.Provider>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('DiagnosticPanel (painel de dados/diagnóstico — T6)', () => {
  it('exibe o triplo versionamento e o ambiente vindos do RuntimeInfoPort', () => {
    renderPanel()

    const panel = screen.getByRole('region', { name: 'Painel de diagnóstico' })

    // Versão do aplicativo: valor arbitrário do port, não o real do package.json.
    expect(
      within(panel).getByText('Versão do aplicativo').nextElementSibling,
    ).toHaveTextContent('9.9.9-test')
    // Versão do schema do banco: arbitrário (não 4).
    expect(
      within(panel).getByText('Versão do schema do banco').nextElementSibling,
    ).toHaveTextContent('42')
    // Versão do schema de backup: arbitrário (não 2).
    expect(
      within(panel).getByText('Versão do schema de backup').nextElementSibling,
    ).toHaveTextContent('7')
    // Ambiente: reflete o port.
    expect(
      within(panel).getByText('Ambiente de execução').nextElementSibling,
    ).toHaveTextContent('tauri')
  })

  it('reflete mudanças na fonte: outro port produz outro painel (nada hardcoded)', () => {
    renderPanel({
      appVersion: '1.2.3-outra',
      databaseSchemaVersion: 5,
      backupSchemaVersion: 3,
      environment: 'web',
    })

    const panel = screen.getByRole('region', { name: 'Painel de diagnóstico' })
    expect(
      within(panel).getByText('Versão do aplicativo').nextElementSibling,
    ).toHaveTextContent('1.2.3-outra')
    expect(
      within(panel).getByText('Versão do schema do banco').nextElementSibling,
    ).toHaveTextContent('5')
    expect(
      within(panel).getByText('Versão do schema de backup').nextElementSibling,
    ).toHaveTextContent('3')
    expect(
      within(panel).getByText('Ambiente de execução').nextElementSibling,
    ).toHaveTextContent('web')
  })

  it('inclui os detalhes técnicos em JSON com todas as chaves do RuntimeInfo', () => {
    renderPanel()

    const panel = screen.getByRole('region', { name: 'Painel de diagnóstico' })
    const pre = panel.querySelector('pre')
    expect(pre).not.toBeNull()
    expect(pre).toHaveTextContent('"appVersion": "9.9.9-test"')
    expect(pre).toHaveTextContent('"databaseSchemaVersion": 42')
    expect(pre).toHaveTextContent('"backupSchemaVersion": 7')
    expect(pre).toHaveTextContent('"environment": "tauri"')
  })

  it('fecha pelo botão Fechar', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderPanel(ARBITRARY_INFO, onClose)

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('fecha por Esc', () => {
    const onClose = vi.fn()
    renderPanel(ARBITRARY_INFO, onClose)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('sem provider (superfície isolada), renderiza nada sem lançar', () => {
    const { container } = render(<DiagnosticPanel onClose={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })
})
