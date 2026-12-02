import { expect, test } from '@playwright/test'
import { categoryLabel } from '../../src/utils/categories'
import { date, money, number } from '../../src/utils/format'
import { popupPosition } from '../../src/utils/popupPosition'
import { shippingLabels } from '../../src/utils/shipping'
import { returnLabels } from '../../src/types/api'

test('正常系｜旧カテゴリーを現在の日本語名称に変換する', () => {
  // 前提・操作
  const actual = ['리빙', '패션', '디지털', '書籍'].map(categoryLabel)

  // 期待結果
  expect(actual).toEqual(['暮らし・雑貨', 'ファッション', 'デジタル', '書籍'])
})

test('境界値｜金額とポイントを日本語表示に整形する', () => {
  // 前提・操作
  const formatted = [money(123456), money(undefined), number(-1200)]

  // 期待結果
  expect(formatted).toEqual(['￥123,456', '￥0', '-1,200'])
})

test('正常系｜時差付きと旧形式の日時を同じ日本時間に表示する', () => {
  // 前提・操作
  const formatted = [date('2026-12-02T15:30:00Z'), date('2026-12-03T00:30:00'), date(null)]

  // 期待結果
  expect(formatted).toEqual(['2026/12/03 00:30', '2026/12/03 00:30', ''])
})

test('正常系｜ポインター操作ではクリック位置を使う', () => {
  // 前提
  const event = { detail: 1, clientX: 100, clientY: 50 } as MouseEvent

  // 操作・期待結果
  expect(popupPosition(event)).toEqual({ x: 100, y: 50 })
})

test('正常系｜キーボード操作ではボタン下端を通知位置にする', () => {
  // 前提
  const button = { getBoundingClientRect: () => ({ left: 20, bottom: 40 }) }
  const event = { detail: 0, currentTarget: button } as unknown as MouseEvent

  // 操作・期待結果
  expect(popupPosition(event)).toEqual({ x: 20, y: 40 })
})

test('正常系｜配送と返品の状態を日本語で表示する', () => {
  // 操作・期待結果
  expect(shippingLabels).toEqual({ PREPARING: '発送準備中', SHIPPED: '発送済み', DELIVERED: '配達完了' })
  expect(returnLabels).toEqual({ REQUESTED: '申請中', APPROVED: '承認済み', REJECTED: '却下済み' })
})
