/** Lets the shared code typecheck here; the files using it are swapped out. */
interface ImportMeta {
  readonly env: Record<string, string | undefined>
}
