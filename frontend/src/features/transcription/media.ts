type MediaWithTracks = HTMLVideoElement & {
  audioTracks?: { length: number }
  captureStream?: () => MediaStream
  mozCaptureStream?: () => MediaStream
}

function hasAudioTrack(video: MediaWithTracks) {
  if (video.audioTracks) return video.audioTracks.length > 0

  const capture = video.captureStream ?? video.mozCaptureStream
  if (!capture) throw new Error('浏览器无法检查视频音轨，请选用音频文件或换用 Chrome、Edge。')
  const stream = capture.call(video)
  const hasAudio = stream.getAudioTracks().length > 0
  stream.getTracks().forEach((track) => track.stop())
  return hasAudio
}

export function inspectInterviewMedia(file: File, signal: AbortSignal): Promise<number> {
  const video = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv|mkv)$/i.test(file.name)
  const audio = file.type.startsWith('audio/') || /\.(wav|mp3|m4a|aac|ogg|oga|flac|opus)$/i.test(file.name)
  if ((!video && !audio) || file.size === 0) {
    return Promise.reject(new Error('请选择可播放的音频或视频文件。'))
  }

  return new Promise((resolve, reject) => {
    const media = document.createElement(video ? 'video' : 'audio')
    const url = URL.createObjectURL(file)
    const cleanup = () => {
      window.clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      media.oncanplay = null
      media.onerror = null
      media.removeAttribute('src')
      media.load()
      URL.revokeObjectURL(url)
    }
    const fail = (message: string) => {
      cleanup()
      reject(new Error(message))
    }
    const cancel = () => fail('已取消检查。')
    const timeout = window.setTimeout(() => fail('读取文件超时，请换一个音视频。'), 10_000)

    media.preload = 'auto'
    media.oncanplay = () => {
      try {
        if (video && !hasAudioTrack(media as MediaWithTracks)) {
          fail('这个视频没有音轨，请选择含有声音的音视频。')
          return
        }
        if (media.duration === 0) {
          fail('这个文件没有可播放内容，请换一个音视频。')
          return
        }
        const duration = media.duration
        cleanup()
        resolve(duration)
      } catch (error) {
        fail(error instanceof Error ? error.message : '无法检查视频音轨。')
      }
    }
    media.onerror = () => fail('浏览器无法播放这个文件，请更换音视频。')
    signal.addEventListener('abort', cancel, { once: true })
    if (signal.aborted) cancel()
    else media.src = url
  })
}
