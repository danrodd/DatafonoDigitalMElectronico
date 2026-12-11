<script lang="ts">
  // Wide screens only: history with vehicles and amounts, balances with the Jail and debt
  // controls, the full card of the last deed read and a short legend of the three keys.
  import type { CardId } from '../domain/cards'
  import { t } from '../i18n'
  import Card from './Card.svelte'
  import Players from './Players.svelte'
  import { digits, logItem, visibleLog } from './present'
  import { store } from './store.svelte'
  import Token from './Token.svelte'

  /** Rows of history shown; the full log stays in the sheet. */
  const LOG_ROWS = 14

  const game = $derived(store.game)
  const items = $derived(visibleLog(game.log).slice(0, LOG_ROWS).map(logItem))
  const deed = $derived(store.lastProperty)
</script>

<aside class="panel">
  <section class="balances">
    <h2>{t('panel.players')}</h2>
    <Players />
  </section>

  <div class="cols">
    <section class="log">
      <h2>{t('panel.log')}</h2>
      {#if items.length === 0}
        <p class="muted">{t('log.empty')}</p>
      {:else}
        <ol>
          {#each items as item, i (i)}
            <li>
              <span
                class="icon"
                style:color={item.player === null ? undefined : `var(--p${item.player})`}
              >
                {#if item.player !== null}
                  <Token player={item.player} size={28} />
                {/if}
              </span>
              <span class="text">{item.text}</span>
              {#if item.amount !== null}
                <b class="num" class:neg={item.amount < 0}>{digits(item.amount, true)}</b>
              {/if}
            </li>
          {/each}
        </ol>
      {/if}
    </section>

    <div class="aside">
      {#if deed !== null}
        <section>
          <h2>{t('panel.lastCard')}</h2>
          <Card
            id={`P${deed + 1}` as CardId}
            rents={game.deeds[deed].rents}
            level={game.properties[deed].owner === null ? null : game.properties[deed].level}
          />
        </section>
      {/if}
      <section class="legend">
        <h2>{t('panel.keys')}</h2>
        <dl>
          <dt>✓ {t('hard.ok')}</dt>
          <dd>{t('panel.keyOk')}</dd>
          <dt>⁘ {t('hard.menu')}</dt>
          <dd>{t('panel.keyMenu')}</dd>
          <dt>✕ {t('hard.cancel')}</dt>
          <dd>{t('panel.keyCancel')}</dd>
        </dl>
      </section>
    </div>
  </div>
</aside>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    gap: 28px;
    max-height: calc(100dvh - 48px);
    padding: 8px 4px;
    overflow-y: auto;
  }

  h2 {
    margin: 0 0 12px;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--ink-soft);
  }

  .balances :global(.players) {
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
  }

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 28px;
    align-items: start;
  }

  .muted {
    margin: 0;
    color: var(--ink-soft);
  }

  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 32px 1fr auto;
    align-items: center;
    gap: 10px;
    padding: 8px 0;
    border-bottom: 1px solid var(--paper-2);
    font-size: 14px;
    line-height: 1.3;
  }

  li:first-child {
    font-weight: 700;
  }

  .icon {
    display: grid;
    place-items: center;
  }

  .num {
    font-size: 16px;
    color: #7fb0ff;
  }

  .num.neg {
    color: var(--red-hi);
  }

  .aside {
    display: flex;
    flex-direction: column;
    gap: 28px;
  }

  .legend {
    max-width: 300px;
  }

  dl {
    margin: 0;
    font-size: 13px;
    line-height: 1.4;
  }

  dt {
    margin-top: 10px;
    font-weight: 800;
    color: var(--ink);
  }

  dd {
    margin: 2px 0 0;
    color: var(--ink-soft);
  }

  @media (max-width: 1240px) {
    .cols {
      grid-template-columns: 1fr;
    }
  }
</style>
