#!/usr/bin/env node
// Generate app icons for Tauri (32x32 and 128x128 PNG)
// Design: Envelope with budget symbol, using brand color #38BDF8 (sky-500)

import { createCanvas } from 'canvas'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ICONS_DIR = join(__dirname, '..', 'src-tauri', 'icons')
mkdirSync(ICONS_DIR, { recursive: true })

// Brand colors
const BRAND_BLUE = '#38BDF8' // sky-500 - primary accent
const BRAND_DARK = '#0F172A' // slate-950 ~ ink-900
const WHITE = '#FFFFFF'
const _BG_DARK = '#0B1120' // dark mode background

function drawIcon(canvas, size) {
  const ctx = canvas.getContext('2d')
  const cx = size / 2
  const cy = size / 2
  const scale = size / 128 // base design at 128px

  // Clear with transparent background
  ctx.clearRect(0, 0, size, size)

  // Draw a rounded square background (like app icon shape)
  const bgPadding = Math.max(2, Math.round(8 * scale))
  const bgSize = size - bgPadding * 2
  const bgRadius = Math.max(4, Math.round(16 * scale))

  // Background - use brand blue with subtle gradient
  const gradient = ctx.createLinearGradient(0, 0, 0, size)
  gradient.addColorStop(0, BRAND_BLUE)
  gradient.addColorStop(1, '#0EA5E9') // sky-500 slightly darker

  ctx.beginPath()
  roundRect(ctx, bgPadding, bgPadding, bgSize, bgSize, bgRadius)
  ctx.fillStyle = gradient
  ctx.fill()

  // Envelope body
  const envWidth = Math.round(64 * scale)
  const envHeight = Math.round(44 * scale)
  const envX = cx - envWidth / 2
  const envY = cy - envHeight / 2 + Math.round(4 * scale)
  const envRadius = Math.max(2, Math.round(4 * scale))

  // Envelope shadow
  ctx.beginPath()
  roundRect(
    ctx,
    envX + Math.round(2 * scale),
    envY + Math.round(3 * scale),
    envWidth,
    envHeight,
    envRadius,
  )
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)'
  ctx.fill()

  // Envelope main body (white)
  ctx.beginPath()
  roundRect(ctx, envX, envY, envWidth, envHeight, envRadius)
  ctx.fillStyle = WHITE
  ctx.fill()

  // Envelope flap (top triangle)
  const flapHeight = Math.round(22 * scale)
  ctx.beginPath()
  ctx.moveTo(envX, envY)
  ctx.lineTo(cx, envY - flapHeight)
  ctx.lineTo(envX + envWidth, envY)
  ctx.closePath()
  ctx.fillStyle = '#F1F5F9' // slate-100
  ctx.fill()

  // Flap highlight
  ctx.beginPath()
  ctx.moveTo(envX, envY)
  ctx.lineTo(cx, envY - flapHeight)
  ctx.lineTo(envX + envWidth * 0.5, envY)
  ctx.closePath()
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()

  // Budget symbol inside envelope: currency sign with lines
  const _symbolSize = Math.round(28 * scale)
  const symbolX = cx
  const symbolY = cy + Math.round(4 * scale)

  // Draw a stylized "B" for Budget or currency symbol
  // Let's do a currency symbol with two horizontal lines (like ¥ or € style)
  const barWidth = Math.round(20 * scale)
  const barHeight = Math.max(2, Math.round(3 * scale))
  const barGap = Math.round(6 * scale)

  // Top bar
  ctx.fillStyle = BRAND_DARK
  ctx.fillRect(
    symbolX - barWidth / 2,
    symbolY - barGap - barHeight,
    barWidth,
    barHeight,
  )

  // Bottom bar
  ctx.fillRect(symbolX - barWidth / 2, symbolY + barGap, barWidth, barHeight)

  // Vertical stem connecting them
  const stemWidth = Math.max(2, Math.round(2.5 * scale))
  ctx.fillRect(
    symbolX - stemWidth / 2,
    symbolY - barGap - barHeight,
    stemWidth,
    barGap * 2 + barHeight * 2,
  )

  // Small accent dot on top-right of envelope (like a notification/badge)
  const dotSize = Math.max(4, Math.round(8 * scale))
  ctx.beginPath()
  ctx.arc(
    envX + envWidth - dotSize / 2,
    envY + dotSize / 2,
    dotSize / 2,
    0,
    Math.PI * 2,
  )
  ctx.fillStyle = '#FB7185' // rose-500 (negative/expense color)
  ctx.fill()

  // White ring around dot
  ctx.beginPath()
  ctx.arc(
    envX + envWidth - dotSize / 2,
    envY + dotSize / 2,
    dotSize / 2 + Math.round(1 * scale),
    0,
    Math.PI * 2,
  )
  ctx.strokeStyle = WHITE
  ctx.lineWidth = Math.max(1, Math.round(1.5 * scale))
  ctx.stroke()
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

// Generate 32x32
const canvas32 = createCanvas(32, 32)
drawIcon(canvas32, 32)
writeFileSync(join(ICONS_DIR, '32x32.png'), canvas32.toBuffer('image/png'))
console.log('Generated 32x32.png')

// Generate 128x128
const canvas128 = createCanvas(128, 128)
drawIcon(canvas128, 128)
writeFileSync(join(ICONS_DIR, '128x128.png'), canvas128.toBuffer('image/png'))
console.log('Generated 128x128.png')

console.log('Icons generated successfully!')
