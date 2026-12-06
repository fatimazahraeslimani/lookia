variable "cluster_name" {
  description = "Nom du cluster Kubernetes local (kind)."
  type        = string
  default     = "lookia"
}

variable "kubernetes_version" {
  description = "Image des nœuds kind (version de Kubernetes)."
  type        = string
  default     = "kindest/node:v1.31.2"
}

variable "docker_host" {
  description = "Adresse du démon Docker. Vide = valeur par défaut (DOCKER_HOST). Windows / Docker Desktop : npipe:////.//pipe//docker_engine"
  type        = string
  default     = ""
}

variable "registry_port" {
  description = "Port du registre d'images local sur la machine (Jenkins y pousse : localhost:<port>)."
  type        = number
  default     = 5001
}

variable "app_port" {
  description = "Port de LOOKIA sur la machine (http://localhost:<port>)."
  type        = number
  default     = 8090
}

variable "grafana_port" {
  description = "Port de Grafana sur la machine."
  type        = number
  default     = 3001
}

variable "prometheus_port" {
  description = "Port de Prometheus sur la machine."
  type        = number
  default     = 9091
}

variable "argocd_port" {
  description = "Port de l'interface ArgoCD sur la machine."
  type        = number
  default     = 8082
}

variable "git_repository_url" {
  description = "Dépôt Git suivi par ArgoCD (contient devops/kustomization.yaml). Exemple : https://github.com/mon-compte/lookia.git"
  type        = string
}

variable "git_branch" {
  description = "Branche suivie par ArgoCD (celle où Jenkins publie les nouvelles versions)."
  type        = string
  default     = "main"
}

variable "git_username" {
  description = "Utilisateur Git, seulement si le dépôt est privé."
  type        = string
  default     = ""
}

variable "git_token" {
  description = "Jeton d'accès Git (lecture), seulement si le dépôt est privé."
  type        = string
  default     = ""
  sensitive   = true
}

variable "admin_email" {
  description = "E-mail du compte administrateur de LOOKIA."
  type        = string
  default     = "admin@lookia.ma"
}

variable "admin_password" {
  description = "Mot de passe du compte administrateur de LOOKIA."
  type        = string
  sensitive   = true
}

variable "app_secrets" {
  description = "Autres variables secrètes de Laravel (HF_TOKEN, FASHN_API_KEY, META_APP_SECRET...)."
  type        = map(string)
  default     = {}
  sensitive   = true
}

variable "argocd_chart_version" {
  description = "Version du chart Helm argo-cd."
  type        = string
  default     = "7.7.5"
}

variable "argocd_apps_chart_version" {
  description = "Version du chart Helm argocd-apps."
  type        = string
  default     = "2.0.2"
}
