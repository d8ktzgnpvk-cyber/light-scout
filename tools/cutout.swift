// Lifts the product out of a photo with Apple's Vision subject mask (the same as "Lift subject" in Photos)
// and writes a PNG with a transparent background.
// Usage: swift tools/cutout.swift in.webp out.png
// Exit code 2 = no subject found (caller falls back to another method).
import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count == 3 else { FileHandle.standardError.write("usage: cutout in out.png\n".data(using: .utf8)!); exit(1) }
let inURL = URL(fileURLWithPath: args[1]), outURL = URL(fileURLWithPath: args[2])
guard let src = CGImageSourceCreateWithURL(inURL as CFURL, nil), let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else { exit(1) }

let handler = VNImageRequestHandler(cgImage: cg, options: [:])
let req = VNGenerateForegroundInstanceMaskRequest()
do { try handler.perform([req]) } catch { exit(1) }
guard let obs = req.results?.first, !obs.allInstances.isEmpty else { exit(2) }
guard let buf = try? obs.generateMaskedImage(ofInstances: obs.allInstances, from: handler, croppedToInstancesExtent: false) else { exit(1) }

let ci = CIImage(cvPixelBuffer: buf)
let ctx = CIContext()
guard let outCG = ctx.createCGImage(ci, from: ci.extent),
      let dest = CGImageDestinationCreateWithURL(outURL as CFURL, UTType.png.identifier as CFString, 1, nil) else { exit(1) }
CGImageDestinationAddImage(dest, outCG, nil)
exit(CGImageDestinationFinalize(dest) ? 0 : 1)
