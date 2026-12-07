import { expect, test } from '@playwright/test'
import { useShop } from '../../src/composables/useShop'
import type { Member, Product } from '../../src/types/api'

const shop = useShop()
const member: Member = { id: 1, email: 'buyer@example.test', name: '山田', role: 'MEMBER', points: 100 }
const product: Product = {
  id: 2, name: 'カメラ', category: 'デジタル', price: 1000, description: '軽量',
  stock: 5, emoji: '📷', imageUrl: null, active: 1,
}

async function withApi(handler: typeof fetch, action: () => Promise<void>) {
  const previous = globalThis.fetch
  globalThis.fetch = (url, init) => url === '/api/auth/csrf'
    ? Promise.resolve(Response.json({ token: 'token', headerName: 'X-CSRF-TOKEN' }))
    : handler(url, init)
  try {
    await action()
  } finally {
    globalThis.fetch = previous
  }
}

test('正常系｜カートにある商品を追加すると数量を1増やす', async () => {
  // 前提
  const fetchBefore = globalThis.fetch
  const writes: unknown[] = []
  shop.user.value = member
  shop.cart.value = [{ product, quantity: 1 }]
  globalThis.fetch = async (url, init) => {
    if (url === '/api/auth/csrf') return Response.json({ token: 'token', headerName: 'X-CSRF-TOKEN' })
    if (url === '/api/cart' && init?.method === 'PUT') {
      writes.push(JSON.parse(String(init.body)))
      return new Response(null, { status: 204 })
    }
    if (url === '/api/cart') return Response.json([{ product, quantity: 2 }])
    throw new Error('Unexpected request')
  }
  try {
    // 操作
    await shop.addToCart(product, { x: 20, y: 40 })

    // 期待結果
    expect(writes).toEqual([{ productId: 2, quantity: 2 }])
    expect(shop.cartCount.value).toBe(2)
    expect(shop.popup.value).toMatchObject({ x: 20, y: 40, cart: true })
  } finally {
    globalThis.fetch = fetchBefore
  }
})

test('異常系｜未ログインのお気に入り操作は認証を要求する', async () => {
  // 前提
  const fetchBefore = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => { calls++; throw new Error('Unexpected request') }
  shop.user.value = null
  const before = shop.authenticationRequired.value
  try {
    // 操作
    await shop.toggleWish(product)

    // 期待結果
    expect(calls).toBe(0)
    expect(shop.authenticationRequired.value).toBe(before + 1)
  } finally {
    globalThis.fetch = fetchBefore
  }
})

test('異常系｜在庫不足で注文できない場合にカート内容を維持する', async () => {
  // 前提
  const fetchBefore = globalThis.fetch
  shop.user.value = member
  shop.cart.value = [{ product, quantity: 2 }]
  globalThis.fetch = async (url, init) => {
    if (url === '/api/auth/csrf') return Response.json({ token: 'token', headerName: 'X-CSRF-TOKEN' })
    if (url === '/api/orders/checkout' && init?.method === 'POST') {
      return Response.json({ message: '在庫が不足しています。' }, { status: 409 })
    }
    throw new Error('Unexpected request')
  }
  try {
    // 操作
    const result = await shop.checkout({
      requestKey: 'unit-test-order-key', pointsUsed: 0, recipient: '山田',
      phone: '090-1234-5678', address: '東京都サンプル区', paymentMethod: 'MOCK_CARD',
    })

    // 期待結果
    expect(result).toBe(false)
    expect(shop.error.value).toBe('在庫が不足しています。')
    expect(shop.cartCount.value).toBe(2)
  } finally {
    globalThis.fetch = fetchBefore
  }
})

test('正常系｜会員ログイン後にセッションと会員情報を反映する', async () => {
  // 前提
  shop.user.value = null
  let loginBody = ''
  await withApi(async (url, init) => {
    if (url === '/api/auth/login') {
      loginBody = String(init?.body)
      return Response.json({ ok: true })
    }
    if (url === '/api/auth/me') return Response.json(member)
    return Response.json([])
  }, async () => {
    // 操作
    const succeeded = await shop.login({ email: ' Buyer@EXAMPLE.TEST ', password: 'test-password', name: '' }, false)

    // 期待結果
    expect(succeeded).toBe(true)
    expect(new URLSearchParams(loginBody).get('email')).toBe(member.email)
    expect(shop.user.value).toEqual(member)
  })
})

test('正常系｜ログアウトで会員データを画面から消去する', async () => {
  // 前提
  shop.user.value = member
  shop.cart.value = [{ product, quantity: 1 }]
  shop.wishlist.value = [product]
  await withApi(async (url, init) => {
    expect(url).toBe('/api/auth/logout')
    expect(init?.method).toBe('POST')
    return new Response(null, { status: 204 })
  }, async () => {
    // 操作
    await shop.logout()

    // 期待結果
    expect(shop.user.value).toBeNull()
    expect(shop.cart.value).toEqual([])
    expect(shop.wishlist.value).toEqual([])
  })
})

test('正常系｜クーポン受取後に受取済みイベントと利用可能クーポンを更新する', async () => {
  // 前提
  shop.user.value = member
  shop.claimedEventIds.value = []
  const coupon = { eventId: 9, title: '冬の特集', expiresAt: '2026-12-20T00:00:00', discount: 200 }
  await withApi(async (url, init) => {
    if (url === '/api/events/9/coupon' && init?.method === 'POST') return new Response(null, { status: 204 })
    if (url === '/api/coupons') return Response.json([coupon])
    throw new Error('Unexpected request')
  }, async () => {
    // 操作
    await shop.claimCoupon(9, { x: 20, y: 40 })

    // 期待結果
    expect(shop.claimedEventIds.value).toEqual([9])
    expect(shop.coupons.value).toEqual([coupon])
    expect(shop.popup.value?.message).toBe('クーポンを受け取りました。')
  })
})

test('正常系｜返品後の残高とポイント履歴を取得し直す', async () => {
  // 前提
  shop.user.value = member
  const afterReturn = { ...member, points: 90 }
  const returnEntry = { id: -5, orderId: 3, kind: 'RETURN', amount: -10, balanceAfter: 90, createdAt: '2026-12-02T10:30:00' }
  await withApi(async url => {
    if (url === '/api/auth/me') return Response.json(afterReturn)
    if (url === '/api/points') return Response.json([returnEntry])
    throw new Error('Unexpected request')
  }, async () => {
    // 操作
    await shop.refreshAccount()

    // 期待結果
    expect(shop.user.value?.points).toBe(90)
    expect(shop.points.value).toEqual([returnEntry])
  })
})

test('注文の保存後は他のAPIの可用性に依存せず注文番号を表示する', async () => {
  shop.user.value = member
  shop.cart.value = [{ product, quantity: 2 }]
  const requests: string[] = []
  await withApi(async (url, init) => {
    requests.push(String(url))
    if (url !== '/api/orders/checkout') throw new Error('接続失敗')
    const body = JSON.parse(String(init?.body))
    expect(body.confirmation).toEqual({ items: [{ productId: product.id, quantity: 2, unitPrice: product.price }], discount: 0 })
    return Response.json({ id: 41 })
  }, async () => {
    expect(await shop.checkout({ requestKey: 'unit-success-order', pointsUsed: 0, recipient: '山田',
      phone: '090-1234-5678', address: '東京都の住所', paymentMethod: 'MOCK_CARD' })).toBe(true)
    expect(shop.notice.value).toContain('#41')
    expect(shop.cartCount.value).toBe(0)
    expect(requests).toEqual(['/api/orders/checkout'])
  })
})

test('キャンセルを拒否された場合は注文とエラーを保持する', async () => {
  await withApi(async url => {
    expect(url).toBe('/api/orders/7/cancel')
    return Response.json({ message: '発送後はキャンセルできません。' }, { status: 409 })
  }, async () => {
    const before = shop.orders.value
    expect(await shop.cancel(7)).toBe(false)
    expect(shop.orders.value).toBe(before)
    expect(shop.error.value).toBe('発送後はキャンセルできません。')
  })
})
