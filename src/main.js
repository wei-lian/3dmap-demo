import { createApp } from 'vue'
import App from './app.vue'
import { router } from './router'
import './styles/global.scss'
import './styles/topics.scss'

createApp(App).use(router).mount('#app')
