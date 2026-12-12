import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { Spinner } from './components/ui'
import Login from './features/auth/Login'
import Register from './features/auth/Register'
import ForgotPassword from './features/auth/ForgotPassword'
import ResetPassword from './features/auth/ResetPassword'
import NotFound from './features/public/NotFound'
// Pages of the app load on demand: a visitor of the homepage never downloads them
const Dashboard = lazy(() => import('./features/dashboard/Dashboard'))
const Products = lazy(() => import('./features/stock/Products'))
const ProductDetail = lazy(() => import('./features/stock/ProductDetail'))
const Categories = lazy(() => import('./features/stock/Categories'))
const Suppliers = lazy(() => import('./features/stock/Suppliers'))
const Movements = lazy(() => import('./features/stock/Movements'))
const Sales = lazy(() => import('./features/sales/Sales'))
const SaleDetail = lazy(() => import('./features/sales/SaleDetail'))
const Purchases = lazy(() => import('./features/sales/Purchases'))
const Customers = lazy(() => import('./features/sales/Customers'))
const TryOn = lazy(() => import('./features/tryon/TryOn'))
const SocialAccounts = lazy(() => import('./features/social/SocialAccounts'))
const Publications = lazy(() => import('./features/social/Publications'))
const Calendar = lazy(() => import('./features/social/Calendar'))
const SocialHub = lazy(() => import('./features/social/SocialHub'))
const Stats = lazy(() => import('./features/dashboard/Stats'))
const Notifications = lazy(() => import('./features/account/Notifications'))
const Settings = lazy(() => import('./features/account/Settings'))
const Profile = lazy(() => import('./features/account/Profile'))
const AdminDashboard = lazy(() => import('./features/admin/AdminDashboard'))
const AdminUsers = lazy(() => import('./features/admin/AdminUsers'))
const AdminSettings = lazy(() => import('./features/admin/AdminSettings'))
const Layout = lazy(() => import('./components/layout/AppLayout'))
const Landing = lazy(() => import('./features/public/Landing'))
const Legal = lazy(() => import('./features/public/Legal'))
const Studio = lazy(() => import('./features/studio/Studio'))
const StudioEditor = lazy(() => import('./features/studio/StudioEditor'))
const lazyEl = (el) => <Suspense fallback={<Spinner />}>{el}</Suspense>

/** Anciennes adresses du Studio (/instagram-studio) : redirigées vers l'espace Réseaux sociaux, paramètres conservés. */
function StudioRedirect() {
  const { id } = useParams()
  const { search } = useLocation()
  return <Navigate to={`/reseaux-sociaux/studio${id ? `/${id}` : ''}${search}`} replace />
}

function Guard({ roles, children }) {
  const { user } = useAuth()
  if (roles && !roles.includes(user.role)) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />
  return children
}

export default function App() {
  const { user, loading } = useAuth()
  if (loading) return <Spinner />

  if (!user) {
    return (
      <Routes>
        <Route path="/connexion" element={<Login />} />
        <Route path="/inscription" element={<Register />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
        <Route path="/reinitialiser-mot-de-passe" element={<ResetPassword />} />
        <Route path="/" element={<Suspense fallback={<Spinner />}><Landing /></Suspense>} />
        <Route path="/confidentialite" element={lazyEl(<Legal key="c" page="confidentialite" />)} />
        <Route path="/conditions" element={lazyEl(<Legal key="t" page="conditions" />)} />
        <Route path="*" element={<Navigate to="/connexion" replace />} />
      </Routes>
    )
  }

  const M = ['merchant']
  const MS = ['merchant', 'stock_manager']
  const g = (roles, el) => <Guard roles={roles}>{el}</Guard>

  return (
    <Routes>
      <Route path="/connexion" element={<Navigate to="/" replace />} />
      <Route path="/inscription" element={<Navigate to="/" replace />} />
      <Route path="/decouvrir" element={<Suspense fallback={<Spinner />}><Landing /></Suspense>} />
      <Route path="/confidentialite" element={lazyEl(<Legal key="c" page="confidentialite" />)} />
      <Route path="/conditions" element={lazyEl(<Legal key="t" page="conditions" />)} />
      <Route element={lazyEl(<Layout />)}>
        <Route index element={user.role === 'admin' ? <Navigate to="/admin" replace /> : <Dashboard />} />
        <Route path="produits" element={g(MS, <Products />)} />
        <Route path="produits/:id" element={g(MS, <ProductDetail />)} />
        <Route path="categories" element={g(MS, <Categories />)} />
        <Route path="fournisseurs" element={g(MS, <Suppliers />)} />
        <Route path="mouvements-stock" element={g(MS, <Movements />)} />
        <Route path="ventes" element={g(M, <Sales />)} />
        <Route path="ventes/:id" element={g(M, <SaleDetail />)} />
        <Route path="achats" element={g(M, <Purchases />)} />
        <Route path="clients" element={g(M, <Customers />)} />
        <Route path="essayage-virtuel" element={g(M, <TryOn />)} />
        <Route path="reseaux-sociaux" element={g(M, <SocialHub />)}>
          <Route index element={<Navigate to="publications" replace />} />
          <Route path="publications" element={<Publications />} />
          <Route path="studio" element={lazyEl(<Studio />)} />
          <Route path="calendrier" element={<Calendar />} />
          <Route path="comptes" element={<SocialAccounts />} />
        </Route>
        <Route path="reseaux-sociaux/studio/:id" element={g(M, lazyEl(<StudioEditor />))} />
        <Route path="instagram-studio" element={<StudioRedirect />} />
        <Route path="instagram-studio/:id" element={<StudioRedirect />} />
        <Route path="statistiques" element={g(M, <Stats />)} />
        <Route path="notifications" element={g(MS, <Notifications />)} />
        <Route path="parametres" element={g(M, <Settings />)} />
        <Route path="profil" element={<Profile />} />
        <Route path="admin" element={g(['admin'], <AdminDashboard />)} />
        <Route path="admin/utilisateurs" element={g(['admin'], <AdminUsers />)} />
        <Route path="admin/parametres" element={g(['admin'], <AdminSettings />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
