<script lang="ts">
  // Ajustes: sound, language, start money, deed editor, event code correction and full reset.
  import { ALL_CARDS, type CardId, parseCard } from '../domain/cards'
  import { START_MONEY } from '../domain/constants'
  import { getLocale, t } from '../i18n'
  import type { Locale } from '../i18n/locale'
  import { isStartMoney, START_MONEY_MAX } from './persist'
  import { eventName, groupOf, money, propertyName } from './present'
  import { MAX_DEED_VALUE, store } from './store.svelte'

  const events = ALL_CARDS.filter((id) => parseCard(id).kind === 'event')
  const nameOf = (id: CardId) => `${id} · ${eventName(Number(id.slice(1)) - 1)}`

  let pick = $state<CardId>('E1')
  let confirmReset = $state(false)
  /** Deeds whose editor is open: only those render their inputs (22 x 6 would slow the tab). */
  let openDeeds = $state(new Set<number>())

  function toggleDeed(k: number, open: boolean) {
    const next = new Set(openDeeds)
    if (open) next.add(k)
    else next.delete(k)
    openDeeds = next
  }
  const fixCount = $derived(Object.keys(store.fixes).length)

  /** Each language is named in itself, so it can be found whatever the current one is. */
  const LANGUAGES: { id: Locale; label: string }[] = [
    { id: 'es', label: 'Español' },
    { id: 'en', label: 'English' },
  ]

  $effect(() => {
    if (store.lastEvent) pick = store.lastEvent.id
  })

  /** Saves a valid start money; anything else puts the current value back in the field. */
  function editStartMoney(input: HTMLInputElement) {
    const value = Number(input.value)
    if (isStartMoney(value)) store.setSettings({ startMoney: value })
    else input.value = String(store.settings.startMoney)
  }

  function edit(property: number, field: number, input: HTMLInputElement) {
    if (!store.setDeed(property, field, Number(input.value))) {
      const deed = store.game.deeds[property]
      input.value = String(field === 0 ? deed.price : deed.rents[field - 1])
    }
  }
</script>

<section>
  <div class="line">
    <span id="sound-label">{t('settings.sound')}</span>
    <button
      type="button"
      class="switch"
      role="switch"
      aria-checked={store.settings.sound}
      aria-labelledby="sound-label"
      onclick={() => store.setSettings({ sound: !store.settings.sound })}
    >
      <span>{store.settings.sound ? t('settings.on') : t('settings.off')}</span>
    </button>
  </div>
</section>

<section>
  <div class="line">
    <span aria-hidden="true">{t('settings.language')}</span>
    <fieldset class="segmented">
      <legend class="visually-hidden">{t('settings.language')}</legend>
      {#each LANGUAGES as { id, label } (id)}
        <button
          type="button"
          lang={id}
          aria-pressed={getLocale() === id}
          onclick={() => store.setSettings({ language: id })}
        >
          {label}
        </button>
      {/each}
    </fieldset>
  </div>
  {#if store.settings.language === null}
    <p class="muted hint">{t('settings.languageAuto')}</p>
  {/if}
</section>

<section>
  <label class="line">
    <span>{t('settings.startMoney')}</span>
    <input
      class="money-input"
      type="number"
      inputmode="numeric"
      min="1"
      max={START_MONEY_MAX}
      step="50"
      name="start-money"
      value={store.settings.startMoney}
      onchange={(e) => editStartMoney(e.currentTarget)}
    >
  </label>
  <p class="muted hint">
    {t('settings.startMoneyHelp', { amount: money(START_MONEY) })}
  </p>
</section>

<section>
  <h3>{t('settings.reset')}</h3>
  <p class="muted">{t('settings.resetHelp')}</p>
  {#if confirmReset}
    <p><b>{t('settings.resetAsk')}</b></p>
    <div class="line">
      <button
        type="button"
        class="btn red"
        onclick={() => {
          store.reset()
          confirmReset = false
        }}
      >
        {t('settings.resetYes')}
      </button>
      <button type="button" class="btn ghost" onclick={() => (confirmReset = false)}>
        {t('settings.resetNo')}
      </button>
    </div>
  {:else}
    <button type="button" class="btn red" onclick={() => (confirmReset = true)}>
      {t('settings.reset')}
    </button>
  {/if}
</section>

<section>
  <h3>{t('settings.fix')}</h3>
  <p class="muted">{t('settings.fixHelp')}</p>
  {#if store.lastEvent}
    <p>{t('settings.fixLast', { event: nameOf(store.lastEvent.id) })}</p>
    <div class="line">
      <label class="grow">
        <span class="visually-hidden">{t('settings.fixPick')}</span>
        <select name="fix-event" bind:value={pick}>
          {#each events as id (id)}
            <option value={id}>{nameOf(id)}</option>
          {/each}
        </select>
      </label>
      <button
        type="button"
        class="btn"
        disabled={pick === store.lastEvent.id}
        onclick={() => store.fixEvent(pick)}
      >
        {t('settings.fixApply')}
      </button>
    </div>
  {:else}
    <p class="muted">{t('settings.fixNone')}</p>
  {/if}
  {#if fixCount > 0}
    <button type="button" class="btn ghost" onclick={() => store.clearFixes()}>
      {t('settings.fixClear', { count: fixCount })}
    </button>
  {/if}
</section>

<section>
  <!-- Closed by default: editing printed prices and rents is rare. -->
  <details class="editor">
    <summary><h3>{t('settings.deeds')}</h3></summary>
    <p class="muted">{t('settings.deedsHelp')}</p>
    {#each store.game.deeds as deed, k (k)}
      <details
        class="deed"
        style:--g="var(--g-{groupOf(k)})"
        ontoggle={(e) => toggleDeed(k, e.currentTarget.open)}
      >
        <summary>
          <span class="name">{propertyName(k)}</span>
          <span class="price">{money(deed.price)}</span>
        </summary>
        {#if openDeeds.has(k)}
          <div class="fields">
            <label>
              <span>{t('settings.price')}</span>
              <input
                type="number"
                inputmode="numeric"
                min="1"
                max={MAX_DEED_VALUE}
                name="deed-{k}-price"
                value={deed.price}
                onchange={(e) => edit(k, 0, e.currentTarget)}
              >
            </label>
            {#each deed.rents as rent, r (r)}
              <label>
                <span>{t('settings.rentLevel', { level: r + 1 })}</span>
                <input
                  type="number"
                  inputmode="numeric"
                  min="1"
                  max={MAX_DEED_VALUE}
                  name="deed-{k}-rent-{r + 1}"
                  value={rent}
                  onchange={(e) => edit(k, r + 1, e.currentTarget)}
                >
              </label>
            {/each}
          </div>
        {/if}
      </details>
    {/each}
    <button type="button" class="btn ghost" onclick={() => store.resetDeeds()}>
      {t('settings.deedsReset')}
    </button>
  </details>
</section>

<p class="about"><a href={t('settings.aboutHref')}>{t('settings.about')}</a></p>

<style>
  section {
    padding: 0.4rem 0 1rem;
    border-bottom: 1px dashed var(--paper-3);
  }

  h3 {
    margin: 0.6rem 0 0.3rem;
    font-family: var(--display);
    font-size: 1.15rem;
    font-weight: 600;
  }

  p {
    margin: 0 0 0.6rem;
  }

  .muted {
    font-size: 0.9rem;
    color: var(--ink-soft);
  }

  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    font-weight: 700;
  }

  .grow {
    flex: 1;
  }

  select,
  input {
    width: 100%;
    min-height: 2.75rem;
    padding: 0 0.6rem;
    border: 1.5px solid var(--ink);
    border-radius: 9px;
    background: var(--paper);
  }

  .btn {
    min-height: 2.75rem;
    padding: 0 1rem;
    border: 2px solid var(--ink);
    border-radius: 10px;
    background: var(--ink);
    color: var(--paper);
    font-weight: 700;
  }

  .btn:disabled {
    opacity: 0.4;
  }

  .btn.ghost {
    margin-top: 0.6rem;
    background: transparent;
    color: var(--ink);
  }

  .line .btn.ghost {
    margin-top: 0;
  }

  .btn.red {
    border-color: var(--red);
    background: var(--red);
  }

  .switch {
    min-width: 7.5rem;
    min-height: 2.75rem;
    padding: 0 0.9rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    font-weight: 700;
  }

  .switch[aria-checked="true"] {
    background: var(--ok);
    border-color: var(--ok);
    color: #fff;
  }

  .segmented {
    display: flex;
    margin: 0;
    padding: 0;
    min-inline-size: 0;
    border: 2px solid var(--ink);
    border-radius: 999px;
    overflow: hidden;
  }

  .segmented button {
    min-height: 2.5rem;
    padding: 0 0.9rem;
    border: 0;
    background: var(--paper);
    font-weight: 700;
  }

  .segmented button[aria-pressed="true"] {
    background: var(--ink);
    color: var(--paper);
  }

  .money-input {
    width: 8rem;
    text-align: right;
  }

  .hint {
    margin: 0.4rem 0 0;
  }

  .editor > summary {
    cursor: pointer;
  }

  .editor > summary h3 {
    display: inline;
  }

  .deed {
    border-left: 6px solid var(--g);
    border-bottom: 1px solid var(--paper-3);
  }

  .deed summary {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    min-height: 2.75rem;
    align-items: center;
    padding: 0 0.6rem;
    cursor: pointer;
  }

  .price {
    font-family: var(--display);
    font-variant-numeric: tabular-nums;
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
    padding: 0.3rem 0.6rem 0.8rem;
  }

  .fields label {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    font-size: 0.78rem;
    font-weight: 700;
  }

  section:last-of-type {
    border-bottom: 0;
  }

  .about {
    margin: 0;
    padding: 0.4rem 0 0.8rem;
    font-size: 0.9rem;
  }

  .about a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    color: var(--ink-soft);
  }
</style>
