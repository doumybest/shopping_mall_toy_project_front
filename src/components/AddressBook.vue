<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { api } from '../api/http'
import PostalLookup from './PostalLookup.vue'
interface Address { id?:number; recipient:string; phone:string; address:string; preferred:boolean }
const props = defineProps<{ checkout?:boolean }>()
const emit = defineEmits<{ choose:[address:Address, automatic:boolean] }>()
const blank = ():Address => ({ recipient:'',phone:'',address:'',preferred:false })
const form = reactive(blank())
const entries = ref<Address[]>([])
const busy = ref(false)
const message = ref('')
async function reload() {
  entries.value = await api<Address[]>('/addresses')
  const preferred = entries.value.find(a => a.preferred)
  if (props.checkout && preferred) emit('choose',preferred,true)
}
async function change(remove?:number) {
  if (busy.value || (remove && !confirm('この配送先を削除しますか？'))) return
  busy.value = true
  message.value = ''
  try {
    if (remove) await api('/addresses/' + remove,{method:'DELETE'})
    else await api('/addresses',{method:'POST',body:form})
    reset()
    await reload()
    message.value = remove ? '削除しました。' : '保存しました。'
  } catch (e) { message.value = e instanceof Error ? e.message : '更新できませんでした。' }
  finally { busy.value = false }
}
function reset() { Object.assign(form,blank(),{ id:undefined }) }
onMounted(() => { void reload().catch(() => { message.value='配送先を取得できませんでした。' }) })
</script>
<template>
  <div :class="checkout ? 'stack' : 'surface stack'">
    <h2 v-if="!checkout">配送先管理</h2>
    <RouterLink v-else to="/account">配送先を管理</RouterLink>
    <p v-if="message" role="status">{{ message }}</p>
    <div v-for="a in entries" :key="a.id">
      <p><strong v-if="a.preferred">既定 · </strong>{{ a.recipient }} · {{ a.phone }}<br>{{ a.address }}</p>
      <button v-if="checkout" class="secondary" type="button" @click="emit('choose',a,false)">この配送先を使用</button>
      <template v-else>
        <button class="secondary" :disabled="busy" @click="Object.assign(form,a)">編集</button>
        <button class="text-button negative" :disabled="busy" @click="change(a.id)">削除</button>
      </template>
    </div>
    <form v-if="!checkout" class="stack" @submit.prevent="change()">
      <h3>{{ form.id ? '配送先を編集' : '配送先を追加' }}</h3>
      <label>氏名<input required maxlength="50" v-model="form.recipient" /></label>
      <label>電話番号<input required type="tel" minlength="8" maxlength="30" v-model="form.phone" /></label>
      <PostalLookup :key="form.id ?? 0" v-model="form.address" />
      <label>住所<textarea required minlength="5" maxlength="300" v-model="form.address" /></label>
      <label class="checkbox"><input type="checkbox" v-model="form.preferred" />既定の配送先にする</label>
      <button class="primary" :disabled="busy">配送先を保存</button>
      <button type="button" class="secondary" @click="reset">入力をリセット</button>
    </form>
  </div>
</template>
