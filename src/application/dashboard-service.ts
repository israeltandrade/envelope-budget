import {
  summarizeDashboard,
  type DashboardSummary,
} from '../core/dashboard'
import type { BalanceSourcesService } from './balance-sources-service'
import type { PlanService } from './plan-service'

/**
 * Seam A: application service behind the "Dashboard" screen. Composes the
 * balance source service (cumulative cash state) and the plan service
 * (period-scoped plan vs. realizado) with the pure dashboard core (Seam B)
 * into the card figures and priority alerts.
 */
export class DashboardService {
  constructor(
    private readonly sourcesService: BalanceSourcesService,
    private readonly planService: PlanService,
  ) {}

  async getDashboard(): Promise<DashboardSummary> {
    const [sources, plan] = await Promise.all([
      this.sourcesService.list(),
      this.planService.getPlan(),
    ])

    return summarizeDashboard(sources, plan)
  }
}
