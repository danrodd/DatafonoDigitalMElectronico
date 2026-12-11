import { mount } from 'svelte'
import './app.css'
import { t } from './i18n'
import App from './ui/App.svelte'

document.title = t('app.title')

const target = document.getElementById('app')
if (!target) throw new Error('Missing #app element in index.html')

export default mount(App, { target })
