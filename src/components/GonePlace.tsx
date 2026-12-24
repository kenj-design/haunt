import { useApp } from '../context/appState'
import DrawnButton from './DrawnButton'
import Stamp from './Stamp'
import { ScreenHeader } from './ui'

/**
 * What a screen about one haunt shows when that haunt is no longer there.
 *
 * A place can leave the snapshot while something still points at it: a keepsake
 * outlives it, and a haunt made for one person retires the moment its visit is
 * logged, under the very screen that logged it. This says so, and offers a way
 * out, where rendering nothing would strand someone on a black screen.
 */
export default function GonePlace() {
  const { goBack, setTab } = useApp()
  return (
    <div className="ink-surface screen-in flex h-full flex-col">
      <ScreenHeader title="" onBack={goBack} />
      <div className="flex flex-1 flex-col items-center justify-center px-10 pb-24 text-center">
        <Stamp slot="chainEmpty" eager className="w-[164px]" />
        <h1 className="mt-6 text-[20px] font-medium tracking-[-0.02em] text-ink">
          this place isn’t here any more
        </h1>
        <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
          some haunts are only for one person, or one season. if you made it, the
          keepsake stays yours.
        </p>
        <div className="mt-8 w-full">
          <DrawnButton onClick={() => setTab('map')}>back to the map</DrawnButton>
        </div>
      </div>
    </div>
  )
}
