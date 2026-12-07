<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { api } from '../api/http'
import type { Order } from '../types/api'
import { money } from '../utils/format'

interface Member { id: number; name: string; email: string; role: string; blacklistReason: string | null }
const members = ref<Member[]>([])
const selected = ref<Member>()
type Purchase = Pick<Order, 'id' | 'createdAt' | 'amountPaid' | 'status' | 'items'>
const orders = ref<Purchase[]>([])
const historyPage = ref(0)
const search = ref('')
const blockedOnly = ref(false)
const page = ref(0)
const reason = ref('')
const pending = ref(false)
const historyLoading = ref(false)
const error = ref('')
const historyError = ref('')
let appliedSearch = ''
let appliedBlocked = false

async function load(next = 0, apply = false) {
  if (pending.value) return
  pending.value = true
  error.value = ''
  if (apply) { appliedSearch = search.value; appliedBlocked = blockedOnly.value }
  try { await fetchPage(next) }
  catch (e) { error.value = e instanceof Error ? e.message : '会員一覧を取得できませんでした。' }
  finally { pending.value = false }
}

async function fetchPage(next: number) {
  const params = new URLSearchParams({ search: appliedSearch, blockedOnly: String(appliedBlocked), page: String(next) })
  members.value = await api<Member[]>('/admin/members?' + params)
  page.value = next
}

watch(() => selected.value?.id, () => { historyPage.value = 0 }, { flush: 'sync' })
watch([() => selected.value?.id, historyPage], async ([id, currentPage], _, onCleanup) => {
  orders.value = []
  historyError.value = ''
  historyLoading.value = false
  reason.value = ''
  if (!id) return
  let active = true
  onCleanup(() => { active = false })
  historyLoading.value = true
  try {
    const result = await api<Purchase[]>('/admin/members/' + id + '/orders?page=' + currentPage)
    if (active) orders.value = result
  } catch (e) {
    if (active) historyError.value = e instanceof Error ? e.message : '注文履歴を取得できませんでした。'
  } finally { if (active) historyLoading.value = false }
})

async function update(blocked: boolean) {
  const member = selected.value
  if (!member || pending.value || (blocked && !reason.value.trim())) return
  pending.value = true
  error.value = ''
  try {
    const value = blocked ? reason.value.trim() : null
    await api('/admin/members/' + member.id + '/blacklist', { method: 'PUT', body: { blocked, reason: value } })
    selected.value = { ...member, blacklistReason: value }
    reason.value = ''
    await fetchPage(page.value)
  } catch (e) { error.value = e instanceof Error ? e.message : '購入制限を更新できませんでした。' }
  finally { pending.value = false }
}

onMounted(() => load())
</script>

<template>
  <section class="surface members">
    <h2>会員管理</h2>
    <form class="filters" @submit.prevent="load(0, true)">
      <label>氏名・メール <input v-model="search" maxlength="200" /></label>
      <label><input v-model="blockedOnly" type="checkbox" /> ブラックリストのみ</label>
      <button class="secondary" :disabled="pending">検索</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="!members.length && !pending">該当する会員はいません。</p>
    <ul>
      <li v-for="member in members" :key="member.id">
        <button type="button" class="secondary" :disabled="pending" :aria-pressed="selected?.id === member.id" @click="selected = member">
          {{ member.name }} · {{ member.email }}{{ member.blacklistReason ? ' · 購入制限中' : '' }}
        </button>
      </li>
    </ul>
    <button v-if="page > 0" type="button" class="secondary" :disabled="pending" @click="load(page - 1)">前へ</button>
    <button v-if="members.length === 30" type="button" class="secondary" :disabled="pending" @click="load(page + 1)">次へ</button>
    <section v-if="selected">
      <h3>{{ selected.name }}の管理</h3>
      <div v-if="selected.role === 'MEMBER'">
        <p v-if="selected.blacklistReason">購入制限中 · {{ selected.blacklistReason }}</p>
        <button v-if="selected.blacklistReason" type="button" class="secondary" :disabled="pending" @click="update(false)">購入制限を解除</button>
        <form v-else class="filters" @submit.prevent="update(true)">
          <label>制限理由 <input v-model="reason" required maxlength="300" /></label>
          <button class="secondary" :disabled="pending">購入を制限</button>
        </form>
      </div>
      <h4>購入履歴</h4>
      <p v-if="historyError" role="alert">{{ historyError }}</p>
      <p v-else-if="historyLoading" role="status">注文履歴を読み込んでいます…</p>
      <p v-else-if="!orders.length">注文履歴はありません。</p>
      <details v-for="order in orders" :key="order.id">
        <summary>#{{ order.id }} · {{ order.createdAt }} · {{ order.status === 'CANCELLED' ? 'キャンセル済み' : '支払い済み' }} · {{ money(order.amountPaid) }}</summary>
        <ul><li v-for="item in order.items" :key="item.productId">{{ item.name }} × {{ item.quantity }} · {{ money(item.unitPrice) }} / 点</li></ul>
      </details>
      <button v-if="historyPage" class="secondary" @click="historyPage--">前へ</button>
      <button v-if="orders.length === 30" class="secondary" @click="historyPage++">次へ</button>
    </section>
  </section>
</template>

<style scoped>
.members { padding: clamp(16px, 4vw, 32px); }
.filters { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
li { margin: 6px 0; overflow-wrap: anywhere; }
summary { cursor: pointer; margin-block: 8px; }
[aria-pressed="true"] { outline: 2px solid currentColor; }
</style>
