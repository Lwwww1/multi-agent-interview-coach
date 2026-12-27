<script setup lang="ts">
import { BarChart } from 'echarts/charts'
import { GridComponent } from 'echarts/components'
import { init, use, type EChartsType } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { onMounted, onUnmounted, ref, watch } from 'vue'

use([BarChart, GridComponent, CanvasRenderer])
const props = defineProps<{ items: { name: string; count: number }[] }>()
const element = ref<HTMLElement>()
let chart: EChartsType | undefined
let resize: ResizeObserver | undefined

function draw() {
  chart?.setOption({
    animation: false,
    grid: { left: 70, right: 20, top: 8, bottom: 20 },
    xAxis: { type: 'value', minInterval: 1, max: Math.max(2, ...props.items.map(item => item.count)), nameGap: 3 },
    yAxis: { type: 'category', inverse: true, data: props.items.map(item => item.name), axisTick: { show: false }, axisLine: { show: false } },
    series: [{
      type: 'bar', data: props.items.map(item => item.count), barMaxWidth: 13,
      itemStyle: { color: '#4262e9', borderRadius: [0, 4, 4, 0] },
    }],
  })
}

onMounted(() => {
  if (!element.value) return
  chart = init(element.value)
  draw()
  resize = new ResizeObserver(() => chart?.resize())
  resize.observe(element.value)
})
onUnmounted(() => { resize?.disconnect(); chart?.dispose() })
watch(() => props.items, draw)
</script>

<template>
  <div ref="element" class="topic-count-chart" role="img"
    :aria-label="`真实面试场次数，${items.map(item => item.name + item.count + '场').join('，')}`" />
</template>

<style scoped>
.topic-count-chart { width: 100%; min-width: 0; height: 125px; overflow: hidden; }
</style>
