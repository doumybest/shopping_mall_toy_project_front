<script setup lang="ts">
import { ref, watch } from 'vue'
import { api } from '../api/http'
const address = defineModel<string>({ required:true })
const postal = ref('')
const choices = ref<string[]>([])
const message = ref('')
let version = 0
watch(postal, async value => {
  const token = ++version
  choices.value = []
  message.value = ''
  const code = value.normalize('NFKC').replace(/[- ]/g,'')
  if (!/^[0-9]{7}$/.test(code)) return
  const previous = address.value
  message.value = '検索中…'
  try {
    const matches = await api<string[]>('/addresses/postal/' + code)
    if (token !== version) return
    message.value = matches.length ? '番地・建物名を追記してください。' : '該当する住所がありません。'
    if (matches.length === 1 && !previous && !address.value) address.value = matches[0]
    else choices.value = matches
  } catch { if (token === version) message.value = '住所を手入力してください。' }
})
</script>
<template>
  <label>郵便番号で住所検索（任意）<input v-model="postal" maxlength="8" placeholder="100-0001" inputmode="numeric" />
    <small>7桁で郵便番号のみを ZipCloud に送信します。</small>
  </label>
  <small role="status" v-if="message">{{ message }}</small>
  <button v-for="item in choices" :key="item" class="secondary" type="button" @click="address=item; choices=[]">{{ item }} を使用</button>
</template>
