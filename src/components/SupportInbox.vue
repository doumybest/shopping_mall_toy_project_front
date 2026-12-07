<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { api } from '../api/http'

type Kind = 'INQUIRY' | 'CHAT'
interface Thread { id: number; kind: Kind; subject: string; memberName: string; awaitingReply: boolean }
interface Message { id: number; fromAdmin: boolean; message: string; createdAt: string }

const props = defineProps<{ admin?: boolean }>()
const endpoint = props.admin ? '/admin/support/threads' : '/support/threads'
const threads = ref<Thread[]>([])
const selected = ref<Thread>()
const messages = ref<Message[]>([])
const kind = ref<Kind>('INQUIRY')
const subject = ref('')
const initial = ref('')
const reply = ref('')
const error = ref('')
const listError = ref('')
const refreshError = ref('')
const pending = ref(false)
const ready = ref(false)
const page = ref(0)
let disposed = false
let listRequest = 0
let listLoading = false
let refresh: (() => Promise<void>) | undefined
let timer: ReturnType<typeof setInterval> | undefined

const kindLabel = (value: Kind) => value === 'CHAT' ? 'チャット相談' : 'お問い合わせ'
const errorText = (e: unknown) => e instanceof Error ? e.message : '通信に失敗しました。'
const messagePath = (id: number) => endpoint + '/' + id + '/messages'

async function loadList(next = page.value) {
  const request = ++listRequest
  listLoading = true
  try {
    const result = await api<Thread[]>(endpoint + '?page=' + next)
    if (disposed || request !== listRequest) return
    threads.value = result
    page.value = next
    ready.value = true
    listError.value = ''
  } catch (e) {
    if (!disposed && request === listRequest) listError.value = errorText(e)
  } finally { if (request === listRequest) listLoading = false }
}

watch(selected, (thread, _, onCleanup) => {
  messages.value = []
  reply.value = ''
  if (!thread) return
  let active = true
  let running = false
  async function load() {
    if (!active || !thread || running) return
    running = true
    try {
      let batch: Message[]
      do {
        const after = messages.value.at(-1)?.id ?? 0
        batch = await api<Message[]>(messagePath(thread.id) + '?after=' + after)
        if (!active) return
        messages.value.push(...batch)
      } while (batch.length === 100)
      refreshError.value = ''
    } catch (e) {
      if (active) refreshError.value = errorText(e)
    } finally { running = false }
  }
  refresh = load
  void load()
  onCleanup(() => { active = false; refresh = undefined })
})

onMounted(() => {
  void loadList()
  timer = setInterval(() => {
    if (selected.value?.kind === 'CHAT') void refresh?.()
    if (props.admin && page.value === 0 && !listLoading) void loadList()
  }, 2000)
})
onUnmounted(() => { disposed = true; clearInterval(timer) })

async function create() {
  if (pending.value || !subject.value.trim() || !initial.value.trim()) return
  pending.value = true
  error.value = ''
  try {
    selected.value = await api<Thread>(endpoint, { method: 'POST', body: { kind: kind.value, subject: subject.value, message: initial.value } })
    subject.value = ''
    initial.value = ''
    await loadList(0)
  } catch (e) { error.value = errorText(e) }
  finally { pending.value = false }
}

async function send() {
  const thread = selected.value
  if (!thread || pending.value || !reply.value.trim()) return
  pending.value = true
  error.value = ''
  try {
    await api(messagePath(thread.id), { method: 'POST', body: { message: reply.value } })
    reply.value = ''
    await refresh?.()
  } catch (e) { error.value = errorText(e) }
  finally { pending.value = false }
}
</script>

<template>
  <section class="surface support" aria-label="お問い合わせとチャット">
    <h2>{{ admin ? 'お問い合わせ・チャット受信箱' : 'お問い合わせ・チャット相談' }}</h2>
    <p v-if="error || refreshError || listError" role="alert">{{ error || refreshError || listError }}</p>
    <form v-if="!admin" class="stack" @submit.prevent="create">
      <label>相談方法 <select v-model="kind"><option value="INQUIRY">お問い合わせ</option><option value="CHAT">チャット相談</option></select></label>
      <p v-if="kind === 'CHAT'">担当者が応答すると、この画面にメッセージが表示されます。</p>
      <label>件名 <input v-model="subject" required maxlength="120" /></label>
      <label>内容 <textarea v-model="initial" required maxlength="2000" rows="4" /></label>
      <button class="primary" :disabled="pending">{{ kind === 'CHAT' ? 'チャットを開始' : '問い合わせを送信' }}</button>
    </form>
    <div class="inbox">
      <div>
        <h3>{{ admin ? '相談一覧' : '相談履歴' }}</h3>
        <button class="secondary" type="button" @click="loadList()">一覧を更新</button>
        <p v-if="ready && !threads.length">このページに相談はありません。</p>
        <ul class="threads">
          <li v-for="thread in threads" :key="thread.id">
            <button class="secondary" type="button" :disabled="pending" :aria-pressed="selected?.id === thread.id" @click="selected = thread">
              {{ kindLabel(thread.kind) }} · {{ thread.subject }}{{ admin ? ' · ' + thread.memberName : '' }}{{ admin && thread.awaitingReply ? ' · 返信待ち' : '' }}
            </button>
          </li>
        </ul>
        <button v-if="page > 0" class="secondary" type="button" @click="loadList(page - 1)">前へ</button>
        <button v-if="threads.length === 30" class="secondary" type="button" @click="loadList(page + 1)">次へ</button>
      </div>
      <div v-if="selected">
        <h3>{{ selected.subject }}</h3>
        <button v-if="selected.kind === 'INQUIRY'" class="secondary" type="button" @click="refresh?.()">回答を更新</button>
        <ol class="messages" role="log" aria-label="会話履歴">
          <li v-for="message in messages" :key="message.id">
            <strong>{{ message.fromAdmin ? '担当者' : 'お客様' }}</strong>
            <time :datetime="message.createdAt">{{ message.createdAt.slice(0, 16).replace('T', ' ') }}</time>
            <p>{{ message.message }}</p>
          </li>
        </ol>
        <form class="stack" @submit.prevent="send">
          <label>返信 <textarea v-model="reply" required maxlength="2000" rows="3" /></label>
          <button class="primary" :disabled="pending">返信を送信</button>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.support { padding: clamp(16px, 4vw, 32px); }
.stack { display: grid; gap: 12px; max-width: 640px; justify-items: start; }
label { display: grid; width: 100%; gap: 4px; }
.inbox { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 24px; margin-top: 24px; }
.threads, .messages { padding: 0; list-style: none; }
.threads li { margin: 6px 0; }
.threads button { width: 100%; text-align: left; overflow-wrap: anywhere; }
.threads button[aria-pressed="true"] { outline: 2px solid currentColor; }
.messages { max-height: 420px; overflow: auto; }
.messages li { padding: 10px; border-bottom: 1px solid #dedbd5; }
.messages time { margin-inline-start: 8px; }
.messages p { margin: 4px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
@media (max-width: 700px) { .inbox { grid-template-columns: 1fr; } }
</style>
