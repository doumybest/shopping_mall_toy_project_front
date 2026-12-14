import { computed, ref } from 'vue'
import { ApiError, api, refreshCsrf } from '../api/http'
import type { PopupPosition } from '../utils/popupPosition'

import type { Member, Product, CartItem, Order, PointEntry, AuthInput, CheckoutInput, ProductForm, Coupon, EventBanner } from '../types/api'

function createShop() {
  const user = ref<Member | null>(null)
  const categories = ref<string[]>([])
  const catalogVersion = ref(0)
  const connected = ref(false)
  const cart = ref<CartItem[]>([])
  const wishlist = ref<Product[]>([])
  const orders = ref<Order[]>([])
  const points = ref<PointEntry[]>([])
  const coupons = ref<Coupon[]>([])
  const claimedEventIds = ref<number[]>([])
  const events = ref<EventBanner[]>([])
  const popup = ref<(PopupPosition & { message: string; cart?: boolean; failure?: boolean }) | null>(null)
  const authenticationRequired = ref(0)
  const busy = ref(false)
  const loading = ref(true)
  const error = ref('')
  const notice = ref('')
  const summaryCount = ref(0)
  const cartLoaded = ref(false)
  const cartCount = computed(() => cartLoaded.value || cart.value.length ? cart.value.reduce((sum, item) => sum + item.quantity, 0) : summaryCount.value)
  async function loadCart() {
    const [items, available, member] = await Promise.all([api<CartItem[]>('/cart'), api<Coupon[]>('/coupons'), api<Member>('/auth/me')])
    cart.value = items
    coupons.value = available
    user.value = member
    cartLoaded.value = true
  }
  async function loadRoute(name: string) {
    if (!user.value) return
    if (name === 'cart') await loadCart()
    if (['shop','product','wishlist'].includes(name)) wishlist.value = await api<Product[]>('/wishlist')
    if (name === 'event') claimedEventIds.value = await api<number[]>('/coupons/claimed-events')
  }
  function refreshAccount(page = 0) {
    return run(async () => {
      const [member, entries] = await Promise.all([api<Member>('/auth/me'), api<PointEntry[]>(page ? '/points?page=' + page : '/points')])
      user.value = member
      points.value = entries
    }, notice.value)
  }
  function clearPrivate() { summaryCount.value = 0; cartLoaded.value = false; user.value = null; cart.value = []; wishlist.value = []; orders.value = []; points.value = []; coupons.value = []; claimedEventIds.value = [] }
  async function refresh() {
    const result = await Promise.all([api<string[]>('/products/categories'), api<EventBanner[]>('/events')])
    ;[categories.value, events.value] = result
    catalogVersion.value++
    connected.value = true
    if (user.value) summaryCount.value = await api<number>('/cart/count')
  }
  let initialization: Promise<void> | undefined
  function start(retry = false) { if (retry) initialization = undefined; return initialization ??= initialize() }
  async function initialize() {
    loading.value = true; error.value = ''
    try {
      await refreshCsrf()
      try { user.value = await api<Member>('/auth/me') } catch (ex) { if ((ex instanceof ApiError ? ex.status : 0) !== 401) throw ex }
      await refresh()
    } catch (ex) { error.value = (ex instanceof Error ? ex.message : '処理に失敗しました。') }
    finally { loading.value = false }
  }
  async function run(action: () => Promise<void>, message = '', feedback?: PopupPosition & { cart?: boolean }) {
    if (busy.value) return false
    busy.value = true; error.value = ''; notice.value = ''; popup.value = null
    try {
      await action()
      if (feedback) popup.value = { ...feedback, message }
      else notice.value = message
      return true
    }
    catch (ex) {
      if ((ex instanceof ApiError ? ex.status : 0) === 401) { clearPrivate(); authenticationRequired.value++ }
      const message = ex instanceof Error ? ex.message : '処理に失敗しました。'
      if (feedback) popup.value = { ...feedback, cart: false, failure: true, message }
      else error.value = message
      return false
    } finally { busy.value = false }
  }
  function requireLogin() {
    if (user.value) return true
    authenticationRequired.value++; notice.value = 'ログインしてからご利用ください。'; return false
  }
  async function login(form: AuthInput, registering: boolean) {
    return run(async () => {
      if (registering) await api('/auth/register', { method: 'POST', body: form })
      await api('/auth/login', { method: 'POST', form: true, body: { email: form.email.trim().toLowerCase(), password: form.password } })
      await refreshCsrf()
      user.value = await api<Member>('/auth/me')
      summaryCount.value = await api<number>('/cart/count')
    }, registering ? '会員登録が完了しました。ようこそ！' : 'ログインしました。')
  }
  async function logout() {
    await run(async () => { await api('/auth/logout', { method: 'POST' }); clearPrivate(); await refreshCsrf() }, 'ログアウトしました。')
  }
  async function addToCart(product: Product, position: PopupPosition) {
    if (!requireLogin()) return
    await run(async () => {
      if (!cartLoaded.value && !cart.value.length) cart.value = await api<CartItem[]>('/cart')
      const quantity = (cart.value.find((item) => item.product.id === product.id)?.quantity || 0) + 1
      cartLoaded.value = true
      await api('/cart', { method: 'PUT', body: { productId: product.id, quantity } }); cart.value = await api<CartItem[]>('/cart') }, 'カートに追加しました。', { ...position, cart: true })
  }
  async function updateCart(productId: number, quantity: number) {
    await run(async () => {
      if (quantity === 0) await api(`/cart/${productId}`, { method: 'DELETE' })
      else await api('/cart', { method: 'PUT', body: { productId, quantity } })
      cart.value = await api<CartItem[]>('/cart')
    })
  }
  async function toggleWish(product: Product) {
    if (!requireLogin()) return
    await run(async () => {
      await api(`/wishlist/${product.id}`, { method: wishlist.value.some((item) => item.id === product.id) ? 'DELETE' : 'PUT' })
      wishlist.value = await api<Product[]>('/wishlist')
    })
  }
  async function checkout(body: CheckoutInput) {
    let orderId: number | undefined
    const ok = await run(async () => {
      const selected = coupons.value.find(item => item.eventId === body.couponEventId)
      const items = cart.value.map(({ product, quantity }) => ({ productId: product.id, unitPrice: product.price, quantity }))
      const subtotal = items.reduce((total, item) => total + item.unitPrice * item.quantity, 0)
      const confirmation = { items, discount: Math.min(subtotal, selected?.discount ?? 0) }
      try {
        const order = await api<Order>('/orders/checkout', { method: 'POST', body: { ...body, confirmation } })
        orderId = order.id
        cart.value = []
        summaryCount.value = 0
        catalogVersion.value++
      } catch (ex) {
        if (ex instanceof ApiError && [400,409].includes(ex.status)) {
          try { await loadCart() } catch { /* Preserve the checkout response. */ }
        }
        throw ex
      }
    })
    if (ok) notice.value = '注文 #' + orderId + ' のテスト決済が完了しました。'
    return ok
  }
  async function claimCoupon(eventId: number, position: PopupPosition) {
    if (!requireLogin()) return
    await run(async () => {
      try {
        await api(`/events/${eventId}/coupon`, { method: 'POST' })
      } catch (ex) {
        if (ex instanceof ApiError && ex.status === 409) claimedEventIds.value = await api<number[]>('/coupons/claimed-events')
        throw ex
      }
      claimedEventIds.value = [...claimedEventIds.value, eventId]
      coupons.value = await api<Coupon[]>('/coupons')
    }, 'クーポンを受け取りました。', position)
  }
  async function cancel(orderId: number) {
    return run(async () => {
      const updated = await api<Order>(`/orders/${orderId}/cancel`, { method: 'POST' })
      orders.value = orders.value.map(order => order.id === updated.id ? updated : order)
      catalogVersion.value++
    }, '注文をキャンセルし、在庫とポイントを更新しました。')
  }
  async function saveProduct(form: ProductForm) {
    return run(async () => {
      const { id, originalStock, variantOf, ...body } = form
      if (id != null && originalStock == null) throw new Error('商品を選び直して在庫数を確認してください。')
      try {
        await api(id != null ? `/admin/products/${id}?originalStock=${originalStock}` : variantOf ? '/admin/products?variantOf=' + variantOf : '/admin/products', { method: id != null ? 'PUT' : 'POST', body })
      } catch (ex) {
        if (ex instanceof ApiError && ex.status === 409) catalogVersion.value++
        throw ex
      }
      await refresh()
    }, '商品を保存しました。')
  }
  async function deleteProduct(id: number) {
    await run(async () => { await api(`/admin/products/${id}`, { method: 'DELETE' }); await refresh() }, '商品の販売を終了しました。過去の注文履歴は保持されます。')
  }
  return { user, categories, catalogVersion, connected, cart, wishlist, orders, points, coupons, claimedEventIds, events, authenticationRequired, busy, loading, error, notice, popup, cartCount, loadRoute, clearPrivate,
    start, refresh, refreshAccount, run, requireLogin, login, logout, addToCart, updateCart, toggleWish, checkout, claimCoupon, cancel, saveProduct, deleteProduct }
}

const shop = createShop()
export function useShop() { return shop }
