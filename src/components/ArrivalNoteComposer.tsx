/**
 * The note that waits at a haunt until someone arrives.
 *
 * Text only for now. Voice notes were taken out because recordings were never
 * uploaded, so nobody else could play them; see docs/handoff.md.
 */
const MAX_NOTE_LENGTH = 280

export default function ArrivalNoteComposer({
  value,
  onTextChange,
}: {
  value: string
  onTextChange: (value: string) => void
}) {
  return (
    <div>
      <div className="notes-arrival-field">
        <textarea
          value={value}
          aria-label="arrival note"
          rows={3}
          maxLength={MAX_NOTE_LENGTH}
          onChange={(event) => onTextChange(event.target.value.slice(0, MAX_NOTE_LENGTH))}
          placeholder="for whoever gets here…"
          className="notes-arrival-editor"
        />
      </div>
      {value.length > 0 && (
        <p className="notes-arrival-counter">{value.length} / {MAX_NOTE_LENGTH}</p>
      )}
    </div>
  )
}
