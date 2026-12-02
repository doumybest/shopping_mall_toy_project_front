<script setup lang="ts">
import { useRouter } from 'vue-router'
import { onMounted, ref } from 'vue'
import { useShop } from '../composables/useShop'
import OrdersPanel from '../components/OrdersPanel.vue'
import { api } from '../api/http'
import type { Order, ReturnRow } from '../types/api'
const { orders, user, busy, cancel, run, notice } = useShop()
const router = useRouter()
const returns = ref<ReturnRow[]>([])
function refreshOrders() {
  return run(async () => {
    const [ordersResult, returnResult] = await Promise.all([api<Order[]>('/orders'), api<ReturnRow[]>('/returns')])
    orders.value = ordersResult
    returns.value = returnResult
  }, notice.value)
}
function requestReturn(orderId: number, productId: number, reason: string) {
  return run(async () => {
    const row = await api<ReturnRow>(`/orders/${orderId}/returns`, { method: 'POST', body: { productId, reason } })
    returns.value = [...returns.value.filter(item => item.orderItemId !== row.orderItemId), row]
  }, '返品を申請しました。')
}
onMounted(() => { void refreshOrders() })
</script>
<template><OrdersPanel v-if="user" :orders="orders" :returns="returns" :request-return="requestReturn" :busy="busy" @cancel="cancel" @refresh="refreshOrders" @shop="router.push('/')" /></template>
