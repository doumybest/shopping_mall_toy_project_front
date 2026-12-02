<script setup lang="ts">
import { ref } from 'vue'
import { money, number, date } from '../utils/format'
import { returnLabels, type Order, type ReturnRow } from '../types/api'
import { shippingLabels } from '../utils/shipping'
const props = defineProps<{
  orders: Order[]; returns: ReturnRow[]; busy: boolean
  requestReturn: (orderId: number, productId: number, reason: string) => Promise<boolean>
}>()
const selection = ref<{ orderId: number; productId: number }>()
const reason = ref('')
const resultFor = (orderId: number, productId: number) =>
  props.returns.find(item => item.orderId === orderId && item.productId === productId)
function openReturn(orderId: number, productId: number) {
  selection.value = { orderId, productId }; reason.value = ''
}
async function submitReturn() {
  if (!selection.value || !reason.value.trim()) return
  if (await props.requestReturn(selection.value.orderId, selection.value.productId, reason.value.trim()))
    selection.value = undefined
}
defineEmits<{ cancel: [id: number]; shop: []; refresh: [] }>()
const confirming = ref<number | null>(null)
</script>
<template>
  <div class="page-title"><p class="eyebrow">ご注文履歴</p><h1>注文履歴</h1><button type="button" class="secondary" :disabled="busy" @click="$emit('refresh')">配送状況を更新</button></div>
  <div v-if="!orders.length" class="empty surface"><h2>ご注文はまだありません。</h2><button class="primary" @click="$emit('shop')">商品を探す</button></div>
  <div class="stack" v-else><article v-for="order in orders" :key="order.id" class="surface order-card">
    <div class="section-heading"><div><span class="badge" :class="{ cancelled: order.status === 'CANCELLED' }">{{ order.status === 'PAID' ? 'テスト決済完了' : 'キャンセル済み' }}</span><h3>注文 #{{ order.id }}</h3><time class="small muted">{{ date(order.createdAt) }}</time></div><strong>{{ money(order.amountPaid) }}</strong></div>
    <ul class="order-lines"><li v-for="line in order.items" :key="line.productId"><span>{{ line.name }} × {{ line.quantity }}</span><strong>{{ money(line.unitPrice * line.quantity) }}</strong></li></ul>
    <p v-if="order.status === 'PAID'">配送状況 <strong>{{ shippingLabels[order.shippingStatus] }}</strong></p>
    <section v-if="order.status === 'PAID' && order.shippingStatus === 'DELIVERED'" class="stack">
      <h4>商品返品</h4>
      <div v-for="line in order.items" :key="line.productId" class="order-actions">
        <span>{{ line.name }} × {{ line.quantity }}</span>
        <template v-if="resultFor(order.id, line.productId)">
          <strong>{{ returnLabels[resultFor(order.id, line.productId)!.status] }}</strong>
          <span v-if="resultFor(order.id, line.productId)?.status === 'APPROVED'">テスト返金 {{ money(resultFor(order.id, line.productId)?.refundAmount) }}</span>
        </template>
        <form v-else-if="selection?.orderId === order.id && selection?.productId === line.productId" class="stack" @submit.prevent="submitReturn">
          <label>返品理由 <textarea v-model="reason" required maxlength="500" rows="2" /></label>
          <span class="small muted">明細に含まれる{{ line.quantity }}点すべてが返品の対象です。</span>
          <div class="order-actions">
            <button class="primary" :disabled="busy || !reason.trim()">返品を申請</button>
            <button type="button" class="secondary" :disabled="busy" @click="selection = undefined">戻る</button>
          </div>
        </form>
        <button v-else type="button" class="secondary" :disabled="busy" @click="openReturn(order.id, line.productId)">返品する</button>
      </div>
    </section>
    <p v-if="order.couponDiscount">クーポン割引 −{{ money(order.couponDiscount) }}</p>
    <div class="order-summary"><p>{{ order.recipient }} · {{ order.phone }}<br />{{ order.address }}</p><p>商品 {{ money(order.subtotal) }} · ポイント利用 {{ number(order.pointsUsed) }} P<br />{{ order.status === 'PAID' ? '獲得' : '獲得取消' }} {{ number(order.pointsEarned) }} P · {{ order.paymentMethod === 'MOCK_CARD' ? 'カード（テスト）' : 'スマートフォン決済（テスト）' }}</p></div>
    <div v-if="order.status === 'PAID' && order.shippingStatus === 'PREPARING'" class="order-actions"><template v-if="confirming === order.id"><span class="small">在庫と利用ポイントを戻し、獲得ポイントを取り消します。</span><button class="danger-button" :disabled="busy" @click="$emit('cancel', order.id); confirming = null">キャンセルを確定</button><button class="secondary" @click="confirming = null">注文を維持</button></template><button v-else class="secondary" :disabled="busy" @click="confirming = order.id">注文をキャンセル</button></div>
  </article></div>
</template>
