<script lang="ts">
  // The LCD. Priority: undo confirmation, actions menu, balance screen, receipt, final ranking,
  // then the pending state: balance rows (setup / idle), a deed card, the auction or the
  // generic "focus" layout (kicker, name, big amount, hint).
  import type { CardId } from '../domain/cards'
  import { AUCTION_TICKS, GO_AMOUNT, LOCATION_FEE } from '../domain/constants'
  import { ownedBy, type PlayerIndex, rentOf, wealthOf } from '../domain/state'
  import { t } from '../i18n'
  import Card from './Card.svelte'
  import { type KeyId, keyBlock, MENU_KEYS } from './controls'
  import { digits, eventLine, money, playerName, prompt, propertyName, propertyOf } from './present'
  import Roll from './Roll.svelte'
  import { store } from './store.svelte'
  import Token from './Token.svelte'

  let { onPlayers }: { onPlayers: () => void } = $props()

  const game = $derived(store.game)
  const ask = $derived(prompt(game))
  const pending = $derived(game.pending)
  const joined = $derived(game.players.filter((p) => p.joined).length)
  const deed = $derived(game.debt ? null : propertyOf(game))
  const lastLine = $derived(game.log[0] ? eventLine(game.log[0]) : null)
  const showRows = $derived(game.phase === 'setup' || (pending.kind === 'idle' && !game.debt))

  // Derived, not const: digits() reads the locale's thousands separator, so it follows a switch.
  const menuAmount: Partial<Record<KeyId, string>> = $derived({
    go: digits(GO_AMOUNT, true),
    location: digits(-LOCATION_FEE),
    auction: '⇄',
    undo: '↶',
  })
  const menuKeys = $derived(MENU_KEYS.filter((k) => k !== 'undo' || game.undo !== null))

  const deedId = (k: number) => `P${k + 1}` as CardId
  /** Big amount of a prompt without the currency letter: "M160" -> "160". */
  const bare = (amount: string) => amount.replace('M', '')
</script>

<!-- A jailed player's token sits behind bars, so everyone at the table sees who is in Jail. -->
{#snippet token(player: PlayerIndex, size: number)}
  <span class="tok">
    <Token {player} {size} />
    {#if game.phase === 'play' && game.players[player].inJail}
      <svg class="bars" viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true">
        <rect x="2" y="2" width="36" height="36" rx="4" vector-effect="non-scaling-stroke" />
        <path d="M11 2v36M20 2v36M29 2v36M2 20h36" vector-effect="non-scaling-stroke" />
      </svg>
    {/if}
  </span>
{/snippet}

{#snippet bar(left: string, right: string)}
  <p class="bar"><span class="on">{left}</span><span>{right}</span></p>
{/snippet}

{#snippet ticks(on: number, total: number, label: string)}
  <span class="ticks" role="img" aria-label={label}>
    {#each Array.from({ length: total }, (_, k) => k) as k (k)}
      <i class:off={k >= on}></i>
    {/each}
  </span>
{/snippet}

<section class="lcd" aria-live="polite" aria-label={t('app.title')}>
  {#if store.confirmUndo && game.undo}
    {@render bar(t('key.undo'), '')}
    <div class="focus">
      <span class="name">{t('undo.ask')}</span>
      <span class="hint">{eventLine(game.undo.action)}</span>
    </div>
    <p class="msg"><span>✓ {t('undo.yes')}</span><span>✕ {t('undo.no')}</span></p>
  {:else if store.menu}
    {@render bar(t('lcd.actions'), t('lcd.actionsHint'))}
    <fieldset class="menu">
      <legend class="visually-hidden">{t('lcd.actions')}</legend>
      {#each menuKeys as key (key)}
        {@const blocked = keyBlock(game, key) !== null}
        <button
          type="button"
          class="opt"
          class:sel={store.pick === key}
          aria-pressed={store.pick === key}
          aria-disabled={blocked}
          onclick={() => store.pickMenu(key)}
        >
          <b>{t(`key.${key}`)}</b>
          <span class="num amt">{menuAmount[key]}</span>
        </button>
      {/each}
    </fieldset>
  {:else if store.balance !== null}
    {@const p = store.balance}
    <button type="button" class="screen-tap" onclick={() => store.dismissBalance()}>
      {@render bar(t('balance.cash'), t('lcd.dismiss'))}
      <span class="focus">
        <span class="who"><Token player={p} size={34} /> {playerName(p)}</span>
        <span class="num big">{digits(game.players[p].cash)}</span>
        <span class="hint">{t('balance.wealth')}: <b>{money(wealthOf(game, p))}</b></span>
        <span class="deeds">
          {#each ownedBy(game, p) as k (k)}
            <span class="deed" style:--g="var(--g-{game.deeds[k].group})">
              <span>{propertyName(k)}</span>
              <span class="num">{t('lcd.level', { level: game.properties[k].level })}</span>
              <span class="num">{money(rentOf(game, k))}</span>
            </span>
          {:else}
            <span class="hint">{t('balance.none')}</span>
          {/each}
        </span>
      </span>
    </button>
  {:else if store.receipt}
    {@const r = store.receipt}
    <p class="bar">
      <span class="on">{r.title}</span>
      <button
        type="button"
        class="close"
        onclick={() => store.dismissReceipt()}
        aria-label={t('receipt.close')}
      >
        ✕
      </button>
    </p>
    <div class="split" class:solo={r.property === null}>
      {#if r.property !== null}
        <div class="slotcard">
          <Card
            id={deedId(r.property)}
            size="compact"
            rents={game.deeds[r.property].rents}
            level={game.properties[r.property].owner === null
              ? null
              : game.properties[r.property].level}
          />
        </div>
      {/if}
      <div class="receipt">
        {#if r.amount !== null}
          <span class="num big">{digits(r.amount)}</span>
        {/if}
        <ul class="lines">
          {#each r.lines as line, i (i)}
            <li>{line}</li>
          {/each}
          {#each r.houses as line, i (i)}
            <li class="house">⌂ {line}</li>
          {/each}
        </ul>
      </div>
    </div>
    {#if r.players.length > 0}
      <div class="rows mini-rows">
        {#each r.players as p, i (p)}
          {@const delta = store.deltas[p] ?? 0}
          {@const at = r.rollAt + r.stagger * i}
          <!-- Rows come in one by one when money is counted out; balances roll with the money cue. -->
          <div
            class="r"
            class:sel={delta !== 0}
            class:enter={r.stagger > 0}
            style:animation-delay="{r.stagger * i}ms"
          >
            {@render token(p, 40)}
            <span class="num">
              {#if delta !== 0}
                <span class="delta pop" style:animation-delay="{at}ms">{digits(delta, true)}</span>
              {/if}
              <Roll from={game.players[p].cash - delta} to={game.players[p].cash} delay={at} />
            </span>
          </div>
        {/each}
      </div>
    {/if}
    <span class="timer" style:animation-duration="{r.ms}ms"></span>
  {:else if game.phase === 'over'}
    {@render bar(ask.title, ask.detail)}
    <ol class="rows ranking">
      {#each game.ranking as entry, i (entry.player)}
        <li class="r" class:sel={i === 0}>
          <Token player={entry.player} size={48} />
          <span class="num">{digits(entry.wealth)}</span>
        </li>
      {/each}
    </ol>
    <p class="msg"><span>{ask.detail}</span><span>✓ {t('over.newGame')}</span></p>
  {:else if showRows}
    {@const setup = game.phase === 'setup'}
    {@render bar(
      setup ? t('lcd.setup') : t('lcd.play'),
      setup ? t('lcd.setupCount', { count: joined }) : t('lcd.players', { count: joined }),
    )}
    <div class="rows">
      {#each game.players as p, i (i)}
        {@const delta = store.deltas[i] ?? 0}
        {@const off = !p.joined || p.bankrupt}
        <button
          type="button"
          class="r"
          class:off
          class:sel={delta !== 0 || (setup && p.joined)}
          aria-label={setup
            ? t('lcd.join', { player: playerName(i) })
            : p.joined
              ? t(p.inJail ? 'lcd.rowJail' : 'lcd.row', {
                  player: playerName(i),
                  amount: money(p.cash),
                })
              : playerName(i)}
          onclick={() => (setup ? store.scan(`B${i + 1}` as CardId) : onPlayers())}
        >
          {@render token(i, 52)}
          <span class="num">
            {#if delta !== 0}
              <span class="delta">{digits(delta, true)}</span>
            {/if}
            {#if !p.joined}
              {t('lcd.empty')}
            {:else if p.bankrupt}
              <small>{t('player.bankrupt')}</small>
            {:else}
              {digits(p.cash)}
            {/if}
          </span>
        </button>
      {/each}
    </div>
    <p class="msg">
      {#if setup}
        <span>{t('lcd.setupMsg')}</span><span>{t('lcd.setupStart')}</span>
      {:else}
        <span>{lastLine ?? ask.detail}</span><span>{ask.note ?? ''}</span>
      {/if}
    </p>
  {:else if game.debt}
    {@const debt = game.debt}
    {@render bar(ask.title, '')}
    <div class="focus">
      <span class="who">
        <Token player={debt.debtor} size={30} />
        {playerName(debt.debtor)}
        {#if debt.creditor !== null}
          → <Token player={debt.creditor} size={30} /> {playerName(debt.creditor)}
        {/if}
      </span>
      <span class="num big">{digits(debt.remaining)}</span>
      <span class="hint">{t('lcd.surrender')}</span>
      <span class="surrender">
        {#each ownedBy(game, debt.debtor) as k (k)}
          <button
            type="button"
            style:--g="var(--g-{game.deeds[k].group})"
            onclick={() => store.surrender(k)}
          >
            {t('player.surrenderOne', {
              property: propertyName(k),
              amount: money(game.deeds[k].price),
            })}
          </button>
        {/each}
      </span>
    </div>
  {:else if pending.kind === 'auction'}
    {@render bar(
      `${t('prompt.auction')} · ${propertyName(pending.property)}`,
      `${store.ticks}/${AUCTION_TICKS}`,
    )}
    <div class="focus">
      <span class="name">{propertyName(pending.property)}</span>
      <span class="num big">{digits(pending.bid)}</span>
      {@render ticks(store.ticks, AUCTION_TICKS, t('auction.countdown', { ticks: store.ticks }))}
      <span class="hint">{ask.detail}</span>
    </div>
  {:else if deed !== null}
    {@const owner = game.properties[deed].owner}
    {@render bar(
      ask.label ?? ask.title,
      owner === null ? t('lcd.free') : t('lcd.level', { level: game.properties[deed].level }),
    )}
    <div class="split">
      <div class="slotcard">
        <Card
          id={deedId(deed)}
          size="compact"
          rents={game.deeds[deed].rents}
          level={owner === null ? null : game.properties[deed].level}
        />
      </div>
      <div class="focus side">
        {#if ask.note}
          <span class="kicker">{ask.note}</span>
        {/if}
        {#if owner !== null}
          <span class="who"><Token player={owner} size={30} /> {playerName(owner)}</span>
        {/if}
        {#if ask.amount}
          <span class="num mid">{bare(ask.amount)}</span>
        {/if}
        <span class="hint">{ask.detail}</span>
      </div>
    </div>
  {:else}
    {@render bar(ask.note ?? ask.title, '')}
    <div class="focus">
      <span class="name">{ask.title}</span>
      {#if ask.amount}
        <span class="num big">{bare(ask.amount)}</span>
      {/if}
      <span class="hint">{ask.detail}</span>
    </div>
    {#if lastLine}
      <p class="msg"><span>{lastLine}</span></p>
    {/if}
  {/if}
</section>

<style>
  .lcd {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    padding: 14px 16px;
    overflow: hidden;
    border-radius: 14px;
    color: var(--lcd-ink);
    background:
      linear-gradient(160deg, rgb(255 255 255 / 35%) 0%, rgb(255 255 255 / 0%) 34%),
      linear-gradient(180deg, var(--lcd), var(--lcd-2));
    box-shadow:
      inset 0 0 0 1px rgb(0 0 0 / 25%),
      inset 0 6px 14px rgb(0 0 0 / 18%);
    container-type: size;
  }

  .lcd :global(:focus-visible) {
    outline: 2px solid var(--lcd-ink);
    outline-offset: 1px;
  }

  button {
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: inherit;
  }

  .bar {
    display: flex;
    flex: none;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--lcd-soft);
  }

  .bar span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bar .on {
    color: var(--lcd-ink);
  }

  .close {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    font-size: 16px;
    color: var(--lcd-ink);
  }

  /* balance rows: vehicle + money */
  .rows {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    min-height: 0;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .r {
    display: grid;
    grid-template-columns: 64px 1fr;
    align-items: center;
    height: min(58px, 17cqh);
    padding: 0 6px;
    border-radius: 10px;
    color: var(--lcd-ink);
  }

  .r :global(svg:not(.bars)) {
    width: min(52px, 13cqh);
    height: auto;
  }

  .tok {
    position: relative;
    display: inline-flex;
    justify-self: start;
    width: fit-content;
  }

  .bars {
    position: absolute;
    inset: -4px;
    width: calc(100% + 8px);
    height: calc(100% + 8px);
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }

  .r .num {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    font-size: min(50px, 14cqh);
    line-height: 1;
  }

  .r.sel {
    background: rgb(32 37 29 / 10%);
  }

  .r.off {
    color: var(--lcd-soft);
  }

  .r.off .num {
    font-size: 22px;
    letter-spacing: 0.1em;
  }

  .r small {
    font-family: var(--sans);
    font-size: 16px;
    font-weight: 800;
    text-transform: uppercase;
  }

  .delta {
    margin-right: 10px;
    padding: 2px 8px;
    border-radius: 6px;
    background: var(--lcd-ink);
    color: var(--lcd);
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 0;
  }

  .msg {
    display: flex;
    flex: none;
    justify-content: space-between;
    gap: 8px;
    margin: 0;
    padding-top: 8px;
    border-top: 1.5px solid rgb(32 37 29 / 25%);
    font-size: 15px;
    font-weight: 700;
    line-height: 1.25;
  }

  .msg span:first-child {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .msg span:last-child:not(:first-child) {
    flex: none;
    color: var(--lcd-soft);
    font-weight: 600;
  }

  /* focus layout */
  .focus {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    min-height: 0;
  }

  .kicker {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--lcd-soft);
  }

  .name {
    font-size: min(28px, 8cqh);
    font-weight: 800;
    line-height: 1.1;
    letter-spacing: -0.01em;
  }

  .big {
    font-size: min(76px, 20cqh);
    line-height: 1;
  }

  .mid {
    font-size: min(46px, 13cqh);
    line-height: 1;
  }

  .hint {
    font-size: 15px;
    font-weight: 600;
    line-height: 1.35;
    color: var(--lcd-soft);
  }

  .hint b {
    color: var(--lcd-ink);
  }

  .who {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 15px;
    font-weight: 700;
  }

  .ticks {
    display: flex;
    gap: 6px;
  }

  .ticks i {
    flex: 1;
    height: 8px;
    border-radius: 2px;
    background: var(--lcd-ink);
    transition: background 0.3s;
  }

  .ticks i.off {
    background: var(--lcd-faint);
  }

  /* deed card + text */
  .split {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 46%) minmax(0, 1fr);
    gap: 12px;
    min-height: 0;
    margin-top: 8px;
  }

  .split.solo {
    grid-template-columns: 1fr;
  }

  .slotcard {
    min-height: 0;
  }

  .side {
    justify-content: flex-start;
    overflow-y: auto;
  }

  /* actions menu */
  .menu {
    min-width: 0;
    padding: 0;
    border: 0;
    display: grid;
    flex: 1;
    grid-template-columns: 1fr 1fr;
    /* Up to six options in three rows; minmax(0) keeps rows from growing past the LCD. */
    grid-auto-rows: minmax(0, 1fr);
    gap: 8px;
    min-height: 0;
    margin-top: 10px;
  }

  .opt {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 8px 12px;
    border: 1.5px solid rgb(32 37 29 / 30%);
    border-radius: 12px;
  }

  .opt b {
    font-size: 18px;
    font-weight: 800;
  }

  .amt {
    font-size: min(26px, 8cqh);
  }

  .opt.sel {
    border-color: var(--lcd-ink);
    background: var(--lcd-ink);
    color: var(--lcd);
  }

  .opt[aria-disabled="true"] {
    border-style: dashed;
    opacity: 0.45;
  }

  /* balance screen */
  .screen-tap {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    cursor: pointer;
  }

  .deeds {
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow-y: auto;
  }

  .deed {
    display: grid;
    grid-template-columns: 1fr auto auto;
    gap: 8px;
    padding-left: 6px;
    border-left: 5px solid var(--g);
    font-size: 13px;
    font-weight: 600;
  }

  /* receipt */
  .receipt {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 0;
    overflow-y: auto;
  }

  .lines {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .lines li {
    padding: 4px 0;
    border-bottom: 1px dashed rgb(32 37 29 / 25%);
    font-size: 14px;
    font-weight: 600;
    line-height: 1.3;
  }

  .lines .house {
    font-weight: 800;
  }

  /* Receipt players: the main balance rows, smaller, pinned to the bottom of the LCD. */
  .mini-rows {
    flex: none;
    margin-top: auto;
    padding-top: 8px;
    border-top: 1.5px solid rgb(32 37 29 / 25%);
  }

  .mini-rows .r {
    height: auto;
    min-height: 0;
    padding-block: 2px;
  }

  .mini-rows .r .num {
    font-size: min(34px, 9cqh);
  }

  /* the money moving is the news: a big badge */
  .mini-rows .delta {
    padding: 2px 10px;
    font-size: min(28px, 8cqh);
    font-weight: 800;
  }

  .mini-rows .r.enter {
    animation: row-in 0.35s ease-out backwards;
  }

  @keyframes row-in {
    from {
      opacity: 0;
      transform: translateX(-24px);
    }
  }

  .delta.pop {
    animation: pop 0.4s ease-out backwards;
  }

  @keyframes pop {
    from {
      opacity: 0;
      transform: scale(1.8);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .mini-rows .r.enter,
    .delta.pop {
      animation: none;
    }
  }

  .timer {
    position: absolute;
    inset: auto 0 0;
    height: 3px;
    background: var(--lcd-ink);
    transform-origin: left;
    animation: drain linear forwards;
  }

  @keyframes drain {
    to {
      transform: scaleX(0);
    }
  }

  /* debt */
  .surrender {
    display: flex;
    flex-direction: column;
    gap: 4px;
    overflow-y: auto;
  }

  .surrender button {
    min-height: 40px;
    padding: 4px 10px;
    border: 1.5px solid var(--lcd-ink);
    border-left: 8px solid var(--g);
    border-radius: 8px;
    font-size: 14px;
    font-weight: 700;
  }

  .ranking .r {
    height: min(52px, 15cqh);
  }
</style>
