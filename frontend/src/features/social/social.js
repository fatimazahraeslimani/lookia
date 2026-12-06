/*
 * Réseaux sociaux : libellés et règles de publication partagés par le Studio, les Publications,
 * l'éditeur de publication et le calendrier. Les règles viennent de GET /social/rules
 * (backend : App\Services\Social\PlatformRules) ; problems() en est le miroir côté navigateur
 * pour afficher la compatibilité en direct, avant tout envoi.
 */

export const PLATFORMS = ['instagram', 'facebook', 'tiktok']
export const NAMES = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' }

export const TYPES = {
  post: { label: 'Publication', hint: 'Photo ou carrousel', icon: 'image' },
  story: { label: 'Story', hint: 'Image ou vidéo, visible 24 h', icon: 'phone' },
  video: { label: 'Vidéo / Reel', hint: 'Reel Instagram et Facebook, vidéo TikTok', icon: 'video' },
}
const TYPE_WORD = { post: 'publication photo', story: 'story', video: 'vidéo' }

/** État d'un réseau pour une publication : [couleur, libellé]. */
export const STATE_LABEL = {
  published: ['success', 'En ligne'], published_manually: ['success', 'Publiée par vous'], processing: ['info', 'En préparation'],
  inbox: ['warning', 'À finaliser dans TikTok'], manual: ['warning', 'À publier vous-même'], reconnect: ['danger', 'Compte à reconnecter'],
  failed: ['danger', 'Non publiée'],
}

/** Statut global d'une publication : [couleur, libellé]. */
export const STATUS_LABEL = {
  draft: ['primary', 'Brouillon'], scheduled: ['info', 'Programmée'], publishing: ['info', 'Publication en cours'], published: ['success', 'Publiée'],
  partial: ['warning', 'Publiée en partie'], failed: ['danger', 'Non publiée'], manual_required: ['warning', 'À publier vous-même'],
}

/** Onglet de la page Publications où apparaît une publication de ce statut. */
export const tabFor = (status) => ({ published: 'published', draft: 'drafts', scheduled: 'scheduled', publishing: 'scheduled' }[status] || 'todo')

export const TABS = [['todo', 'À traiter'], ['scheduled', 'Programmées'], ['published', 'Publiées'], ['drafts', 'Brouillons']]

export const PRIVACY = { PUBLIC_TO_EVERYONE: 'Tout le monde', MUTUAL_FOLLOW_FRIENDS: 'Amis (abonnements mutuels)', FOLLOWER_OF_CREATOR: 'Mes abonnés', SELF_ONLY: 'Moi uniquement' }

export const hashtagCount = (text = '') => (text.match(/(^|\s)#[\p{L}\p{N}_]+/gu) || []).length

/** Texte envoyé à un réseau : texte personnalisé éventuel, sinon texte commun, puis hashtags (même règle que le serveur). */
export function textFor(draft, platform) {
  const custom = draft.captions?.[platform]
  const caption = typeof custom === 'string' && custom.trim() ? custom : (draft.caption || '')
  return `${caption}\n\n${draft.hashtags || ''}`.trim()
}

const durationText = (s) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} secondes`)
const fmtLimit = (n) => n.toLocaleString('fr-FR').replace(/ /g, ' ')

function videoProblems(name, v, [min, max, mb], where = '') {
  const out = []
  const sfx = where ? ` ${where}` : ''
  if (v.duration && v.duration < min) out.push(`${name} demande une vidéo d'au moins ${min} secondes${sfx}.`)
  if (v.duration && v.duration > max + 0.5) out.push(`${name} accepte au maximum ${durationText(max)}${sfx}.`)
  if (v.size && mb && v.size > mb * 1_000_000) out.push(`${name} accepte au maximum ${mb} Mo${sfx}.`)
  return out
}

/**
 * Problèmes qui empêchent de publier ce contenu sur ce réseau (vide = compatible).
 * draft : { content_type, images: [{width, height}], video: {duration, width, height, size} | null, caption, hashtags, captions, tiktok }
 */
export function problems(rules, draft, platform, { connected = true } = {}) {
  const r = rules?.platforms?.[platform]
  if (!r) return []
  const name = r.name
  const type = draft.content_type || 'post'
  if (!r.types.includes(type)) return [`${name} ne propose pas de ${TYPE_WORD[type]}.`]
  const out = []
  const images = draft.images || []
  const video = draft.video

  if (type === 'post') {
    if (!images.length) out.push('Ajoutez au moins une image.')
    else if (images.length > r.images_max) out.push(`${name} accepte ${r.images_max} images au maximum par publication.`)
  } else if (type === 'story') {
    if (!video && images.length !== 1) out.push(images.length ? 'Une story contient une seule image ou une seule vidéo.' : 'Ajoutez une image ou une vidéo pour la story.')
    if (video) out.push(...videoProblems(name, video, r.story_video, 'en story'))
  } else if (!video) {
    out.push('Ajoutez une vidéo.')
  } else {
    out.push(...videoProblems(name, video, r.video))
  }

  const text = textFor(draft, platform)
  if (platform === 'instagram' && type !== 'story') {
    if (text.length > r.text_max) out.push('Le texte et les hashtags dépassent 2 200 caractères sur Instagram : raccourcissez-les.')
    if (hashtagCount(text) > r.hashtags_max) out.push('Instagram accepte 30 hashtags au maximum.')
  }
  if (platform === 'tiktok') {
    const t = draft.tiktok || {}
    // Sans compte TikTok connecté, la publication se fera à la main : pas de mode à choisir
    if (connected && !t.post_mode) out.push('Choisissez « Publier directement » ou « Envoyer dans l\'app TikTok ».')
    if (connected && t.post_mode === 'DIRECT_POST' && !t.privacy_level) out.push('Choisissez qui peut voir la publication TikTok.')
    const limit = type === 'video' ? r.video_text_max : r.photo_text_max
    if (text.length > limit) out.push(`Le texte dépasse ${fmtLimit(limit)} caractères sur TikTok.`)
    if ((t.title || '').length > r.title_max) out.push('Le titre TikTok dépasse 90 caractères.')
  }
  return out
}

/** Image hors du format du fil Instagram (4:5 à 1,91:1) : adaptée automatiquement par LOOKIA. */
export const outsideFeed = (rules, img) => !!(img?.width && img?.height && rules?.platforms?.instagram
  && (img.width / img.height < rules.platforms.instagram.feed_ratio[0] - 0.01 || img.width / img.height > rules.platforms.instagram.feed_ratio[1] + 0.01))

/** Informations utiles (non bloquantes) : ce qui se passera réellement sur ce réseau. */
export function notes(rules, draft, platform, { connected = true } = {}) {
  const out = []
  const type = draft.content_type || 'post'
  if (platform === 'instagram' && type === 'post' && (draft.images || []).some((i) => outsideFeed(rules, i))) {
    out.push('Les images trop hautes ou trop larges pour le fil Instagram sont adaptées au format 4:5 sur fond flou, sans recadrage (l\'original reste sur Facebook et TikTok).')
  }
  if (!connected) out.push('Aucun compte connecté : vous publierez vous-même (téléchargez le média depuis LOOKIA).')
  const needsPublic = platform === 'instagram' || (platform === 'tiktok' && type !== 'video')
  if (connected && needsPublic && rules && !rules.public_media) out.push(`${NAMES[platform]} télécharge le média depuis une adresse internet publique, que votre LOOKIA n'a pas encore : vous publierez vous-même.`)
  if (type === 'story') out.push('Une story s\'affiche 24 h, sans texte (le texte n\'est pas envoyé).')
  if (platform === 'tiktok' && type === 'video' && draft.tiktok?.post_mode === 'MEDIA_UPLOAD') out.push('Envoyée dans votre boîte de réception TikTok : ajoutez-y le texte puis publiez depuis l\'app.')
  if (platform === 'facebook' && type === 'video' && draft.video) {
    const v = draft.video
    const reel = v.height > v.width * 1.3 && v.duration >= 3 && v.duration <= 90
    out.push(reel ? 'Publiée en Reel sur votre Page.' : 'Publiée en vidéo sur votre Page (un Reel demande une vidéo verticale de 3 à 90 s).')
  }
  return out
}

/** Nombre de caractères restants pour le réseau le plus strict parmi ceux choisis. */
export function textBudget(draft, platforms) {
  const type = draft.content_type || 'post'
  const limits = platforms.map((p) => (p === 'instagram' ? 2200 : p === 'tiktok' ? (type === 'video' ? 2200 : 4000) : 63206))
  return limits.length ? Math.min(...limits) : 2200
}
