<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api, ApiError } from '../api/http'
import { useShop } from '../composables/useShop'
import type { Product } from '../types/api'
import { date } from '../utils/format'

const props = defineProps<{ products: Product[] }>()
const { busy, run, catalogVersion } = useShop()
interface Movement { id: number; name: string; previous: number; next: number; orderId: number | null; createdAt: string; reason: string }
const labels: Record<string,string> = { CREATE: '登録', RECEIPT: '入庫', RELEASE: '出庫', ADJUST: '調整', SALE: '販売', CANCEL: '取消', RETURN: '返品' }
const threshold = ref(5)
const low = computed(() => props.products.filter(p => p.stock <= threshold.value).sort((a,b) => a.stock-b.stock))
const rows = ref<Movement[]>([])
const filter = ref(0)
const selected = computed(() => props.products.find(p => p.id === filter.value))
const quantity = ref<number | ''>('')
const mode = ref<'receipts' | 'releases'>('receipts')
const receiving = computed(() => mode.value === 'receipts')
const action = computed(() => receiving.value ? '入庫' : '出庫')
const limit = computed(() => {
  const stock = selected.value?.stock ?? 0
  return receiving.value ? 1000000 - stock : Math.min(stock, 1000000)
})
const valid = computed(() => !!selected.value && typeof quantity.value === 'number'
  && Number.isInteger(quantity.value) && quantity.value > 0 && quantity.value <= limit.value)
const projected = computed(() => (selected.value?.stock ?? 0) + (receiving.value ? 1 : -1) * Number(quantity.value))
const result = ref('')
watch([filter, mode], () => { quantity.value = ''; result.value = '' })
async function submit() {
  if (!valid.value || busy.value) return
  result.value = ''
  await run(async () => {
    try {
      const row = await api<{ previous: number; quantity: number; next: number }>(
        `/admin/products/${filter.value}/${mode.value}`, { method: 'POST', body: { quantity: quantity.value } })
      result.value = `${row.quantity}個を${action.value}しました。在庫 ${row.previous} → ${row.next}個`
      quantity.value = ''
    } catch (ex) {
      if (!(ex instanceof ApiError) || !ex.status || ex.status >= 500) {
        quantity.value = ''
        throw new Error('処理結果を確認できません。再登録の前に入出庫履歴をご確認ください。')
      }
      throw ex
    } finally {
      catalogVersion.value++
    }
  })
}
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
  <div class="page-title"><p class="eyebrow">ストア管理</p><h1>在庫管理</h1></div>
  <section class="surface stack">
    <form class="form-grid" @submit.prevent="submit">
      <div class="full-width mode" role="group" aria-label="入出庫区分">
        <button type="button" class="secondary" :aria-pressed="receiving" :disabled="busy" @click="mode = 'receipts'">入庫</button>
        <button type="button" class="secondary" :aria-pressed="!receiving" :disabled="busy" @click="mode = 'releases'">出庫</button>
      </div>
      <p v-if="!receiving" class="muted full-width">注文以外の出庫に使用します。販売分は注文時に自動で差し引かれます。</p>
      <label>対象商品<select v-model.number="filter" :disabled="busy" required>
        <option :value="0">すべての履歴を表示（商品未選択）</option>
        <option v-for="p in products" :key="p.id" :value="p.id">#{{ p.id }} {{ p.name }}</option>
      </select></label>
      <label>{{ action }}数（個）<input v-model.number="quantity" :disabled="busy || !selected" type="number" min="1" step="1" :max="limit" required placeholder="個数" /></label>
      <p v-if="selected" class="full-width">現在庫 {{ selected.stock }}個
        <strong v-if="valid"> → {{ action }}後の見込み {{ projected }}個</strong>
        <span v-else-if="quantity !== ''" class="negative">{{ limit > 0 ? `1～${limit}個の整数を入力してください。` : `${action}できる在庫がありません。` }}</span>
      </p>
      <button class="primary full-width" :disabled="busy || !valid">{{ action }}を登録</button>
      <p v-if="result" role="status" class="full-width">{{ result }}</p>
    </form>
    <div class="section-heading">
      <h2 role="status" :class="{ negative: low.length }">在庫アラート · {{ low.length }}件</h2>
      <label>残り個数以下<input type="number" min="0" v-model.number="threshold" /></label>
    </div>
    <div class="alerts">
      <button v-for="p in low" :key="p.id" class="secondary" :disabled="busy" @click="filter = p.id">{{ p.name }} · {{ p.stock }}個</button>
    </div>
    <details open>
      <summary>入出庫履歴</summary>
      <div class="section-heading">
        <button class="secondary" :disabled="loading || busy" @click="catalogVersion++">更新</button>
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
.mode { display:flex; gap:8px }
.mode button[aria-pressed=true] { outline:2px solid currentColor; outline-offset:-2px; font-weight:bold }
form select { width:100%; min-width:0 }
form label { min-width:0 }
</style>
