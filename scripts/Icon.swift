import AppKit

// Reuse the journal's ink mark and paper colors in the Dock.
let out = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
for n in [16, 32, 128, 256, 512] {
  for scale in [1, 2] {
    let side = n * scale
    let rep = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side, bitsPerSample: 8,
      samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
      bytesPerRow: 0, bitsPerPixel: 0)!
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = ctx
    ctx.cgContext.scaleBy(x: CGFloat(side) / 1024, y: CGFloat(side) / 1024)
    let sheet = NSBezierPath(
      roundedRect: NSRect(x: 92, y: 92, width: 840, height: 840), xRadius: 194, yRadius: 194)
    NSGraphicsContext.saveGraphicsState()
    let shadow = NSShadow()
    shadow.shadowOffset = NSSize(width: 0, height: -9)
    shadow.shadowBlurRadius = 22
    shadow.shadowColor = NSColor(white: 0, alpha: 0.25)
    shadow.set()
    NSColor(red: 0.985, green: 0.978, blue: 0.931, alpha: 1).setFill()
    sheet.fill()
    NSGraphicsContext.restoreGraphicsState()
    NSColor(red: 0.75, green: 0.72, blue: 0.65, alpha: 0.45).setStroke()
    sheet.lineWidth = 4
    sheet.stroke()
    if side > 32 {
      for x in stride(from: 190, through: 840, by: 72) {
        for y in stride(from: 190, through: 840, by: 72) {
          NSColor(white: 0.46, alpha: 0.28).setFill()
          NSBezierPath(ovalIn: NSRect(x: x, y: y, width: 7, height: 7)).fill()
        }
      }
    }
    let p = NSBezierPath()
    p.move(to: NSPoint(x: 421, y: 755))
    p.curve(
      to: NSPoint(x: 230, y: 557), controlPoint1: NSPoint(x: 368, y: 710),
      controlPoint2: NSPoint(x: 268, y: 598))
    p.curve(
      to: NSPoint(x: 413, y: 401), controlPoint1: NSPoint(x: 293, y: 506),
      controlPoint2: NSPoint(x: 374, y: 443))
    p.move(to: NSPoint(x: 250, y: 557))
    p.curve(
      to: NSPoint(x: 771, y: 465), controlPoint1: NSPoint(x: 462, y: 600),
      controlPoint2: NSPoint(x: 747, y: 673))
    p.curve(
      to: NSPoint(x: 402, y: 267), controlPoint1: NSPoint(x: 803, y: 234),
      controlPoint2: NSPoint(x: 542, y: 267))
    p.lineJoinStyle = .round
    p.lineCapStyle = .round
    p.lineWidth = side > 64 ? 64 : 73
    NSColor(red: 0.12, green: 0.19, blue: 0.16, alpha: 1).setStroke()
    p.stroke()
    NSColor(red: 0.79, green: 0.27, blue: 0.15, alpha: 1).setFill()
    NSBezierPath(ovalIn: NSRect(x: 654, y: 679, width: 130, height: 130)).fill()
    NSGraphicsContext.restoreGraphicsState()
    let name = "icon_\(n)x\(n)" + (scale == 2 ? "@2x" : "") + ".png"
    try rep.representation(using: .png, properties: [:])!.write(
      to: out.appendingPathComponent(name))
  }
}
