<script lang="ts">
  // Scoreboard tiles: join/leave in setup, balances, Jail tile buttons and deed surrender.
  import type { CardId } from '../domain/cards'
  import { ownedBy } from '../domain/state'
  import { t } from '../i18n'
  import { jailTileBlock } from './controls'
  import { money, playerName, propertyName } from './present'
  import { store } from './store.svelte'
  import Token from './Token.svelte'

  const game = $derived(store.game)
  const setup = $derived(game.phase === 'setup')
  const shown = $derived(game.players.flatMap((p, i) => (setup || p.joined ? [i] : [])))
  const jailBlocked = $derived(jailTileBlock(game) !== null)
  const highlighted = $derived(new Set(store.receipt?.players ?? []))
</script>

<section class="players" aria-label={t('players.label')}>
  {#each shown as i (i)}
    {@const p = game.players[i]}
    {@const debt = game.debt?.debtor === i ? game.debt : null}
    {#if setup}
      <button
        type="button"
        class="tile join"
        class:in={p.joined}
        style:--c="var(--p{i})"
        aria-pressed={p.joined}
        onclick={() => store.scan(`B${i + 1}` as CardId)}
      >
        <span class="badge"><Token player={i} /></span>
        <span class="name">{playerName(i)}</span>
        <span class="state">{p.joined ? t('player.joined') : t('player.join')}</span>
      </button>
    {:else}
      <article
        class="tile"
        class:jailed={p.inJail}
        class:broke={p.bankrupt}
        class:debt={debt !== null}
        class:lit={highlighted.has(i)}
        style:--c="var(--p{i})"
      >
        <header>
          <span class="badge"><Token player={i} /></span>
          <span class="name">{playerName(i)}</span>
        </header>
        <p class="cash">{money(p.cash)}</p>
        {#if p.bankrupt}
          <p class="flag">{t('player.bankrupt')}</p>
        {:else if debt}
          <p class="flag owe">{t('player.owes', { amount: money(debt.remaining) })}</p>
          <fieldset class="surrender">
            <legend class="visually-hidden">{t('player.surrender')}</legend>
            {#each ownedBy(game, i) as k (k)}
              <button type="button" onclick={() => store.surrender(k)}>
                {t('player.surrenderOne', {
                  property: propertyName(k),
                  amount: money(game.deeds[k].price),
                })}
              </button>
            {/each}
          </fieldset>
        {:else if game.phase === 'play'}
          {#if p.inJail}
            <p class="flag">{t('player.inJail')} · {t('player.tries', { tries: p.jailTries })}</p>
          {/if}
          <div class="jail" class:blocked={jailBlocked}>
            {#if p.inJail}
              <button type="button" onclick={() => store.jail(i, 'miss')}>{t('jail.miss')}</button>
              <button type="button" onclick={() => store.jail(i, 'release')}>
                {t('jail.release')}
              </button>
            {:else}
              <button type="button" onclick={() => store.jail(i, 'send')}>{t('jail.send')}</button>
            {/if}
          </div>
        {/if}
      </article>
    {/if}
  {/each}
</section>

<style>
  .players {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.6rem;
  }

  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    min-width: 0;
    margin: 0;
    padding: 0.65rem 0.7rem 0.7rem;
    border: 2px solid var(--ink);
    border-top: 7px solid var(--c);
    border-radius: var(--radius);
    background: #fbf6ea;
    box-shadow: var(--press);
    text-align: left;
    transition:
      transform 0.15s,
      box-shadow 0.15s;
  }

  .tile.lit {
    transform: translateY(-2px);
    box-shadow:
      0 5px 0 var(--ink),
      0 0 0 3px var(--gold-soft);
  }

  header {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .badge {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.1rem;
    height: 2.1rem;
    border-radius: 50%;
    background: var(--c);
    color: #fff;
  }

  .badge :global(svg) {
    width: 1.35rem;
    height: 1.35rem;
  }

  .name {
    overflow: hidden;
    font-weight: 700;
    font-size: 1rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cash {
    margin: 0;
    font-family: var(--display);
    font-size: clamp(1.55rem, 7.5vw, 2rem);
    font-weight: 700;
    font-variation-settings: "opsz" 144;
    font-variant-numeric: tabular-nums lining-nums;
    line-height: 1;
  }

  .flag {
    margin: 0;
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ink-2);
  }

  .jailed {
    background:
      repeating-linear-gradient(90deg, transparent 0 14px, rgb(16 47 39 / 9%) 14px 17px), #fbf6ea;
  }

  .broke {
    opacity: 0.55;
  }

  .debt {
    border-color: var(--red);
    box-shadow: 0 3px 0 var(--red);
  }

  .owe {
    color: var(--red);
    font-size: 0.95rem;
  }

  .surrender {
    min-width: 0;
    padding: 0;
    border: 0;
  }

  .jail,
  .surrender {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-top: auto;
  }

  .jail button,
  .surrender button {
    flex: 1 1 auto;
    min-height: 2.6rem;
    padding: 0.3rem 0.5rem;
    border: 1.5px solid var(--ink);
    border-radius: 9px;
    background: var(--paper);
    font-size: 0.85rem;
    font-weight: 600;
    line-height: 1.1;
  }

  .surrender button {
    border-color: var(--red);
    background: var(--red-soft);
    text-align: left;
  }

  .jail.blocked button {
    opacity: 0.45;
  }

  .join {
    align-items: flex-start;
    min-height: 7.5rem;
    font: inherit;
    border-style: dashed;
    border-top-style: solid;
    background: transparent;
    box-shadow: none;
  }

  .join .badge {
    filter: grayscale(1);
    opacity: 0.5;
  }

  .join.in {
    border-style: solid;
    background: #fbf6ea;
    box-shadow: var(--press);
  }

  .join.in .badge {
    filter: none;
    opacity: 1;
  }

  .join .name {
    font-size: 1.2rem;
  }

  .state {
    margin-top: auto;
    font-size: 0.85rem;
    color: var(--ink-soft);
  }

  .join.in .state {
    font-weight: 700;
    color: var(--ok);
  }
</style>
