import { useEffect, useEffectEvent, useState } from 'react'

export default function useCamera(enabled, videoRef, onGesture, attempt) {
  const [status, setStatus] = useState('off')
  const [error, setError] = useState('')
  const handleGesture = useEffectEvent(onGesture)

  useEffect(() => {
    if (!enabled) {
      setStatus('off')
      handleGesture({ mode: 'missing', point: null })
      return
    }

    const controller = new AbortController()
    const video = videoRef.current
    let stream
    let tracker
    let frame
    let lastVideoTime = -1

    function releaseCamera() {
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((track) => track.stop())
      if (video.srcObject === stream) video.srcObject = null
      tracker?.close()
      tracker = undefined
    }

    function fail(message) {
      releaseCamera()
      handleGesture({ mode: 'missing', point: null })
      setError(message)
      setStatus('error')
    }

    async function start() {
      setError('')
      setStatus('starting')
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('A camera is only available on localhost or HTTPS.')
        }
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', aspectRatio: { ideal: 16 / 9 } },
          audio: false,
        })
        if (controller.signal.aborted) {
          mediaStream.getTracks().forEach((track) => track.stop())
          return
        }
        stream = mediaStream
        video.srcObject = stream
        await video.play()
        if (controller.signal.aborted) return

        const { createHandTracker, readGesture } = await import('./handTracking')
        if (controller.signal.aborted) return
        const model = await createHandTracker(controller.signal)
        if (controller.signal.aborted) {
          model.close()
          return
        }
        tracker = model

        function detect(timestamp) {
          try {
            if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
              lastVideoTime = video.currentTime
              const { landmarks } = tracker.detectForVideo(video, timestamp)
              handleGesture(readGesture(landmarks[0]))
            }
            frame = requestAnimationFrame(detect)
          } catch {
            fail('Hand tracking stopped. You can restart the camera or draw with your pointer.')
          }
        }

        stream.getVideoTracks()[0].addEventListener('ended', () => {
          if (!controller.signal.aborted) fail('The camera disconnected.')
        }, { once: true })
        setStatus('ready')
        frame = requestAnimationFrame(detect)
      } catch (failure) {
        if (controller.signal.aborted) return
        const message = failure.name === 'NotAllowedError'
          ? 'Camera permission was denied. You can still draw with your mouse or touch.'
          : 'Couldn’t start hand tracking. Check your webcam or draw with your mouse or touch.'
        fail(message)
      }
    }

    start()
    return () => {
      controller.abort()
      releaseCamera()
    }
  }, [enabled, videoRef, attempt])

  return { status, error }
}
