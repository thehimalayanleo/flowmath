// FlowMath launch film renderer.
//
// Pure AppKit + CoreGraphics (+ AVFoundation for H.264 muxing, ImageIO for stills).
// No external dependencies.
//
//   swift demo/render_launch_video.swift <outDir> [--frames]
//
// Writes:
//   <outDir>/flowmath_launch_1920x1080.mp4   20 s, 24 fps, 480 frames
//   <outDir>/poster_01.png ... poster_04.png
//   <outDir>/frames/frame_0001.png ...       only with --frames

import AppKit
import AVFoundation
import CoreGraphics
import CoreVideo
import Foundation
import ImageIO

// MARK: - Constants

let W = 1920
let H = 1080
let FPS: Int32 = 24
let DURATION: CGFloat = 20
let FRAME_COUNT = 480
/// Everything is designed in a 1280 x 720 space and scaled up.
let S: CGFloat = CGFloat(W) / 1280
let DW: CGFloat = 1280
let DH: CGFloat = 720
let PAD: CGFloat = 56

struct Hex {
    let r: CGFloat, g: CGFloat, b: CGFloat
    init(_ v: UInt32) {
        r = CGFloat((v >> 16) & 0xff) / 255
        g = CGFloat((v >> 8) & 0xff) / 255
        b = CGFloat(v & 0xff) / 255
    }
    func cg(_ a: CGFloat = 1) -> CGColor { CGColor(srgbRed: r, green: g, blue: b, alpha: a) }
    func ns(_ a: CGFloat = 1) -> NSColor { NSColor(srgbRed: r, green: g, blue: b, alpha: a) }
}

enum P {
    static let bg = Hex(0x0a0b0d)
    static let surface = Hex(0x111318)
    static let surfaceHi = Hex(0x171a21)
    static let rule = Hex(0x262a32)
    static let paper = Hex(0xf1ece2)
    static let paperDim = Hex(0xb8b2a5)
    static let paperMute = Hex(0x7f7a70)
    static let brass = Hex(0xd9ad5f)
    static let amber = Hex(0xe8bd4a)
    static let verdigris = Hex(0x5fc79d)
    static let vermilion = Hex(0xe8604a)
    static let iris = Hex(0xa99cf2)
}

struct Scene {
    let start: CGFloat
    let end: CGFloat
    let chapter: String
}

let SCENES: [Scene] = [
    Scene(start: 0, end: 4.0, chapter: "INTRODUCING"),
    Scene(start: 4.0, end: 9.5, chapter: "DEAD-END HUNT"),
    Scene(start: 9.5, end: 15.5, chapter: "MATHLIB, LIVE"),
    Scene(start: 15.5, end: 20.0, chapter: "FLOWMATH"),
]

// MARK: - Easing (cubic-bezier, CSS semantics)

struct Bezier {
    let ax: CGFloat, bx: CGFloat, cx: CGFloat
    let ay: CGFloat, by: CGFloat, cy: CGFloat

    init(_ x1: CGFloat, _ y1: CGFloat, _ x2: CGFloat, _ y2: CGFloat) {
        cx = 3 * x1
        bx = 3 * (x2 - x1) - cx
        ax = 1 - cx - bx
        cy = 3 * y1
        by = 3 * (y2 - y1) - cy
        ay = 1 - cy - by
    }

    private func sx(_ t: CGFloat) -> CGFloat { ((ax * t + bx) * t + cx) * t }
    private func sy(_ t: CGFloat) -> CGFloat { ((ay * t + by) * t + cy) * t }
    private func dx(_ t: CGFloat) -> CGFloat { (3 * ax * t + 2 * bx) * t + cx }

    func callAsFunction(_ x: CGFloat) -> CGFloat {
        if x <= 0 { return 0 }
        if x >= 1 { return 1 }
        var t = x
        for _ in 0..<8 {
            let err = sx(t) - x
            if abs(err) < 1e-5 { return sy(t) }
            let d = dx(t)
            if abs(d) < 1e-6 { break }
            t -= err / d
        }
        var lo: CGFloat = 0
        var hi: CGFloat = 1
        t = x
        for _ in 0..<30 {
            let v = sx(t)
            if abs(v - x) < 1e-5 { break }
            if v < x { lo = t } else { hi = t }
            t = (lo + hi) / 2
        }
        return sy(t)
    }
}

let easeOut = Bezier(0.16, 1, 0.3, 1)
let easeInOut = Bezier(0.65, 0, 0.35, 1)
let easeIn = Bezier(0.55, 0, 1, 0.45)
let easeBack = Bezier(0.34, 1.4, 0.64, 1)

func clamp01(_ v: CGFloat) -> CGFloat { v < 0 ? 0 : (v > 1 ? 1 : v) }
func lerp(_ a: CGFloat, _ b: CGFloat, _ p: CGFloat) -> CGFloat { a + (b - a) * p }
func win(_ t: CGFloat, _ start: CGFloat, _ dur: CGFloat) -> CGFloat { clamp01((t - start) / dur) }

// MARK: - Fonts (Instrument Serif / JetBrains Mono if installed, else New York / SF Mono)

var fontCache: [String: NSFont] = [:]

func cached(_ key: String, _ make: () -> NSFont) -> NSFont {
    if let f = fontCache[key] { return f }
    let f = make()
    fontCache[key] = f
    return f
}

func serifDescriptor(_ size: CGFloat) -> NSFontDescriptor? {
    NSFont.systemFont(ofSize: size).fontDescriptor.withDesign(.serif)
}

/// Upright display serif (wordmark).
func wordmark(_ size: CGFloat) -> NSFont {
    cached("wordmark-\(size)") {
        if let f = NSFont(name: "InstrumentSerif-Regular", size: size) { return f }
        if let d = serifDescriptor(size), let f = NSFont(descriptor: d, size: size) { return f }
        return NSFont(name: "Georgia", size: size) ?? NSFont.systemFont(ofSize: size)
    }
}

/// Italic display serif (taglines).
func display(_ size: CGFloat) -> NSFont {
    cached("display-\(size)") {
        if let f = NSFont(name: "InstrumentSerif-Italic", size: size) { return f }
        if let d = serifDescriptor(size), let f = NSFont(descriptor: d.withSymbolicTraits(.italic), size: size) {
            return f
        }
        return NSFont(name: "Georgia-Italic", size: size) ?? NSFont.systemFont(ofSize: size)
    }
}

func body(_ size: CGFloat, italic: Bool = false) -> NSFont {
    cached("body-\(size)-\(italic)") {
        if let d = serifDescriptor(size) {
            let dd = italic ? d.withSymbolicTraits(.italic) : d
            if let f = NSFont(descriptor: dd, size: size) { return f }
        }
        return NSFont(name: italic ? "Georgia-Italic" : "Georgia", size: size) ?? NSFont.systemFont(ofSize: size)
    }
}

func mono(_ size: CGFloat, bold: Bool = false) -> NSFont {
    cached("mono-\(size)-\(bold)") {
        if let f = NSFont(name: bold ? "JetBrainsMono-SemiBold" : "JetBrainsMono-Regular", size: size) { return f }
        return NSFont.monospacedSystemFont(ofSize: size, weight: bold ? .semibold : .regular)
    }
}

// MARK: - Drawing state + helpers

var ctx: CGContext! = nil
var curAlpha: CGFloat = 1

func withAlpha(_ a: CGFloat, _ body: () -> Void) {
    if a <= 0.001 { return }
    let prev = curAlpha
    curAlpha = prev * min(1, a)
    ctx.saveGState()
    ctx.setAlpha(curAlpha)
    body()
    ctx.restoreGState()
    curAlpha = prev
}

func withState(_ body: () -> Void) {
    ctx.saveGState()
    body()
    ctx.restoreGState()
}

enum Align { case left, center, right }

func attributed(_ s: String, _ font: NSFont, _ color: Hex, _ a: CGFloat = 1, kern: CGFloat = 0) -> NSAttributedString {
    NSAttributedString(string: s, attributes: [
        .font: font,
        .foregroundColor: color.ns(a),
        .kern: kern,
    ])
}

func measure(_ s: String, _ font: NSFont, kern: CGFloat = 0) -> CGFloat {
    attributed(s, font, P.paper, kern: kern).size().width
}

/// Draws text with its baseline at y. Returns the width.
@discardableResult
func text(_ s: String, _ x: CGFloat, _ y: CGFloat, _ font: NSFont, _ color: Hex,
          alpha: CGFloat = 1, kern: CGFloat = 0, align: Align = .left) -> CGFloat {
    drawAttr(attributed(s, font, color, alpha, kern: kern), x, y, font, align: align)
}

@discardableResult
func drawAttr(_ a: NSAttributedString, _ x: CGFloat, _ y: CGFloat, _ font: NSFont, align: Align = .left) -> CGFloat {
    let w = a.size().width
    var ox = x
    switch align {
    case .left: break
    case .center: ox = x - w / 2
    case .right: ox = x - w
    }
    a.draw(at: NSPoint(x: ox, y: y - font.ascender))
    return w
}

func roundRect(_ r: CGRect, _ radius: CGFloat) -> CGPath {
    let rr = max(0, min(radius, r.width / 2, r.height / 2))
    return CGPath(roundedRect: r, cornerWidth: rr, cornerHeight: rr, transform: nil)
}

func fillRR(_ r: CGRect, _ radius: CGFloat, _ color: CGColor) {
    ctx.addPath(roundRect(r, radius))
    ctx.setFillColor(color)
    ctx.fillPath()
}

func strokeRR(_ r: CGRect, _ radius: CGFloat, _ color: CGColor, _ lw: CGFloat) {
    ctx.addPath(roundRect(r, radius))
    ctx.setStrokeColor(color)
    ctx.setLineWidth(lw)
    ctx.strokePath()
}

func circle(_ c: CGPoint, _ r: CGFloat, fill: CGColor? = nil, stroke: CGColor? = nil, lw: CGFloat = 1) {
    let rect = CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)
    if let f = fill {
        ctx.setFillColor(f)
        ctx.fillEllipse(in: rect)
    }
    if let s = stroke {
        ctx.setStrokeColor(s)
        ctx.setLineWidth(lw)
        ctx.strokeEllipse(in: rect)
    }
}

func line(_ a: CGPoint, _ b: CGPoint, _ color: CGColor, _ lw: CGFloat, round: Bool = true) {
    ctx.setStrokeColor(color)
    ctx.setLineWidth(lw)
    ctx.setLineCap(round ? .round : .butt)
    ctx.move(to: a)
    ctx.addLine(to: b)
    ctx.strokePath()
}

func arc(_ c: CGPoint, _ r: CGFloat, _ a0: CGFloat, _ a1: CGFloat, _ color: CGColor, _ lw: CGFloat) {
    ctx.setStrokeColor(color)
    ctx.setLineWidth(lw)
    ctx.setLineCap(.round)
    ctx.addArc(center: c, radius: r, startAngle: a0, endAngle: a1, clockwise: false)
    ctx.strokePath()
}

func glow(_ color: Hex, _ blur: CGFloat, _ a: CGFloat = 0.8) {
    ctx.setShadow(offset: .zero, blur: min(blur, 14) * S, color: color.cg(a))
}

/// Progress ring from 12 o'clock.
func ring(_ c: CGPoint, _ r: CGFloat, _ lw: CGFloat, _ frac: CGFloat, _ color: Hex, track: CGColor?) {
    if let tr = track {
        ctx.setStrokeColor(tr)
        ctx.setLineWidth(lw)
        ctx.strokeEllipse(in: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2))
    }
    let f = clamp01(frac)
    if f > 0.001 {
        let a0 = -CGFloat.pi / 2
        arc(c, r, a0, a0 + 2 * .pi * f, color.cg(), lw)
    }
}

func spinner(_ c: CGPoint, _ r: CGFloat, _ t: CGFloat, _ color: Hex) {
    withState {
        ctx.translateBy(x: c.x, y: c.y)
        ctx.rotate(by: t * 7)
        ring(.zero, r, 2, 0.28, color, track: P.paper.cg(0.1))
    }
}

func check(_ c: CGPoint, _ s: CGFloat, _ p: CGFloat, _ color: Hex, _ lw: CGFloat) {
    let p0 = CGPoint(x: c.x - s * 0.5, y: c.y + s * 0.02)
    let p1 = CGPoint(x: c.x - s * 0.14, y: c.y + s * 0.36)
    let p2 = CGPoint(x: c.x + s * 0.55, y: c.y - s * 0.4)
    let l1 = hypot(p1.x - p0.x, p1.y - p0.y)
    let l2 = hypot(p2.x - p1.x, p2.y - p1.y)
    let d = clamp01(p) * (l1 + l2)
    if d <= 0 { return }
    ctx.setStrokeColor(color.cg())
    ctx.setLineWidth(lw)
    ctx.setLineCap(.round)
    ctx.setLineJoin(.round)
    ctx.move(to: p0)
    if d <= l1 {
        let q = d / l1
        ctx.addLine(to: CGPoint(x: lerp(p0.x, p1.x, q), y: lerp(p0.y, p1.y, q)))
    } else {
        ctx.addLine(to: p1)
        let q = (d - l1) / l2
        ctx.addLine(to: CGPoint(x: lerp(p1.x, p2.x, q), y: lerp(p1.y, p2.y, q)))
    }
    ctx.strokePath()
}

func cross(_ c: CGPoint, _ s: CGFloat, _ p: CGFloat, _ color: Hex, _ lw: CGFloat) {
    let a = clamp01(p * 2)
    let b = clamp01(p * 2 - 1)
    if a > 0 {
        line(CGPoint(x: c.x - s, y: c.y - s), CGPoint(x: c.x - s + 2 * s * a, y: c.y - s + 2 * s * a), color.cg(), lw)
    }
    if b > 0 {
        line(CGPoint(x: c.x + s, y: c.y - s), CGPoint(x: c.x + s - 2 * s * b, y: c.y - s + 2 * s * b), color.cg(), lw)
    }
}

func padlock(_ c: CGPoint, _ s: CGFloat, _ color: Hex, hole: Hex) {
    let bodyR = CGRect(x: c.x - s * 0.55, y: c.y - s * 0.1, width: s * 1.1, height: s * 0.85)
    fillRR(bodyR, s * 0.16, color.cg())
    ctx.setStrokeColor(color.cg())
    ctx.setLineWidth(s * 0.18)
    ctx.setLineCap(.round)
    ctx.addArc(center: CGPoint(x: c.x, y: c.y - s * 0.12), radius: s * 0.34,
               startAngle: .pi, endAngle: 0, clockwise: false)
    ctx.strokePath()
    circle(CGPoint(x: c.x, y: c.y + s * 0.3), s * 0.1, fill: hole.cg())
}

/// Pill badge centered vertically on cy. Returns width.
@discardableResult
func badge(_ label: String, _ x: CGFloat, _ cy: CGFloat, _ color: Hex,
           alignRight: Bool = false, scale: CGFloat = 1, size: CGFloat = 10.5, filled: Bool = false) -> CGFloat {
    let f = mono(size, bold: true)
    let tw = measure(label, f, kern: 1.2)
    let bw = tw + 22
    let bh = size + 13
    let bx = alignRight ? x - bw : x
    withState {
        ctx.translateBy(x: bx + bw / 2, y: cy)
        ctx.scaleBy(x: scale, y: scale)
        let r = CGRect(x: -bw / 2, y: -bh / 2, width: bw, height: bh)
        fillRR(r, bh / 2, filled ? color.cg() : color.cg(0.13))
        strokeRR(r, bh / 2, color.cg(0.85), 1.1)
        text(label, 0, size * 0.36, f, filled ? P.bg : color, kern: 1.2, align: .center)
    }
    return bw
}

func logoMark(_ c: CGPoint, _ r: CGFloat, _ p: CGFloat, _ lw: CGFloat) {
    let sweep = CGFloat.pi * 1.65 * easeInOut(clamp01(p * 1.3))
    let a0 = -CGFloat.pi * 0.35
    if sweep > 0.01 {
        arc(c, r, a0, a0 + sweep, P.brass.cg(), lw)
    }
    if sweep > 0.2 {
        let ae = a0 + sweep
        let ex = c.x + cos(ae) * r
        let ey = c.y + sin(ae) * r
        let tx = -sin(ae)
        let ty = cos(ae)
        let hs = r * 0.42
        ctx.setStrokeColor(P.brass.cg())
        ctx.setLineWidth(lw)
        ctx.setLineCap(.round)
        ctx.setLineJoin(.round)
        ctx.move(to: CGPoint(x: ex + tx * hs * 0.2 - cos(ae) * hs * 0.55, y: ey + ty * hs * 0.2 - sin(ae) * hs * 0.55))
        ctx.addLine(to: CGPoint(x: ex + tx * hs * 0.75, y: ey + ty * hs * 0.75))
        ctx.addLine(to: CGPoint(x: ex + tx * hs * 0.2 + cos(ae) * hs * 0.55, y: ey + ty * hs * 0.2 + sin(ae) * hs * 0.55))
        ctx.strokePath()
    }
    check(c, r * 0.62, clamp01(p * 1.6 - 0.6), P.verdigris, lw)
}

func radial(_ c: CGPoint, _ r: CGFloat, _ stops: [(Hex, CGFloat, CGFloat)]) {
    let colors = stops.map { $0.0.cg($0.1) } as CFArray
    let locs = stops.map { $0.2 }
    guard let g = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: colors, locations: locs) else { return }
    ctx.drawRadialGradient(g, startCenter: c, startRadius: 0, endCenter: c, endRadius: r, options: [.drawsAfterEndLocation])
}

/// Soft-shadowed surface card.
func card(_ r: CGRect, radius: CGFloat = 18) {
    withState {
        ctx.setShadow(offset: CGSize(width: 0, height: -8 * S), blur: 12 * S, color: CGColor(gray: 0, alpha: 0.45))
        fillRR(r, radius, P.surface.cg(0.97))
    }
    strokeRR(r, radius, P.rule.cg(), 1)
}

/// Clip-masked rise reveal of one line of text.
func maskReveal(_ s: NSAttributedString, _ x: CGFloat, _ baseline: CGFloat, _ font: NSFont,
                _ p: CGFloat, align: Align = .left) {
    if p <= 0 { return }
    let lh = font.ascender - font.descender
    withState {
        ctx.clip(to: CGRect(x: 0, y: baseline - font.ascender - 8, width: DW, height: lh + 18))
        withAlpha(clamp01(p * 1.4)) {
            drawAttr(s, x, baseline + (1 - p) * lh * 0.95, font, align: align)
        }
    }
}

// MARK: - Backdrop + chrome

func drawBackdrop(_ t: CGFloat) {
    ctx.setFillColor(P.bg.cg())
    ctx.fill(CGRect(x: 0, y: 0, width: DW, height: DH))

    let gx = DW * 0.74 + sin(t / 2.6) * DW * 0.03
    let gy = DH * 0.34 + cos(t / 3.2) * DH * 0.03
    radial(CGPoint(x: gx, y: gy), DW * 0.7, [(P.brass, 0.10, 0), (P.brass, 0.025, 0.45), (P.bg, 0, 1)])
    radial(CGPoint(x: DW * 0.1, y: DH * 0.95), DW * 0.55, [(P.iris, 0.05, 0), (P.bg, 0, 1)])

    // Astronomical arcs: full presence in the opening and the close, quiet under product UI.
    let quiet = easeInOut(win(t, 3.6, 0.6)) * (1 - easeInOut(win(t, 15.3, 0.7)))
    let intensity = 1 - 0.75 * quiet
    let ac = CGPoint(x: DW * 0.83, y: DH * 0.42)
    for i in 0..<5 {
        let fi = CGFloat(i)
        let r = 110 + fi * 58
        let dir: CGFloat = i % 2 == 0 ? 1 : -1
        let a0 = -CGFloat.pi * 0.9 + fi * 0.47 + t * 0.05 * dir
        let sweep = (0.6 + 0.2 * fi) * .pi * easeOut(win(t, 0.2 + fi * 0.12, 1.8))
        if sweep > 0.001 {
            arc(ac, r, a0, a0 + sweep, P.brass.cg((0.22 - fi * 0.03) * intensity), i == 0 ? 1.5 : 1)
        }
        if i == 1 || i == 3, sweep > 0.01 {
            let ta = a0 + sweep
            withState {
                glow(P.brass, 10)
                circle(CGPoint(x: ac.x + cos(ta) * r, y: ac.y + sin(ta) * r), 2.6, fill: P.brass.cg(0.8 * intensity))
            }
        }
    }
    withState {
        ctx.setLineDash(phase: 0, lengths: [2, 9])
        let r = 356 * easeOut(win(t, 0.3, 1.8))
        if r > 1 { circle(ac, r, stroke: P.paper.cg(0.08 * intensity), lw: 1) }
    }

    guard let g = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB),
                             colors: [CGColor(gray: 0, alpha: 0), CGColor(gray: 0, alpha: 0.5)] as CFArray,
                             locations: [0, 1]) else { return }
    ctx.drawRadialGradient(g, startCenter: CGPoint(x: DW / 2, y: DH / 2), startRadius: DH * 0.4,
                           endCenter: CGPoint(x: DW / 2, y: DH / 2), endRadius: DW * 0.8,
                           options: [.drawsAfterEndLocation])
}

func drawChrome(_ t: CGFloat, _ sceneIdx: Int) {
    let hy = PAD + 8
    // Brand mark only while product UI is on screen; the opening and close carry the wordmark.
    let brand = easeInOut(win(t, 4.0, 0.5)) * (1 - easeInOut(win(t, 15.2, 0.5)))
    withAlpha(brand) {
        logoMark(CGPoint(x: PAD + 8, y: hy), 7.5, 1, 1.6)
        text("FLOWMATH", PAD + 26, hy + 4.5, mono(12, bold: true), P.brass, kern: 2.4)
    }
    let chap = String(format: "%02ld / 04  ·  ", sceneIdx + 1) + SCENES[sceneIdx].chapter
    text(chap, DW - PAD, hy + 4.5, mono(11.5), P.paperMute, kern: 2, align: .right)

    let ry = PAD + 28
    ctx.setFillColor(P.rule.cg(0.8))
    ctx.fill(CGRect(x: PAD, y: ry, width: DW - PAD * 2, height: 1))
    ctx.setFillColor(P.brass.cg(0.85))
    ctx.fill(CGRect(x: PAD, y: ry, width: (DW - PAD * 2) * clamp01(t / DURATION), height: 1))

    let fy = DH - PAD - 6
    let gap: CGFloat = 8
    let segW: CGFloat = 44
    for (i, s) in SCENES.enumerated() {
        let x = PAD + CGFloat(i) * (segW + gap)
        let fill = easeInOut(win(t, s.start, s.end - s.start))
        fillRR(CGRect(x: x, y: fy, width: segW, height: 3), 1.5, P.rule.cg())
        if fill > 0 {
            let col = i == sceneIdx ? P.brass.cg() : P.paperDim.cg(0.5)
            fillRR(CGRect(x: x, y: fy, width: max(3, segW * fill), height: 3), 1.5, col)
        }
    }
    let tc = String(format: "00:%04.1f / 00:20.0", Double(min(t, DURATION)))
    text(tc, DW - PAD, fy + 5, mono(10.5), P.paperMute, kern: 1.6, align: .right)
}

// MARK: - Scene 1: opening

func sceneOpening(_ lt: CGFloat) {
    let x = PAD + 8
    let e = easeOut(win(lt, 0.15, 0.8))
    withAlpha(e) {
        ctx.setFillColor(P.brass.cg())
        ctx.fill(CGRect(x: x, y: 236, width: 22 * e, height: 2))
        text("INTRODUCING", x + 32, 241, mono(12, bold: true), P.brass, kern: 3)
    }

    let tf = wordmark(156)
    withState {
        glow(P.brass, 30, 0.14)
        maskReveal(attributed("FlowMath", tf, P.paper, kern: -2), x - 6, 380, tf, easeOut(win(lt, 0.3, 1.1)))
    }

    let sf = display(44)
    maskReveal(attributed("Play the countermodel.", sf, P.paperDim), x, 452, sf, easeOut(win(lt, 0.85, 0.9)))
    withState {
        glow(P.brass, 20, 0.4)
        maskReveal(attributed("Prove the theorem in Lean 4.", sf, P.brass), x, 506, sf, easeOut(win(lt, 1.15, 0.9)))
    }

    let rp = easeInOut(win(lt, 1.7, 0.9))
    if rp > 0 {
        let ry: CGFloat = 548
        ctx.setFillColor(P.brass.cg(0.9))
        ctx.fill(CGRect(x: x, y: ry, width: 300 * rp, height: 1.5))
        withState {
            ctx.translateBy(x: x + 300 * rp, y: ry + 0.75)
            ctx.rotate(by: .pi / 4)
            ctx.fill(CGRect(x: -3.5, y: -3.5, width: 7, height: 7))
        }
    }
}

// MARK: - Scene 2: Dead-End Hunt + shareable streak card

struct Claim {
    let letter: String
    let statement: String
    let witness: String
    let verdict: String
    let color: Hex
    let at: CGFloat
    let kind: Int // 0 killed, 1 locked, 2 survives
}

let CLAIMS = [
    Claim(letter: "A", statement: "n² + n + 41 is prime for every n", witness: "n = 40   →   1681 = 41²",
          verdict: "✕ KILLED 0.41s", color: P.vermilion, at: 1.0, kind: 0),
    Claim(letter: "B", statement: "Some x² + y² lands on hour 3 (mod 4)", witness: "squares ≡ 0, 1   →   hour 3 locked",
          verdict: "LOCKED 0.63s", color: P.amber, at: 1.7, kind: 1),
    Claim(letter: "C", statement: "a⁴ + 4b⁴ always factors over ℤ", witness: "no countermodel   →   sent to Lean",
          verdict: "✓ SURVIVES", color: P.verdigris, at: 2.4, kind: 2),
]
let HUNT_DONE: CGFloat = 2.75
let SHARE_COPIED: CGFloat = 3.5

/// Tiny mod-4 clock: hours 0, 1, 2 reachable, hour 3 locked.
func miniClock(_ c: CGPoint, _ r: CGFloat, _ p: CGFloat) {
    circle(c, r, stroke: P.amber.cg(0.5), lw: 1.2)
    for h in 0..<4 {
        let a = -CGFloat.pi / 2 + CGFloat(h) * .pi / 2
        let nc = CGPoint(x: c.x + cos(a) * r * 0.62, y: c.y + sin(a) * r * 0.62)
        if h < 3 {
            circle(nc, 2.4, fill: P.verdigris.cg(0.9))
        } else {
            withState {
                glow(P.amber, 8 * p, 0.9)
                circle(nc, 3.6 + 1.2 * p, fill: P.amber.cg())
            }
        }
    }
    let ha = lerp(-CGFloat.pi / 2, CGFloat.pi, easeOut(p))
    line(c, CGPoint(x: c.x + cos(ha) * r * 0.42, y: c.y + sin(ha) * r * 0.42), P.amber.cg(), 1.6)
}

func sceneHunt(_ lt: CGFloat) {
    // Left: challenge card
    let L = CGRect(x: PAD, y: 150, width: 640, height: 444)
    let lin = easeOut(win(lt, 0.05, 0.65))
    withAlpha(lin) {
        withState {
            ctx.translateBy(x: 0, y: (1 - lin) * 18)
            card(L)
            let ix = L.minX + 28
            let iw = L.width - 56

            text("SPOT THE DEAD END", ix, L.minY + 38, mono(12, bold: true), P.brass, kern: 2.4)
            text("Day 4 Streak 🔥", ix + iw, L.minY + 39, body(17), P.paper, align: .right)

            // Lesson progress bar
            let bar = CGRect(x: ix, y: L.minY + 56, width: iw, height: 8)
            fillRR(bar, 4, P.paper.cg(0.08))
            var frac: CGFloat = 0
            for c in CLAIMS { frac += easeOut(win(lt, c.at, 0.4)) / CGFloat(CLAIMS.count) }
            if frac > 0 {
                withState {
                    glow(P.verdigris, 8, 0.6)
                    fillRR(CGRect(x: ix, y: bar.minY, width: max(8, iw * frac), height: 8), 4, P.verdigris.cg())
                }
            }

            text("Which claims are dead ends?", ix, L.minY + 104, display(28), P.paper)

            for (i, c) in CLAIMS.enumerated() {
                let row = CGRect(x: ix, y: L.minY + 122 + CGFloat(i) * 82, width: iw, height: 72)
                let inP = easeOut(win(lt, 0.3 + CGFloat(i) * 0.1, 0.55))
                let press = win(lt, c.at - 0.2, 0.2) * (lt < c.at ? 1 : 0)
                let hit = easeOut(win(lt, c.at, 0.35))
                withAlpha(inP) {
                    withState {
                        ctx.translateBy(x: (1 - inP) * 24, y: 0)
                        let pr = row.insetBy(dx: press * 3, dy: press * 1.5)
                        fillRR(pr, 14, hit > 0 ? c.color.cg(0.09 * hit) : P.surfaceHi.cg())
                        strokeRR(pr, 14, hit > 0 ? c.color.cg(0.3 + 0.5 * hit) : (press > 0 ? P.paper.cg(0.4) : P.rule.cg()),
                                 hit > 0 ? 1.5 : 1)

                        // Icon
                        let ic = CGPoint(x: row.minX + 34, y: row.midY)
                        if hit <= 0 {
                            circle(ic, 17, stroke: P.paper.cg(0.3), lw: 1.3)
                            text(c.letter, ic.x, ic.y + 6, mono(15, bold: true), P.paperDim, align: .center)
                        } else {
                            switch c.kind {
                            case 0:
                                circle(ic, 17, fill: c.color.cg(0.16 * hit), stroke: c.color.cg(), lw: 1.6)
                                cross(ic, 6, hit, c.color, 2.2)
                            case 1:
                                miniClock(ic, 17, hit)
                            default:
                                circle(ic, 17, fill: c.color.cg(0.16 * hit), stroke: c.color.cg(), lw: 1.6)
                                check(ic, 12, hit, c.color, 2.2)
                            }
                        }

                        // Claim + witness
                        let tx = row.minX + 68
                        let cf = body(19)
                        let deadEnd = c.kind != 2
                        let tw = text(c.statement, tx, row.minY + 31, cf, hit > 0 && deadEnd ? P.paperMute : P.paper)
                        if hit > 0 && deadEnd {
                            line(CGPoint(x: tx - 2, y: row.minY + 25),
                                 CGPoint(x: tx - 2 + (tw + 4) * easeOut(win(lt, c.at, 0.3)), y: row.minY + 25),
                                 c.color.cg(), 1.8)
                        }
                        let wp = easeOut(win(lt, c.at + 0.1, 0.4))
                        if wp > 0 {
                            withAlpha(wp) {
                                text(c.witness, tx + (1 - wp) * 8, row.minY + 55, mono(12.5), c.color)
                            }
                        } else {
                            text("tap to test", tx, row.minY + 55, body(13, italic: true), P.paperMute)
                        }

                        if hit > 0 {
                            let bs = lerp(0.7, 1, easeBack(win(lt, c.at + 0.04, 0.4)))
                            badge(c.verdict, row.maxX - 14, row.midY, c.color, alignRight: true, scale: bs, size: 10)
                        }
                    }
                }
            }

            // CONTINUE button
            let btn = CGRect(x: ix, y: L.maxY - 24 - 46, width: iw, height: 46)
            let on = easeOut(win(lt, HUNT_DONE, 0.35))
            let tap = sin(.pi * win(lt, HUNT_DONE + 0.45, 0.22))
            let b2 = btn.insetBy(dx: tap * 4, dy: tap * 2)
            if on > 0 {
                fillRR(b2.offsetBy(dx: 0, dy: 4 * (1 - tap)), 14, P.verdigris.cg(0.35 * on))
            }
            fillRR(b2, 14, on > 0 ? P.verdigris.cg(on) : P.paper.cg(0.06))
            fillRR(b2, 14, P.paper.cg(0.06 * (1 - on)))
            text("CONTINUE", b2.midX, b2.midY + 5, mono(13, bold: true), on > 0.5 ? P.bg : P.paperMute,
                 kern: 2.6, align: .center)
        }
    }

    // Right: shareable proof card
    let R = CGRect(x: 740, y: 150, width: 484, height: 444)
    let rin = easeOut(win(lt, 0.25, 0.7))
    withAlpha(rin) {
        withState {
            ctx.translateBy(x: (1 - rin) * 36, y: 0)
            card(R, radius: 22)
            let cx = R.midX

            // Title with streak counter pop
            let streak = lt >= HUNT_DONE + 0.45 ? 4 : 3
            let pop = sin(.pi * win(lt, HUNT_DONE + 0.45, 0.35))
            withState {
                ctx.translateBy(x: cx, y: R.minY + 62)
                ctx.scaleBy(x: 1 + 0.06 * pop, y: 1 + 0.06 * pop)
                let tf = wordmark(32)
                let m = NSMutableAttributedString()
                m.append(attributed("FlowMath", tf, P.paper))
                m.append(attributed("  ·  ", tf, P.brass))
                m.append(attributed("\(streak)/4 Streak", tf, streak == 4 ? P.amber : P.paperDim))
                drawAttr(m, 0, 0, tf, align: .center)
            }
            text("DAY 4  ·  SPOT THE DEAD END", cx, R.minY + 92, mono(10.5), P.paperMute, kern: 2, align: .center)

            // Wordle-style tiles that flip as each claim resolves
            let ts: CGFloat = 80
            let tg: CGFloat = 16
            let left = cx - (3 * ts + 2 * tg) / 2
            let top = R.minY + 122
            for (i, c) in CLAIMS.enumerated() {
                let f = win(lt, c.at, 0.42)
                let tc = CGPoint(x: left + CGFloat(i) * (ts + tg) + ts / 2, y: top + ts / 2)
                let sy = f < 0.5 ? 1 - easeIn(f * 2) : easeOut((f - 0.5) * 2)
                let revealed = f >= 0.5
                withState {
                    ctx.translateBy(x: tc.x, y: tc.y)
                    ctx.scaleBy(x: 1, y: max(0.02, sy))
                    let r = CGRect(x: -ts / 2, y: -ts / 2, width: ts, height: ts)
                    if revealed {
                        withState {
                            glow(c.color, 18, 0.45)
                            fillRR(r, 12, c.color.cg())
                        }
                        switch c.kind {
                        case 0: cross(.zero, 11, 1, P.bg, 4)
                        case 1: padlock(CGPoint(x: 0, y: 2), 26, P.bg, hole: c.color)
                        default: check(.zero, 22, 1, P.bg, 4.2)
                        }
                    } else {
                        fillRR(r, 12, P.surfaceHi.cg())
                        strokeRR(r, 12, P.paper.cg(0.16), 1.4)
                    }
                }
            }

            // Legend lines, Wordle share-text style
            let labels = ["Killed n=40", "Locked mod 4", "0 sorry"]
            let lx = cx - 92
            for (i, c) in CLAIMS.enumerated() {
                let y = R.minY + 252 + CGFloat(i) * 34
                let p = easeOut(win(lt, c.at + 0.25, 0.4))
                if p > 0 {
                    withAlpha(p) {
                        fillRR(CGRect(x: lx + (1 - p) * 8, y: y - 14, width: 18, height: 18), 4, c.color.cg())
                        text(labels[i], lx + 32 + (1 - p) * 8, y, mono(16, bold: true), P.paper)
                    }
                } else {
                    fillRR(CGRect(x: lx, y: y - 14, width: 18, height: 18), 4, P.paper.cg(0.08))
                    fillRR(CGRect(x: lx + 32, y: y - 10, width: 120, height: 8), 4, P.paper.cg(0.06))
                }
            }

            // Footer: share
            ctx.setFillColor(P.rule.cg())
            ctx.fill(CGRect(x: R.minX + 28, y: R.maxY - 74, width: R.width - 56, height: 1))
            text("Lean 4.37.1  ·  Mathlib", R.minX + 28, R.maxY - 36, mono(11), P.paperMute, kern: 1)
            let copied = lt >= SHARE_COPIED
            let bp = easeBack(win(lt, SHARE_COPIED, 0.4))
            badge(copied ? "✓ COPIED" : "SHARE ↗", R.maxX - 28, R.maxY - 40, copied ? P.verdigris : P.paperDim,
                  alignRight: true, scale: copied ? lerp(0.8, 1, bp) : 1, size: 11, filled: copied)
        }
    }
}

// MARK: - Scene 3: Mathlib theorems solved live

struct Thm { let name: String; let tactic: String; let short: String; let ms: String; let at: CGFloat }
let THMS = [
    Thm(name: "sophie_germain", tactic: "ring", short: "by ring", ms: "0.31s", at: 1.55),
    Thm(name: "cauchy_schwarz_2d", tactic: "nlinarith [sq_nonneg (a*d - b*c)]", short: "by nlinarith", ms: "0.74s", at: 2.3),
    Thm(name: "euler_four_square", tactic: "ring", short: "by ring", ms: "0.52s", at: 3.05),
]
let VERIFY_DUR: CGFloat = 0.5
let SEAL_AT: CGFloat = 3.05 + VERIFY_DUR + 0.2

/// Lines; "§n" marks the tactic slot of theorem n.
let CODE: [String] = [
    "import Mathlib",
    "",
    "theorem sophie_germain (a b : ℤ) :",
    "    a^4 + 4*b^4 = (a^2 + 2*b^2 + 2*a*b) * (a^2 + 2*b^2 - 2*a*b) := by",
    "§0",
    "",
    "theorem cauchy_schwarz_2d (a b c d : ℝ) :",
    "    (a*c + b*d)^2 ≤ (a^2 + b^2) * (c^2 + d^2) := by",
    "§1",
    "",
    "theorem euler_four_square (a b c d w x y z : ℤ) :",
    "    (a^2 + b^2 + c^2 + d^2) * (w^2 + x^2 + y^2 + z^2) =",
    "      (a*w - b*x - c*y - d*z)^2 + (a*x + b*w + c*z - d*y)^2 +",
    "      (a*y - b*z + c*w + d*x)^2 + (a*z + b*y - c*x + d*w)^2 := by",
    "§2",
]
let THM_LINES: [ClosedRange<Int>] = [2...4, 6...8, 10...14]

let KEYWORDS: Set<String> = ["theorem", "by", "import"]
let TACTICS: Set<String> = ["ring", "nlinarith", "sq_nonneg"]

func tokenColor(_ tok: String) -> Hex {
    if tok == "sorry" { return P.vermilion }
    if KEYWORDS.contains(tok) { return P.brass }
    if TACTICS.contains(tok) { return P.verdigris }
    if tok == "Mathlib" || tok == "ℤ" || tok == "ℝ" { return P.iris }
    if let f = tok.first, f.isNumber { return P.iris }
    if tok.contains("_") { return P.paper }
    if tok.allSatisfy({ "():=*+-^≤[],".contains($0) || $0 == " " }) && !tok.trimmingCharacters(in: .whitespaces).isEmpty {
        return P.paperDim
    }
    return P.paper
}

func tokenize(_ s: String) -> [String] {
    var out: [String] = []
    var cur = ""
    var curIsWord = false
    for ch in s {
        let isWord = ch.isLetter || ch.isNumber || ch == "_" || ch == "."
        if cur.isEmpty {
            cur = String(ch)
            curIsWord = isWord
        } else if isWord == curIsWord && isWord {
            cur.append(ch)
        } else {
            out.append(cur)
            cur = String(ch)
            curIsWord = isWord
        }
    }
    if !cur.isEmpty { out.append(cur) }
    return out
}

func highlighted(_ s: String, _ f: NSFont) -> NSMutableAttributedString {
    let m = NSMutableAttributedString()
    for tok in tokenize(s) { m.append(attributed(tok, f, tokenColor(tok))) }
    return m
}

func sceneMathlib(_ lt: CGFloat) {
    let codeX = PAD
    let codeY: CGFloat = 150
    let codeW: CGFloat = 780
    let chromeH: CGFloat = 40
    let lineH: CGFloat = 22
    let codeH = chromeH + 18 + CGFloat(CODE.count) * lineH + 14
    let cf = mono(14)
    let unverified = THMS.filter { lt < $0.at + VERIFY_DUR }.count

    let cin = easeOut(win(lt, 0.05, 0.6))
    withAlpha(cin) {
        withState {
            ctx.translateBy(x: 0, y: (1 - cin) * 18)
            let r = CGRect(x: codeX, y: codeY, width: codeW, height: codeH)
            card(r, radius: 14)
            for (i, col) in [P.vermilion, P.amber, P.verdigris].enumerated() {
                circle(CGPoint(x: codeX + 20 + CGFloat(i) * 16, y: codeY + chromeH / 2), 4.5, fill: col.cg(0.7))
            }
            text("FlowMath/Classics.lean", codeX + 80, codeY + chromeH / 2 + 4, mono(11.5), P.paperMute)
            text("sorry: \(unverified)", codeX + codeW - 18, codeY + chromeH / 2 + 4, mono(11, bold: true),
                 unverified == 0 ? P.verdigris : P.vermilion, kern: 1, align: .right)
            ctx.setFillColor(P.rule.cg())
            ctx.fill(CGRect(x: codeX, y: codeY + chromeH, width: codeW, height: 1))

            // Active theorem band
            for (k, th) in THMS.enumerated() {
                let a = win(lt, th.at - 0.1, 0.15) * (1 - win(lt, th.at + VERIFY_DUR + 0.25, 0.3))
                if a > 0 {
                    let rng = THM_LINES[k]
                    let y0 = codeY + chromeH + 18 + CGFloat(rng.lowerBound) * lineH - 4
                    let hgt = CGFloat(rng.count) * lineH
                    let done = lt >= th.at + VERIFY_DUR
                    let col = done ? P.verdigris : P.brass
                    ctx.setFillColor(col.cg(0.06 * a))
                    ctx.fill(CGRect(x: codeX + 1, y: y0, width: codeW - 2, height: hgt))
                    ctx.setFillColor(col.cg(0.9 * a))
                    ctx.fill(CGRect(x: codeX + 1, y: y0, width: 2, height: hgt))
                }
            }

            for (i, raw) in CODE.enumerated() {
                let ly = codeY + chromeH + 18 + CGFloat(i) * lineH + lineH * 0.62
                let lp = easeOut(win(lt, 0.12 + CGFloat(i) * 0.045, 0.4))
                if lp <= 0 { continue }
                withAlpha(lp) {
                    let dx = (1 - lp) * 10
                    text("\(i + 1)", codeX + 34, ly, cf, P.paperMute, alpha: 0.6, align: .right)
                    if raw.hasPrefix("§"), let k = Int(raw.dropFirst()) {
                        let th = THMS[k]
                        let checking = lt >= th.at && lt < th.at + VERIFY_DUR
                        let done = lt >= th.at + VERIFY_DUR
                        let m = NSMutableAttributedString(attributedString: attributed("  ", cf, P.paper))
                        if done {
                            m.append(highlighted(th.tactic, cf))
                        } else if checking {
                            m.append(attributed(th.tactic, cf, P.amber))
                        } else {
                            m.append(attributed("sorry", cf, P.vermilion))
                        }
                        drawAttr(m, codeX + 50 + dx, ly, cf)
                        // Inline infoview hint, right-aligned
                        let hx = codeX + codeW - 18
                        if done {
                            let hp = easeOut(win(lt, th.at + VERIFY_DUR, 0.3))
                            withAlpha(hp) {
                                let w = text("No goals", hx, ly, mono(12), P.verdigris, align: .right)
                                check(CGPoint(x: hx - w - 14, y: ly - 4), 9, hp, P.verdigris, 1.8)
                            }
                        } else if checking {
                            text("elaborating…", hx, ly, body(13, italic: true), P.paperMute, align: .right)
                        }
                    } else if !raw.isEmpty {
                        drawAttr(highlighted(raw, cf), codeX + 50 + dx, ly, cf)
                    }
                }
            }
        }
    }

    // Right column: verification badges
    let x0: CGFloat = codeX + codeW + 36
    let w0 = DW - PAD - x0
    let hp = easeOut(win(lt, 0.35, 0.5))
    withAlpha(hp) {
        text("LEAN 4.37.1  ·  MATHLIB", x0, 166, mono(11, bold: true), P.brass, kern: 2)
        ctx.setFillColor(P.rule.cg())
        ctx.fill(CGRect(x: x0, y: 180, width: w0, height: 1))
    }
    let rowH: CGFloat = 68
    for (k, th) in THMS.enumerated() {
        let y = 182 + CGFloat(k) * rowH
        let ip = easeOut(win(lt, 0.5 + CGFloat(k) * 0.1, 0.5))
        let checking = lt >= th.at && lt < th.at + VERIFY_DUR
        let done = lt >= th.at + VERIFY_DUR
        withAlpha(ip) {
            let x = x0 + (1 - ip) * 18
            text(th.name, x, y + 29, mono(13.5, bold: true), done ? P.paper : P.paperDim)
            text(th.short, x, y + 51, mono(12), done ? P.verdigris : P.paperMute)
            let rx = x0 + w0
            if done {
                let vp = easeBack(win(lt, th.at + VERIFY_DUR, 0.38))
                badge("✓ VERIFIED", rx, y + 24, P.verdigris, alignRight: true, scale: lerp(0.7, 1, vp), size: 10, filled: true)
                text(th.ms, rx, y + 52, mono(10.5), P.paperMute, align: .right)
            } else if checking {
                spinner(CGPoint(x: rx - 10, y: y + 24), 8, lt, P.amber)
                text("checking", rx, y + 52, mono(10.5), P.amber, align: .right)
            } else {
                text("queued", rx, y + 29, mono(10.5), P.paperMute, align: .right)
            }
            ctx.setFillColor(P.paper.cg(0.06))
            ctx.fill(CGRect(x: x0, y: y + rowH, width: w0, height: 1))
        }
    }

    // Seal in the open space below the badges. Its largest extent (overshoot + pulse) stays
    // between the last row rule (y = 386) and the footer.
    let sp = win(lt, SEAL_AT, 0.6)
    if sp > 0 {
        seal(CGPoint(x: x0 + w0 / 2, y: 506), 60, sp, lt - SEAL_AT)
    }
}

func seal(_ c: CGPoint, _ r: CGFloat, _ p: CGFloat, _ since: CGFloat) {
    let color = P.verdigris
    let s = lerp(0.75, 1, easeBack(p))
    let alpha = easeOut(clamp01(p * 1.8))
    let rot = lerp(-0.4, -0.1, easeOut(p))
    let q = win(since, 0.15, 0.8)
    if q > 0 && q < 1 {
        circle(c, r * (1 + 0.3 * easeOut(q)), stroke: color.cg(0.5 * (1 - q)), lw: 2)
    }
    withAlpha(alpha) {
        withState {
            ctx.translateBy(x: c.x, y: c.y)
            ctx.rotate(by: rot)
            ctx.scaleBy(x: s, y: s)
            withState {
                glow(color, 26, 0.5)
                circle(.zero, r, fill: P.bg.cg(0.95))
            }
            withState {
                ctx.addEllipse(in: CGRect(x: -r, y: -r, width: 2 * r, height: 2 * r))
                ctx.clip()
                radial(CGPoint(x: 0, y: -r * 0.3), r * 1.3, [(color, 0.18, 0), (color, 0.04, 1)])
            }
            circle(.zero, r, stroke: color.cg(), lw: 2.5)
            circle(.zero, r * 0.8, stroke: color.cg(), lw: 1)
            let turn = since * 0.35
            for i in 0..<60 {
                let a = turn + CGFloat(i) / 60 * 2 * .pi
                let major = i % 5 == 0
                line(CGPoint(x: cos(a) * r * (major ? 0.83 : 0.86), y: sin(a) * r * (major ? 0.83 : 0.86)),
                     CGPoint(x: cos(a) * r * 0.94, y: sin(a) * r * 0.94),
                     color.cg(major ? 0.9 : 0.4), major ? 1.5 : 1, round: false)
            }
            text("LEAN 4.37.1", 0, -r * 0.36, mono(r * 0.12, bold: true), color, kern: r * 0.02, align: .center)
            text("0 sorry", 0, r * 0.16, wordmark(r * 0.4), P.paper, align: .center)
            text("3 THEOREMS", 0, r * 0.46, mono(r * 0.1, bold: true), color, kern: r * 0.02, align: .center)
        }
    }
}

// MARK: - Scene 4: closing lockup

func sceneClose(_ lt: CGFloat) {
    let cx = DW / 2
    let lp = win(lt, 0.1, 1.1)
    withAlpha(easeOut(lp)) {
        logoMark(CGPoint(x: cx, y: 228 + (1 - easeOut(lp)) * 10), 30, lp, 3.2)
    }

    let tf = wordmark(124)
    withState {
        glow(P.brass, 28, 0.16)
        maskReveal(attributed("FlowMath", tf, P.paper, kern: -1.5), cx, 384, tf, easeOut(win(lt, 0.35, 1.0)), align: .center)
    }

    let rp = easeInOut(win(lt, 0.85, 0.8))
    if rp > 0 {
        ctx.setFillColor(P.brass.cg(0.9))
        ctx.fill(CGRect(x: cx - 120 * rp, y: 420, width: 240 * rp, height: 1.5))
    }

    let sf = display(34)
    maskReveal(attributed("Intuition-first Lean 4 + Mathlib", sf, P.paperDim), cx, 474, sf,
               easeOut(win(lt, 1.0, 0.9)), align: .center)

    let p = easeOut(win(lt, 1.45, 0.8))
    withAlpha(p) {
        text("Convex  ·  Mastra  ·  Daytona  ·  Build Break", cx, 532 + (1 - p) * 8, mono(14), P.paperMute,
             kern: 1.6, align: .center)
    }
}

// MARK: - Frame

func renderFrame(_ c: CGContext, _ t: CGFloat) {
    ctx = c
    curAlpha = 1
    c.saveGState()
    c.translateBy(x: 0, y: CGFloat(H))
    c.scaleBy(x: 1, y: -1)
    c.scaleBy(x: S, y: S)
    c.setShouldAntialias(true)
    c.setAllowsAntialiasing(true)
    c.interpolationQuality = .high

    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(cgContext: c, flipped: true)

    drawBackdrop(t)

    var idx = SCENES.count - 1
    for (i, s) in SCENES.enumerated() where t < s.end {
        idx = i
        break
    }
    let s = SCENES[idx]
    let last = idx == SCENES.count - 1
    let enter = idx == 0 ? 1 : easeOut(win(t, s.start, 0.45))
    let exit = last ? 0 : easeIn(win(t, s.end - 0.3, 0.3))
    let lt = t - s.start

    withAlpha(enter * (1 - exit)) {
        ctx.translateBy(x: 0, y: (1 - enter) * 16 - exit * 12)
        switch idx {
        case 0: sceneOpening(lt)
        case 1: sceneHunt(lt)
        case 2: sceneMathlib(lt)
        default: sceneClose(lt)
        }
    }

    drawChrome(t, idx)

    let fade = easeInOut(win(t, DURATION - 0.5, 0.5))
    if fade > 0 {
        ctx.setFillColor(P.bg.cg(fade))
        ctx.fill(CGRect(x: 0, y: 0, width: DW, height: DH))
    }

    NSGraphicsContext.restoreGraphicsState()
    c.restoreGState()
}

// MARK: - Output

func writePNG(_ image: CGImage, _ url: URL) {
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil) else {
        FileHandle.standardError.write("warning: cannot write \(url.path)\n".data(using: .utf8)!)
        return
    }
    CGImageDestinationAddImage(dest, image, nil)
    CGImageDestinationFinalize(dest)
}

func makeContext(_ pb: CVPixelBuffer) -> CGContext? {
    CGContext(data: CVPixelBufferGetBaseAddress(pb),
              width: W, height: H, bitsPerComponent: 8,
              bytesPerRow: CVPixelBufferGetBytesPerRow(pb),
              space: CGColorSpace(name: CGColorSpace.sRGB)!,
              bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
}

let args = CommandLine.arguments
guard args.count >= 2 else {
    FileHandle.standardError.write("usage: swift demo/render_launch_video.swift <outDir> [--frames]\n".data(using: .utf8)!)
    exit(2)
}
let outDir = URL(fileURLWithPath: args[1], isDirectory: true)
let dumpFrames = args.dropFirst(2).contains("--frames")
let fm = FileManager.default
try fm.createDirectory(at: outDir, withIntermediateDirectories: true)
let framesDir = outDir.appendingPathComponent("frames", isDirectory: true)
if dumpFrames { try fm.createDirectory(at: framesDir, withIntermediateDirectories: true) }

let videoURL = outDir.appendingPathComponent("flowmath_launch_1920x1080.mp4")
if fm.fileExists(atPath: videoURL.path) { try fm.removeItem(at: videoURL) }

let writer = try AVAssetWriter(outputURL: videoURL, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: W,
    AVVideoHeightKey: H,
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: 16_000_000,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: 48,
    ] as [String: Any],
])
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: W,
    kCVPixelBufferHeightKey as String: H,
    kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
    kCVPixelBufferCGImageCompatibilityKey as String: true,
])
guard writer.canAdd(input) else {
    FileHandle.standardError.write("error: cannot add video input\n".data(using: .utf8)!)
    exit(1)
}
writer.add(input)
guard writer.startWriting() else {
    FileHandle.standardError.write("error: \(writer.error?.localizedDescription ?? "startWriting failed")\n".data(using: .utf8)!)
    exit(1)
}
writer.startSession(atSourceTime: .zero)

let posters: [Int: String] = [
    Int(3.2 * 24): "poster_01.png",
    Int(9.0 * 24): "poster_02.png",
    Int(15.0 * 24): "poster_03.png",
    Int(19.2 * 24): "poster_04.png",
]

let started = Date()
for i in 0..<FRAME_COUNT {
    let t = CGFloat(i) / CGFloat(FPS)
    var pbOut: CVPixelBuffer?
    if let pool = adaptor.pixelBufferPool {
        CVPixelBufferPoolCreatePixelBuffer(nil, pool, &pbOut)
    }
    if pbOut == nil {
        CVPixelBufferCreate(nil, W, H, kCVPixelFormatType_32BGRA, [
            kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
            kCVPixelBufferCGImageCompatibilityKey as String: true,
        ] as CFDictionary, &pbOut)
    }
    guard let pb = pbOut else {
        FileHandle.standardError.write("error: no pixel buffer for frame \(i)\n".data(using: .utf8)!)
        exit(1)
    }
    CVPixelBufferLockBaseAddress(pb, [])
    guard let c = makeContext(pb) else {
        FileHandle.standardError.write("error: no CGContext for frame \(i)\n".data(using: .utf8)!)
        exit(1)
    }
    autoreleasepool {
        renderFrame(c, t)
    }
    if dumpFrames || posters[i] != nil, let img = c.makeImage() {
        if let name = posters[i] { writePNG(img, outDir.appendingPathComponent(name)) }
        if dumpFrames { writePNG(img, framesDir.appendingPathComponent(String(format: "frame_%04ld.png", i + 1))) }
    }
    CVPixelBufferUnlockBaseAddress(pb, [])

    while !input.isReadyForMoreMediaData { usleep(2000) }
    if !adaptor.append(pb, withPresentationTime: CMTime(value: CMTimeValue(i), timescale: FPS)) {
        FileHandle.standardError.write("error: append failed at frame \(i): \(writer.error?.localizedDescription ?? "?")\n".data(using: .utf8)!)
        exit(1)
    }
    if (i + 1) % 48 == 0 || i == FRAME_COUNT - 1 {
        print(String(format: "  frame %3ld / %ld  (%.1fs elapsed)", i + 1, FRAME_COUNT, Date().timeIntervalSince(started)))
    }
}

input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()

if writer.status != .completed {
    FileHandle.standardError.write("error: \(writer.error?.localizedDescription ?? "finishWriting failed")\n".data(using: .utf8)!)
    exit(1)
}
print("wrote \(videoURL.path)")
print("posters: \(posters.values.sorted().joined(separator: ", "))")
if dumpFrames { print("frames: \(framesDir.path)") }
