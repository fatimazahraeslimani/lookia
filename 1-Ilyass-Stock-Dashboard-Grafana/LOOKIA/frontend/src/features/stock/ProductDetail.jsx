import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api, { errorMessage } from '../../api/client'
import Icon from '../../components/ui/Icon'
import MovementForm from './MovementForm'
import ProductForm from './ProductForm'
import { EMPTY, Confirm, MOVE_TYPES, PageHead, Spinner, StockBadge, fmtDate, money, useCurrency, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const notify = useToast()
  const { can } = useAuth()
  const cur = useCurrency()
  const { data: p, loading, reload } = useFetch(`/products/${id}`)
  const [modal, setModal] = useState(null)
  if (loading || !p) return <Spinner />

  const archive = async () => { await api.patch(`/products/${p.id}/archive`); notify(p.is_archived ? 'Produit restauré.' : 'Produit archivé.'); reload() }
  const remove = async () => {
    try { const r = await api.delete(`/products/${p.id}`); notify(r.data?.message || 'Produit supprimé.'); r.data?.archived ? reload() : navigate('/produits') } catch (e) { notify(errorMessage(e), 'error') }
  }
  const delImage = async (img) => { await api.delete(`/products/${p.id}/images/${img.id}`); reload() }

  return (
    <>
      <PageHead title={p.name} subtitle={<>SKU {p.sku} · {p.category?.name || 'Sans catégorie'} {p.is_archived && <span className="badge badge-primary">Archivé</span>}</>}>
        <Link to="/produits" className="btn btn-outline">Retour</Link>
        <button className="btn btn-secondary" onClick={() => setModal('move')}><Icon name="refresh" />Mouvement</button>
        <button className="btn btn-primary" onClick={() => setModal('edit')}><Icon name="edit" />Modifier</button>
      </PageHead>
      <div className="grid grid-3" style={{ marginBottom: 20 }}>
        <div className="card"><div className="muted">Quantité en stock</div><div className="stat-value">{p.quantity}</div><StockBadge status={p.stock_status} /> <small className="muted">seuil {p.min_threshold}</small></div>
        <div className="card"><div className="muted">Prix d'achat / vente</div><div className="stat-value" style={{ fontSize: '1.2rem' }}>{money(p.purchase_price, cur)} / {money(p.sale_price, cur)}</div><small className="muted">Marge unitaire : {money(p.sale_price - p.purchase_price, cur)}</small></div>
        <div className="card"><div className="muted">Fournisseur</div><div className="stat-value" style={{ fontSize: '1.2rem' }}>{p.supplier?.name || EMPTY}</div><small className="muted">Valeur stock : {money(p.quantity * p.purchase_price, cur)}</small></div>
      </div>
      <div className="grid grid-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <h2 style={{ marginBottom: 12 }}>Photos</h2>
          <div className="pick-grid">{p.images.map((img) => (
            <div key={img.id} className="pick" style={{ cursor: 'default' }}><img src={img.url} alt="" />{img.is_main && <span className="pick-label">Principale</span>}
              <button className="pick-del" onClick={() => delImage(img)} aria-label="Supprimer la photo"><Icon name="x" size={12} /></button></div>))}</div>
          {!p.images.length && <p className="muted">Aucune photo. Ajoutez-en via « Modifier » pour utiliser ce produit dans l'essayage virtuel.</p>}
          {p.description && <><h3 className="section-title">Description</h3><p>{p.description}</p></>}
          {p.variants.length > 0 && <><h3 className="section-title">Variantes</h3>
            <div className="table-wrap"><table className="table"><thead><tr><th>Taille</th><th>Couleur</th><th>Modèle</th><th>SKU</th><th className="num">Qté</th></tr></thead>
              <tbody>{p.variants.map((v) => <tr key={v.id}><td>{v.size || EMPTY}</td><td>{v.color || EMPTY}</td><td>{v.model || EMPTY}</td><td>{v.sku || EMPTY}</td><td className="num">{v.quantity}</td></tr>)}</tbody></table></div></>}
          {can('merchant') && <div className="row" style={{ marginTop: 18 }}>
            <button className="btn btn-outline btn-sm" onClick={archive}><Icon name="archive" />{p.is_archived ? 'Restaurer' : 'Archiver'}</button>
            <button className="btn btn-outline btn-sm" onClick={() => setModal('delete')}><Icon name="trash" />Supprimer</button>
            <Link className="btn btn-secondary btn-sm" to={`/essayage-virtuel?product=${p.id}`}><Icon name="shirt" />Essayage virtuel</Link>
          </div>}
        </div>
        <div className="card">
          <h2 style={{ marginBottom: 12 }}>Historique des mouvements</h2>
          <div className="list">{p.movements.map((m) => (
            <div key={m.id} className="list-item"><span><span className={`badge badge-${MOVE_TYPES[m.type][0]}`}>{MOVE_TYPES[m.type][1]}</span> {m.reason}<br /><small className="muted">{m.user?.name || EMPTY} · {fmtDate(m.created_at, true)}</small></span>
              <span className="num"><strong>{m.quantity_before} → {m.quantity_after}</strong></span></div>))}
            {!p.movements.length && <p className="muted">Aucun mouvement.</p>}</div>
        </div>
      </div>
      {modal === 'edit' && <ProductForm product={p} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />}
      {modal === 'move' && <MovementForm product={p} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />}
      {modal === 'delete' && <Confirm message="Supprimer définitivement ce produit ? S'il est lié à des ventes ou achats, il sera archivé." onClose={() => setModal(null)} onConfirm={remove} />}
    </>
  )
}
