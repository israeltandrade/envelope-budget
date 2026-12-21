import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ProgressBar } from './ProgressBar'

describe('ProgressBar', () => {
  describe('escala única (planned > 0)', () => {
    it('consumption < 75% — neutro (slate)', () => {
      render(
        <ProgressBar planned={10_000} realized={2_500} kind="consumption" />,
      )
      const bar = screen.getByRole('progressbar')
      expect(bar.firstElementChild).toHaveClass('bg-slate-400')
      expect(screen.getByText('25,0%')).toHaveClass('text-slate-600')
      expect(bar).toHaveAttribute('aria-valuenow', '25')
    })

    it('consumption 50% — ainda neutro (slate)', () => {
      render(
        <ProgressBar planned={10_000} realized={5_000} kind="consumption" />,
      )
      expect(screen.getByRole('progressbar').firstElementChild).toHaveClass(
        'bg-slate-400',
      )
      expect(screen.getByText('50,0%')).toHaveClass('text-slate-600')
    })

    it('consumption 75% — âmbar (início da faixa de alerta)', () => {
      render(
        <ProgressBar planned={10_000} realized={7_500} kind="consumption" />,
      )
      expect(screen.getByRole('progressbar').firstElementChild).toHaveClass(
        'bg-amber-500',
      )
      expect(screen.getByText('75,0%')).toHaveClass('text-amber-500')
    })

    it('consumption 80% — âmbar (faixa de alerta)', () => {
      render(
        <ProgressBar planned={10_000} realized={8_000} kind="consumption" />,
      )
      expect(screen.getByRole('progressbar').firstElementChild).toHaveClass(
        'bg-amber-500',
      )
      expect(screen.getByText('80,0%')).toHaveClass('text-amber-500')
    })

    it('consumption 95% — âmbar (faixa de alerta)', () => {
      render(
        <ProgressBar planned={10_000} realized={9_500} kind="consumption" />,
      )
      expect(screen.getByRole('progressbar').firstElementChild).toHaveClass(
        'bg-amber-500',
      )
      expect(screen.getByText('95,0%')).toHaveClass('text-amber-500')
    })

    it('consumption exatamente 100% — âmbar (limite atingido, não é estouro)', () => {
      render(
        <ProgressBar planned={10_000} realized={10_000} kind="consumption" />,
      )
      expect(screen.getByRole('progressbar').firstElementChild).toHaveClass(
        'bg-amber-500',
      )
      expect(screen.getByText('100,0%')).toHaveClass('text-amber-500')
    })

    it('consumption > 100% — rosa (Estouro), barra limitada a 100%', () => {
      render(
        <ProgressBar planned={10_000} realized={12_000} kind="consumption" />,
      )
      const fill = screen.getByRole('progressbar')
        .firstElementChild as HTMLElement
      expect(fill).toHaveClass('bg-rose-600')
      expect(fill).toHaveStyle({ width: '100%' })
      expect(screen.getByText('120,0%')).toHaveClass('text-rose-600')
    })

    it('realized < 100% — neutro (slate)', () => {
      render(<ProgressBar planned={10_000} realized={4_000} kind="realized" />)
      expect(screen.getByRole('progressbar').firstElementChild).toHaveClass(
        'bg-slate-400',
      )
      expect(screen.getByText('40,0%')).toHaveClass('text-slate-600')
    })

    it('realized exatamente 100% — esmeralda escuro (meta atingida)', () => {
      render(<ProgressBar planned={10_000} realized={10_000} kind="realized" />)
      expect(screen.getByRole('progressbar').firstElementChild).toHaveClass(
        'bg-emerald-700',
      )
      expect(screen.getByText('100,0%')).toHaveClass('text-emerald-700')
    })

    it('realized > 100% — esmeralda escuro (Excedente), barra limitada a 100%', () => {
      render(<ProgressBar planned={10_000} realized={13_000} kind="realized" />)
      const fill = screen.getByRole('progressbar')
        .firstElementChild as HTMLElement
      expect(fill).toHaveClass('bg-emerald-700')
      expect(fill).toHaveStyle({ width: '100%' })
      expect(screen.getByText('130,0%')).toHaveClass('text-emerald-700')
    })
  })

  describe('previsto zerado', () => {
    it('planned=0 e realized=0 — exibe "—" discreto e barra vazia', () => {
      render(<ProgressBar planned={0} realized={0} kind="consumption" />)
      const bar = screen.getByRole('progressbar')
      expect(bar).toHaveAttribute('aria-valuenow', '0')
      expect(screen.getByText('—')).toHaveClass('text-slate-500')
    })

    it('planned=0 e realized>0 (consumption) — "100,0%+" em rosa com barra cheia', () => {
      render(<ProgressBar planned={0} realized={5_000} kind="consumption" />)
      const fill = screen.getByRole('progressbar')
        .firstElementChild as HTMLElement
      expect(fill).toHaveClass('bg-rose-600')
      expect(fill).toHaveStyle({ width: '100%' })
      const pct = screen.getByText('100,0%+')
      expect(pct).toHaveClass('text-rose-600')
      expect(pct).toHaveClass('font-bold')
    })

    it('planned=0 e realized>0 (realized) — "100,0%+" em esmeralda com barra cheia', () => {
      render(<ProgressBar planned={0} realized={5_000} kind="realized" />)
      const fill = screen.getByRole('progressbar')
        .firstElementChild as HTMLElement
      expect(fill).toHaveClass('bg-emerald-700')
      expect(fill).toHaveStyle({ width: '100%' })
      expect(screen.getByText('100,0%+')).toHaveClass('text-emerald-700')
    })

    it('previsão e realização negativas são tratadas como 0%', () => {
      render(<ProgressBar planned={0} realized={-100} kind="realized" />)
      expect(screen.getByRole('progressbar')).toHaveAttribute(
        'aria-valuenow',
        '0',
      )
    })
  })

  describe('acessibilidade e props', () => {
    it('role=progressbar com aria-valuemin/aria-valuemax/aria-valuetext', () => {
      render(
        <ProgressBar planned={10_000} realized={6_000} kind="consumption" />,
      )
      const bar = screen.getByRole('progressbar')
      expect(bar).toHaveAttribute('aria-valuemin', '0')
      expect(bar).toHaveAttribute('aria-valuemax', '100')
      expect(bar).toHaveAttribute('aria-valuenow', '60')
      expect(bar).toHaveAttribute('aria-valuetext', '60,0%')
    })

    it('showPercent=false oculta o label', () => {
      render(
        <ProgressBar
          planned={10_000}
          realized={8_000}
          kind="consumption"
          showPercent={false}
        />,
      )
      expect(screen.queryByText('80,0%')).not.toBeInTheDocument()
      expect(screen.getByRole('progressbar')).toBeInTheDocument()
    })

    it('className é aplicada no container', () => {
      render(
        <ProgressBar
          planned={10_000}
          realized={4_000}
          kind="realized"
          className="w-32"
        />,
      )
      expect(screen.getByRole('progressbar').parentElement).toHaveClass('w-32')
    })
  })
})
