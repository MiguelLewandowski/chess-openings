import { Transform } from 'class-transformer'
import { normalizeEmail } from '@chess-openings/domain'

// On every DTO field that names an account by e-mail, so it is stored and looked up in one
// spelling. A value that is not text goes on untouched, for @IsEmail to refuse.
export const NormalizedEmail = () => Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? normalizeEmail(value) : value))
