import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import { useToast } from '../../context/ToastContext'
import Icon from '../../components/ui/Icon'
import BrandLogo from '../../components/ui/BrandLogo'
import Composer from '../social/Composer'
import { Modal, useFetch } from '../../components/ui'

const NAMES = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' }

/**
 * Partage d'une image générée :
 * 1. publication directe via les API officielles (comptes connectés) ;
 * 2. alternatives quand la publication directe n'est pas possible : partage natif de l'appareil
 *    (Web Share API, ex. vers l'app Instagram/TikTok sur mobile), téléchargement, lien.
 */
export default function ShareDialog({ generation, onClose }) {
  const notify = useToast()
  const accounts = useFetch('/social/accounts').data
  const [publish, setPublish] = useState(false)
  const connected = (accounts?.accounts || []).filter((a) => a.status === 'connected')
  const platforms = [...new Set(connected.map((a) => a.platform))]

  const blob = async () => (await api.get(`/tryon/generations/${generation.id}/download`, { responseType: 'blob' })).data
  const file = async () => new File([await blob()], `lookia-${generation.id}.jpg`, { type: 'image/jpeg' })
  const canNativeShare = typeof navigator !== 'undefined' && !!navigator.canShare

  const nativeShare = async () => {
    try {
      const f = await file()
      if (!navigator.canShare({ files: [f] })) { notify('Le partage de fichiers n\'est pas pris en charge par ce navigateur.', 'error'); return }
      await navigator.share({ files: [f], title: generation.product?.name || 'LOOKIA' })
    } catch (e) { if (e?.name !== 'AbortError') notify('Partage annulé ou impossible.', 'error') }
  }
  const download = async () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = `lookia-${generation.id}.jpg`; a.click(); URL.revokeObjectURL(a.href)
  }
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(generation.result_url); notify('Lien de l\'image copié.') } catch { notify('Copie impossible.', 'error') }
  }

  if (publish) {
    return <Composer onClose={onClose} onSaved={onClose} preset={{ product_id: generation.product_id,
      media: [{ source: 'generated', id: generation.id, url: generation.result_url, label: generation.product?.name, product_id: generation.product_id }] }} />
  }

  return (
    <Modal title="Partager l'image" onClose={onClose}>
      <div className="share-preview"><img src={generation.result_url} alt="" /></div>

      <div className="share-option share-primary">
        <div>
          <strong>Publier sur mes réseaux</strong>
          <p className="muted">{!accounts ? 'Chargement des comptes…' : platforms.length
            ? <>Comptes connectés : {platforms.map((p) => <span key={p} className="platform" style={{ marginRight: 8 }}><BrandLogo name={p} size={16} />&nbsp;{NAMES[p]}</span>)}</>
            : 'Aucun compte connecté pour l\'instant.'}</p>
        </div>
        {accounts && (platforms.length
          ? <button className="btn btn-primary" onClick={() => setPublish(true)}><Icon name="send" />Publier</button>
          : <Link className="btn btn-primary" to="/reseaux-sociaux/comptes"><Icon name="link" />Connecter un compte</Link>)}
      </div>

      <div className="section-title">Autres moyens de partage</div>
      <div className="share-grid">
        {canNativeShare && <button className="share-tile" onClick={nativeShare}><Icon name="share" /><span>Partager via l'appareil</span><small>Instagram, TikTok, WhatsApp… (mobile)</small></button>}
        <button className="share-tile" onClick={download}><Icon name="download" /><span>Télécharger</span><small>JPEG haute qualité</small></button>
        <button className="share-tile" onClick={copyLink}><Icon name="copy" /><span>Copier le lien</span><small>URL de l'image</small></button>
        <a className="share-tile" href="https://www.tiktok.com/upload" target="_blank" rel="noreferrer"><Icon name="external" /><span>Ouvrir TikTok</span><small>Après téléchargement</small></a>
      </div>
    </Modal>
  )
}
