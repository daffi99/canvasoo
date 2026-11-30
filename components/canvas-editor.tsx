"use client"

import type React from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import { ClipboardPaste, Maximize, Minus, Plus, Trash2, Upload, Undo2, Redo2, MousePointer, Square, Scissors, Columns2, Rows2, Download, Palette, ImageIcon, FileText, Layers, Type, RotateCw, RotateCcw, Copy, Droplets, Crop, ClipboardCopy, Check, Scaling, ChevronDown, ArrowLeftRight } from "lucide-react"
import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH, MAX_CANVAS_SIZE, MIN_CANVAS_SIZE, type Layer, createId } from "@/lib/editor-types"
import { CanvasLayer } from "@/components/canvas-layer"
import { CanvasRuler } from "@/components/canvas-ruler"
import { LayersPanel } from "@/components/layers-panel"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const MIN_SCALE = 0.05
const MAX_SCALE = 2

const CANVAS_SIZE_PRESETS = [
  { label: "Default Square", width: 2000, height: 2000 },
  { label: "16:9 Full HD", width: 1920, height: 1080 },
  { label: "9:16 Portrait", width: 1080, height: 1920 },
  { label: "1:1 Social", width: 1080, height: 1080 },
  { label: "4:5 Feed", width: 1080, height: 1350 },
  { label: "2K QHD", width: 2560, height: 1440 },
  { label: "Wide Board", width: 3000, height: 2000 },
  { label: "4K UHD", width: 3840, height: 2160 },
  { label: "XL Square", width: 4000, height: 4000 },
] as const

function createBorderRectangleDataURL(width: number, height: number, color: string, borderWidth: number): string {
  if (typeof window === "undefined") return ""
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, width)
  canvas.height = Math.max(1, height)
  const ctx = canvas.getContext("2d")
  if (ctx) {
    ctx.strokeStyle = color
    ctx.lineWidth = borderWidth
    ctx.strokeRect(borderWidth / 2, borderWidth / 2, Math.max(1, width - borderWidth), Math.max(1, height - borderWidth))
  }
  return canvas.toDataURL()
}

interface CanvasEditorProps {
  splitDirection?: "horizontal" | "vertical"
  onToggleSplitDirection?: () => void
  viewMode?: "canvas" | "notepad" | "split"
  onViewModeChange?: (mode: "canvas" | "notepad" | "split") => void
}

export function CanvasEditor({
  splitDirection = "horizontal",
  onToggleSplitDirection,
  viewMode = "split",
  onViewModeChange,
}: CanvasEditorProps) {
  const [history, setHistory] = useState<{
    past: Layer[][]
    present: Layer[]
    future: Layer[][]
  }>({
    past: [],
    present: [],
    future: [],
  })
  const layers = history.present

  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const selectedId = selectedIds[0] ?? null
  const selectedTextLayer = selectedIds.length === 1 ? layers.find((l) => l.id === selectedIds[0] && l.type === "text") : null
  const selectedBlurLayer = selectedIds.length === 1 ? layers.find((l) => l.id === selectedIds[0] && l.type === "blur") : null

  const handleSelectLayer = useCallback((id: string, e?: React.PointerEvent | React.MouseEvent) => {
    if (e && (e.shiftKey || e.metaKey || e.ctrlKey)) {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
      )
    } else {
      setSelectedIds((prev) => (prev.includes(id) ? prev : [id]))
    }
  }, [])

  const handleBatchChange = useCallback((updates: Array<{ id: string; patch: Partial<Layer> }>) => {
    const patchMap = new Map(updates.map((u) => [u.id, u.patch]))
    setHistory((prev) => ({
      ...prev,
      present: prev.present.map((l) => {
        const patch = patchMap.get(l.id)
        return patch ? { ...l, ...patch } : l
      }),
    }))
  }, [])
  const [scale, setScale] = useState(0.55)
  const [isDragOver, setIsDragOver] = useState(false)
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] })
  const [canvasWidth, setCanvasWidth] = useState(DEFAULT_CANVAS_WIDTH)
  const [canvasHeight, setCanvasHeight] = useState(DEFAULT_CANVAS_HEIGHT)
  const [isCanvasSizeOpen, setIsCanvasSizeOpen] = useState(false)
  const [draftWidth, setDraftWidth] = useState(String(DEFAULT_CANVAS_WIDTH))
  const [draftHeight, setDraftHeight] = useState(String(DEFAULT_CANVAS_HEIGHT))
  const canvasSizePopoverRef = useRef<HTMLDivElement>(null)

  const [exportMode, setExportMode] = useState<"16:9" | "9:16" | "canvas">("16:9")
  const exportWidth = exportMode === "canvas" ? canvasWidth : exportMode === "16:9" ? 1920 : 1080
  const exportHeight = exportMode === "canvas" ? canvasHeight : exportMode === "16:9" ? 1080 : 1920

  const [userGuidelines, setUserGuidelines] = useState<Array<{ id: string; type: "horizontal" | "vertical"; position: number }>>([
    { id: "init-v-frame", type: "vertical", position: 1920 },
    { id: "init-h-frame", type: "horizontal", position: 1080 },
  ])
  const [draggingGuidelineId, setDraggingGuidelineId] = useState<string | null>(null)
  const [bgColor, setBgColor] = useState("#ffffff")
  const [isLayersCollapsed, setIsLayersCollapsed] = useState(false)

  useEffect(() => {
    if (!isCanvasSizeOpen) return
    function handleOutsideClick(e: MouseEvent) {
      if (canvasSizePopoverRef.current && !canvasSizePopoverRef.current.contains(e.target as Node)) {
        setIsCanvasSizeOpen(false)
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setIsCanvasSizeOpen(false)
    }
    document.addEventListener("mousedown", handleOutsideClick)
    window.addEventListener("keydown", handleEscape)
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick)
      window.removeEventListener("keydown", handleEscape)
    }
  }, [isCanvasSizeOpen])

  const handleToggleExportMode = useCallback(
    (mode: "16:9" | "9:16" | "canvas") => {
      setExportMode(mode)
      if (mode === "canvas") {
        setUserGuidelines((prev) =>
          prev.filter(
            (g) => g.id !== "init-v-frame" && g.id !== "init-h-frame" && g.id !== "init-v-1920" && g.id !== "init-h-1080"
          )
        )
        return
      }
      const newW = mode === "16:9" ? 1920 : 1080
      const newH = mode === "16:9" ? 1080 : 1920
      const nextCanvasW = Math.max(canvasWidth, newW)
      const nextCanvasH = Math.max(canvasHeight, newH)
      if (nextCanvasW !== canvasWidth) setCanvasWidth(nextCanvasW)
      if (nextCanvasH !== canvasHeight) setCanvasHeight(nextCanvasH)

      setUserGuidelines((prev) => {
        const filtered = prev.filter(
          (g) => g.id !== "init-v-frame" && g.id !== "init-h-frame" && g.id !== "init-v-1920" && g.id !== "init-h-1080"
        )
        const nextGuides = [...filtered]
        if (newW < nextCanvasW) {
          nextGuides.push({ id: "init-v-frame", type: "vertical", position: newW })
        }
        if (newH < nextCanvasH) {
          nextGuides.push({ id: "init-h-frame", type: "horizontal", position: newH })
        }
        return nextGuides
      })
    },
    [canvasWidth, canvasHeight],
  )

  const addTextLayer = useCallback((x?: number, y?: number) => {
    const offset = (cascadeRef.current % 6) * 30
    cascadeRef.current += 1
    const initialX = x ?? Math.round(50 + offset)
    const initialY = y ?? Math.round(50 + offset)
    const newTextLayer: Layer = {
      id: createId(),
      src: "",
      name: `Text ${layers.filter((l) => l.type === "text").length + 1}`,
      x: initialX,
      y: initialY,
      width: 320,
      height: 100,
      naturalWidth: 320,
      naturalHeight: 100,
      visible: true,
      type: "text",
      text: "Sample Text",
      fontSize: 48,
      color: "#000000",
    }
    setHistory((prev) => ({
      past: [...prev.past, prev.present],
      present: [...prev.present, newTextLayer],
      future: [],
    }))
    setSelectedIds([newTextLayer.id])
  }, [layers])

  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const showToast = useCallback((msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current)
    setToastMessage(msg)
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null)
    }, 2500)
  }, [])

  const applyCanvasSize = useCallback(
    (rawW: number, rawH: number) => {
      const w = Math.max(MIN_CANVAS_SIZE, Math.min(MAX_CANVAS_SIZE, Math.round(rawW) || DEFAULT_CANVAS_WIDTH))
      const h = Math.max(MIN_CANVAS_SIZE, Math.min(MAX_CANVAS_SIZE, Math.round(rawH) || DEFAULT_CANVAS_HEIGHT))
      setCanvasWidth(w)
      setCanvasHeight(h)
      setDraftWidth(String(w))
      setDraftHeight(String(h))
      setExportMode("canvas")
      setUserGuidelines((prev) =>
        prev.filter((g) => {
          if (
            g.id === "init-v-frame" ||
            g.id === "init-h-frame" ||
            g.id === "init-v-1920" ||
            g.id === "init-h-1080"
          ) {
            return false
          }
          return g.type === "vertical" ? g.position <= w : g.position <= h
        })
      )
      setIsCanvasSizeOpen(false)
      showToast(`Canvas size: ${w} × ${h}px`)
    },
    [showToast],
  )

  const handleExportArea = useCallback(
    (area?: { x: number; y: number; width: number; height: number; filenamePrefix?: string; copyToClipboard?: boolean }) => {
      const EXPORT_W = area ? Math.max(1, Math.round(area.width)) : exportWidth
      const EXPORT_H = area ? Math.max(1, Math.round(area.height)) : exportHeight
      const offsetX = area ? Math.round(area.x) : 0
      const offsetY = area ? Math.round(area.y) : 0
      const copyToClipboard = area?.copyToClipboard ?? false

      const canvas = document.createElement("canvas")
      canvas.width = EXPORT_W
      canvas.height = EXPORT_H
      const ctx = canvas.getContext("2d")
      if (!ctx) return

      ctx.fillStyle = bgColor
      ctx.fillRect(0, 0, EXPORT_W, EXPORT_H)

      const dispatchResult = () => {
        if (copyToClipboard) {
          canvas.toBlob((blob) => {
            if (!blob) {
              showToast("Failed to copy image")
              return
            }
            if (navigator.clipboard && window.ClipboardItem) {
              navigator.clipboard
                .write([new ClipboardItem({ "image/png": blob })])
                .then(() => {
                  showToast("Copied area to clipboard! 📋")
                })
                .catch((err) => {
                  console.error("Clipboard write error:", err)
                  showToast("Clipboard access denied")
                })
            } else {
              showToast("Clipboard API not supported in this browser")
            }
          }, "image/png")
        } else {
          const link = document.createElement("a")
          link.download = `${area?.filenamePrefix || "canvas"}-${EXPORT_W}x${EXPORT_H}-${Date.now()}.png`
          link.href = canvas.toDataURL("image/png")
          link.click()
        }
      }

      const visibleLayers = layers.filter((l) => l.visible)
      if (visibleLayers.length === 0) {
        dispatchResult()
        return
      }

      let loadedCount = 0
      const images: { img: HTMLImageElement; layer: Layer }[] = []

      const renderFinalExport = () => {
        visibleLayers.forEach((l) => {
          const rotDeg = l.rotation || 0
          const rotRad = (rotDeg * Math.PI) / 180

          ctx.save()
          ctx.globalAlpha = l.opacity ?? 1
          // Adjust center coordinate relative to export origin (offsetX, offsetY)
          const centerX = l.x - offsetX + l.width / 2
          const centerY = l.y - offsetY + l.height / 2
          ctx.translate(centerX, centerY)

          if (rotDeg !== 0) {
            ctx.rotate(rotRad)
          }

          if (l.type === "blur") {
            const blurPx = Math.max(1, Math.round(l.blurAmount ?? 16))
            const halfW = l.width / 2
            const halfH = l.height / 2
            const srcX = Math.round(l.x - offsetX)
            const srcY = Math.round(l.y - offsetY)
            const srcW = Math.round(l.width)
            const srcH = Math.round(l.height)

            // Clamp source rectangle to within export canvas dimensions
            const clLeft = Math.max(0, Math.min(EXPORT_W, srcX))
            const clTop = Math.max(0, Math.min(EXPORT_H, srcY))
            const clRight = Math.max(0, Math.min(EXPORT_W, srcX + srcW))
            const clBottom = Math.max(0, Math.min(EXPORT_H, srcY + srcH))
            const clW = clRight - clLeft
            const clH = clBottom - clTop

            if (clW > 0 && clH > 0) {
              const snapshotCanvas = document.createElement("canvas")
              snapshotCanvas.width = clW
              snapshotCanvas.height = clH
              const snapCtx = snapshotCanvas.getContext("2d")

              if (snapCtx) {
                // Copy exact area from current export canvas
                snapCtx.drawImage(canvas, clLeft, clTop, clW, clH, 0, 0, clW, clH)

                // Try native ctx.filter first
                let usedFilter = false
                try {
                  const testCanvas = document.createElement("canvas")
                  const testCtx = testCanvas.getContext("2d")
                  if (testCtx && "filter" in testCtx) {
                    snapCtx.filter = `blur(${blurPx}px)`
                    snapCtx.drawImage(snapshotCanvas, 0, 0)
                    snapCtx.filter = "none"
                    usedFilter = true
                  }
                } catch {
                  usedFilter = false
                }

                // If native filter didn't produce blur or is unsupported, do downscale-upscale bilateral blur
                if (!usedFilter) {
                  const scaleDownFactor = Math.max(0.05, Math.min(0.5, 4 / (blurPx + 4)))
                  const dw = Math.max(2, Math.round(clW * scaleDownFactor))
                  const dh = Math.max(2, Math.round(clH * scaleDownFactor))

                  const downCanvas = document.createElement("canvas")
                  downCanvas.width = dw
                  downCanvas.height = dh
                  const downCtx = downCanvas.getContext("2d")
                  if (downCtx) {
                    downCtx.imageSmoothingEnabled = true
                    downCtx.imageSmoothingQuality = "high"
                    downCtx.drawImage(snapshotCanvas, 0, 0, dw, dh)

                    snapCtx.clearRect(0, 0, clW, clH)
                    snapCtx.imageSmoothingEnabled = true
                    snapCtx.imageSmoothingQuality = "high"
                    snapCtx.drawImage(downCanvas, 0, 0, dw, dh, 0, 0, clW, clH)
                  }
                }

                // Clip to the layer's bounding box and draw the blurred snapshot
                ctx.beginPath()
                ctx.rect(-halfW, -halfH, l.width, l.height)
                ctx.clip()

                // Draw blurred snapshot positioned correctly relative to layer center
                const drawOffsetRelX = clLeft - (l.x - offsetX) - halfW
                const drawOffsetRelY = clTop - (l.y - offsetY) - halfH
                ctx.drawImage(snapshotCanvas, drawOffsetRelX, drawOffsetRelY)

                // Frosted glass soft white tint
                ctx.fillStyle = "rgba(255, 255, 255, 0.08)"
                ctx.fillRect(-halfW, -halfH, l.width, l.height)
              }
            }
          } else if (l.type === "text") {
            const fontSize = l.fontSize ?? 48
            ctx.font = `bold ${fontSize}px sans-serif`
            ctx.fillStyle = l.color ?? "#000000"
            ctx.textAlign = "left"
            ctx.textBaseline = "top"
            const text = l.text || "Text"
            ctx.fillText(text, -l.width / 2 + 8, -l.height / 2 + 8)
          } else {
            const found = images.find((item) => item.layer.id === l.id)
            if (found) {
              ctx.drawImage(found.img, -l.width / 2, -l.height / 2, l.width, l.height)
            }
          }
          ctx.restore()
        })
        dispatchResult()
      }

      visibleLayers.forEach((layer) => {
        if (layer.type === "text" || layer.type === "blur") {
          loadedCount++
          if (loadedCount === visibleLayers.length) {
            renderFinalExport()
          }
        } else {
          const img = new Image()
          img.crossOrigin = "anonymous"
          img.onload = () => {
            images.push({ img, layer })
            loadedCount++
            if (loadedCount === visibleLayers.length) {
              renderFinalExport()
            }
          }
          img.src = layer.src
        }
      })
    },
    [layers, bgColor, exportWidth, exportHeight, showToast],
  )

  const handleExportCanvas = useCallback(() => {
    handleExportArea()
  }, [handleExportArea])

  const handleExportSelectedLayers = useCallback(
    (options?: { copyToClipboard?: boolean }) => {
      if (selectedIds.length === 0) return
      const selLayers = layers.filter((l) => selectedIds.includes(l.id) && l.visible)
      if (selLayers.length === 0) return

      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity

      selLayers.forEach((l) => {
        minX = Math.min(minX, l.x)
        minY = Math.min(minY, l.y)
        maxX = Math.max(maxX, l.x + l.width)
        maxY = Math.max(maxY, l.y + l.height)
      })

      const padding = 12
      const finalX = Math.max(0, Math.round(minX - padding))
      const finalY = Math.max(0, Math.round(minY - padding))
      const finalW = Math.round(maxX - minX + padding * 2)
      const finalH = Math.round(maxY - minY + padding * 2)

      handleExportArea({
        x: finalX,
        y: finalY,
        width: finalW,
        height: finalH,
        filenamePrefix: "selection",
        copyToClipboard: options?.copyToClipboard,
      })
    },
    [selectedIds, layers, handleExportArea],
  )

  const handleStartDragGuideline = useCallback(
    (type: "horizontal" | "vertical", e: React.PointerEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const canvasEl = canvasRef.current
      if (!canvasEl) return
      const rect = canvasEl.getBoundingClientRect()
      const maxDim = type === "horizontal" ? canvasHeight : canvasWidth

      let latestPos =
        type === "horizontal"
          ? Math.round((e.clientY - rect.top) / scale)
          : Math.round((e.clientX - rect.left) / scale)

      const newId = createId()
      let isInserted = false

      if (latestPos >= 0 && latestPos <= maxDim) {
        isInserted = true
        setUserGuidelines((prev) => [...prev, { id: newId, type, position: latestPos }])
        setDraggingGuidelineId(newId)
      }

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const currentRect = canvasEl.getBoundingClientRect()
        latestPos =
          type === "horizontal"
            ? Math.round((moveEvent.clientY - currentRect.top) / scale)
            : Math.round((moveEvent.clientX - currentRect.left) / scale)

        if (latestPos < 0 || latestPos > maxDim) {
          if (isInserted) {
            isInserted = false
            setUserGuidelines((prev) => prev.filter((g) => g.id !== newId))
            setDraggingGuidelineId(null)
          }
        } else {
          if (!isInserted) {
            isInserted = true
            setUserGuidelines((prev) => [...prev, { id: newId, type, position: latestPos }])
            setDraggingGuidelineId(newId)
          } else {
            setUserGuidelines((prev) =>
              prev.map((g) => (g.id === newId ? { ...g, position: latestPos } : g))
            )
          }
        }
      }

      const handlePointerUp = () => {
        setDraggingGuidelineId(null)
        if (latestPos < 0 || latestPos > maxDim) {
          setUserGuidelines((prev) => prev.filter((g) => g.id !== newId))
        }
        window.removeEventListener("pointermove", handlePointerMove)
        window.removeEventListener("pointerup", handlePointerUp)
        window.removeEventListener("pointercancel", handlePointerUp)
      }

      window.addEventListener("pointermove", handlePointerMove)
      window.addEventListener("pointerup", handlePointerUp)
      window.addEventListener("pointercancel", handlePointerUp)
    },
    [scale, canvasWidth, canvasHeight],
  )

  const handleDragGuideline = useCallback(
    (id: string, type: "horizontal" | "vertical", e: React.PointerEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const canvasEl = canvasRef.current
      if (!canvasEl) return
      const maxDim = type === "horizontal" ? canvasHeight : canvasWidth

      let isPresent = true
      setDraggingGuidelineId(id)

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const currentRect = canvasEl.getBoundingClientRect()
        const newPos =
          type === "horizontal"
            ? Math.round((moveEvent.clientY - currentRect.top) / scale)
            : Math.round((moveEvent.clientX - currentRect.left) / scale)

        if (newPos < -12 || newPos > maxDim + 12) {
          if (isPresent) {
            isPresent = false
            setUserGuidelines((prev) => prev.filter((g) => g.id !== id))
          }
        } else {
          const clampedPos = Math.max(0, Math.min(maxDim, newPos))
          if (!isPresent) {
            isPresent = true
            setUserGuidelines((prev) => [...prev, { id, type, position: clampedPos }])
          } else {
            setUserGuidelines((prev) =>
              prev.map((g) => (g.id === id ? { ...g, position: clampedPos } : g))
            )
          }
        }
      }

      const handlePointerUp = () => {
        setDraggingGuidelineId(null)
        window.removeEventListener("pointermove", handlePointerMove)
        window.removeEventListener("pointerup", handlePointerUp)
        window.removeEventListener("pointercancel", handlePointerUp)
      }

      window.addEventListener("pointermove", handlePointerMove)
      window.addEventListener("pointerup", handlePointerUp)
      window.addEventListener("pointercancel", handlePointerUp)
    },
    [scale, canvasWidth, canvasHeight],
  )

  const [activeTool, setActiveTool] = useState<"select" | "rect-red" | "rect-green" | "rect-yellow" | "split" | "text" | "blur" | "export-area" | "copy-area">("select")

  const viewportRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const drawingPreviewRef = useRef<HTMLDivElement>(null)
  const cascadeRef = useRef(0)
  const preDragLayersRef = useRef<Layer[]>([])

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (activeTool === "text") {
        e.stopPropagation()
        const canvasEl = canvasRef.current
        if (!canvasEl) return
        const rect = canvasEl.getBoundingClientRect()
        const clickX = Math.round((e.clientX - rect.left) / scale)
        const clickY = Math.round((e.clientY - rect.top) / scale)
        addTextLayer(clickX, clickY)
        setActiveTool("select")
        return
      }

      if (activeTool === "select") {
        e.stopPropagation()
        const canvasEl = canvasRef.current
        const previewEl = drawingPreviewRef.current
        if (!canvasEl || !previewEl) return

        const rect = canvasEl.getBoundingClientRect()
        const startX = Math.round((e.clientX - rect.left) / scale)
        const startY = Math.round((e.clientY - rect.top) / scale)

        let latestRect = { x: startX, y: startY, width: 0, height: 0 }

        previewEl.style.display = "block"
        previewEl.style.borderColor = "#0f172a"
        previewEl.style.backgroundColor = "rgba(15, 23, 42, 0.12)"
        previewEl.style.borderStyle = "dashed"
        previewEl.style.left = `${startX}px`
        previewEl.style.top = `${startY}px`
        previewEl.style.width = "0px"
        previewEl.style.height = "0px"

        const handlePointerMove = (moveEvent: PointerEvent) => {
          const currentX = Math.round((moveEvent.clientX - rect.left) / scale)
          const currentY = Math.round((moveEvent.clientY - rect.top) / scale)

          const x = Math.min(startX, currentX)
          const y = Math.min(startY, currentY)
          const width = Math.abs(startX - currentX)
          const height = Math.abs(startY - currentY)

          latestRect = { x, y, width, height }

          previewEl.style.left = `${x}px`
          previewEl.style.top = `${y}px`
          previewEl.style.width = `${width}px`
          previewEl.style.height = `${height}px`
        }

        const handlePointerUp = () => {
          window.removeEventListener("pointermove", handlePointerMove)
          window.removeEventListener("pointerup", handlePointerUp)

          previewEl.style.display = "none"
          previewEl.style.backgroundColor = "transparent"

          if (latestRect.width > 5 && latestRect.height > 5) {
            const mX = latestRect.x
            const mY = latestRect.y
            const mW = latestRect.width
            const mH = latestRect.height

            const matched = layers.filter((l) => {
              if (!l.visible) return false
              return l.x < mX + mW && l.x + l.width > mX && l.y < mY + mH && l.y + l.height > mY
            })

            setSelectedIds(matched.map((l) => l.id))
          } else {
            if (!e.shiftKey && !e.metaKey && !e.ctrlKey) {
              setSelectedIds([])
            }
          }
        }

        window.addEventListener("pointermove", handlePointerMove)
        window.addEventListener("pointerup", handlePointerUp)
        return
      }
      e.stopPropagation()
      const canvasEl = canvasRef.current
      const previewEl = drawingPreviewRef.current
      if (!canvasEl || !previewEl) return

      const rect = canvasEl.getBoundingClientRect()
      const startX = Math.round((e.clientX - rect.left) / scale)
      const startY = Math.round((e.clientY - rect.top) / scale)

      let latestRect = { x: startX, y: startY, width: 0, height: 0 }

      const colorHex =
        activeTool === "rect-red"
          ? "#ef4444"
          : activeTool === "rect-green"
            ? "#22c55e"
            : activeTool === "rect-yellow"
              ? "#eab308"
              : activeTool === "blur"
                ? "#818cf8"
                : activeTool === "export-area"
                  ? "#06b6d4" // cyan-500 for export-area crop tool
                  : activeTool === "copy-area"
                    ? "#10b981" // emerald-500 for copy-area tool
                    : "#0ea5e9" // blue-500 for split tool
      previewEl.style.display = "block"
      previewEl.style.borderColor = colorHex
      previewEl.style.backgroundColor =
        activeTool === "blur"
          ? "rgba(129, 140, 248, 0.15)"
          : activeTool === "export-area"
            ? "rgba(6, 182, 212, 0.12)"
            : activeTool === "copy-area"
              ? "rgba(16, 185, 129, 0.12)"
              : "transparent"
      previewEl.style.left = `${startX}px`
      previewEl.style.top = `${startY}px`
      previewEl.style.width = "0px"
      previewEl.style.height = "0px"

      const handlePointerMove = (moveEvent: PointerEvent) => {
        // Caches rect using the parent scope's 'rect' bounding box to avoid layout thrashing
        const currentX = Math.round((moveEvent.clientX - rect.left) / scale)
        const currentY = Math.round((moveEvent.clientY - rect.top) / scale)

        const x = Math.min(startX, currentX)
        const y = Math.min(startY, currentY)
        const width = Math.abs(startX - currentX)
        const height = Math.abs(startY - currentY)

        latestRect = { x, y, width, height }

        // Manipulate DOM styles directly for maximum, stutter-free performance (bypasses React state updates)
        previewEl.style.left = `${x}px`
        previewEl.style.top = `${y}px`
        previewEl.style.width = `${width}px`
        previewEl.style.height = `${height}px`
      }

      const handlePointerUp = () => {
        window.removeEventListener("pointermove", handlePointerMove)
        window.removeEventListener("pointerup", handlePointerUp)

        // Hide drawing preview
        previewEl.style.display = "none"

        if (latestRect.width > 5 && latestRect.height > 5) {
          if (activeTool === "split") {
            let targetLayer = layers.find((l) => l.id === selectedId)
            if (!targetLayer) {
              for (let i = layers.length - 1; i >= 0; i--) {
                const l = layers[i]
                if (!l.visible) continue
                const intersectX = Math.max(l.x, latestRect.x)
                const intersectY = Math.max(l.y, latestRect.y)
                const intersectRight = Math.min(l.x + l.width, latestRect.x + latestRect.width)
                const intersectBottom = Math.min(l.y + l.height, latestRect.y + latestRect.height)
                if (intersectRight > intersectX && intersectBottom > intersectY) {
                  targetLayer = l
                  break
                }
              }
            }

            if (targetLayer) {
              const layerToSplit = targetLayer
              const img = new Image()
              img.crossOrigin = "anonymous"
              img.onload = () => {
                const intersectX = Math.max(layerToSplit.x, latestRect.x)
                const intersectY = Math.max(layerToSplit.y, latestRect.y)
                const intersectRight = Math.min(layerToSplit.x + layerToSplit.width, latestRect.x + latestRect.width)
                const intersectBottom = Math.min(layerToSplit.y + layerToSplit.height, latestRect.y + latestRect.height)

                const intersectW = intersectRight - intersectX
                const intersectH = intersectBottom - intersectY

                if (intersectW <= 5 || intersectH <= 5) return

                const scaleX = layerToSplit.naturalWidth / layerToSplit.width
                const scaleY = layerToSplit.naturalHeight / layerToSplit.height

                const srcX = (intersectX - layerToSplit.x) * scaleX
                const srcY = (intersectY - layerToSplit.y) * scaleY
                const srcW = intersectW * scaleX
                const srcH = intersectH * scaleY

                // 1. Crop canvas
                const cropCanvas = document.createElement("canvas")
                cropCanvas.width = srcW
                cropCanvas.height = srcH
                const cropCtx = cropCanvas.getContext("2d")
                if (cropCtx) {
                  cropCtx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH)
                }
                const croppedPartSrc = cropCanvas.toDataURL()

                // 2. Original canvas (remove cropped portion)
                const origCanvas = document.createElement("canvas")
                origCanvas.width = layerToSplit.naturalWidth
                origCanvas.height = layerToSplit.naturalHeight
                const origCtx = origCanvas.getContext("2d")
                if (origCtx) {
                  origCtx.drawImage(img, 0, 0)
                  origCtx.clearRect(srcX, srcY, srcW, srcH)
                }
                const updatedOriginalSrc = origCanvas.toDataURL()

                const newLayerId = createId()
                const newLayer: Layer = {
                  id: newLayerId,
                  src: croppedPartSrc,
                  name: `${layerToSplit.name} (Split)`,
                  x: intersectX,
                  y: intersectY,
                  width: intersectW,
                  height: intersectH,
                  naturalWidth: srcW,
                  naturalHeight: srcH,
                  visible: true,
                }

                setHistory((prev) => {
                  const updatedPresent = prev.present.map((l) => {
                    if (l.id === layerToSplit.id) {
                      return { ...l, src: updatedOriginalSrc }
                    }
                    return l
                  })
                  const targetIdx = updatedPresent.findIndex((l) => l.id === layerToSplit.id)
                  const nextPresent = [...updatedPresent]
                  if (targetIdx !== -1) {
                    nextPresent.splice(targetIdx + 1, 0, newLayer)
                  } else {
                    nextPresent.push(newLayer)
                  }
                  return {
                    past: [...prev.past, prev.present],
                    present: nextPresent,
                    future: [],
                  }
                })
                setSelectedIds([newLayerId])
              }
              img.src = layerToSplit.src
            }
          } else if (activeTool === "export-area") {
            handleExportArea({
              x: latestRect.x,
              y: latestRect.y,
              width: latestRect.width,
              height: latestRect.height,
              filenamePrefix: "crop-export",
            })
          } else if (activeTool === "copy-area") {
            handleExportArea({
              x: latestRect.x,
              y: latestRect.y,
              width: latestRect.width,
              height: latestRect.height,
              copyToClipboard: true,
            })
          } else if (activeTool === "blur") {
            const newBlurLayer: Layer = {
              id: createId(),
              src: "",
              name: `Blur ${layers.filter((l) => l.type === "blur").length + 1}`,
              x: latestRect.x,
              y: latestRect.y,
              width: latestRect.width,
              height: latestRect.height,
              naturalWidth: latestRect.width,
              naturalHeight: latestRect.height,
              visible: true,
              type: "blur",
              blurAmount: 16,
              opacity: 1,
            }

            setHistory((prev) => ({
              past: [...prev.past, prev.present],
              present: [...prev.present, newBlurLayer],
              future: [],
            }))
            setSelectedIds([newBlurLayer.id])
          } else {
            const colorName = activeTool === "rect-red" ? "red" : activeTool === "rect-green" ? "green" : "yellow"
            const colorHex = activeTool === "rect-red" ? "#ef4444" : activeTool === "rect-green" ? "#22c55e" : "#eab308"

            const src = createBorderRectangleDataURL(latestRect.width, latestRect.height, colorHex, 5)

            const newLayer: Layer = {
              id: createId(),
              src,
              name: `${colorName.charAt(0).toUpperCase() + colorName.slice(1)} Rectangle`,
              x: latestRect.x,
              y: latestRect.y,
              width: latestRect.width,
              height: latestRect.height,
              naturalWidth: latestRect.width,
              naturalHeight: latestRect.height,
              visible: true,
            }

            setHistory((prev) => ({
              past: [...prev.past, prev.present],
              present: [...prev.present, newLayer],
              future: [],
            }))
            setSelectedIds([newLayer.id])
          }
        }

        setActiveTool("select")
      }

      window.addEventListener("pointermove", handlePointerMove)
      window.addEventListener("pointerup", handlePointerUp)
    },
    [activeTool, scale, layers, selectedId, addTextLayer, handleExportArea],
  )

  const undo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev
      const newPast = prev.past.slice(0, -1)
      const newPresent = prev.past[prev.past.length - 1]
      const newFuture = [prev.present, ...prev.future]
      return {
        past: newPast,
        present: newPresent,
        future: newFuture,
      }
    })
  }, [])

  const redo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev
      const newFuture = prev.future.slice(1)
      const newPresent = prev.future[0]
      const newPast = [...prev.past, prev.present]
      return {
        past: newPast,
        present: newPresent,
        future: newFuture,
      }
    })
  }, [])

  const addImageFromSource = useCallback((src: string, name: string) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      const maxDim = 700
      let w = img.naturalWidth
      let h = img.naturalHeight
      if (w > maxDim || h > maxDim) {
        const r = Math.min(maxDim / w, maxDim / h)
        w = Math.round(w * r)
        h = Math.round(h * r)
      }
      const offset = (cascadeRef.current % 6) * 40
      cascadeRef.current += 1
      const x = Math.round(50 + offset)
      const y = Math.round(50 + offset)
      const layer: Layer = {
        id: createId(),
        src,
        name,
        x,
        y,
        width: w,
        height: h,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        visible: true,
      }
      setHistory((prev) => ({
        past: [...prev.past, prev.present],
        present: [...prev.present, layer],
        future: [],
      }))
      setSelectedIds([layer.id])
    }
    img.src = src
  }, [])

  const addFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) return
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === "string") {
          const base = file.name?.replace(/\.[^.]+$/, "") || "Pasted image"
          addImageFromSource(reader.result, base)
        }
      }
      reader.readAsDataURL(file)
    },
    [addImageFromSource],
  )

  // Clipboard paste
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            addFile(file)
          }
        }
      }
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [addFile])

  const duplicateSelectedLayers = useCallback(() => {
    if (selectedIds.length === 0) return
    const selectedSet = new Set(selectedIds)

    setHistory((prev) => {
      const currentLayers = prev.present
      const newLayersToInsert: Layer[] = []
      const newSelectedIds: string[] = []

      currentLayers.forEach((l) => {
        if (selectedSet.has(l.id)) {
          const newId = createId()
          newSelectedIds.push(newId)
          const duplicated: Layer = {
            ...l,
            id: newId,
            name: l.name ? `${l.name} (Copy)` : "Layer (Copy)",
            x: Math.round(l.x + 20),
            y: Math.round(l.y + 20),
          }
          newLayersToInsert.push(duplicated)
        }
      })

      if (newLayersToInsert.length === 0) return prev

      setTimeout(() => setSelectedIds(newSelectedIds), 0)

      return {
        past: [...prev.past, prev.present],
        present: [...prev.present, ...newLayersToInsert],
        future: [],
      }
    })
  }, [selectedIds])

  // Keyboard Undo/Redo & Duplicate shortcuts
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return

      const isMac = typeof window !== "undefined" && /Mac|iPod|iPhone|iPad/.test(navigator.userAgent)
      const modifier = isMac ? e.metaKey : e.ctrlKey

      if (modifier && e.key.toLowerCase() === "d") {
        e.preventDefault()
        duplicateSelectedLayers()
        return
      }

      if (modifier && e.key.toLowerCase() === "z") {
        e.preventDefault()
        if (e.shiftKey) {
          redo()
        } else {
          undo()
        }
      } else if (!isMac && modifier && e.key.toLowerCase() === "y") {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [undo, redo, duplicateSelectedLayers])

  // Delete selected with keyboard
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return
      if ((e.key === "Delete" || e.key === "Backspace") && selectedIds.length > 0) {
        e.preventDefault()
        const toDelete = new Set(selectedIds)
        setHistory((prev) => ({
          past: [...prev.past, prev.present],
          present: prev.present.filter((l) => !toDelete.has(l.id)),
          future: [],
        }))
        setSelectedIds([])
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [selectedIds])

  function updateLayer(id: string, patch: Partial<Layer>) {
    setHistory((prev) => ({
      ...prev,
      present: prev.present.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }))
  }

  function deleteLayer(id: string) {
    const idsToDelete = selectedIds.includes(id) ? new Set(selectedIds) : new Set([id])
    setHistory((prev) => ({
      past: [...prev.past, prev.present],
      present: prev.present.filter((l) => !idsToDelete.has(l.id)),
      future: [],
    }))
    setSelectedIds((prev) => prev.filter((i) => !idsToDelete.has(i)))
  }

  function toggleVisible(id: string) {
    setHistory((prev) => ({
      past: [...prev.past, prev.present],
      present: prev.present.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)),
      future: [],
    }))
  }

  function moveLayer(id: string, dir: "up" | "down") {
    setHistory((prev) => {
      const idx = prev.present.findIndex((l) => l.id === id)
      if (idx === -1) return prev
      const target = dir === "up" ? idx + 1 : idx - 1
      if (target < 0 || target >= prev.present.length) return prev
      const next = [...prev.present]
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: [],
      }
    })
  }

  const handleDragStart = useCallback(() => {
    preDragLayersRef.current = history.present
  }, [history.present])

  const handleDragEnd = useCallback(() => {
    setHistory((prev) => ({
      past: [...prev.past, preDragLayersRef.current],
      present: prev.present,
      future: [],
    }))
  }, [])

  function zoomBy(delta: number) {
    setScale((s) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number((s + delta).toFixed(2)))))
  }

  function fitToView() {
    const vp = viewportRef.current
    if (!vp) return
    const pad = 64
    const fit = Math.min((vp.clientWidth - pad) / canvasWidth, (vp.clientHeight - pad) / canvasHeight)
    setScale(Number(Math.min(MAX_SCALE, Math.max(MIN_SCALE, fit)).toFixed(2)))
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setIsDragOver(false)
    const files = Array.from(e.dataTransfer.files)
    files.forEach(addFile)
  }

  return (
    <div className="flex h-full w-full flex-col bg-background">
      {/* Top bar */}
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-2 shrink-0">
          <h1 className="text-sm font-semibold text-foreground">Image Board</h1>
          <div className="relative" ref={canvasSizePopoverRef}>
            <button
              type="button"
              onClick={() => {
                setDraftWidth(String(canvasWidth))
                setDraftHeight(String(canvasHeight))
                setIsCanvasSizeOpen((prev) => !prev)
              }}
              className={cn(
                "flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2 py-1 text-xs font-mono font-medium text-foreground transition-colors hover:bg-accent cursor-pointer",
                isCanvasSizeOpen && "bg-accent ring-1 ring-ring"
              )}
              title="Change Canvas Size (Width × Height)"
              aria-label="Change Canvas Size"
            >
              <Scaling className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{canvasWidth} × {canvasHeight}</span>
              <ChevronDown className={cn("h-3 w-3 text-muted-foreground transition-transform", isCanvasSizeOpen && "rotate-180")} />
            </button>

            {isCanvasSizeOpen && (
              <div className="absolute top-full left-0 mt-1.5 z-50 w-72 max-h-[75vh] overflow-y-auto rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Canvas Size</span>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {MIN_CANVAS_SIZE}–{MAX_CANVAS_SIZE}px
                  </span>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    applyCanvasSize(Number(draftWidth), Number(draftHeight))
                  }}
                  className="mb-3 space-y-2"
                >
                  <div className="flex items-end gap-1.5">
                    <label className="flex-1 space-y-1">
                      <span className="text-[10px] font-mono uppercase text-muted-foreground">Width</span>
                      <input
                        type="number"
                        min={MIN_CANVAS_SIZE}
                        max={MAX_CANVAS_SIZE}
                        value={draftWidth}
                        onChange={(e) => setDraftWidth(e.target.value)}
                        className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs font-mono text-foreground outline-none focus:ring-1 focus:ring-ring"
                      />
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setDraftWidth(draftHeight)
                        setDraftHeight(draftWidth)
                      }}
                      title="Swap Width & Height"
                      aria-label="Swap Width and Height"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                    </Button>
                    <label className="flex-1 space-y-1">
                      <span className="text-[10px] font-mono uppercase text-muted-foreground">Height</span>
                      <input
                        type="number"
                        min={MIN_CANVAS_SIZE}
                        max={MAX_CANVAS_SIZE}
                        value={draftHeight}
                        onChange={(e) => setDraftHeight(e.target.value)}
                        className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs font-mono text-foreground outline-none focus:ring-1 focus:ring-ring"
                      />
                    </label>
                  </div>

                  <Button type="submit" size="sm" className="h-7 w-full text-xs">
                    Apply Size
                  </Button>
                </form>

                <div className="border-t border-border pt-2.5">
                  <div className="mb-1.5 text-[10px] font-mono uppercase text-muted-foreground">Presets</div>
                  <div className="grid grid-cols-2 gap-1">
                    {CANVAS_SIZE_PRESETS.map((preset) => {
                      const isActive = canvasWidth === preset.width && canvasHeight === preset.height
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => applyCanvasSize(preset.width, preset.height)}
                          className={cn(
                            "flex flex-col items-start rounded-md border px-2 py-1 text-left transition-colors cursor-pointer",
                            isActive
                              ? "border-selection bg-accent text-foreground"
                              : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground"
                          )}
                        >
                          <span className="text-[11px] font-medium text-foreground leading-tight">{preset.label}</span>
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {preset.width} × {preset.height}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {userGuidelines.length > 0 && (
                  <div className="mt-2.5 border-t border-border pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUserGuidelines([])
                        setIsCanvasSizeOpen(false)
                        showToast("All guides cleared")
                      }}
                      className="w-full rounded-md py-1 text-center text-[11px] font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                    >
                      Clear All Guides ({userGuidelines.length})
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => fileInputRef.current?.click()} title="Upload Image" aria-label="Upload Image">
            <Upload className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => addTextLayer()} title="Add Text Layer (Click or placed at top-left)" aria-label="Add Text">
            <Type className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7"
            onClick={handleExportCanvas}
            title={
              exportMode === "canvas"
                ? `Export full canvas (${exportWidth}×${exportHeight}) as PNG`
                : `Export top-left ${exportWidth}×${exportHeight} (${exportMode}) area as PNG`
            }
            aria-label="Export PNG"
          >
            <Download className="h-4 w-4" />
          </Button>
          <div className="hidden items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground lg:flex" title="Paste images with Ctrl/Cmd + V">
            <ClipboardPaste className="h-3.5 w-3.5" />
            <span className="text-[11px]">Paste (Cmd+V)</span>
          </div>

          <div className="flex items-center gap-0.5 rounded-md border border-border p-0.5">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-foreground"
              onClick={undo}
              disabled={history.past.length === 0}
              aria-label="Undo"
              title="Undo (Cmd+Z)"
            >
              <Undo2 className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-foreground"
              onClick={redo}
              disabled={history.future.length === 0}
              aria-label="Redo"
              title="Redo (Cmd+Shift+Z)"
            >
              <Redo2 className="h-4 w-4" />
            </Button>
          </div>

          {/* Tool Selector Group - Modern Segmented Control */}
          <div className="flex items-center gap-0.5 rounded-lg border border-border/80 bg-muted/50 p-0.5 shadow-2xs">
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-md transition-all",
                activeTool === "select" ? "bg-background text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setActiveTool("select")}
              aria-label="Select Tool"
              title="Select & Move Tool"
            >
              <MousePointer className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-md transition-all",
                activeTool === "rect-red" ? "bg-background text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setActiveTool("rect-red")}
              aria-label="Red Rectangle Tool"
              title="Red Rectangle Tool"
            >
              <Square className="h-4 w-4 text-red-500 fill-red-500/20" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-md transition-all",
                activeTool === "rect-green" ? "bg-background text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setActiveTool("rect-green")}
              aria-label="Green Rectangle Tool"
              title="Green Rectangle Tool"
            >
              <Square className="h-4 w-4 text-green-500 fill-green-500/20" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-md transition-all",
                activeTool === "rect-yellow" ? "bg-background text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setActiveTool("rect-yellow")}
              aria-label="Yellow Rectangle Tool"
              title="Yellow Rectangle Tool"
            >
              <Square className="h-4 w-4 text-yellow-500 fill-yellow-500/20" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-md transition-all",
                activeTool === "split" ? "bg-background text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setActiveTool("split")}
              aria-label="Split Image Tool"
              title="Split Image Tool"
            >
              <Scissors className="h-4 w-4 text-sky-500 fill-sky-500/20" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-md transition-all",
                activeTool === "text" ? "bg-background text-purple-600 shadow-xs font-semibold dark:text-purple-400" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setActiveTool("text")}
              aria-label="Text Tool"
              title="Text Tool (Click canvas to add text)"
            >
              <Type className="h-4 w-4 text-purple-500" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-md transition-all",
                activeTool === "blur" ? "bg-background text-indigo-600 shadow-xs font-semibold dark:text-indigo-400" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setActiveTool("blur")}
              aria-label="Blur Rectangle Tool"
              title="Rectangle Blur Tool (Drag on canvas to blur area)"
            >
              <Droplets className="h-4 w-4 text-indigo-400 fill-indigo-400/20" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-md transition-all",
                activeTool === "export-area" ? "bg-background text-cyan-600 shadow-xs font-semibold dark:text-cyan-400" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setActiveTool("export-area")}
              aria-label="Export Area Tool"
              title="Export Custom Area (Drag box on canvas to download cropped PNG)"
            >
              <Crop className="h-4 w-4 text-cyan-400" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-md transition-all",
                activeTool === "copy-area" ? "bg-background text-emerald-600 shadow-xs font-semibold dark:text-emerald-400" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setActiveTool("copy-area")}
              aria-label="Copy Area to Clipboard Tool"
              title="Copy Custom Area to Clipboard (Drag box on canvas to copy PNG to clipboard)"
            >
              <ClipboardCopy className="h-4 w-4 text-emerald-500" />
            </Button>
          </div>

          <div className="flex items-center gap-0.5 rounded-md border border-border p-0.5">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => zoomBy(-0.1)} aria-label="Zoom out" title="Zoom Out">
              <Minus className="h-4 w-4" />
            </Button>
            <span className="w-10 text-center text-xs tabular-nums text-foreground">
              {Math.round(scale * 100)}%
            </span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => zoomBy(0.1)} aria-label="Zoom in" title="Zoom In">
              <Plus className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={fitToView} aria-label="Fit to view" title="Fit to View">
              <Maximize className="h-4 w-4" />
            </Button>
          </div>

          {/* Canvas Background Color Picker */}
          <div className="flex items-center gap-1 rounded-md border border-border p-0.5" title="Change Canvas Background Color">
            <label className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded p-1 hover:bg-accent">
              <Palette className="h-4 w-4 text-muted-foreground" />
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
              />
            </label>
            <div
              className="h-3.5 w-3.5 shrink-0 rounded-full border border-border shadow-xs mr-1"
              style={{ backgroundColor: bgColor }}
            />
          </div>

          {/* Export Frame / Aspect Ratio Switcher */}
          <div className="flex items-center gap-0.5 rounded-md border border-border p-0.5" title="Export Area Size">
            <Button
              variant="ghost"
              size="sm"
              className={cn("h-7 px-1.5 text-xs font-semibold", exportMode === "16:9" ? "bg-accent text-foreground" : "text-muted-foreground")}
              onClick={() => handleToggleExportMode("16:9")}
              title="16:9 Landscape Export (1920×1080)"
            >
              16:9
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={cn("h-7 px-1.5 text-xs font-semibold", exportMode === "9:16" ? "bg-accent text-foreground" : "text-muted-foreground")}
              onClick={() => handleToggleExportMode("9:16")}
              title="9:16 Portrait Export (1080×1920)"
            >
              9:16
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={cn("h-7 px-1.5 text-xs font-semibold", exportMode === "canvas" ? "bg-accent text-foreground" : "text-muted-foreground")}
              onClick={() => handleToggleExportMode("canvas")}
              title={`Full Canvas Export (${canvasWidth}×${canvasHeight})`}
            >
              Full
            </Button>
          </div>

          {onToggleSplitDirection && viewMode === "split" && (
            <div className="flex items-center gap-0.5 rounded-md border border-border p-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-foreground"
                onClick={onToggleSplitDirection}
                aria-label={splitDirection === "horizontal" ? "Switch to vertical layout" : "Switch to horizontal layout"}
                title={splitDirection === "horizontal" ? "Switch to vertical layout" : "Switch to horizontal layout"}
              >
                {splitDirection === "horizontal" ? (
                  <Rows2 className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Columns2 className="h-4 w-4 text-muted-foreground" />
                )}
              </Button>
            </div>
          )}

          {onViewModeChange && (
            <div className="flex items-center gap-0.5 rounded-md border border-border p-0.5">
              <Button
                variant="ghost"
                size="icon"
                className={cn("h-7 w-7", viewMode === "canvas" ? "bg-accent text-foreground" : "text-muted-foreground")}
                onClick={() => onViewModeChange("canvas")}
                title="Image Board Only"
              >
                <ImageIcon className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className={cn("h-7 w-7", viewMode === "split" ? "bg-accent text-foreground" : "text-muted-foreground")}
                onClick={() => onViewModeChange("split")}
                title="Split View"
              >
                <Columns2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className={cn("h-7 w-7", viewMode === "notepad" ? "bg-accent text-foreground" : "text-muted-foreground")}
                onClick={() => onViewModeChange("notepad")}
                title="Note Only"
              >
                <FileText className="h-4 w-4" />
              </Button>
            </div>
          )}

          <Button
            variant="ghost"
            size="icon"
            className={cn("h-7 w-7", isLayersCollapsed ? "text-muted-foreground" : "bg-accent text-foreground")}
            onClick={() => setIsLayersCollapsed(!isLayersCollapsed)}
            title={isLayersCollapsed ? "Show Layers Section" : "Hide Layers Section"}
            aria-label="Toggle Layers Panel"
          >
            <Layers className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setHistory((prev) => ({
                past: [...prev.past, prev.present],
                present: [],
                future: [],
              }))
              setSelectedIds([])
            }}
            disabled={layers.length === 0}
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            title="Clear All Layers"
            aria-label="Clear All Layers"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </header>

      {/* Contextual Layer Properties Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border/80 bg-muted/30 px-3 py-1.5 text-xs backdrop-blur-sm">
          {selectedTextLayer && (
            <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-background/80 px-2 py-1 shadow-2xs">
              <div className="flex items-center gap-1 font-medium text-foreground shrink-0">
                <Type className="h-3.5 w-3.5 text-purple-500" />
                <span className="text-[11px]">Text</span>
              </div>

              {/* Text Content Input */}
              <input
                type="text"
                value={selectedTextLayer.text || ""}
                onChange={(e) => updateLayer(selectedTextLayer.id, { text: e.target.value })}
                placeholder="Edit text..."
                className="h-6 w-40 rounded border border-border bg-muted/20 px-2 text-xs text-foreground outline-none focus:ring-1 focus:ring-selection"
              />

              <div className="h-3.5 w-px bg-border/60 shrink-0" />

              {/* Font Size Input */}
              <div className="flex items-center gap-1" title="Font Size (px)">
                <span className="text-[10px] font-mono text-muted-foreground">Size</span>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={selectedTextLayer.fontSize ?? 48}
                  onChange={(e) => updateLayer(selectedTextLayer.id, { fontSize: Math.max(10, Math.min(300, Number(e.target.value) || 48)) })}
                  className="h-6 w-11 rounded border border-border bg-muted/20 text-center text-xs font-mono font-bold text-foreground outline-none"
                />
              </div>

              {/* Quick Font Size Presets */}
              <div className="hidden lg:flex items-center gap-0.5 shrink-0">
                {[24, 36, 48, 64, 96].map((size) => (
                  <button
                    key={size}
                    onClick={() => updateLayer(selectedTextLayer.id, { fontSize: size })}
                    className={cn(
                      "h-5 px-1.5 text-[10px] font-mono rounded transition-colors hover:bg-accent",
                      (selectedTextLayer.fontSize ?? 48) === size ? "bg-accent font-bold text-foreground shadow-2xs" : "text-muted-foreground"
                    )}
                  >
                    {size}
                  </button>
                ))}
              </div>

              <div className="h-3.5 w-px bg-border/60 shrink-0" />

              {/* Text Color Picker & Swatches */}
              <div className="flex items-center gap-1.5 shrink-0">
                <label className="relative flex h-5 w-5 cursor-pointer items-center justify-center rounded border border-border p-0.5 shadow-2xs hover:scale-105 transition-transform" title="Custom Text Color">
                  <div className="h-full w-full rounded-sm" style={{ backgroundColor: selectedTextLayer.color || "#000000" }} />
                  <input
                    type="color"
                    value={selectedTextLayer.color || "#000000"}
                    onChange={(e) => updateLayer(selectedTextLayer.id, { color: e.target.value })}
                    className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                  />
                </label>
                <div className="flex items-center gap-1">
                  {["#000000", "#ffffff", "#ef4444", "#22c55e", "#0ea5e9", "#eab308", "#8b5cf6"].map((hex) => (
                    <button
                      key={hex}
                      onClick={() => updateLayer(selectedTextLayer.id, { color: hex })}
                      className={cn(
                        "h-4 w-4 rounded-full border border-border/80 shadow-2xs transition-transform hover:scale-115",
                        (selectedTextLayer.color || "#000000") === hex && "ring-2 ring-selection ring-offset-1"
                      )}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {selectedBlurLayer && (
            <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-background/80 px-2 py-1 shadow-2xs">
              <div className="flex items-center gap-1 font-medium text-foreground shrink-0">
                <Droplets className="h-3.5 w-3.5 text-indigo-400" />
                <span className="text-[11px]">Blur</span>
              </div>

              {/* Modern Blur Intensity Slider */}
              <div className="flex items-center gap-2 shrink-0" title="Blur Intensity (px)">
                <input
                  type="range"
                  min={2}
                  max={60}
                  step={1}
                  value={selectedBlurLayer.blurAmount ?? 16}
                  onChange={(e) => updateLayer(selectedBlurLayer.id, { blurAmount: Number(e.target.value) })}
                  className="modern-slider w-20"
                />
                <div className="flex items-center rounded border border-border bg-muted/20 px-1 py-0.5">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={selectedBlurLayer.blurAmount ?? 16}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(100, Number(e.target.value) || 16))
                      updateLayer(selectedBlurLayer.id, { blurAmount: val })
                    }}
                    className="h-4 w-7 text-center text-[11px] font-mono font-bold bg-transparent text-foreground outline-none"
                  />
                  <span className="text-[10px] font-mono text-muted-foreground">px</span>
                </div>
              </div>

              {/* Blur Quick Presets */}
              <div className="hidden sm:flex items-center gap-0.5 shrink-0">
                {[8, 16, 24, 40].map((amount) => (
                  <button
                    key={amount}
                    onClick={() => updateLayer(selectedBlurLayer.id, { blurAmount: amount })}
                    className={cn(
                      "h-5 px-1.5 text-[10px] font-mono rounded transition-colors hover:bg-accent",
                      (selectedBlurLayer.blurAmount ?? 16) === amount ? "bg-accent font-bold text-foreground shadow-2xs" : "text-muted-foreground"
                    )}
                  >
                    {amount}px
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Rotation Controls Card */}
          <div className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-background/80 px-2 py-1 shadow-2xs shrink-0">
            <span className="text-[10px] font-mono text-muted-foreground">Rotate</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 rounded text-muted-foreground hover:text-foreground"
              onClick={() => {
                selectedIds.forEach((id) => {
                  const l = layers.find((item) => item.id === id)
                  if (l) {
                    updateLayer(id, { rotation: ((l.rotation || 0) - 90 + 360) % 360 })
                  }
                })
              }}
              title="Rotate 90° Counter-Clockwise"
              aria-label="Rotate -90 deg"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 rounded text-muted-foreground hover:text-foreground"
              onClick={() => {
                selectedIds.forEach((id) => {
                  const l = layers.find((item) => item.id === id)
                  if (l) {
                    updateLayer(id, { rotation: ((l.rotation || 0) + 90) % 360 })
                  }
                })
              }}
              title="Rotate 90° Clockwise"
              aria-label="Rotate +90 deg"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </Button>

            {selectedIds.length === 1 && (() => {
              const selLayer = layers.find((l) => l.id === selectedIds[0])
              if (!selLayer) return null
              return (
                <div className="flex items-center rounded border border-border bg-muted/20 px-1 py-0.5" title="Exact rotation angle (degrees)">
                  <input
                    type="number"
                    min={0}
                    max={360}
                    value={selLayer.rotation || 0}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0
                      updateLayer(selLayer.id, { rotation: ((val % 360) + 360) % 360 })
                    }}
                    className="h-4 w-8 text-center text-[11px] font-mono font-bold bg-transparent text-foreground outline-none"
                  />
                  <span className="text-[10px] text-muted-foreground">°</span>
                </div>
              )
            })()}
          </div>

          {/* Opacity Controls Card */}
          <div className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-background/80 px-2 py-1 shadow-2xs shrink-0" title="Opacity (0% - 100%)">
            <span className="text-[10px] font-mono text-muted-foreground">Opacity</span>
            {selectedIds.length === 1 && (() => {
              const selLayer = layers.find((l) => l.id === selectedIds[0])
              if (!selLayer) return null
              const currentOpacity = Math.round((selLayer.opacity ?? 1) * 100)
              return (
                <>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={currentOpacity}
                    onChange={(e) => updateLayer(selLayer.id, { opacity: Number(e.target.value) / 100 })}
                    className="modern-slider w-16"
                  />
                  <div className="flex items-center rounded border border-border bg-muted/20 px-1 py-0.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={currentOpacity}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(100, Number(e.target.value) || 0))
                        updateLayer(selLayer.id, { opacity: val / 100 })
                      }}
                      className="h-4 w-7 text-center text-[11px] font-mono font-bold bg-transparent text-foreground outline-none"
                    />
                    <span className="text-[10px] text-muted-foreground">%</span>
                  </div>
                </>
              )
            })()}
            {selectedIds.length > 1 && (
              <div className="flex items-center gap-0.5">
                {[25, 50, 75, 100].map((percent) => (
                  <button
                    key={percent}
                    onClick={() => {
                      selectedIds.forEach((id) => updateLayer(id, { opacity: percent / 100 }))
                    }}
                    className="h-5 px-1.5 text-[10px] font-mono rounded border border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    {percent}%
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Action Buttons: Duplicate & Export Selection */}
          <div className="flex items-center gap-1 shrink-0 ml-auto">
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 gap-1 text-xs shadow-2xs hover:bg-accent"
              onClick={duplicateSelectedLayers}
              title="Duplicate Selected Layer(s) (Cmd+D / Ctrl+D)"
            >
              <Copy className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Duplicate</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 gap-1 text-xs border-cyan-500/40 text-cyan-700 dark:text-cyan-300 shadow-2xs hover:bg-cyan-500/10"
              onClick={() => handleExportSelectedLayers()}
              title="Export bounding area of selected layer(s) as PNG"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export Selection</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 gap-1 text-xs border-emerald-500/40 text-emerald-700 dark:text-emerald-300 shadow-2xs hover:bg-emerald-500/10"
              onClick={() => handleExportSelectedLayers({ copyToClipboard: true })}
              title="Copy bounding area of selected layer(s) to Clipboard"
            >
              <ClipboardCopy className="h-3.5 w-3.5 text-emerald-500" />
              <span className="hidden sm:inline">Copy Selection</span>
            </Button>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Canvas viewport */}
        <main
          ref={viewportRef}
          className="relative flex-1 overflow-auto bg-canvas p-6"
          onPointerDown={() => setSelectedIds([])}
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragOver(true)
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={onDrop}
        >
          <div style={{ width: canvasWidth * scale + 24, height: canvasHeight * scale + 24, position: "relative" }}>
            <CanvasRuler
              scale={scale}
              canvasWidth={canvasWidth}
              canvasHeight={canvasHeight}
              onStartDragGuideline={handleStartDragGuideline}
            />
            <div
              ref={canvasRef}
              className={cn(
                "absolute top-[24px] left-[24px] origin-top-left shadow-sm ring-1 ring-border",
                activeTool !== "select" ? "cursor-crosshair" : "cursor-default",
              )}
              style={{
                width: canvasWidth,
                height: canvasHeight,
                transform: `scale(${scale})`,
                backgroundColor: bgColor,
              }}
              onPointerDown={handleCanvasPointerDown}
            >
              <div className={cn(activeTool !== "select" && "pointer-events-none")}>
                {layers.map((layer) => (
                  <CanvasLayer
                    key={layer.id}
                    layer={layer}
                    selected={selectedIds.includes(layer.id)}
                    scale={scale}
                    canvasWidth={canvasWidth}
                    canvasHeight={canvasHeight}
                    others={layers.filter((l) => l.id !== layer.id)}
                    allLayers={layers}
                    selectedIds={selectedIds}
                    userGuidelines={userGuidelines}
                    onSelect={handleSelectLayer}
                    onChange={updateLayer}
                    onBatchChange={handleBatchChange}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                    onGuides={setGuides}
                  />
                ))}
              </div>

              {/* User Created Figma Guidelines */}
              {userGuidelines.map((g) => {
                const hitSize = Math.max(8, Math.round(10 / scale))
                const lineThickness = Math.max(1, 1.5 / scale)
                return (
                  <div
                    key={g.id}
                    className={cn(
                      "absolute z-40 touch-none select-none group flex items-center justify-center",
                      activeTool !== "select" && "pointer-events-none",
                      g.type === "horizontal"
                        ? "left-0 w-full cursor-ns-resize"
                        : "top-0 h-full cursor-ew-resize"
                    )}
                    style={
                      g.type === "horizontal"
                        ? { top: g.position - hitSize / 2, height: hitSize }
                        : { left: g.position - hitSize / 2, width: hitSize }
                    }
                    onPointerDown={(e) => handleDragGuideline(g.id, g.type, e)}
                  >
                    <div
                      className={cn(
                        "pointer-events-none transition-colors",
                        g.type === "horizontal"
                          ? "w-full border-t border-dashed border-cyan-400 group-hover:border-cyan-300"
                          : "h-full border-l border-dashed border-cyan-400 group-hover:border-cyan-300"
                      )}
                      style={
                        g.type === "horizontal"
                          ? { borderTopWidth: lineThickness }
                          : { borderLeftWidth: lineThickness }
                      }
                    />
                    <div
                      className={cn(
                        "absolute bg-slate-900/95 text-cyan-300 border border-cyan-400/50 text-xs font-mono font-bold px-2 py-0.5 rounded-md shadow-lg pointer-events-none whitespace-nowrap transition-opacity",
                        draggingGuidelineId === g.id ? "opacity-100 z-50 ring-2 ring-cyan-400" : "opacity-0 group-hover:opacity-100"
                      )}
                      style={
                        g.type === "horizontal"
                          ? {
                              left: 16 / scale,
                              top: 0,
                              transform: `translateY(-100%) scale(${1 / scale})`,
                              transformOrigin: "bottom left",
                            }
                          : {
                              top: 16 / scale,
                              left: hitSize,
                              transform: `scale(${1 / scale})`,
                              transformOrigin: "top left",
                            }
                      }
                    >
                      {g.type === "horizontal" ? `Y: ${g.position}px` : `X: ${g.position}px`}
                    </div>
                  </div>
                )
              })}

              {/* Drawing Rectangle Preview */}
              <div
                ref={drawingPreviewRef}
                className="absolute border-dashed pointer-events-none z-50"
                style={{
                  display: "none",
                  borderWidth: 5,
                  backgroundColor: "transparent",
                }}
              />

              {/* Alignment guide lines */}
              {guides.x.map((gx, i) => (
                <div
                  key={`gx-${i}`}
                  className="pointer-events-none absolute top-0 bg-selection"
                  style={{ left: gx, width: 1 / scale, height: canvasHeight }}
                />
              ))}
              {guides.y.map((gy, i) => (
                <div
                  key={`gy-${i}`}
                  className="pointer-events-none absolute left-0 bg-selection"
                  style={{ top: gy, height: 1 / scale, width: canvasWidth }}
                />
              ))}
            </div>
          </div>

          {isDragOver && (
            <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-lg border-2 border-dashed border-selection bg-background/60">
              <p className="text-sm font-medium text-foreground">Drop images to add</p>
            </div>
          )}
        </main>

        {/* Layers sidebar */}
        {!isLayersCollapsed && (
          <aside className="w-72 shrink-0 border-l border-border bg-sidebar">
            <LayersPanel
              layers={layers}
              selectedId={selectedId}
              selectedIds={selectedIds}
              onSelect={handleSelectLayer}
              onToggleVisible={toggleVisible}
              onDelete={deleteLayer}
              onMove={moveLayer}
              onToggleCollapse={() => setIsLayersCollapsed(true)}
            />
          </aside>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          Array.from(e.target.files ?? []).forEach(addFile)
          e.target.value = ""
        }}
      />

      {/* Toast Notification Floating Pill */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full border border-emerald-500/40 bg-background/95 px-4 py-2 text-xs font-semibold text-foreground shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-top-3 duration-200">
          <Check className="h-4 w-4 text-emerald-500" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  )
}
