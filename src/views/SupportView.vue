<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '../api/http'
import { useShop } from '../composables/useShop'
import SupportInbox from '../components/SupportInbox.vue'
interface Faq { question: string; answer: string }
const { user } = useShop()
const items = ref<Faq[]>([])
const error = ref('')
onMounted(async () => {
  try { items.value = await api<Faq[]>('/support/faq') }
  catch (e) { error.value = e instanceof Error ? e.message : 'よくある質問を取得できませんでした。' }
})
</script>

<template>
  <h1>カスタマーサポート</h1>
  <section class="surface faq">
    <h2>よくある質問</h2>
    <p v-if="error" role="alert">{{ error }}</p>
    <details v-for="item in items" :key="item.question">
      <summary>{{ item.question }}</summary>
      <p>{{ item.answer }}</p>
    </details>
  </section>
  <SupportInbox v-if="user" />
  <p v-else><RouterLink :to="{ name: 'login', query: { redirect: '/support' } }">ログインして問い合わせ・チャット相談をする</RouterLink></p>
</template>

<style scoped>
.faq { padding: clamp(16px, 4vw, 32px); margin-bottom: 20px; }
details { padding: 12px 0; border-bottom: 1px solid #dedbd5; }
summary { cursor: pointer; font-weight: 600; }
</style>
