/**
 * main.ts — 应用入口
 */
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import './assets/styles.css';

const app = createApp(App);
app.use(createPinia());
app.mount('#app');
