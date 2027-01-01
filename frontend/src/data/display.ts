const dimensions: Record<string, string> = {
  RELEVANCE: '内容相关性', STRUCTURE: '结构完整性', DEPTH: '技术深度', CLARITY: '表达清晰度', JOB_FIT: '岗位匹配度',
}

export function dimensionLabel(value: string) {
  return dimensions[value] ?? value
}
