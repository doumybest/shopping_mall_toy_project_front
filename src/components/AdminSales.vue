<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api } from '../api/http'
import { money, number } from '../utils/format'

interface SalesDay { date: string; orders: number; paid: number; refunds: number }
interface Sales { previousNet: number; days: SalesDay[]; topProducts: { productId: number; name: string; quantity: number }[] }

const period = ref(30)
const sales = ref<Sales>()
const loading = ref(false)
const error = ref('')
const retry = ref(0)
const totals = computed(() => sales.value?.days.reduce((result, day) => ({
  paid: result.paid + day.paid, refunds: result.refunds + day.refunds, orders: result.orders + day.orders,
}), { paid: 0, refunds: 0, orders: 0 }))
const maxPaid = computed(() => Math.max(1, ...(sales.value?.days.map(day => day.paid) ?? [])))

watch([period, retry], async (_, __, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  loading.value = true
  error.value = ''
  try {
    const result = await api<Sales>(`/admin/sales?days=${period.value}`)
    if (active) sales.value = result
  } catch (ex) {
    if (active) error.value = ex instanceof Error ? ex.message : '売上を取得できませんでした。'
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <section class="surface stack">
    <div class="section-heading">
      <h2>売上ダッシュボード</h2>
      <label>集計期間
        <select v-model.number="period">
          <option :value="7">過去7日間</option><option :value="30">過去30日間</option><option :value="90">過去90日間</option>
        </select>
      </label>
    </div>
    <p v-if="loading" role="status">売上を集計しています…</p>
    <div v-else-if="error" role="alert">
      <p class="inline-error">{{ error }}</p><button class="secondary" @click="retry++">再試行</button>
    </div>
    <template v-else-if="sales && totals">
      <dl class="sales-summary">
        <div><dt>注文件数</dt><dd>{{ number(totals.orders) }}</dd></div>
        <div><dt>テスト決済額</dt><dd>{{ money(totals.paid) }}</dd></div>
        <div><dt>返金額</dt><dd>{{ money(totals.refunds) }}</dd></div>
        <div><dt>返金差引後</dt><dd>{{ money(totals.paid - totals.refunds) }}</dd></div>
        <div><dt>平均注文額</dt><dd>{{ totals.orders ? money(Math.round(totals.paid / totals.orders)) : '—' }}</dd></div>
        <div><dt>返金額 / 決済額</dt><dd>{{ totals.paid ? (100 * totals.refunds / totals.paid).toFixed(1) + '%' : '—' }}</dd></div>
        <div><dt>前の{{ period }}日間の純売上</dt><dd>{{ money(sales.previousNet ?? 0) }}</dd></div>
        <div><dt>純売上の増減</dt><dd>{{ money(totals.paid - totals.refunds - (sales.previousNet ?? 0)) }}</dd></div>
      </dl>
      <small class="muted">平均注文額は返金前。返金は処理日に計上するため、過去の注文分も含みます。</small>
      <h3>販売数上位5商品</h3>
      <ol v-if="sales.topProducts.length">
        <li v-for="item in sales.topProducts" :key="item.productId">{{ item.name }} · {{ number(item.quantity) }}点</li>
      </ol>
      <p v-else class="muted">期間内の販売はありません。</p>
      <div class="table-scroll">
        <table>
          <caption>日別の決済と返金</caption>
          <thead><tr><th>日付</th><th>注文</th><th>決済額</th><th>返金額</th><th>返金差引後</th></tr></thead>
          <tbody>
            <tr v-for="day in sales.days" :key="day.date">
              <td><time :datetime="day.date">{{ day.date }}</time></td>
              <td>{{ number(day.orders) }}</td>
              <td>{{ money(day.paid) }} <meter :value="day.paid" :max="maxPaid" aria-hidden="true" /></td>
              <td>{{ money(day.refunds) }}</td>
              <td>{{ money(day.paid - day.refunds) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>

<style scoped>
.sales-summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(125px, 1fr)); gap: 12px; margin: 0; }
.sales-summary div { border: 1px solid #d9dfe1; border-radius: 10px; padding: 12px; }
dd { margin: 4px 0 0; font-size: 1.25rem; font-weight: 700; }
meter { display: block; width: 100%; }
caption { text-align: left; font-weight: 700; margin-bottom: 8px; }
</style>
