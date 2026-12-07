<script setup lang="ts">
import { useRouter } from 'vue-router'
import { onMounted, ref } from 'vue'
import { useShop } from '../composables/useShop'
import OrdersPanel from '../components/OrdersPanel.vue'
import { api } from '../api/http'
import type { Member, Order, ReturnRow } from '../types/api'
const { orders, user, busy, cancel, run, notice } = useShop()
const router = useRouter()
const page = ref(0)
const returns = ref<ReturnRow[]>([])
async function refreshOrders(next = page.value) {
  const savedNotice = notice.value
  const ok = await run(async () => {
    const [ordersResult, returnResult, member] = await Promise.all([api<Order[]>('/orders?page=' + next), api<ReturnRow[]>('/returns'), api<Member>('/auth/me')])
    user.value = member
    page.value = next
    orders.value = ordersResult
    returns.value = returnResult
  }, savedNotice)
  if (!ok && user.value) notice.value = savedNotice
}
function requestReturn(orderId: number, productId: number, reason: string) {
  return run(async () => {
    const row = await api<ReturnRow>(`/orders/${orderId}/returns`, { method: 'POST', body: { productId, reason } })
    returns.value = [...returns.value.filter(item => item.orderItemId !== row.orderItemId), row]
  }, '返品を申請しました。')
}
onMounted(() => { void refreshOrders() })
</script>
<template><OrdersPanel v-if="user" :orders="orders" :returns="returns" :request-return="requestReturn" :busy="busy" @cancel="async id => { if (await cancel(id)) await refreshOrders() }" @refresh="refreshOrders()" @shop="router.push('/')" />
  <button v-if="page" class="secondary" :disabled="busy" @click="refreshOrders(page - 1)">前へ</button>
  <button v-if="orders.length === 30" class="secondary" :disabled="busy" @click="refreshOrders(page + 1)">次へ</button>
</template>
