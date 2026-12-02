<script setup lang="ts">
import { onMounted } from 'vue'
import { useShop } from '../composables/useShop'
import AccountPanel from '../components/AccountPanel.vue'
const { user, points, refreshAccount } = useShop()
onMounted(() => { void refreshAccount() })
</script>
<template><AccountPanel v-if="user" :user="user" :points="points" /></template>
