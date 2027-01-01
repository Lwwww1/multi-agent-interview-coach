<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import WaveSurfer from 'wavesurfer.js'
import { formatTimestamp } from '../../data/demoWorkspace'

const props = defineProps<{ file: File | string }>()
const emit = defineEmits<{ position: [seconds: number] }>()
const waveform = ref<HTMLElement>()
const ready = ref(false)
const playing = ref(false)
const position = ref(0)
const duration = ref(0)
const error = ref(false)
let player: WaveSurfer | undefined
let mediaUrl: string | undefined

onMounted(() => {
  if (!waveform.value) return
  const instance = WaveSurfer.create({
    container: waveform.value, height: 44, waveColor: '#c6d3f6',
    progressColor: '#3557e7', cursorColor: '#3557e7', barWidth: 2, barGap: 2,
  })
  player = instance
  instance.on('ready', seconds => { duration.value = seconds; ready.value = true })
  instance.on('timeupdate', seconds => { position.value = seconds; emit('position', seconds) })
  instance.on('play', () => { playing.value = true })
  instance.on('pause', () => { playing.value = false })
  instance.on('finish', () => { playing.value = false })
  mediaUrl = typeof props.file === 'string' ? props.file : URL.createObjectURL(props.file)
  void instance.load(mediaUrl).catch(() => {
    if (player === instance) error.value = true
  })
})

onUnmounted(() => {
  const previous = player
  player = undefined
  previous?.destroy()
  if (mediaUrl?.startsWith('blob:')) URL.revokeObjectURL(mediaUrl)
})

function togglePlayback() {
  void player?.playPause()?.catch(() => { error.value = true })
}

function seek(seconds: number) {
  if (!ready.value || !player) return
  player.setTime(Math.min(seconds, duration.value))
  void player.play().catch(() => { error.value = true })
}

defineExpose({ seek })
</script>

<template>
  <section class="audio-strip" aria-label="面试音轨">
    <button type="button" :disabled="!ready" @click="togglePlayback">{{ playing ? '暂停' : '播放' }}</button>
    <div ref="waveform" class="waveform" />
    <span>{{ formatTimestamp(position) }} / {{ formatTimestamp(duration) }}</span>
    <p v-if="error" role="alert">无法加载音轨，仍可阅读逐字稿。</p>
  </section>
</template>

<style scoped>
.audio-strip { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 18px; border-bottom: 1px solid var(--line); color: var(--muted); font-size: 12px; }
.audio-strip button { font: inherit; padding: 5px 10px; border: 1px solid var(--line); border-radius: 7px; color: var(--brand); background: white; }
.waveform { flex: 1; min-width: 80px; }
.audio-strip p { flex-basis: 100%; margin: 0; color: #a82d36; }
</style>
