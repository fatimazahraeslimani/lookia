import { Link } from 'react-router-dom'
import { Empty } from '../../components/ui'

export default function NotFound() {
  return <div className="card"><Empty icon="alert" title="Page introuvable" action={<Link className="btn btn-primary" to="/">Retour à l'accueil</Link>}>L'adresse demandée n'existe pas.</Empty></div>
}
