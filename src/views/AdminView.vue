<script setup lang="ts">
import { ref, watch } from 'vue'
import { api } from '../api/http'
import type { Product } from '../types/api'
import { useRoute } from 'vue-router'
import { useShop } from '../composables/useShop'
import AdminPanel from '../components/AdminPanel.vue'
import AdminEvents from '../components/AdminEvents.vue'
import AdminShipments from '../components/AdminShipments.vue'
import AdminSales from '../components/AdminSales.vue'
import AdminReturns from '../components/AdminReturns.vue'
import SupportInbox from '../components/SupportInbox.vue'
import AdminMembers from '../components/AdminMembers.vue'
const { user, catalogVersion, busy, saveProduct, deleteProduct, run } = useShop()
const route = useRoute()
const section = ref<'products' | 'events' | 'shipping' | 'sales' | 'returns' | 'support' | 'members'>(route.query.event ? 'events' : 'products')
const products = ref<Product[]>([])
watch([section, catalogVersion], async (_, __, onCleanup) => {
  if (section.value !== 'products') return
  let active = true
  onCleanup(() => { active = false })
  try {
    const items = await api<Product[]>('/products')
    if (active) products.value = items
  } catch (ex) {
    if (active) await run(async () => { throw ex })
  }
}, { immediate: true })
</script>
<template>
  <template v-if="user?.role === 'ADMIN'">
    <nav class="admin-sections" aria-label="管理メニュー">
      <button type="button" class="secondary" :aria-pressed="section === 'products'" :disabled="busy" @click="section = 'products'">商品</button>
      <button type="button" class="secondary" :aria-pressed="section === 'events'" :disabled="busy" @click="section = 'events'">イベント</button>
      <button type="button" class="secondary" :aria-pressed="section === 'shipping'" :disabled="busy" @click="section = 'shipping'">配送</button>
      <button type="button" class="secondary" :aria-pressed="section === 'sales'" :disabled="busy" @click="section = 'sales'">売上</button>
      <button type="button" class="secondary" :aria-pressed="section === 'returns'" :disabled="busy" @click="section = 'returns'">返品</button>
      <button type="button" class="secondary" :aria-pressed="section === 'support'" :disabled="busy" @click="section = 'support'">お問い合わせ</button>
      <button type="button" class="secondary" :aria-pressed="section === 'members'" :disabled="busy" @click="section = 'members'">会員管理</button>
    </nav>
    <AdminPanel v-if="section === 'products'" :products="products" :busy="busy" :save="saveProduct" @delete="deleteProduct" />
    <AdminEvents v-else-if="section === 'events'" :event-id="Number(route.query.event)" />
    <AdminShipments v-else-if="section === 'shipping'" />
    <AdminSales v-else-if="section === 'sales'" />
    <AdminReturns v-else-if="section === 'returns'" />
    <SupportInbox v-else-if="section === 'support'" admin />
    <AdminMembers v-else />
  </template>
</template>

<style scoped>
.admin-sections { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
.admin-sections button[aria-pressed="true"] { outline: 2px solid currentColor; outline-offset: -2px; }
</style>
