export const PHOTO_SIZE = 240
// The API takes up to 40,000 characters, and a server action body up to 64 KB.
const MAX_CHARS = 38_000

export interface Crop {
  left: number
  top: number
  side: number
}

// The centred square of the picture: what a portrait frame shows.
export function centerSquare(width: number, height: number): Crop {
  const side = Math.min(width, height)
  return { left: (width - side) / 2, top: (height - side) / 2, side }
}

// Turns the chosen file into a small square JPEG, kept with the course: the page then loads nothing
// from another site and the file's own data (place, camera) stays out. Browser only.
export async function shrinkPhoto(file: Blob): Promise<string> {
  const image = await createImageBitmap(file)
  const { left, top, side } = centerSquare(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = PHOTO_SIZE
  canvas.height = PHOTO_SIZE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas.')
  // A transparent picture would come out black in a JPEG.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE)
  context.drawImage(image, left, top, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE)
  for (const quality of [0.85, 0.7, 0.5, 0.3]) {
    const photo = canvas.toDataURL('image/jpeg', quality)
    if (photo.length <= MAX_CHARS) return photo
  }
  throw new Error('The picture is too large.')
}
