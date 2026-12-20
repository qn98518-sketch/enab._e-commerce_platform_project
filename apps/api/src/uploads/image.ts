import {
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import sharp from "sharp";

export const uploadBytes = 2 * 1024 * 1024;
const pixels = 12_000_000;

function imageFormat(data: Buffer) {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    return "jpeg";
  if (
    data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "png";
  if (
    data.toString("ascii", 0, 4) === "RIFF" &&
    data.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  throw new UnsupportedMediaTypeException();
}

export async function sanitizeImage(
  bytes: Buffer,
  declaredType: string,
  avatar = false,
) {
  if (bytes.length > uploadBytes) throw new PayloadTooLargeException();
  const format = imageFormat(bytes);
  if (declaredType !== "image/" + format)
    throw new UnsupportedMediaTypeException();

  try {
    const image = sharp(bytes, {
      failOn: "warning",
      limitInputPixels: pixels,
    });
    const metadata = await image.metadata();
    if (metadata.format !== format || (metadata.pages ?? 1) !== 1)
      throw new UnsupportedMediaTypeException();
    // Sharp's default encoder excludes EXIF, XMP, IPTC and ICC metadata.
    return await image
      .rotate()
      .resize({
        width: avatar ? 256 : 1600,
        height: avatar ? 256 : 1600,
        fit: avatar ? "cover" : "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new UnsupportedMediaTypeException();
  }
}
