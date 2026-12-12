import {
  Archive, ArrowLeftRight, ArrowRight, Banknote, Bell, CalendarDays, ChartColumn, Check, ChevronDown, ChevronLeft, ChevronRight,
  ChevronsLeftRight, CircleUser, Clock, Copy, CopyPlus, Download, Ellipsis, ExternalLink, Eye, EyeOff, House, Image, Info, Layers,
  LayoutDashboard, Link2, Lock, LogOut, Megaphone, Menu, Monitor, Moon, Package, PackagePlus, Palette, Pause, Play, Plus, RefreshCw, Save,
  Scissors, Search, Send, Settings, Share2, ShieldCheck, Shirt, ShoppingBag, ShoppingCart, Sparkles, SquarePen, Sun, Tags,
  Trash2, TrendingUp, TriangleAlert, Truck, Type, Upload, User, UserCog, UserRound, Users, WandSparkles, X, Zap, ZoomIn,
  CreditCard, MessageCircle, Undo2, Receipt, ScanLine, Minus, UserPlus, Wallet, HandCoins, CircleCheck,
  Video, Smartphone, GripVertical, Hourglass, CalendarPlus, CircleAlert, Heart, Bookmark, Camera, Globe, Hash,
} from 'lucide-react'

/**
 * One icon set for the whole app: Lucide (https://lucide.dev, ISC licence), imported one by one so the
 * bundle only carries the icons listed here. Components keep using <Icon name="…" />; the name says
 * what the icon means in LOOKIA, the map says which Lucide drawing shows it.
 */
const ICONS = {
  // Navigation and layout
  home: House, dashboard: LayoutDashboard, grid: LayoutDashboard, menu: Menu, more: Ellipsis, layers: Layers,
  chevron: ChevronDown, left: ChevronLeft, right: ChevronRight, arrow: ArrowRight, external: ExternalLink,
  // Catalogue and commerce
  box: Package, tag: Tags, swap: ArrowLeftRight, truck: Truck, cart: ShoppingCart, bag: ShoppingBag, purchase: PackagePlus,
  money: Banknote, trend: TrendingUp, chart: ChartColumn,
  // Caisse
  card: CreditCard, wallet: Wallet, collect: HandCoins, receipt: Receipt, scan: ScanLine, undo: Undo2, minus: Minus,
  userplus: UserPlus, chat: MessageCircle, done: CircleCheck,
  // People and accounts
  user: User, person: UserRound, profile: CircleUser, users: Users, admin: UserCog, shield: ShieldCheck, lock: Lock, logout: LogOut,
  // AI creation
  sparkles: Sparkles, hanger: Shirt, shirt: Shirt, studio: WandSparkles, image: Image, video: Video, phone: Smartphone, grip: GripVertical, palette: Palette,
  type: Type, scissors: Scissors, zoom: ZoomIn, drag: ChevronsLeftRight,
  // Distribution
  heart: Heart, bookmark: Bookmark, camera: Camera, globe: Globe, hash: Hash, send: Send, share: Share2, megaphone: Megaphone, calendar: CalendarDays, calendarplus: CalendarPlus, hourglass: Hourglass, link: Link2, bell: Bell, clock: Clock, eye: Eye, eyeoff: EyeOff,
  // Actions
  plus: Plus, edit: SquarePen, trash: Trash2, check: Check, x: X, upload: Upload, download: Download, refresh: RefreshCw,
  copy: Copy, duplicate: CopyPlus, save: Save, archive: Archive, search: Search, zap: Zap, cog: Settings, play: Play, pause: Pause,
  // Status and theme
  alert: TriangleAlert, error: CircleAlert, info: Info, sun: Sun, moon: Moon, monitor: Monitor,
}

/** Size comes from CSS (.icon = 18px, smaller inside buttons) unless `size` is given. */
export default function Icon({ name, size, className = '', strokeWidth = 1.75 }) {
  const Glyph = ICONS[name] || Info
  return (
    <Glyph className={`icon icon-${name} ${className}`} aria-hidden="true" focusable="false" strokeWidth={strokeWidth}
      {...(size ? { size, style: { width: size, height: size } } : {})} />
  )
}
