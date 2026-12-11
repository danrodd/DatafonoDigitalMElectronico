<script lang="ts">
  import { t } from '../i18n'
</script>

<main>
  <h1>{t('app.title')}</h1>
  <p>{t('app.status')}</p>
</main>

<style>
  main {
    display: grid;
    place-content: center;
    min-height: 100dvh;
    text-align: center;
  }
</style>
