import { describe, expect, it } from 'vitest'
import type { CourseOffer } from '../../read-models/opening.read-model'
import { EditCourseOffer, OfferWithoutNameError, PriceWithoutAddressError } from '../EditCourseOffer'
import { CourseNotFoundError } from '../ManageCourseAccess'

function setup() {
  const saved = new Map<string, CourseOffer>()
  const edit = new EditCourseOffer({
    courseExists: async (course) => course === 'siciliana',
    save: async (course, offer) => void saved.set(course, offer),
    setLessonVideo: async () => true,
  })
  return { saved, edit }
}

describe('EditCourseOffer', () => {
  it('keeps what was filled in, trimmed, and nothing for a blank field', async () => {
    const { saved, edit } = setup()
    await edit.execute('siciliana', {
      authorName: ' Professor Exemplo ',
      authorPhoto: '',
      authorBio: '  ',
      authorLinks: ['https://exemplo.com ', ' '],
      buyUrl: 'https://loja.exemplo.com/curso',
      priceText: ' R$ 10 ',
    })
    expect(saved.get('siciliana')).toEqual({
      author: { name: 'Professor Exemplo', photo: null, bio: null, links: ['https://exemplo.com'] },
      buyUrl: 'https://loja.exemplo.com/curso',
      priceText: 'R$ 10',
    })
  })

  it('clears the offer when everything is blank', async () => {
    const { saved, edit } = setup()
    await edit.execute('siciliana', {})
    expect(saved.get('siciliana')).toEqual({ author: null, buyUrl: null, priceText: null })
  })

  it('refuses what would not show: a bio without a name, a price without an address', async () => {
    const { saved, edit } = setup()
    await expect(edit.execute('siciliana', { authorBio: 'Treinador.' })).rejects.toThrow(OfferWithoutNameError)
    await expect(edit.execute('siciliana', { priceText: 'R$ 10' })).rejects.toThrow(PriceWithoutAddressError)
    expect(saved.size).toBe(0)
  })

  it('refuses a course that does not exist', async () => {
    await expect(setup().edit.execute('outra', { authorName: 'Professor Exemplo' })).rejects.toThrow(CourseNotFoundError)
  })
})
