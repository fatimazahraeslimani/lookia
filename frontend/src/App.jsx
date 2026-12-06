import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Layout from './components/layout/AppLayout'
import { Spinner } from './components/ui'
import Login from './features/auth/Login'
import Register from './features/auth/Register'
import ForgotPassword from './features/auth/ForgotPassword'
import ResetPassword from './features/auth/ResetPassword'
import Dashboard from './features/dashboard/Dashboard'
import Products from './features/stock/Products'
import ProductDetail from './features/stock/ProductDetail'
import Categories from './features/stock/Categories'
import Suppliers from './features/stock/Suppliers'
import Movements from './features/stock/Movements'
import Sales from './features/sales/Sales'
import SaleDetail from './features/sales/SaleDetail'
import Purchases from './features/sales/Purchases'
import Customers from './features/sales/Customers'
import TryOn from './features/tryon/TryOn'
import SocialAccounts from './features/social/SocialAccounts'
import Publications from './features/social/Publications'
import Calendar from './features/social/Calendar'
import SocialHub from './features/social/SocialHub'
import Stats from './features/dashboard/Stats'
import Notifications from './features/account/Notifications'
import Settings from './features/account/Settings'
import Profile from './features/account/Profile'
import NotFound from './features/public/NotFound'
import AdminDashboard from './features/admin/AdminDashboard'
import AdminUsers from './features/admin/AdminUsers'
import AdminSettings from './features/admin/AdminSettings'
const Landing = lazy(() => import('./features/public/Landing'))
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
      <Route element={<Layout />}>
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
