<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api } from '../api/http'
import { money } from '../utils/format'
import { categoryLabel } from '../utils/categories'
import { popupPosition, type PopupPosition } from '../utils/popupPosition'
import type { Product } from '../types/api'
const props = defineProps<{ categoryNames: string[]; catalogVersion: number; wishlist: Product[]; busy: boolean; wishedOnly: boolean }>()
defineEmits<{ add: [product: Product, position: PopupPosition]; wish: [product: Product]; detail: [product: Product] }>()
const search = ref('')
const category = ref('すべて')
const sort = ref('latest')
const min = ref<number | ''>('')
const max = ref<number | ''>('')
const inStock = ref(false)
const page = ref(0)
const size = 24
const catalog = ref<{ products: Product[]; total: number }>({ products: [], total: 0 })
const loading = ref(false)
const loadError = ref('')
const retry = ref(0)
const valid = computed(() => (min.value === '' || Number.isSafeInteger(min.value) && min.value >= 0) &&
  (max.value === '' || Number.isSafeInteger(max.value) && max.value >= 0 && (min.value === '' || max.value >= min.value)))
const categories = computed(() => ['すべて', ...new Set(props.categoryNames.map(categoryLabel))])
const wished = (id: number) => props.wishlist.some((item) => item.id === id)
const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase('ja-JP')
const filtered = computed(() => props.wishlist.filter((item) =>
   (category.value === 'すべて' || categoryLabel(item.category) === category.value) &&
  (!inStock.value || item.stock > 0) && (min.value === '' || item.price >= min.value) &&
  (max.value === '' || item.price <= max.value) &&
  normalize(`${item.name} ${item.description}`).includes(normalize(search.value.trim())))
  .sort((a, b) => sort.value === 'low' ? a.price - b.price : sort.value === 'high' ? b.price - a.price : b.id - a.id))
const total = computed(() => valid.value ? (props.wishedOnly ? filtered.value.length : catalog.value.total) : 0)
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / size)))
const visible = computed(() => props.wishedOnly ? filtered.value.slice(page.value * size, (page.value + 1) * size) : catalog.value.products)
watch([search, category, sort, min, max, inStock, () => props.wishedOnly], () => { page.value = 0 })
watch(pageCount, (count) => { if (page.value >= count && !loading.value) page.value = count - 1 })
watch([search, category, sort, min, max, inStock, page, retry, () => props.catalogVersion, () => props.wishedOnly],
  (_, __, onCleanup) => {
    loadError.value = ''
    if (props.wishedOnly || !valid.value) { loading.value = false; return }
    let active = true
    loading.value = true
    const timer = setTimeout(async () => {
      const query = new URLSearchParams({ search: search.value.trim(), sort: sort.value,
        page: String(page.value), inStock: String(inStock.value) })
      if (category.value !== 'すべて') query.set('category', category.value)
      if (min.value !== '') query.set('min', String(min.value))
      if (max.value !== '') query.set('max', String(max.value))
      try {
        const result = await api<typeof catalog.value>(`/products/catalog?${query}`)
        if (active) {
          catalog.value = result
          const last = Math.max(0, Math.ceil(result.total / size) - 1)
          if (page.value > last) page.value = last
        }
      } catch (error) {
        if (active) loadError.value = error instanceof Error ? error.message : '商品を取得できませんでした。'
      } finally {
        if (active) loading.value = false
      }
    }, 180)
    onCleanup(() => { active = false; clearTimeout(timer) })
  }, { immediate: true })
function hideBrokenImage(event: Event) { if (event.target instanceof HTMLImageElement) event.target.style.visibility = 'hidden' }
</script>
<template>
  <section id="collection" class="collection">
    <div class="section-heading"><div><p class="eyebrow">{{ wishedOnly ? 'お気に入り' : '商品一覧' }}</p><h2>{{ wishedOnly ? 'お気に入りの商品' : '今日のおすすめ' }}</h2></div><label class="search"><span class="sr-only">商品を検索</span><input v-model="search" type="search" maxlength="120" placeholder="お探しの商品を入力" /></label></div>
    <div class="filters"><div class="category-list"><button v-for="item in categories" :key="item" :aria-pressed="category === item" :class="{ active: category === item }" @click="category = item">{{ item }}</button></div><label><span class="sr-only">商品の並び順</span><select v-model="sort"><option value="latest">新着順</option><option value="low">価格が安い順</option><option value="high">価格が高い順</option></select></label></div>
    <div class="filters">
      <label>最低価格（円） <input v-model.number="min" type="number" min="0" step="1" /></label>
      <label>最高価格（円） <input v-model.number="max" type="number" min="0" step="1" /></label>
      <label><input v-model="inStock" type="checkbox" /> 在庫ありのみ</label>
    </div>
    <p v-if="!valid" class="inline-error" role="alert">価格の範囲を確認してください。</p>
    <p v-else-if="loading" role="status">商品を読み込んでいます…</p>
    <div v-else-if="loadError" role="alert"><p class="inline-error">{{ loadError }}</p><button class="secondary" @click="retry++">再試行</button></div>
    <template v-else>
    <p class="muted small">{{ total }}件の商品</p>
    <div v-if="visible.length" class="product-grid">
      <article v-for="product in visible" :key="product.id" class="product-card">
        <div class="product-visual" :class="{ fashion: categoryLabel(product.category) === 'ファッション', digital: categoryLabel(product.category) === 'デジタル' }">
          <button class="image-button" @click="$emit('detail', product)" :aria-label="`${product.name} の詳細を見る`"><img v-if="product.imageUrl" :src="product.imageUrl" :alt="product.name" loading="lazy" referrerpolicy="no-referrer" @error="hideBrokenImage" /><span v-else class="emoji">{{ product.emoji }}</span><small>日常を彩るアイテム</small></button>
          <button class="wish-button" :class="{ selected: wished(product.id) }" :aria-label="`${product.name} をお気に入りに追加`" :aria-pressed="wished(product.id)" :disabled="busy" @click="$emit('wish', product)">{{ wished(product.id) ? '♥' : '♡' }}</button>
          <span v-if="product.stock === 0" class="sold-out">在庫切れ</span>
        </div>
        <p class="product-meta">{{ categoryLabel(product.category) }} · 在庫 {{ product.stock }}個</p><button class="product-title" @click="$emit('detail', product)">{{ product.name }}</button><p class="description">{{ product.description }}</p>
        <div class="product-bottom"><strong>{{ money(product.price) }}</strong><button class="secondary" :disabled="busy || product.stock === 0" @click="$emit('add', product, popupPosition($event))">{{ product.stock ? 'カートに追加' : '在庫切れ' }}</button></div>
      </article>
    </div>
    <div v-else class="empty surface"><span>⌕</span><h3>商品が見つかりませんでした。</h3><p>検索条件を変更するか、お気に入りに商品を追加してください。</p></div>
    <nav v-if="pageCount > 1" class="filters" aria-label="商品一覧のページ">
      <button class="secondary" :disabled="page === 0" @click="page--">前へ</button>
      <span>{{ page + 1 }} / {{ pageCount }}</span>
      <button class="secondary" :disabled="page + 1 >= pageCount" @click="page++">次へ</button>
    </nav>
    </template>
  </section>
</template>
