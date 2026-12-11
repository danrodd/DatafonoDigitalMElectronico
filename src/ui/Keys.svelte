<script lang="ts">
  // The three red hardware keys: ✓ confirm · actions · ✕ cancel. What each one does right now
  // comes from `hardKey`; a dimmed key still answers with its refusal when pressed.
  import { t } from '../i18n'
  import { type HardKey, hardKeyBlock } from './controls'
  import { store } from './store.svelte'

  const KEYS: HardKey[] = ['ok', 'menu', 'cancel']
  const ui = $derived({
    menu: store.menu,
    pick: store.pick,
    confirmUndo: store.confirmUndo,
    overlay: store.receipt !== null || store.balance !== null,
  })
</script>

<fieldset class="keys">
  <legend class="visually-hidden">{t('hard.label')}</legend>
  {#each KEYS as key (key)}
    {@const dim = hardKeyBlock(store.game, key, ui) !== null}
    <div class="slot">
      <button
        type="button"
        class="key {key}"
        class:dim
        aria-disabled={dim}
        aria-label={t(`hard.${key}`)}
        onclick={() => store.hard(key)}
      >
        {#if key === 'ok'}
          <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M9 25l10 10 20-22" /></svg>
        {:else if key === 'menu'}
          <svg viewBox="0 0 60 48" aria-hidden="true">
            <circle cx="20" cy="16" r="5" />
            <circle cx="40" cy="16" r="5" />
            <circle cx="20" cy="32" r="5" />
            <circle cx="40" cy="32" r="5" />
          </svg>
        {:else}
          <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 12l24 24M36 12L12 36" /></svg>
        {/if}
      </button>
      <span class="label" aria-hidden="true">{t(`hard.${key}`)}</span>
    </div>
  {/each}
</fieldset>

<style>
  .keys {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
    display: grid;
    grid-template-columns: 1fr 1.25fr 1fr;
    gap: 10px;
  }

  .slot {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .key {
    position: relative;
    display: grid;
    place-content: center;
    height: clamp(64px, 11dvh, 96px);
    border: 0;
    border-radius: 14px;
    background: linear-gradient(
      180deg,
      var(--red-hi) 0%,
      var(--red) 18%,
      var(--red) 80%,
      #cc1c26 100%
    );
    box-shadow:
      0 0 0 2px #050506,
      0 3px 0 2px #050506,
      inset 0 1px 0 rgb(255 255 255 / 35%);
    transition:
      transform 0.08s,
      filter 0.08s;
  }

  .key:active {
    transform: translateY(2px);
    filter: brightness(0.92);
  }

  .key:focus-visible {
    outline: 3px solid var(--blue);
    outline-offset: 4px;
  }

  /* embossed glyph: same red, lit top edge */
  .key svg {
    width: 46px;
    height: 46px;
    fill: none;
    stroke: var(--red-lo);
    stroke-width: 7;
    stroke-linecap: round;
    stroke-linejoin: round;
    filter: drop-shadow(0 -1px 0 rgb(255 255 255 / 35%));
  }

  .key.menu svg {
    width: 56px;
    fill: var(--red-lo);
    stroke: none;
  }

  .key.dim {
    filter: saturate(0.25) brightness(0.55);
  }

  .label {
    text-align: center;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #8b8e98;
  }
</style>
