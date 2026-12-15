<script lang="ts" module>
  /** Background tint of each rent row, light to full group colour (percent of the colour). */
  export const RENT_TINTS = [10, 22, 38, 70, 100] as const
  /** Tints from here up are dark enough to need white text. */
  const DARK_TINT = 70
</script>

<script lang="ts">
  // Card front: off-white card, coloured frame and diagonal ribbon, hexagon number, uppercase
  // name and, for deeds, the 5-row rent table. `mini` drops the table (manual card grid),
  // `compact` fits the LCD, `full` is the real-size card for the side panel.
  import { type CardId, parseCard } from '../domain/cards'
  import { getLocale, t } from '../i18n'
  import {
    bankCardNumber,
    cardName,
    eventName,
    eventTypeName,
    groupOf,
    nameFit,
    playerName,
    propertyName,
  } from './present'
  import Token from './Token.svelte'

  let {
    id,
    size = 'full',
    rents = [],
    level = null,
    onclick,
  }: {
    id: CardId
    size?: 'mini' | 'compact' | 'full'
    /** Rents of levels 1..5 (deeds only). */
    rents?: readonly number[]
    /** Current rent level to highlight, or null for a free deed. */
    level?: number | null
    /** When set the card is a button (tapping it equals scanning it). */
    onclick?: () => void
  } = $props()

  const card = $derived(parseCard(id))
  const number = $derived(id.slice(1))
  const name = $derived(
    card.kind === 'deed'
      ? propertyName(card.property)
      : card.kind === 'bank'
        ? playerName(card.player)
        : eventName(card.event),
  )
  const colour = $derived(
    card.kind === 'deed'
      ? `var(--g-${groupOf(card.property)})`
      : card.kind === 'bank'
        ? `var(--p${card.player}-card, var(--p${card.player}))`
        : 'var(--g-event)',
  )
  const label = $derived(t('card.aria', { card: cardName(id) }))
</script>

{#snippet face()}
  <span class="frame">
    <span class="ribbon"></span>
    <span class="hex num">{number}</span>
    <span class="name" style:--fit={nameFit(name, getLocale())}>{name}</span>
    {#if card.kind === 'bank'}
      <span class="body vehicle"
        ><Token player={card.player} size={size === 'mini' ? 48 : 120} /></span
      >
      <span class="pan num">{bankCardNumber(card.player)}</span>
    {:else if card.kind === 'event'}
      <span class="body type">{eventTypeName(card.event)}</span>
    {:else if size !== 'mini'}
      <span class="head"><span>{t('card.rentLevel')}</span><span>{t('card.rent')}</span></span>
      <span class="table">
        {#each RENT_TINTS as tint, i (i)}
          <span
            class="row"
            class:dark={tint >= DARK_TINT}
            class:current={level === i + 1}
            style:background="color-mix(in srgb, var(--c) {tint}%, var(--card))"
          >
            <span class="lvl" aria-hidden="true">
              {#each [1, 2, 3, 4, 5] as n (n)}
                <i class:on={n === i + 1}>{n === i + 1 ? n : ''}</i>
              {/each}
            </span>
            <span class="rent num">{rents[i] ?? ''}</span>
          </span>
        {/each}
      </span>
    {/if}
  </span>
{/snippet}

{#if onclick}
  <button type="button" class="card {size}" style:--c={colour} aria-label={label} {onclick}>
    {@render face()}
  </button>
{:else}
  <div class="card {size}" style:--c={colour} role="img" aria-label={label}>
    {@render face()}
  </div>
{/if}

<style>
  .card {
    --hex: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
    position: relative;
    display: block;
    width: 300px;
    height: 440px;
    margin: 0;
    padding: 10px;
    border: 0;
    border-radius: 18px;
    background: var(--card);
    color: #1d1d1d;
    text-align: left;
    box-shadow: 0 12px 32px rgb(0 0 0 / 50%);
  }

  button.card {
    cursor: pointer;
    transition: transform 0.08s;
  }

  button.card:active {
    transform: translateY(2px) scale(0.98);
  }

  .frame {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
    border: 3px solid var(--c);
    border-radius: 12px;
  }

  .ribbon {
    position: absolute;
    inset: 0 0 auto;
    height: 120px;
    background: var(--c);
    clip-path: polygon(0 0, 100% 0, 100% 35%, 0 100%);
  }

  .hex {
    position: absolute;
    top: 12px;
    right: 14px;
    display: grid;
    place-items: center;
    width: 62px;
    height: 70px;
    background: var(--card);
    clip-path: var(--hex);
    font-size: 30px;
    font-weight: 700;
    color: #1d1d1d;
  }

  .name {
    position: relative;
    margin: 112px 16px 0;
    font-size: calc(30px * var(--fit, 1));
    font-weight: 800;
    line-height: 0.95;
    letter-spacing: -0.02em;
    text-transform: uppercase;
    /* Break long street names at syllables, never mid-letter. */
    overflow-wrap: break-word;
    hyphens: auto;
  }

  .head {
    display: flex;
    justify-content: space-between;
    padding: 12px 16px 6px;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.25em;
    text-transform: uppercase;
    color: #6f6f6f;
  }

  .table {
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  .row {
    display: flex;
    flex: 1;
    align-items: center;
    padding: 0 16px;
    border-top: 1px solid rgb(0 0 0 / 6%);
    color: #1d1d1d;
  }

  .row.dark {
    border-top-color: rgb(255 255 255 / 15%);
    color: #fff;
  }

  .row.current {
    box-shadow:
      inset 4px 0 0 #1d1d1d,
      inset 0 0 0 2px #1d1d1d;
  }

  .row.dark.current {
    box-shadow:
      inset 4px 0 0 #fff,
      inset 0 0 0 2px #fff;
  }

  .lvl {
    display: flex;
    gap: 3px;
  }

  .lvl i {
    display: grid;
    place-items: center;
    width: 20px;
    height: 23px;
    background: currentColor;
    clip-path: var(--hex);
    opacity: 0.18;
    font-style: normal;
    font-size: 11px;
    font-weight: 800;
    color: inherit;
  }

  .lvl i.on {
    opacity: 1;
    color: var(--card);
  }

  .row .lvl i.on {
    background: #1d1d1d;
  }

  .row.dark .lvl i.on {
    background: #fff;
    color: var(--c);
  }

  .rent {
    margin-left: auto;
    font-size: 28px;
    font-weight: 700;
  }

  .body {
    display: grid;
    flex: 1;
    place-items: center;
    padding: 12px 16px;
  }

  .vehicle {
    color: var(--c);
  }

  .pan {
    margin: 0 16px 14px;
    font-size: 15px;
    letter-spacing: 0.08em;
    white-space: nowrap;
  }

  .mini .pan {
    margin: 0 7px 6px;
    font-size: 8px;
    letter-spacing: 0.02em;
  }

  .type {
    align-content: end;
    justify-items: start;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #6f6f6f;
  }

  /* compact: fits the LCD next to the hint */
  .compact {
    width: 100%;
    height: 100%;
    padding: 5px;
    border-radius: 12px;
    box-shadow: 0 4px 10px rgb(0 0 0 / 25%);
  }

  .compact .frame {
    border-width: 2px;
    border-radius: 8px;
  }

  .compact .ribbon {
    height: 46px;
  }

  .compact .hex {
    top: 5px;
    right: 6px;
    width: 30px;
    height: 34px;
    font-size: 15px;
  }

  .compact .name {
    margin: 36px 42px 0 8px;
    font-size: calc(13px * var(--fit, 1));
  }

  .compact .head {
    padding: 4px 8px 2px;
    font-size: 7px;
    letter-spacing: 0.18em;
  }

  .compact .row {
    padding: 0 8px;
  }

  .compact .lvl {
    gap: 2px;
  }

  .compact .lvl i {
    width: 11px;
    height: 13px;
    font-size: 7px;
  }

  .compact .rent {
    font-size: 15px;
  }

  /* mini: grid tile of the manual cards */
  .mini {
    width: 100%;
    height: auto;
    aspect-ratio: 5 / 6;
    padding: 4px;
    border-radius: 10px;
    box-shadow: 0 4px 12px rgb(0 0 0 / 40%);
  }

  .mini .frame {
    border-width: 2px;
    border-radius: 7px;
  }

  .mini .ribbon {
    height: 40%;
  }

  .mini .hex {
    top: 5px;
    right: 5px;
    width: 26px;
    height: 30px;
    font-size: 12px;
  }

  .mini .name {
    margin: auto 7px 8px;
    font-size: calc(11px * var(--fit, 1));
    line-height: 1;
  }

  .mini .body {
    flex: none;
    padding: 0 7px 6px;
    place-items: start;
  }

  .mini .type {
    font-size: 8px;
    letter-spacing: 0.1em;
  }

  .mini .vehicle {
    position: absolute;
    top: 44%;
    left: 7px;
  }
</style>
