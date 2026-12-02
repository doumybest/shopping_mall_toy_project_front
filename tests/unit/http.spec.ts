import { expect, test } from '@playwright/test'
import { api, refreshCsrf } from '../../src/api/http'

test('正常系｜更新時はCSRFヘッダーとJSON本文を送信する', async () => {
  // 前提
  const original = globalThis.fetch
  const requests: { url: string; init?: RequestInit }[] = []
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init })
    return String(url).endsWith('/csrf')
      ? Response.json({ token: 'test-token', headerName: 'X-CSRF-TOKEN' })
      : new Response(null, { status: 204 })
  }
  try {
    // 操作
    await refreshCsrf()
    const result = await api('/cart', { method: 'PUT', body: { productId: 2, quantity: 3 } })

    // 期待結果
    expect(result).toBeUndefined()
    expect(requests[1]).toMatchObject({
      url: '/api/cart',
      init: { method: 'PUT', credentials: 'same-origin', body: '{"productId":2,"quantity":3}',
        headers: { 'X-CSRF-TOKEN': 'test-token', 'Content-Type': 'application/json' } },
    })
  } finally {
    globalThis.fetch = original
  }
})

test('異常系｜応答ステータスとAPIのメッセージを保持する', async () => {
  // 前提
  const original = globalThis.fetch
  globalThis.fetch = async () => Response.json({ message: '在庫が不足しています。' }, { status: 409 })
  try {
    // 操作・期待結果
    await expect(api('/products/catalog')).rejects.toMatchObject({
      name: 'ApiError', status: 409, message: '在庫が不足しています。',
    })
  } finally {
    globalThis.fetch = original
  }
})

test('異常系｜通信失敗をネットワークエラーとして扱う', async () => {
  // 前提
  const original = globalThis.fetch
  globalThis.fetch = async () => { throw new TypeError('offline') }
  try {
    // 操作・期待結果
    await expect(api('/products/catalog')).rejects.toMatchObject({ name: 'ApiError', status: 0 })
  } finally {
    globalThis.fetch = original
  }
})
