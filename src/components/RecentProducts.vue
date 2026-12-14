<script setup lang="ts">
import { ref, watch } from 'vue'
import { api } from '../api/http'
import { money } from '../utils/format'
import type { Product } from '../types/api'
import { useShop } from '../composables/useShop'
const { user, catalogVersion } = useShop()
const items = ref<Product[]>([])
function key() { return 'soso.recent.' + (user.value?.id ?? 'guest') }
function clear() {
  items.value = []
  try { localStorage.removeItem(key()) } catch { /* Private mode */ }
}
watch([user,catalogVersion],async (_,__,cleanup) => {
  let active = true
  cleanup(() => { active = false })
  items.value = []
  try {
    const ids = JSON.parse(localStorage.getItem(key()) ?? '[]')
    if (!Array.isArray(ids) || !ids.length) return
    const list = await api<Product[]>('/products/recent?ids=' + ids.filter(Number.isSafeInteger).slice(0,12).join(','))
    if (active) items.value = list
  } catch { /* Browsing history is optional. */ }
}, { immediate:true })
</script>
<template>
  <section class="surface" v-if="items.length">
    <div class="section-heading"><h2>最近見た商品</h2><button class="text-button" @click="clear">履歴を消去</button></div>
    <div class="strip"><RouterLink v-for="item in items" :key="item.id" :to="{ name:'product',params:{ id:item.id } }" class="secondary">
      {{ item.emoji }} {{ item.name }} · {{ money(item.price) }}
    </RouterLink></div>
  </section>
</template>
<style scoped>.strip { display:flex; gap:10px; overflow:auto; padding:6px 0 } .strip a { white-space:nowrap; flex:none }</style>
