<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api } from '../api/http'
import type { Product } from '../types/api'
import { date } from '../utils/format'

const props = defineProps<{ products: Product[] }>()
defineEmits<{ edit: [product: Product] }>()
interface Movement { id: number; name: string; previous: number; next: number; orderId: number | null; createdAt: string; reason: string }
const labels: Record<string,string> = { CREATE: '登録', ADJUST: '調整', SALE: '販売', CANCEL: '取消', RETURN: '返品' }
const threshold = ref(5)
const low = computed(() => props.products.filter(p => p.stock <= threshold.value).sort((a,b) => a.stock-b.stock))
const rows = ref<Movement[]>([])
const filter = ref(0)
const loading = ref(false)
const error = ref('')
const more = ref(false)
let version = 0
async function load(append = false) {
  const token = ++version
  const query = new URLSearchParams()
  if (filter.value) query.set('productId', String(filter.value))
  if (append && rows.value.length) query.set('before', String(rows.value[rows.value.length-1].id))
  else rows.value = []
  error.value = ''
  loading.value = true
  try {
    const page = await api<Movement[]>('/admin/stock-log?' + query)
    if (token !== version) return
    rows.value.push(...page)
    more.value = page.length === 50
  } catch { if (token === version) error.value = '履歴を取得できませんでした。' }
  finally { if (token === version) loading.value = false }
}
watch([filter, () => props.products], () => { void load() }, { immediate: true })
</script>
<template>
  <section class="surface stack">
    <div class="section-heading">
      <h2 role="status" :class="{ negative: low.length }">在庫アラート · {{ low.length }}件</h2>
      <label>残り個数以下<input type="number" min="0" v-model.number="threshold" /></label>
    </div>
    <div class="alerts">
      <button v-for="p in low" :key="p.id" class="secondary" @click="$emit('edit',p)">{{ p.name }} · {{ p.stock }}個</button>
    </div>
    <details>
      <summary>入出庫履歴</summary>
      <div class="section-heading">
        <select v-model.number="filter" aria-label="履歴の商品"><option :value="0">すべての商品</option>
          <option v-for="p in products" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
        <button class="secondary" :disabled="loading" @click="load()">更新</button>
      </div>
      <p role="alert" v-if="error">{{ error }}</p>
      <div class="table-scroll"><table>
        <thead><tr><th>日時</th><th>商品</th><th>理由</th><th>在庫</th><th>注文</th></tr></thead>
        <tbody><tr v-for="row in rows" :key="row.id">
          <td>{{ date(row.createdAt) }}</td><td>{{ row.name }}</td><td>{{ labels[row.reason] }}</td>
          <td>{{ row.previous }} → {{ row.next }}</td><td>{{ row.orderId ?? '—' }}</td>
        </tr></tbody>
      </table></div>
      <button v-if="more" :disabled="loading" class="secondary" @click="load(true)">さらに表示</button>
    </details>
  </section>
</template>
<style scoped>
.alerts { display:flex; flex-wrap:wrap; gap:8px; max-height:160px; overflow:auto }
summary { cursor:pointer; font-weight:bold; margin-bottom:12px }
select { max-width:70% }
</style>
