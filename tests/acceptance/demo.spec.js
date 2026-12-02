import { test, expect } from '@playwright/test'

async function login(page, email, password) {
  await page.goto('/login')
  await page.getByLabel('メールアドレス', { exact: true }).fill(email)
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
  await expect(page.getByRole('button', { name: 'ログアウト', exact: true })).toBeVisible()
}

async function read(page, path) {
  const response = await page.request.get('/api' + path)
  expect(response.ok(), path).toBeTruthy()
  return response.json()
}

async function write(page, method, path, data) {
  const csrf = await read(page, '/auth/csrf')
  return page.request.fetch('/api' + path, {
    method, data, headers: { [csrf.headerName]: csrf.token },
  })
}

test('受入｜投入済みデータの検索・推薦・売上・返品を実際の画面から確認する', async ({ page, browser, baseURL }) => {
  const browserErrors = []
  page.on('pageerror', error => browserErrors.push(error.message))
  // 起動直後の空データを描画した画面が残らないよう、投入完了後に画面を開く。
  await expect.poll(async () => (await read(page, '/products/catalog')).total, { timeout: 90000 }).toBe(216)
  const categories = await read(page, '/products/categories')
  expect(categories).toHaveLength(15)

  await page.goto('/')
  const cards = page.locator('.product-card')
  await expect(cards).toHaveCount(24)
  const firstPage = await cards.locator('.product-title').allTextContents()
  await page.getByRole('button', { name: '次へ', exact: true }).click()
  await expect(page.getByText('2 / 9', { exact: true })).toBeVisible()
  const secondPage = await cards.locator('.product-title').allTextContents()
  expect(secondPage).toHaveLength(24)
  expect(secondPage).not.toEqual(firstPage)
  await page.getByRole('checkbox', { name: '在庫ありのみ' }).check()
  await expect(page.getByText('186件の商品', { exact: true })).toBeVisible()
  await expect(page.getByText('1 / 8', { exact: true })).toBeVisible()

  const badQuery = await page.request.get('/api/products/catalog?page=abc')
  expect(badQuery.status()).toBe(400)
  expect((await badQuery.json()).message).toBeTruthy()

  const admin = await browser.newPage({ baseURL })
  admin.on('pageerror', error => browserErrors.push(error.message))
  try {
    await login(admin, 'e2e-admin@test.example', 'E2E-Admin!12345')
    const baselineSales = await read(admin, '/admin/sales?days=90')
    expect(baselineSales.days.reduce((total, row) => total + row.orders, 0)).toBe(300)
    expect(baselineSales.topProducts).toHaveLength(5)

    const created = await write(admin, 'POST', '/admin/products', {
      name: 'ＡＢＣ ｶﾒﾗ 動作確認', category: 'デジタル', price: 1250,
      description: '検索検証', emoji: '📷', imageUrl: '', stock: 2,
    })
    expect(created.ok()).toBeTruthy()
    await page.reload()
    await page.getByRole('searchbox').fill('abc カメラ')
    await page.getByLabel('最低価格（円）').fill('1250')
    await page.getByLabel('最高価格（円）').fill('1250')
    await expect(cards).toHaveCount(1)
    await expect(cards).toContainText('ＡＢＣ ｶﾒﾗ 動作確認')
    await page.getByLabel('最高価格（円）').fill('1249')
    await expect(page.getByRole('alert')).toContainText('価格の範囲を確認')

    await login(page, 'demo-shop-003@example.test', 'DemoShop2026!')
    const orders = await read(page, '/orders')
    expect(orders).toHaveLength(3)
    const order = orders.find(item => item.status === 'PAID' && item.shippingStatus === 'DELIVERED' && item.items.length >= 2)
    expect(order).toBeTruthy()
    const [approved, rejected] = order.items
    const beforeProduct = await read(page, '/products/' + approved.productId)
    const beforeRejectedProduct = await read(page, '/products/' + rejected.productId)
    const beforeMember = await read(page, '/auth/me')

    await page.goto('/products/' + approved.productId)
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '一緒に購入されている商品' })).toBeVisible()
    const recommended = dialog.locator('section').filter({
      has: page.getByRole('heading', { name: '一緒に購入されている商品' }),
    }).getByRole('button').first()
    const recommendationName = await recommended.innerText()
    expect(recommendationName).not.toBe(approved.name)
    await recommended.click()
    await expect(dialog.getByRole('heading', { name: recommendationName, exact: true })).toBeVisible()

    await page.goto('/orders')
    const card = page.locator('.order-card').filter({ has: page.getByRole('heading', { name: '注文 #' + order.id, exact: true }) })
    await expect(card).toContainText('配達完了')
    const line = item => card.locator('section .order-actions').filter({ hasText: item.name }).first()
    for (const item of [approved, rejected]) {
      const target = line(item)
      await target.getByRole('button', { name: '返品する' }).click()
      await expect(target.getByRole('button', { name: '返品を申請' })).toBeDisabled()
      await target.getByLabel('返品理由').fill('受入テストの返品')
      await target.getByRole('button', { name: '返品を申請' }).click()
      await expect(target).toContainText('申請中')
    }

    await admin.goto('/admin/products')
    await admin.getByRole('button', { name: '返品', exact: true }).click()
    for (const [item, decision] of [[approved, '承認'], [rejected, '却下']]) {
      const request = admin.locator('article').filter({ hasText: '注文 #' + order.id + ' · ' + item.name })
      await request.getByRole('button', { name: decision, exact: true }).click()
      await request.getByRole('button', { name: '確定' }).click()
      await expect(request).toHaveCount(0)
    }

    await page.getByRole('button', { name: '配送状況を更新' }).click()
    await expect(line(approved)).toContainText('承認済み')
    await expect(line(rejected)).toContainText('却下済み')
    const returns = await read(page, '/returns')
    const result = returns.find(item => item.orderId === order.id && item.productId === approved.productId)
    const expectedRefund = approved.unitPrice * approved.quantity
    const expectedRevoked = Math.floor(order.pointsEarned * expectedRefund / order.subtotal)
    expect(result.refundAmount).toBe(expectedRefund)
    expect(returns.find(item => item.orderId === order.id && item.productId === rejected.productId))
      .toMatchObject({ status: 'REJECTED', refundAmount: 0 })
    expect((await read(page, '/products/' + approved.productId)).stock).toBe(beforeProduct.stock + approved.quantity)
    expect((await read(page, '/products/' + rejected.productId)).stock).toBe(beforeRejectedProduct.stock)
    expect((await read(page, '/auth/me')).points).toBe(beforeMember.points - expectedRevoked)

    const forbidden = await write(page, 'PUT', '/admin/returns/' + result.orderItemId, { approved: true })
    expect(forbidden.status()).toBe(403)
    const retry = await write(admin, 'PUT', '/admin/returns/' + result.orderItemId, { approved: true })
    expect(retry.ok()).toBeTruthy()
    expect(await retry.json()).toEqual(result)
    expect((await read(page, '/products/' + approved.productId)).stock).toBe(beforeProduct.stock + approved.quantity)
    expect((await read(page, '/auth/me')).points).toBe(beforeMember.points - expectedRevoked)

    await admin.getByRole('button', { name: '売上', exact: true }).click()
    await expect(admin.getByRole('heading', { name: '売上ダッシュボード' })).toBeVisible()
    await admin.getByLabel('集計期間').selectOption('7')
    await expect(admin.locator('tbody tr')).toHaveCount(7)
    await admin.getByLabel('集計期間').selectOption('90')
    await expect(admin.locator('tbody tr')).toHaveCount(90)
    const currentSales = await read(admin, '/admin/sales?days=90')
    const sum = (sales, field) => sales.days.reduce((total, day) => total + day[field], 0)
    expect(sum(currentSales, 'refunds') - sum(baselineSales, 'refunds')).toBe(expectedRefund)
    expect(sum(currentSales, 'paid')).toBe(sum(baselineSales, 'paid'))
    await expect(admin.locator('.sales-summary')).toContainText(
      new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY' }).format(sum(currentSales, 'refunds')),
    )
    expect(browserErrors).toEqual([])
  } finally {
    await admin.close()
  }
})
