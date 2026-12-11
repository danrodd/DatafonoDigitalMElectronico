<script lang="ts">
  // The terminal display: undo confirmation, balance screen, receipt, final ranking or the
  // prompt for the current pending state, in that order of priority.
  import { AUCTION_TICKS } from '../domain/constants'
  import { ownedBy, rentOf, wealthOf } from '../domain/state'
  import { t } from '../i18n'
  import { eventLine, groupOf, money, playerName, prompt, propertyName } from './present'
  import { store } from './store.svelte'
  import Token from './Token.svelte'

  const game = $derived(store.game)
  const ask = $derived(prompt(game))
  const pending = $derived(game.pending)
  const waiting = $derived(game.phase === 'play' && (game.debt !== null || pending.kind !== 'idle'))
  const bankrupt = $derived(game.players.flatMap((p, i) => (p.joined && p.bankrupt ? [i] : [])))
</script>

{#snippet pips(level: number)}
  <span class="pips" role="img" aria-label={t('balance.level', { level })}>
    {#each [1, 2, 3, 4, 5] as n (n)}
      <i class:on={n <= level}></i>
    {/each}
  </span>
{/snippet}

<section class="screen" aria-live="polite">
  {#if store.confirmUndo && game.undo}
    <div class="panel confirm">
      <p class="kicker">{t('key.undo')}</p>
      <h2>{t('undo.ask')}</h2>
      <p class="detail">{eventLine(game.undo.action)}</p>
      <div class="row">
        <button type="button" class="act danger" onclick={() => store.undo()}>
          {t('undo.yes')}
        </button>
        <button type="button" class="act" onclick={() => store.cancelUndo()}>{t('undo.no')}</button>
      </div>
    </div>
  {:else if store.balance !== null}
    {@const p = store.balance}
    <button
      type="button"
      class="panel tap"
      onclick={() => store.dismissBalance()}
      style:--c="var(--p{p})"
    >
      <span class="who"><Token player={p} size={30} /> {playerName(p)}</span>
      <span class="figures">
        <span><small>{t('balance.cash')}</small><b>{money(game.players[p].cash)}</b></span>
        <span><small>{t('balance.wealth')}</small><b>{money(wealthOf(game, p))}</b></span>
      </span>
      <span class="deeds">
        {#each ownedBy(game, p) as k (k)}
          <span class="deed" style:--g="var(--g-{groupOf(k)})">
            <span class="name">{propertyName(k)}</span>
            {@render pips(game.properties[k].level)}
            <span class="rent">{money(rentOf(game, k))}</span>
          </span>
        {:else}
          <span class="detail">{t('balance.none')}</span>
        {/each}
      </span>
    </button>
  {:else if store.receipt}
    {@const r = store.receipt}
    <div class="panel receipt">
      <button
        type="button"
        class="close"
        onclick={() => store.dismissReceipt()}
        aria-label={t('receipt.close')}
      >
        ×
      </button>
      <h2 class="stamp">{r.title}</h2>
      <ul class="lines">
        {#each r.lines as line, i (i)}
          <li>{line}</li>
        {/each}
      </ul>
      {#if r.houses.length > 0}
        <p class="kicker">{t('receipt.houses')}</p>
        <ul class="houses">
          {#each r.houses as line, i (i)}
            <li>{line}</li>
          {/each}
        </ul>
      {/if}
      {#if r.players.length > 0}
        <p class="balances">
          {#each r.players as p (p)}
            <span style:--c="var(--p{p})"
              ><Token player={p} size={16} /> {playerName(p)}
              <b>{money(game.players[p].cash)}</b></span
            >
          {/each}
        </p>
      {/if}
      {#if waiting}
        <p class="next"><b>{t('receipt.next')}:</b> {ask.detail}</p>
      {/if}
      <span class="timer" style:animation-duration="{r.ms}ms"></span>
    </div>
  {:else if game.phase === 'over'}
    <div class="panel">
      <p class="kicker">{ask.title}</p>
      <h2>{ask.detail}</h2>
      <ol class="ranking">
        {#each game.ranking as entry, i (entry.player)}
          <li style:--c="var(--p{entry.player})">
            <span class="pos">{i + 1}</span>
            <Token player={entry.player} size={22} />
            <span class="name">{playerName(entry.player)}</span>
            <b>{money(entry.wealth)}</b>
          </li>
        {/each}
        {#each bankrupt as p (p)}
          <li class="out" style:--c="var(--p{p})">
            <span class="pos">–</span>
            <Token player={p} size={22} />
            <span class="name">{playerName(p)}</span>
            <b>{t('player.bankrupt')}</b>
          </li>
        {/each}
      </ol>
    </div>
  {:else}
    {@const deed =
      pending.kind === 'property' ||
      pending.kind === 'moveProperty' ||
      pending.kind === 'auction' ||
      pending.kind === 'auctionWon'
        ? pending.property
        : null}
    <div
      class="panel prompt"
      class:alert={game.debt !== null}
      class:sold={pending.kind === 'auctionWon'}
    >
      {#if deed !== null && !game.debt}
        <span class="band" style:--g="var(--g-{groupOf(deed)})"></span>
      {/if}
      {#if ask.note}
        <p class="kicker">{ask.note}</p>
      {/if}
      <h2>{ask.title}</h2>
      {#if ask.amount}
        <p class="amount">
          {#if ask.label}
            <small>{ask.label}</small>
          {/if}
          <b>{ask.amount}</b>
        </p>
      {/if}
      {#if deed !== null && game.properties[deed].owner !== null && !game.debt}
        {@render pips(game.properties[deed].level)}
      {/if}
      {#if pending.kind === 'auction' && !game.debt}
        <span
          class="countdown"
          role="img"
          aria-label={t('auction.countdown', { ticks: store.ticks })}
        >
          {#each Array.from({ length: AUCTION_TICKS }, (_, k) => k) as k (k)}
            <i class:on={k < store.ticks}></i>
          {/each}
        </span>
      {/if}
      <p class="detail">{ask.detail}</p>
    </div>
  {/if}
</section>

<style>
  .screen {
    position: relative;
    min-height: 13.5rem;
    padding: 0.5rem;
    border-radius: calc(var(--radius) + 6px);
    background: var(--ink);
    box-shadow:
      0 0 0 1px var(--ink),
      0 10px 24px -12px rgb(16 47 39 / 60%);
  }

  .panel {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    width: 100%;
    min-height: 12.5rem;
    margin: 0;
    padding: 1rem 1.1rem 1.1rem;
    overflow: hidden;
    border: 1px solid rgb(246 231 184 / 18%);
    border-radius: var(--radius);
    color: var(--glow);
    text-align: left;
    background:
      radial-gradient(120% 90% at 85% 0%, rgb(199 154 58 / 16%), transparent 60%),
      repeating-linear-gradient(0deg, rgb(255 255 255 / 2.5%) 0 1px, transparent 1px 3px),
      linear-gradient(160deg, var(--glass-2), var(--glass));
    animation: arrive 0.28s ease-out;
  }

  @keyframes arrive {
    from {
      opacity: 0.4;
      transform: translateY(4px);
    }
  }

  .tap {
    font: inherit;
    cursor: pointer;
  }

  h2 {
    margin: 0;
    font-family: var(--display);
    font-size: clamp(1.45rem, 6.4vw, 2rem);
    font-weight: 600;
    font-variation-settings: "opsz" 72;
    line-height: 1.05;
    letter-spacing: -0.01em;
  }

  .kicker {
    margin: 0;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--gold-soft);
  }

  .detail {
    margin: auto 0 0;
    font-size: 1rem;
    line-height: 1.35;
    color: rgb(246 231 184 / 82%);
  }

  .amount {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    margin: 0.15rem 0;
  }

  .amount small {
    font-size: 0.75rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--gold-soft);
  }

  .amount b,
  .figures b {
    font-family: var(--display);
    font-size: clamp(2.6rem, 13vw, 3.6rem);
    font-weight: 700;
    font-variation-settings: "opsz" 144;
    font-variant-numeric: tabular-nums lining-nums;
    line-height: 0.95;
    color: #fff6da;
    text-shadow: 0 0 18px rgb(246 231 184 / 25%);
  }

  .band {
    position: absolute;
    inset: 0 0 auto;
    height: 8px;
    background: var(--g);
  }

  .alert {
    background:
      repeating-linear-gradient(-45deg, rgb(179 38 30 / 22%) 0 10px, transparent 10px 20px),
      linear-gradient(160deg, #4a1512, #2a0c0a);
  }

  .sold h2 {
    font-size: clamp(2rem, 10vw, 2.8rem);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--gold-soft);
  }

  .pips {
    display: inline-flex;
    gap: 4px;
  }

  .pips i {
    width: 14px;
    height: 10px;
    border: 1.5px solid currentColor;
    border-radius: 2px 2px 0 0;
    opacity: 0.55;
  }

  .pips i.on {
    background: var(--gold-soft);
    border-color: var(--gold-soft);
    opacity: 1;
  }

  .countdown {
    display: flex;
    gap: 8px;
    margin: 0.2rem 0;
  }

  .countdown i {
    flex: 1;
    height: 10px;
    border-radius: 5px;
    background: rgb(246 231 184 / 14%);
    transition: background 0.3s;
  }

  .countdown i.on {
    background: var(--gold);
  }

  /* receipt */
  .receipt {
    color: var(--ink);
    background:
      radial-gradient(circle at 10px 0, transparent 7px, #fbf5e6 7.5px) -10px 0 / 20px 100% repeat-x,
      #fbf5e6;
    border-color: transparent;
    animation: slip 0.32s cubic-bezier(0.2, 0.9, 0.3, 1.2);
  }

  @keyframes slip {
    from {
      transform: translateY(-14px);
      opacity: 0;
    }
  }

  .stamp {
    align-self: flex-start;
    padding: 0.1rem 0.55rem;
    border: 2.5px solid var(--red);
    border-radius: 6px;
    font-size: 1.35rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--red);
    transform: rotate(-2deg);
  }

  .lines,
  .houses {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .lines li {
    padding: 0.28rem 0;
    border-bottom: 1px dashed var(--paper-3);
    font-size: 1.02rem;
  }

  .receipt .kicker {
    margin-top: 0.3rem;
    color: var(--ink-soft);
  }

  .houses li {
    font-weight: 600;
  }

  .houses li::before {
    content: "⌂ ";
    color: var(--red);
  }

  .balances {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.3rem 0 0;
  }

  .balances span {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.15rem 0.5rem;
    border-left: 4px solid var(--c);
    border-radius: 4px;
    background: var(--paper-2);
    color: var(--ink);
    font-size: 0.9rem;
  }

  .balances b {
    font-family: var(--display);
    font-variant-numeric: tabular-nums;
  }

  .next {
    margin: 0.3rem 0 0;
    font-size: 0.92rem;
    color: var(--ink-2);
  }

  .close {
    position: absolute;
    top: 0.4rem;
    right: 0.4rem;
    width: 2.5rem;
    height: 2.5rem;
    border: 0;
    border-radius: 50%;
    background: transparent;
    font-size: 1.6rem;
    line-height: 1;
    color: var(--ink-soft);
  }

  .timer {
    position: absolute;
    inset: auto 0 0;
    height: 3px;
    background: var(--gold);
    transform-origin: left;
    animation: drain linear forwards;
  }

  @keyframes drain {
    to {
      transform: scaleX(0);
    }
  }

  /* balance */
  .who {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-family: var(--display);
    font-size: 1.6rem;
    font-weight: 600;
  }

  .who :global(svg) {
    padding: 3px;
    border-radius: 50%;
    background: var(--c);
    color: #fff;
  }

  .figures {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }

  .figures span {
    display: flex;
    flex-direction: column;
  }

  .figures small {
    font-size: 0.72rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--gold-soft);
  }

  .figures b {
    font-size: clamp(1.8rem, 9vw, 2.4rem);
  }

  .deeds {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin-top: 0.3rem;
  }

  .deed {
    display: grid;
    grid-template-columns: 1fr auto 4.5rem;
    align-items: center;
    gap: 0.5rem;
    padding-left: 0.5rem;
    border-left: 5px solid var(--g);
    font-size: 0.95rem;
  }

  .rent {
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  /* ranking */
  .ranking {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin: 0.4rem 0 0;
    padding: 0;
    list-style: none;
  }

  .ranking li {
    display: grid;
    grid-template-columns: 1.6rem auto 1fr auto;
    align-items: center;
    gap: 0.5rem;
    padding: 0.4rem 0.6rem;
    border-left: 5px solid var(--c);
    border-radius: 6px;
    background: rgb(246 231 184 / 8%);
    font-size: 1.05rem;
  }

  .ranking li:first-child {
    background: rgb(199 154 58 / 28%);
    font-size: 1.2rem;
  }

  .ranking .pos {
    font-family: var(--display);
    font-weight: 700;
  }

  .ranking b {
    font-family: var(--display);
    font-variant-numeric: tabular-nums;
  }

  .ranking .out {
    opacity: 0.6;
  }

  .row {
    display: flex;
    gap: 0.6rem;
    margin-top: auto;
  }

  .act {
    flex: 1;
    min-height: 3rem;
    border: 2px solid var(--glow);
    border-radius: 10px;
    background: transparent;
    font-weight: 700;
    color: var(--glow);
  }

  .act.danger {
    border-color: var(--gold);
    background: var(--gold);
    color: var(--ink);
  }
</style>
