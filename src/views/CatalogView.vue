<script setup lang="ts">
import { useRoute, useRouter, RouterView } from 'vue-router'
import { useShop } from '../composables/useShop'
import RecentProducts from '../components/RecentProducts.vue'
import ProductCatalog from '../components/ProductCatalog.vue'
import EventBanners from '../components/EventBanners.vue'
const { categories, catalogVersion, wishlist, busy, events, addToCart, toggleWish } = useShop()
const route = useRoute()
const router = useRouter()
</script>
<template>
  <EventBanners v-if="route.name === 'shop' && events.length" :events="events" />
  <ProductCatalog :category-names="categories" :catalog-version="catalogVersion" :wishlist="wishlist" :busy="busy" :wished-only="route.name === 'wishlist'" @add="addToCart" @wish="toggleWish" @detail="product => router.push({ name: 'product', params: { id: product.id } })" />
  <RecentProducts v-if="route.name === 'shop'" />
  <RouterView />
</template>
