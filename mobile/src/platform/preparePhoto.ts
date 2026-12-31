/**
 * Stands in for the web app's `src/data/supabase/preparePhoto.ts`.
 *
 * Drawing a photo afresh is also what leaves its hidden details behind, the spot
 * it was taken at above all. So a photo that can't be redrawn is never sent as it
 * is: the web falls back to the original, and this refuses.
 */
import { File } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { DataError } from '@haunt/data/dataSource'

const MAX_EDGE = 1600
/** Just under the 5 MB the storage bucket takes. */
const MAX_BYTES = 4.5 * 1024 * 1024
/** The first is what nearly every photo is sent at. */
const QUALITIES = [0.82, 0.66, 0.5]

export const isLocalPhoto = (url: string) => /^(file|content|ph):/.test(url)

export async function preparePhoto(url: string): Promise<{ body: ArrayBuffer; contentType: string }> {
  try {
    const original = await ImageManipulator.manipulate(url).renderAsync()
    const longest = Math.max(original.width, original.height)
    const small =
      longest <= MAX_EDGE
        ? original
        : await ImageManipulator.manipulate(original)
            .resize(original.width >= original.height ? { width: MAX_EDGE } : { height: MAX_EDGE })
            .renderAsync()

    let body: ArrayBuffer | null = null
    for (const compress of QUALITIES) {
      const saved = new File((await small.saveAsync({ format: SaveFormat.JPEG, compress })).uri)
      // Read into memory: React Native can't upload a file as a Blob reliably.
      body = await saved.arrayBuffer()
      saved.delete()
      if (body.byteLength <= MAX_BYTES) break
    }
    return { body: body!, contentType: 'image/jpeg' }
  } catch (cause) {
    throw new DataError('unknown', 'one of those photos couldn’t be opened. take it off and try again', { cause })
  }
}
