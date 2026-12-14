<script setup lang="ts">
import { ref, watch } from 'vue'
import { ApiError, api } from '../api/http'
import { useRoute, useRouter } from 'vue-router'
import { useShop } from '../composables/useShop'
import type { Product } from '../types/api'
import ProductDetail from '../components/ProductDetail.vue'
const { user, busy, run, error, addToCart } = useShop()
const route = useRoute()
const router = useRouter()
const product = ref<Product>()
const loading = ref(false)
const loadError = ref('')
const retry = ref(0)
watch([() => route.params.id, retry], async ([id], _, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  product.value = undefined
  loadError.value = ''
  loading.value = true
  try {
    const detail = await api<Product>(`/products/${id}`)
    if (active) {
      product.value = detail
      try {
        const key = 'soso.recent.' + (user.value?.id ?? 'guest')
        const ids: number[] = JSON.parse(localStorage.getItem(key) ?? '[]')
        localStorage.setItem(key, JSON.stringify([...new Set([detail.id,...ids])].slice(0,12)))
      } catch { /* Storage may be disabled. */ }
    }
  } catch (ex) {
    if (active && (!(ex instanceof ApiError) || ex.status !== 404))
      loadError.value = ex instanceof Error ? ex.message : '商品を取得できませんでした。'
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })
async function add(item: Product, position: import('../utils/popupPosition').PopupPosition) { await router.push('/'); await addToCart(item, position) }
</script>
<template>
  <ProductDetail v-if="product" :key="product.id" :product="product" :user="user" :busy="busy" :run="run" :error-message="error" @close="router.push('/')" @add="add" @related="item => router.push({ name: 'product', params: { id: item.id } })" />
  <p v-else-if="loading" role="status">商品を読み込んでいます…</p>
  <section v-else-if="loadError" class="surface empty" role="alert"><p>{{ loadError }}</p><button class="secondary" @click="retry++">再試行</button></section>
  <section v-else class="surface empty" role="alert"><h1>商品が見つかりません。</h1><button class="primary" @click="router.push('/')">すべての商品へ</button></section>
</template>
