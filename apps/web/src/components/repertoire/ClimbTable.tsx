import { RATING_BANDS, isEssential, type RepertoireClimb } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format, formatNumber } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { lineText, numbered } from '@/lib/repertoire'

// More rows than this do not help anybody choose, and would push the button out of the screen.
const ROWS = 6

// How often each of the positions comes up against each band, with the student's own in sight.
export function ClimbTable({ climb: { band: here, became } }: { climb: RepertoireClimb }) {
  const { t, locale } = useI18n()
  const { band: b, side, games: { climb: c } } = t.repertoire
  return (
    <table className="w-full table-fixed border-separate border-spacing-0">
      <thead>
        <tr className="align-bottom text-[16px] leading-tight text-ink-600 lg:text-[17px]">
          <th scope="col" className="w-[32%] py-2 pr-1.5 text-left font-semibold">{c.noAnswer}</th>
          {RATING_BANDS.map((band) => (
            <th key={band} scope="col" className={cn('border-x-2 px-0.5 py-2 text-center font-semibold', band === here ? 'border-t-2 border-ink-900 bg-surface-raised text-ink-900' : 'border-transparent')}>
              {b.names[band]}
              {band === here && <small className="block text-[16px] font-normal max-lg:sr-only">{c.here}</small>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {became.slice(0, ROWS).map(({ color, line, reach }, row, rows) => (
          <tr key={`${color} ${line.join(' ')}`} className="text-[16px] text-ink-600 lg:text-[18px]">
            <th scope="row" className="border-t border-paper-edge py-1.5 pr-1.5 text-left font-normal text-ink-900">
              {numbered(line.length - 1, line[line.length - 1], locale)}
              <small className="block text-[16px] leading-tight text-ink-600">{line.length > 1 ? format(c.after, { side: side.with[color], line: lineText(line.slice(0, -1), locale) }) : side.with[color]}</small>
            </th>
            {RATING_BANDS.map((band) => (
              <td
                key={band}
                className={cn(
                  'border-x-2 border-t border-t-paper-edge px-0.5 text-center',
                  band === here ? 'border-x-ink-900 bg-surface-raised' : 'border-x-transparent',
                  band === here && row === rows.length - 1 && 'border-b-2 border-b-ink-900',
                  isEssential({ reach: reach[band] }) && 'font-bold text-ribbon-ink',
                )}
              >
                {reach[band] > 0 ? format(c.oneIn, { count: formatNumber(locale, Math.round(1 / reach[band])) }) : c.rare}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
