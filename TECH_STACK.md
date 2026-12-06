# LOOKIA: Technology Stack

**LOOKIA: Smart Store** is a web platform for fashion shops that covers stock, till and sales, AI virtual try-on, an AI visual studio, and publishing to Instagram, Facebook and TikTok.

> Versions are the ones **installed or locked** in the project (`frontend/node_modules`, `backend/composer.lock`, local binaries), checked on 2026-11-07.

**Architecture:** React SPA (Vite) → `/api` proxy → Laravel REST API (Sanctum) → MariaDB · Laravel queue + scheduler for AI and publishing jobs · external AI and social APIs · public access through a Cloudflare Quick Tunnel.

---
iwa 
### Frontend
| Technology | Version | Purpose |
|---|---|---|
| React / React DOM | 19.3.1 | Single-page application UI |
| React Router DOM | 7.18.5 | Client-side routing |
| Vite | 8.3.5 | Dev server, proxy to the API, production build, `vite preview` |
| @vitejs/plugin-react | 6.2.1 | React/JSX support for Vite |
| JavaScript (ES modules, JSX) | — | Application language |
| CSS (custom design tokens) | — | Design system with light, dark and system themes |

### Backend
| Technology | Version | Purpose |
|---|---|---|
| PHP | 8.3.36 | Server runtime (requires `^8.3`) |
| Laravel Framework | 13.40.0 | REST API, validation, Eloquent ORM, queues, scheduler |
| Laravel Sanctum | 4.3.3 | Bearer-token authentication (30-day expiry) |
| Laravel Queue (database driver) | — | Background jobs: try-on, studio backgrounds, publishing |
| Laravel Scheduler | — | Scheduled publishing and status sync, every minute |
| Laravel Tinker | 3.0.2 | Interactive REPL |
| PHP GD extension | bundled with PHP | Image resizing and output formats (`ImageTools`) |

### Database
| Technology | Version | Purpose |
|---|---|---|
| MariaDB (MySQL driver, via XAMPP) | 10.4.32 | Main data store (InnoDB, utf8mb4), local port 3307 |
| SQLite (in-memory) | bundled with PHP | Database for automated tests |

### External APIs and AI services
| Service | Version / model | Purpose |
|---|---|---|
| FASHN API | `tryon-v1.6` | Virtual try-on (commercial) |
| Replicate | IDM-VTON | Virtual try-on (alternative) |
| Hugging Face Spaces (Gradio protocol) | IDM-VTON, Kolors VTON, FLUX.1-schnell | Free try-on and image generation |
| Hugging Face Inference Router | `openai/gpt-oss-20b` | AI captions and text |
| Pollinations | text + image endpoints | Default free AI text and backgrounds |
| Google Gemini API | `gemini-3.5-flash-lite` | AI text with image understanding |
| Groq / OpenRouter | `openai/gpt-oss-20b` | Alternative AI text providers |
| Cloudflare Workers AI | `@cf/black-forest-labs/flux-1-schnell` | AI background images |
| Meta Graph API | v27.0 | Facebook Pages and Instagram (Facebook Login, OAuth 2.0) |
| Instagram API with Instagram Login | Graph API | Instagram professional accounts without a Page |
| TikTok Login Kit + Content Posting API | v2 (open.tiktokapis.com) | TikTok OAuth and video/photo publishing |

### Libraries
| Library | Version | Purpose |
|---|---|---|
| Axios | 1.21.0 | HTTP client for the API |
| Chart.js + react-chartjs-2 | 4.6.1 / 5.3.1 | Dashboard and statistics charts |
| lucide-react | 1.70.0 | Icon set |
| JSZip | 3.10.1 | Export of Studio visuals as ZIP |
| @huggingface/transformers (transformers.js) | 4.3.2 | In-browser background removal (BiRefNet-lite, Web Worker) |
| ONNX Runtime Web | 1.31.0-dev | Inference engine used by transformers.js |
| Guzzle (Laravel HTTP client) | 8.3.1 | Outgoing calls to AI and social APIs |
| League Flysystem | 3.36.0 | File storage (`storage/app/public`) |
| Google Fonts: Fraunces, Geist | — | Display and UI typefaces |

### Development tools and testing
| Tool | Version | Purpose |
|---|---|---|
| PHPUnit | 12.5.43 | Backend unit and feature tests |
| Mockery / Faker | 1.6.15 / 1.24.1 | Test doubles and fake data |
| Vitest | 5.1.0 | Frontend unit tests |
| oxlint | 1.91.0 | JavaScript/React linting |
| Laravel Pint | 1.32.1 | PHP code style |
| Laravel Pail / Collision / Pao | 1.2.7 / 8.9.5 / 1.1.5 | Log tailing, CLI error reporting, agent-optimized test output |
| Node.js / npm | 26.13.0 / 11.20.0 | Frontend tooling |
| Composer | 2 (plugin API 2.6.0) | PHP dependency management |
| Git | 2.55.0 | Version control |

### Deployment and runtime
| Technology | Version | Purpose |
|---|---|---|
| Cloudflare Tunnel (`cloudflared`) | 2026.10.7 | Free public HTTPS address (`*.trycloudflare.com`) |
| `php artisan serve` + `vite preview` | — | Local API (port 8000) and built frontend (port 4173) |
| XAMPP | — | Local MariaDB server |
| Windows Batch / PowerShell scripts | PowerShell 5.1 | `start-lookia.bat`, `start-lookia-public.ps1`, `start-tunnel.bat` |
| WinGet | — | Installs PHP 8.3 and `cloudflared` |
| Windows 10 Pro | 10.0.19045 | Host operating system |

<sub>"—" means the item has no separate version (part of a framework, a language, or a hosted service). API rows show the API or model version the code calls.</sub>
