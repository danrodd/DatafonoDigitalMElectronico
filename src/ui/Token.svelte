<script lang="ts">
  // Pictogram of a player's token, so colour is never the only signal.
  let { player, size = 26 }: { player: number; size?: number } = $props()
</script>

<svg
  viewBox="0 0 24 24"
  width={size}
  height={size}
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#if player === 0}
    <path d="M3 15.5v-3l2.2-4.2A2 2 0 0 1 7 7.2h8.6a2 2 0 0 1 1.6.8l2.6 3.6 1.2.5v3.4" />
    <path d="M3 15.5h2.2M9.8 15.5h4.4M18.8 15.5H21M6 11.5h13.5" />
    <circle cx="7.5" cy="15.8" r="2" />
    <circle cx="16.5" cy="15.8" r="2" />
  {:else if player === 1}
    <path d="M4 5h16M12 5v3" />
    <path d="M6.5 13a5 5 0 0 1 5-5h1.5a4.5 4.5 0 0 1 4.5 4.5V14H8.5a2 2 0 0 1-2-1z" />
    <path d="M17.5 11.5 22 10v3l-4.5.5M9 14v3M15 14v3M6.5 17h10.5" />
  {:else if player === 2}
    <path d="M2.5 15h19l-2.6 4H5.6z" />
    <path d="M12 3v12M12 4l6.5 9H12M11 6.5 6 13h5" />
  {:else}
    <path
      d="M21 10.5c0-.9-.8-1.5-1.8-1.5H14L9.8 3H8l2.2 6H5.5L3.8 7H2.5l1 4-1 4h1.3l1.7-2h4.7L8 19h1.8l4.2-6h5.2c1 0 1.8-.6 1.8-1.5z"
    />
  {/if}
</svg>
