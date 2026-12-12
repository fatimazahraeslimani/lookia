import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api, { errorMessage } from '../../api/client'
import Icon from '../../components/ui/Icon'
import MovementForm from './MovementForm'
import ProductForm from './ProductForm'
import { Async, BackLink, EMPTY, Confirm, Empty, MOVE_TYPES, PageHead, StatCard, StockBadge, fmtDate, money, signed, useCurrency, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function ProductDetail() {
  const { id } = useParams()
  const state = useFetch(`/products/${id}`)
  return <>
    <BackLink to="/produits">Produits</BackLink>
    <Async state={state} kind="page">{(p) => <Detail p={p} reload={state.reload} />}</Async>
  </>
}

function Detail({ p, reload }) {
  const navigate = useNavigate()
  const notify = useToast()
  const { can } = useAuth()
  const cur = useCurrency()
  const [modal, setModal] = useState(null)
  const [photo, setPhoto] = useState(null) // photo about to be deleted
  const merchant = can('merchant')
  const margin = p.sale_price - p.purchase_price

  const archive = async () => {
    try { await api.patch(`/products/${p.id}/archive`); notify(p.is_archived ? 'Produit restauré.' : 'Produit archivé.'); reload() } catch (e) { notify(errorMessage(e), 'error') }
  }
  const remove = async () => {
    const r = await api.delete(`/products/${p.id}`)
    notify(r.data?.message || 'Produit supprimé.')
    if (r.data?.archived) reload(); else navigate('/produits')
  }
  const removePhoto = async () => { await api.delete(`/products/${p.id}/images/${photo.id}`); notify('Photo supprimée.'); reload() }

  return (
    <>
      <PageHead title={p.name} subtitle={<>Réf. {p.sku} · {p.category?.name || 'Sans catégorie'} {p.is_archived && <span className="badge badge-neutral">Archivé</span>}</>}>
        {merchant && p.images.length > 0 && !p.is_archived && <Link className="btn btn-outline" to={`/essayage-virtuel?product=${p.id}`}><Icon name="sparkles" />Essayer avec l'IA</Link>}
        <button type="button" className="btn btn-outline" onClick={() => setModal('edit')}><Icon name="edit" />Modifier</button>
        <button type="button" className="btn btn-primary" onClick={() => setModal('move')}><Icon name="swap" />Mouvement de stock</button>
      </PageHead>
      <div className="kpi-grid">
        <StatCard label="Quantité en stock" value={p.quantity} foot={<><StockBadge status={p.stock_status} /><span className="muted">Alerte à {p.min_threshold}</span></>} />
        <StatCard label="Prix de vente" value={money(p.sale_price, '').trim()} unit={cur} foot={<span className="muted">Achat : {money(p.purchase_price, cur)}</span>} />
        <StatCard label="Marge par pièce" value={money(margin, '').trim()} unit={cur} tone={margin < 0 ? 'danger' : ''} foot={p.sale_price > 0 && <span className="muted">{Math.round((margin / p.sale_price) * 100)} % du prix de vente</span>} />
        <StatCard label="Valeur en stock" value={money(p.quantity * p.purchase_price, '').trim()} unit={cur} foot={<span className="muted">{p.supplier?.name || 'Sans fournisseur'}</span>} />
      </div>
      <div className="dash-row">
        <section className="card">
          <div className="card-title"><h2>Photos</h2></div>
          {p.images.length ? (
            <div className="photo-grid">{p.images.map((img) => (
              <figure key={img.id} className="photo"><img src={img.url} alt={`${p.name}, photo`} />{!!img.is_main && <figcaption>Principale</figcaption>}
                <button type="button" className="photo-del" onClick={() => setPhoto(img)} aria-label="Supprimer cette photo"><Icon name="trash" size={16} /></button></figure>))}</div>
          ) : <Empty icon="image" title="Aucune photo" action={<button type="button" className="btn btn-outline" onClick={() => setModal('edit')}><Icon name="upload" />Ajouter des photos</button>}>Une photo permet de retrouver l'article en caisse et de lancer un essayage IA.</Empty>}
          {p.description && <><h3 className="sub">Description</h3><p className="prose">{p.description}</p></>}
          {p.variants.length > 0 && <><h3 className="sub">Tailles et couleurs</h3>
            <div className="table-wrap"><table className="table no-stack table-fit"><thead><tr><th>Taille</th><th>Couleur</th><th>Modèle</th><th className="num">Quantité</th></tr></thead>
              <tbody>{p.variants.map((v) => <tr key={v.id}><td className="strong">{v.size || EMPTY}</td><td>{v.color || EMPTY}</td><td>{v.model || EMPTY}</td><td className="num">{v.quantity}</td></tr>)}</tbody></table></div>
            <p className="field-hint">Quantités indicatives : une vente met à jour le stock total du produit, pas celui de chaque taille.</p></>}
        </section>
        <div className="stack">
          <section className="card">
            <div className="card-title"><h2>Derniers mouvements</h2></div>
            <div className="list">{p.movements.map((m) => (
              <div key={m.id} className="list-item"><span><span className={`badge badge-${MOVE_TYPES[m.type][0]}`}>{MOVE_TYPES[m.type][1]} {signed(m)}</span> {m.reason}<br /><small className="muted">{m.user?.name || EMPTY} · {fmtDate(m.created_at, true)}</small></span>
                <span className="num strong">{m.quantity_before} → {m.quantity_after}</span></div>))}
              {!p.movements.length && <p className="muted">Aucun mouvement pour ce produit.</p>}</div>
          </section>
          {merchant && <section className="card stack">
            <div><h2>Retirer du catalogue</h2><p className="muted">Un produit archivé n'est plus proposé en caisse ; son historique reste disponible.</p></div>
            <div className="row">
              <button type="button" className="btn btn-sm btn-outline" onClick={archive}><Icon name="archive" />{p.is_archived ? 'Restaurer' : 'Archiver'}</button>
              <button type="button" className="btn btn-sm btn-ghost-danger" onClick={() => setModal('delete')}><Icon name="trash" />Supprimer</button>
            </div>
          </section>}
        </div>
      </div>
      {modal === 'edit' && <ProductForm product={p} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />}
      {modal === 'move' && <MovementForm product={p} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />}
      {modal === 'delete' && <Confirm title="Supprimer ce produit ?" label="Supprimer" message="Suppression définitive. S'il est lié à des ventes ou à des achats, il sera archivé à la place." onClose={() => setModal(null)} onConfirm={remove} />}
      {photo && <Confirm title="Supprimer cette photo ?" label="Supprimer" message="La photo sera retirée du produit. Cette action est définitive." onClose={() => setPhoto(null)} onConfirm={removePhoto} />}
    </>
  )
}
