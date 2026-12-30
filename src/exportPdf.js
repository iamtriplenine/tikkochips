// TIKKO-EXPORT-PDF-V1 : toutes les donnees clients dans un PDF (local)
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { adminPickUsers, adminUserDetail } from './api'

const clean = (v) => String(v ?? '—').replace(/[\u202f\u00a0]/g, ' ').replace(/’/g, "'").replace(/[^\x20-\xff\n—]/g, '').replace(/—/g, '-')
const num = (v) => clean(new Intl.NumberFormat('fr-FR').format(Number(v) || 0))
const day = (v) => (v ? clean(new Date(v).toLocaleString('fr-FR')) : '-')
const STATUS = { approved: 'Validé', pending: 'En attente', rejected: 'Refusé' }

export async function exportAll(code, progress) {
  // liste complete des clients (jusqu'a 20 000)
  const { users } = await adminPickUsers(code) // memes en-tetes que le panel admin

  const all = []
  for (let i = 0; i < users.length; i += 4) {
    // une erreur arrete tout : jamais de fichier incomplet
    all.push(...(await Promise.all(users.slice(i, i + 4).map((u) => adminUserDetail(code, u.id)))))
    progress(`${all.length} / ${users.length} clients…`)
  }

  const doc = new jsPDF()
  const table = (head, body, extra) =>
    autoTable(doc, {
      startY: doc.lastAutoTable ? doc.lastAutoTable.finalY + 6 : 30,
      head: head && [head],
      body,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 30, 32] },
      ...extra,
    })
  const title = (text) => {
    doc.setFontSize(14)
    doc.text(clean(text), 14, 20)
    doc.lastAutoTable = null
  }
  const sum = (k) => all.reduce((s, d) => s + (Number(d.user[k]) || 0), 0)

  title(`Tikko Chips - export du ${new Date().toLocaleDateString('fr-FR')}`)
  table(null, [
    ['Nombre de clients', num(all.length)],
    ['Total des soldes (FCFA)', num(sum('wd_balance'))],
  ])
  table(['Nom', 'Téléphone', 'Solde', 'Filleuls', 'Badge'],
    all.map(({ user: u, totals: t }) => [clean(u.name), clean(u.contact), num(u.wd_balance), num(t.referrals_n), u.badge ? 'Oui' : 'Non']))

  for (const d of all) {
    const { user: u, totals: t } = d
    doc.addPage()
    title(`${u.name} - ${u.contact}`)
    table(null, [
      ['Inscrit le', day(u.created_at)],
      ['Badge', u.badge ? 'Oui' : 'Non'],
      ['Parrain', clean(u.parent_name || 'Aucun')],
      ['Personnes parrainées', num(t.referrals_n)],
      ['Solde / bonus', `${num(u.wd_balance)} / ${num(u.bonus_balance)}`],
      ['Dépôts validés / en attente', `${num(t.dep_ok)} / ${num(t.dep_pending)}`],
      ['Retraits validés / en attente', `${num(t.wd_ok)} / ${num(t.wd_pending)}`],
      ['Achats', `${num(t.orders_n)} produit(s), ${num(t.spent)} FCFA`],
      ['Gains / commissions de parrainage', `${num(t.earned)} / ${num(t.commissions)}`],
      ['Numéro de retrait', clean(d.wd?.phone || '-')],
    ])
    const ops = [
      ...d.deposits.map((x) => [x.created_at, 'Dépôt', x.method, x.amount, STATUS[x.status] || x.status]),
      ...d.withdrawals.map((x) => [x.created_at, 'Retrait', `${x.method} ${x.phone || ''}`, x.amount, STATUS[x.status] || x.status]),
      ...d.orders.map((x) => [x.created_at, 'Achat', x.name, x.price, '-']),
      ...d.earnings.map((x) => [x.created_at, 'Gain / mouvement', x.description, x.amount, '-']),
    ].sort((a, b) => new Date(b[0]) - new Date(a[0]))
    if (ops.length) table(['Date', 'Type', 'Détail', 'Montant', 'Statut'], ops.map(([date, type, info, amount, st]) => [day(date), type, clean(info), num(amount), clean(st)]))
    if (d.referrals.length) table(['Filleul', 'Téléphone', 'Inscrit le'], d.referrals.map((r) => [clean(r.name), clean(r.contact), day(r.created_at)]))
    if ([d.deposits, d.withdrawals, d.orders, d.referrals].some((l) => l.length >= 100) || d.earnings.length >= 150) {
      table(null, [['Attention : historique limité aux dernières opérations (100 par liste, 150 gains).']])
    }
  }
  doc.save(`tikko-clients-${new Date().toISOString().slice(0, 10)}.pdf`)
}
