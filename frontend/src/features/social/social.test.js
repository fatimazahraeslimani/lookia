import { describe, expect, it } from 'vitest'
import { hashtagCount, notes, problems, textBudget, textFor } from './social'
import { dayKey, minScheduleInput, toZonedInput, zonedToUtc } from './time'
import { chunkCount, guessType } from './upload'

const rules = {
  public_media: true,
  platforms: {
    instagram: { name: 'Instagram', types: ['post', 'story', 'video'], text_max: 2200, hashtags_max: 30, images_max: 10, feed_ratio: [0.8, 1.91], story_video: [3, 60, 100], video: [3, 900, 300] },
    facebook: { name: 'Facebook', types: ['post', 'story', 'video'], text_max: 63206, images_max: 10, story_video: [3, 60, 250], reel: [3, 90], video: [1, 14400, 250] },
    tiktok: { name: 'TikTok', types: ['post', 'video'], title_max: 90, photo_text_max: 4000, video_text_max: 2200, images_max: 35, video: [3, 600, 250] },
  },
}
const img = (width, height) => ({ width, height })

describe('règles de publication (miroir de PlatformRules)', () => {
  it('adapte (sans bloquer) une image hors du format du fil Instagram', () => {
    expect(problems(rules, { content_type: 'post', images: [img(1080, 1350)] }, 'instagram')).toEqual([])
    expect(problems(rules, { content_type: 'post', images: [img(1000, 1500)] }, 'instagram')).toEqual([])
    expect(notes(rules, { content_type: 'post', images: [img(1000, 1500)] }, 'instagram')[0]).toContain('adaptées au format 4:5')
    expect(notes(rules, { content_type: 'post', images: [img(1080, 1350)] }, 'instagram')).toEqual([])
  })

  it('TikTok ne propose pas de stories et exige un mode de publication', () => {
    expect(problems(rules, { content_type: 'story', images: [img(1080, 1920)] }, 'tiktok')).toEqual(['TikTok ne propose pas de story.'])
    expect(problems(rules, { content_type: 'post', images: [img(1080, 1350)] }, 'tiktok')[0]).toContain('Publier directement')
    expect(problems(rules, { content_type: 'post', images: [img(1080, 1350)], tiktok: { post_mode: 'DIRECT_POST' } }, 'tiktok')[0]).toContain('qui peut voir')
    expect(problems(rules, { content_type: 'post', images: [img(1080, 1350)], tiktok: { post_mode: 'MEDIA_UPLOAD' } }, 'tiktok')).toEqual([])
    expect(problems(rules, { content_type: 'post', images: [img(1080, 1350)] }, 'tiktok', { connected: false })).toEqual([]) // publication manuelle
  })

  it('vérifie la durée des vidéos par réseau', () => {
    const v = (duration) => ({ content_type: 'video', video: { duration, width: 1080, height: 1920, size: 5e6 }, tiktok: { post_mode: 'MEDIA_UPLOAD' } })
    expect(problems(rules, v(2), 'instagram')[0]).toContain('au moins 3 secondes')
    expect(problems(rules, v(700), 'tiktok')[0]).toContain('10 min')
    expect(problems(rules, v(700), 'instagram')).toEqual([])
    expect(problems(rules, { content_type: 'story', video: { duration: 75, width: 1080, height: 1920 } }, 'instagram')[0]).toContain('en story')
    expect(problems(rules, { content_type: 'video' }, 'facebook')).toEqual(['Ajoutez une vidéo.'])
  })

  it('compte le texte et les hashtags comme Instagram', () => {
    const tags = Array.from({ length: 31 }, (_, i) => `#tag${i}`).join(' ')
    expect(hashtagCount('Robe #été #caftan_maroc et #2026')).toBe(3)
    expect(problems(rules, { content_type: 'post', images: [img(1080, 1080)], hashtags: tags }, 'instagram')).toContain('Instagram accepte 30 hashtags au maximum.')
    expect(problems(rules, { content_type: 'post', images: [img(1080, 1080)], caption: 'a'.repeat(2190), hashtags: '#caftan #maroc' }, 'instagram')[0]).toContain('2 200')
    expect(problems(rules, { content_type: 'story', images: [img(1080, 1920)], caption: 'a'.repeat(3000) }, 'instagram')).toEqual([]) // pas de texte en story
  })

  it('utilise le texte personnalisé du réseau quand il existe', () => {
    const d = { caption: 'Commun', hashtags: '#mode', captions: { tiktok: 'Spécial TikTok', facebook: '  ' } }
    expect(textFor(d, 'tiktok')).toBe('Spécial TikTok\n\n#mode')
    expect(textFor(d, 'facebook')).toBe('Commun\n\n#mode')
    expect(textFor({ caption: 'Sans hashtag' }, 'instagram')).toBe('Sans hashtag')
    expect(textBudget({ content_type: 'post' }, ['facebook', 'instagram'])).toBe(2200)
  })

  it('explique ce qui se passera réellement', () => {
    expect(notes({ ...rules, public_media: false }, { content_type: 'post' }, 'instagram')[0]).toContain('vous publierez vous-même')
    expect(notes(rules, { content_type: 'video', video: { width: 1080, height: 1920, duration: 30 } }, 'facebook')).toContain('Publiée en Reel sur votre Page.')
    expect(notes(rules, { content_type: 'post' }, 'facebook', { connected: false })[0]).toContain('Aucun compte connecté')
  })
})

describe('dates dans le fuseau de la boutique', () => {
  it('convertit une heure de Casablanca en UTC et inversement', () => {
    const utc = zonedToUtc('2026-11-20T10:00', 'Africa/Casablanca')
    expect(toZonedInput(utc, 'Africa/Casablanca')).toBe('2026-11-20T10:00')
    expect(zonedToUtc('2026-07-01T10:00', 'Europe/Paris')).toBe('2026-07-01T08:00:00.000Z')
    expect(zonedToUtc('2026-01-15T10:00', 'Europe/Paris')).toBe('2026-01-15T09:00:00.000Z')
    expect(toZonedInput('2026-07-01T08:00:00Z', 'Europe/Paris')).toBe('2026-07-01T10:00')
    expect(zonedToUtc('')).toBeNull()
  })

  it('regroupe par jour local et propose un horaire dans 5 minutes', () => {
    expect(dayKey('2026-07-01T23:30:00Z', 'Europe/Paris')).toBe('2026-07-02')
    expect(minScheduleInput('UTC', Date.UTC(2026, 0, 1, 9, 58))).toBe('2026-01-01T10:03')
  })
})

describe('envoi par morceaux', () => {
  it('découpe en morceaux de 5 Mo et reconnaît les formats', () => {
    const MB5 = 5 * 1024 * 1024
    expect(chunkCount(1000, MB5)).toBe(1)
    expect(chunkCount(MB5, MB5)).toBe(1)
    expect(chunkCount(MB5 * 2 + 1, MB5)).toBe(3)
    expect(guessType({ name: 'IMG_0001.MOV', type: '' })).toBe('video/quicktime')
    expect(guessType({ name: 'a.webp', type: 'image/webp' })).toBe('image/webp')
  })
})
