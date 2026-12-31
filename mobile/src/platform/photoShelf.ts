/** Keeps the photos of places that haven't been sent yet. */
import { Directory, File, Paths } from 'expo-file-system'
import type { PhotoShelf } from '../state/outbox'

const folder = (id: string) => new Directory(Paths.document, 'waiting', id)

export const photoShelf: PhotoShelf = {
  async keep(id, uris) {
    if (uris.length === 0) return []
    const home = folder(id)
    home.create({ intermediates: true, idempotent: true })
    try {
      const names: string[] = []
      for (const [index, uri] of uris.entries()) {
        const name = `${index}${/\.\w{2,5}$/.exec(uri)?.[0] ?? '.jpg'}`
        await new File(uri).copy(new File(home, name))
        names.push(name)
      }
      return names
    } catch (cause) {
      this.forget(id)
      throw cause
    }
  },
  find: (id, names) => names.map((name) => new File(folder(id), name).uri),
  forget(id) {
    try {
      const home = folder(id)
      if (home.exists) home.delete()
    } catch {
      // A leftover photo is only wasted space.
    }
  },
}
