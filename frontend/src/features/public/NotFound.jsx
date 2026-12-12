import { Link } from 'react-router-dom'
import { Empty, PageHead } from '../../components/ui'

export default function NotFound() {
  return <>
    <PageHead title="Page introuvable" />
    <div className="card"><Empty icon="search" title="Cette adresse n'existe pas" action={<Link className="btn btn-primary" to="/">Retour à l'accueil</Link>}>Le lien est peut-être ancien, ou la page a changé de place.</Empty></div>
  </>
}
