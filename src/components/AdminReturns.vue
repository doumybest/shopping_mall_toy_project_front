<script setup lang="ts">
import { ref, watch } from 'vue'
import { api } from '../api/http'
import { useShop } from '../composables/useShop'
import { money } from '../utils/format'
import { returnLabels, type ReturnRow } from '../types/api'

const { run, busy, refresh } = useShop()
const status = ref<ReturnRow['status']>('REQUESTED')
const page = ref(0)
const result = ref<{ returns: ReturnRow[]; hasNext: boolean }>({ returns: [], hasNext: false })
const loading = ref(false)
const error = ref('')
const reload = ref(0)
const confirming = ref<{ itemId: number; approved: boolean }>()

watch([page, status, reload], async (_, __, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  loading.value = true
  error.value = ''
  confirming.value = undefined
  try {
    const data = await api<typeof result.value>(`/admin/returns?page=${page.value}&status=${status.value}`)
    if (active) {
      result.value = data
      if (!data.returns.length && page.value > 0) page.value--
    }
  } catch (ex) {
    if (active) error.value = ex instanceof Error ? ex.message : '返品申請を取得できませんでした。'
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })

async function decide() {
  if (!confirming.value) return
  const { itemId, approved } = confirming.value
  await run(async () => {
    await api(`/admin/returns/${itemId}`, { method: 'PUT', body: { approved } })
    reload.value++
    await refresh()
  }, approved ? '返品を承認しました。' : '返品を却下しました。')
}
</script>

<template>
  <section class="surface stack">
    <div class="section-heading">
      <h2>返品管理</h2>
      <label>申請状況 <select v-model="status" @change="page = 0">
        <option v-for="(label, value) in returnLabels" :key="value" :value="value">{{ label }}</option>
      </select></label>
    </div>
    <p v-if="loading" role="status">返品申請を読み込んでいます…</p>
    <div v-else-if="error" role="alert"><p class="inline-error">{{ error }}</p><button class="secondary" @click="reload++">再試行</button></div>
    <template v-else>
      <p v-if="!result.returns.length" class="muted">該当する返品申請はありません。</p>
      <article v-for="item in result.returns" :key="item.orderItemId" class="order-card">
        <h3>注文 #{{ item.orderId }} · {{ item.productName }} × {{ item.quantity }}</h3>
        <p>{{ item.reason }}</p>
        <p v-if="item.status === 'APPROVED'">テスト返金 {{ money(item.refundAmount) }}</p>
        <div v-if="item.status === 'REQUESTED'" class="order-actions">
          <template v-if="confirming?.itemId === item.orderItemId">
            <span>{{ confirming.approved ? '返金・在庫・ポイントを更新します。' : '返品申請を却下します。' }}</span>
            <button class="primary" :disabled="busy" @click="decide">確定</button>
            <button class="secondary" :disabled="busy" @click="confirming = undefined">戻る</button>
          </template>
          <template v-else>
            <button class="secondary" :disabled="busy" @click="confirming = { itemId: item.orderItemId, approved: true }">承認</button>
            <button class="secondary" :disabled="busy" @click="confirming = { itemId: item.orderItemId, approved: false }">却下</button>
          </template>
        </div>
      </article>
      <nav v-if="page || result.hasNext" class="filters" aria-label="返品申請のページ">
        <button class="secondary" :disabled="!page" @click="page--">前へ</button>
        <span>{{ page + 1 }}ページ</span>
        <button class="secondary" :disabled="!result.hasNext" @click="page++">次へ</button>
      </nav>
    </template>
  </section>
</template>
