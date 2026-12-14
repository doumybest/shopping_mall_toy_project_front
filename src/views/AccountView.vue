<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useShop } from '../composables/useShop'
import AddressBook from '../components/AddressBook.vue'
import AccountPanel from '../components/AccountPanel.vue'
const page = ref(0)
async function change(next: number) { if (await refreshAccount(next)) page.value = next }
const { user, points, busy, refreshAccount } = useShop()
onMounted(() => { void refreshAccount() })
</script>
<template><AccountPanel v-if="user" :user="user" :points="points" />
  <button v-if="page" class="secondary" :disabled="busy" @click="change(page - 1)">前へ</button>
  <button v-if="points.length === 30" class="secondary" :disabled="busy" @click="change(page + 1)">次へ</button>
  <AddressBook v-if="user" :key="user.id" />
</template>
