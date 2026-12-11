<script lang="ts">
  // Filled vehicle silhouette of a player (car, helicopter, yacht, plane), so colour is never the
  // only signal. Own drawings; `size` is the width, the height keeps the 52:30 ratio.
  let { player, size = 26 }: { player: number; size?: number } = $props()
</script>

<svg
  viewBox="0 0 52 30"
  width={size}
  height={(size * 30) / 52}
  fill="currentColor"
  aria-hidden="true"
>
  {#if player === 0}
    <path d="M4 20c0-3 1-5 4-6l6-6c2-2 4-3 7-3h12c3 0 5 1 7 3l5 6c3 1 4 3 4 6v3H4z" />
    <circle cx="14" cy="23" r="5" />
    <circle cx="39" cy="23" r="5" />
  {:else if player === 1}
    <path d="M8 3h36v2.5H27V9h-3V5.5H8z" />
    <path d="M14 11h16c6 0 10 4 10 8s-4 6-9 6H20l-6-5-11 2 2-5 9 1z" />
    <path d="M22 26h16v2H22z" />
  {:else if player === 2}
    <path d="M24 2h2l12 17H24z" />
    <path d="M21 7v12h-9z" />
    <path d="M3 21h46l-6 7H9z" />
  {:else}
    <path
      d="M2 14l4-1 5 3 12-1-6-12h5l12 12 10-1c3 0 5 1 5 2s-2 2-5 2l-10-1-12 12h-5l6-12-12-1-5 3-4-1 3-3z"
    />
  {/if}
</svg>
