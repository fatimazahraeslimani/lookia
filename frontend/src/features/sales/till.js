/**
 * Caisse : calculs purs, identiques aux règles du serveur (App\Services\SaleService).
 * Le serveur recalcule tout ; ces fonctions servent l'affichage instantané à la caisse.
 */
export const METHODS = {
  cash: { label: 'Espèces', icon: 'money' },
  card: { label: 'Carte', icon: 'card' },
  transfer: { label: 'Virement', icon: 'swap' },
  cheque: { label: 'Chèque', icon: 'edit' },
  credit: { label: 'Avoir', icon: 'tag' },
}
export const methodLabel = (m) => (m === 'mixed' ? 'Paiement mixte' : METHODS[m]?.label || 'Non précisé')

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

/** Sous-total, remise (montant ou %), total net. */
export function totals(lines, discountType = null, discountValue = 0) {
  const subtotal = r2(lines.reduce((s, l) => s + r2(Number(l.price) * Number(l.quantity || 0)), 0))
  const v = Math.max(0, Number(discountValue) || 0)
  const discount = discountType === 'percent' ? r2(subtotal * Math.min(v, 100) / 100)
    : discountType === 'amount' ? Math.min(r2(v), subtotal) : 0
  return { subtotal, discount, total: r2(subtotal - discount) }
}

/**
 * Paiements envoyés au serveur à partir de la saisie de la caisse.
 * - mode « full » : un seul moyen, montant = total ; les espèces gardent le montant reçu pour la monnaie ;
 * - mode « split » : plusieurs moyens saisis ; les espèces ne comptent que pour ce qui reste à payer ;
 * - mode « credit » : vente à crédit, avec éventuellement un acompte.
 */
export function buildPayments({ mode, method, rows = [], deposit = 0, depositMethod = 'cash', cashReceived }, total) {
  if (total <= 0) return { payments: [], change: 0, paid: 0 }
  if (mode === 'credit') {
    const amount = Math.min(r2(deposit), total)
    return { payments: amount > 0 ? [{ method: depositMethod, amount }] : [], change: 0, paid: amount }
  }
  if (mode === 'split') {
    let left = total
    const payments = []
    let change = 0
    // Les moyens autres que les espèces d'abord : les espèces couvrent le reste et rendent la monnaie
    for (const row of [...rows].sort((a, b) => (a.method === 'cash') - (b.method === 'cash'))) {
      const amount = r2(row.amount)
      if (amount <= 0) continue
      const applied = row.method === 'cash' ? Math.min(amount, left) : amount
      if (row.method === 'cash') change = r2(change + amount - applied)
      if (applied > 0) payments.push({ method: row.method, amount: r2(applied) })
      left = r2(left - applied)
    }
    return { payments, change, paid: r2(total - Math.max(left, 0)) }
  }
  const received = method === 'cash' && cashReceived !== '' && cashReceived != null ? r2(cashReceived) : null
  return { payments: [{ method, amount: total }], change: received != null ? Math.max(0, r2(received - total)) : 0, paid: total }
}

/** Valeur rendue d'une ligne lors d'un retour (remise de la vente répartie au prorata). */
export function returnValue(sale, detail, quantity) {
  const ratio = sale.subtotal > 0 ? sale.total_amount / sale.subtotal : 1
  return r2(detail.unit_price * quantity * ratio)
}

/** Remboursement d'un retour : seulement ce qui a été payé en trop une fois les articles rendus. */
export function refundFor(sale, value) {
  const returned = r2(sale.returned_amount + value)
  const overpaid = r2(sale.paid_amount - (sale.total_amount - returned))
  return Math.max(0, Math.min(value, overpaid))
}

/** Lien WhatsApp (numéros marocains : 06 / 07 / 05 → 212…). */
export function whatsappLink(phone, text = '') {
  let d = String(phone || '').replace(/[^\d+]/g, '')
  if (!d) return null
  if (d.startsWith('+')) d = d.slice(1)
  else if (d.startsWith('00')) d = d.slice(2)
  else if (/^0[5-7]\d{8}$/.test(d)) d = `212${d.slice(1)}`
  if (d.length < 9) return null
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}
