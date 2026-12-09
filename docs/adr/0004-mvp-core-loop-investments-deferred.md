# MVP covers the core loop; investments deferred but kept extensible

The first deliverable is the core envelope loop: **Fontes de Saldo**, **Categorias de Receita**, **Envelopes**, **Movimentações**, plus dashboard and statement. The investment portfolio is phase 2. Although the portfolio is modeled independently today (no double-entry with sources), its shapes are kept extensible so that a future integration between investments and **Fontes de Saldo** is possible without a rewrite.

**Considered Options**: build the full app in one pass (too large for a single session); model investments as part of sources now (premature coupling).
