"use client"

import type React from "react"
import { useEffect, useRef } from "react"

interface CanvasRulerProps {
  scale: number
  canvasWidth: number
  canvasHeight: number
  onStartDragGuideline: (type: "horizontal" | "vertical", e: React.PointerEvent) => void
}

export const RULER_THICKNESS = 24

const MAX_RULER_BACKING_PX = 16000

export function CanvasRuler({ scale, canvasWidth, canvasHeight, onStartDragGuideline }: CanvasRulerProps) {
  const topRulerRef = useRef<HTMLCanvasElement>(null)
  const leftRulerRef = useRef<HTMLCanvasElement>(null)

  // Draw Top Ruler
  useEffect(() => {
    const canvas = topRulerRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const width = Math.max(1, Math.round(canvasWidth * scale))
    const height = RULER_THICKNESS
    const dpr = window.devicePixelRatio || 1
    const effectiveDpr = Math.min(dpr, MAX_RULER_BACKING_PX / width)

    canvas.width = Math.max(1, Math.round(width * effectiveDpr))
    canvas.height = Math.max(1, Math.round(height * effectiveDpr))
    ctx.setTransform(effectiveDpr, 0, 0, effectiveDpr, 0, 0)

    // Clear background
    ctx.fillStyle = "#f8fafc"
    ctx.fillRect(0, 0, width, height)

    // Bottom border line
    ctx.strokeStyle = "#cbd5e1"
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, height - 0.5)
    ctx.lineTo(width, height - 0.5)
    ctx.stroke()

    ctx.fillStyle = "#475569"
    ctx.strokeStyle = "#94a3b8"
    ctx.font = "10px sans-serif"
    ctx.textAlign = "left"
    ctx.textBaseline = "top"

    let majorStep = 100
    if (scale < 0.15) majorStep = 1000
    else if (scale < 0.25) majorStep = 500
    else if (scale < 0.45) majorStep = 200

    const minorStep = majorStep / 5

    for (let pos = 0; pos <= canvasWidth; pos += minorStep) {
      const x = pos * scale
      if (x > width) break

      const isMajor = pos % majorStep === 0
      const isMedium = pos % (majorStep / 2) === 0
      const tickHeight = isMajor ? 14 : isMedium ? 9 : 5

      ctx.beginPath()
      ctx.moveTo(Math.round(x) + 0.5, height)
      ctx.lineTo(Math.round(x) + 0.5, height - tickHeight)
      ctx.stroke()

      if (isMajor && x + 25 <= width) {
        ctx.fillText(pos.toString(), x + 4, 2)
      }
    }
  }, [scale, canvasWidth])

  // Draw Left Ruler
  useEffect(() => {
    const canvas = leftRulerRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const width = RULER_THICKNESS
    const height = Math.max(1, Math.round(canvasHeight * scale))
    const dpr = window.devicePixelRatio || 1
    const effectiveDpr = Math.min(dpr, MAX_RULER_BACKING_PX / height)

    canvas.width = Math.max(1, Math.round(width * effectiveDpr))
    canvas.height = Math.max(1, Math.round(height * effectiveDpr))
    ctx.setTransform(effectiveDpr, 0, 0, effectiveDpr, 0, 0)

    // Clear background
    ctx.fillStyle = "#f8fafc"
    ctx.fillRect(0, 0, width, height)

    // Right border line
    ctx.strokeStyle = "#cbd5e1"
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(width - 0.5, 0)
    ctx.lineTo(width - 0.5, height)
    ctx.stroke()

    ctx.fillStyle = "#475569"
    ctx.strokeStyle = "#94a3b8"
    ctx.font = "9px sans-serif"

    let majorStep = 100
    if (scale < 0.15) majorStep = 1000
    else if (scale < 0.25) majorStep = 500
    else if (scale < 0.45) majorStep = 200

    const minorStep = majorStep / 5

    for (let pos = 0; pos <= canvasHeight; pos += minorStep) {
      const y = pos * scale
      if (y > height) break

      const isMajor = pos % majorStep === 0
      const isMedium = pos % (majorStep / 2) === 0
      const tickWidth = isMajor ? 14 : isMedium ? 9 : 5

      ctx.beginPath()
      ctx.moveTo(width, Math.round(y) + 0.5)
      ctx.lineTo(width - tickWidth, Math.round(y) + 0.5)
      ctx.stroke()

      if (isMajor && y + 15 <= height) {
        ctx.save()
        ctx.translate(14, y + 3)
        ctx.rotate(-Math.PI / 2)
        ctx.textAlign = "right"
        ctx.fillText(pos.toString(), 0, 0)
        ctx.restore()
      }
    }
  }, [scale, canvasHeight])

  return (
    <>
      {/* Top Left Corner */}
      <div
        className="absolute top-0 left-0 z-30 flex items-center justify-center bg-[#f1f5f9] text-[9px] font-mono font-medium text-slate-500 border-r border-b border-slate-300 select-none"
        style={{ width: RULER_THICKNESS, height: RULER_THICKNESS }}
        title="Canvas Origin (0,0)"
      >
        px
      </div>

      {/* Top Ruler */}
      <div
        className="absolute top-0 z-20 cursor-ns-resize select-none overflow-hidden"
        style={{
          left: RULER_THICKNESS,
          width: canvasWidth * scale,
          height: RULER_THICKNESS,
        }}
        onPointerDown={(e) => onStartDragGuideline("horizontal", e)}
        title="Click & drag down to create horizontal guideline"
      >
        <canvas
          ref={topRulerRef}
          style={{ width: canvasWidth * scale, height: RULER_THICKNESS }}
        />
      </div>

      {/* Left Ruler */}
      <div
        className="absolute left-0 z-20 cursor-ew-resize select-none overflow-hidden"
        style={{
          top: RULER_THICKNESS,
          width: RULER_THICKNESS,
          height: canvasHeight * scale,
        }}
        onPointerDown={(e) => onStartDragGuideline("vertical", e)}
        title="Click & drag right to create vertical guideline"
      >
        <canvas
          ref={leftRulerRef}
          style={{ width: RULER_THICKNESS, height: canvasHeight * scale }}
        />
      </div>
    </>
  )
}
