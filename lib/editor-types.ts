export const CANVAS_SIZE = 2000
export const DEFAULT_CANVAS_WIDTH = 2000
export const DEFAULT_CANVAS_HEIGHT = 2000
export const MIN_CANVAS_SIZE = 100
export const MAX_CANVAS_SIZE = 8000

export interface Layer {
  id: string
  src: string
  name: string
  x: number
  y: number
  width: number
  height: number
  naturalWidth: number
  naturalHeight: number
  visible: boolean
  type?: "image" | "text" | "blur"
  text?: string
  fontSize?: number
  color?: string
  rotation?: number
  opacity?: number
  blurAmount?: number
}

export function createId(): string {
  return Math.random().toString(36).slice(2, 10)
}
