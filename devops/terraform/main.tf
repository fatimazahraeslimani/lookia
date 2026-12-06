# Infrastructure de LOOKIA (gratuite, sur la machine du développeur) :
#   1. un cluster Kubernetes « kind » (Kubernetes dans Docker) ;
#   2. un registre d'images local (localhost:5001) où Jenkins pousse les images ;
#   3. le namespace « lookia » et ses Secrets (mots de passe générés, clé Laravel) ;
#   4. ArgoCD (Helm) et l'Application « lookia » qui déploie devops/ depuis Git.

provider "docker" {
  host = var.docker_host != "" ? var.docker_host : null
}

locals {
  registry_name = "kind-registry"
}

# ---------- 1. Cluster Kubernetes ----------
resource "kind_cluster" "lookia" {
  name           = var.cluster_name
  node_image     = var.kubernetes_version
  wait_for_ready = true

  kind_config {
    kind        = "Cluster"
    api_version = "kind.x-k8s.io/v1alpha4"

    # Les nœuds téléchargent « localhost:5001/... » depuis le registre local
    containerd_config_patches = [
      <<-TOML
      [plugins."io.containerd.grpc.v1.cri".registry.mirrors."localhost:${var.registry_port}"]
        endpoint = ["http://${local.registry_name}:5000"]
      TOML
    ]

    node {
      role = "control-plane"

      # Ports NodePort des Services -> ports de la machine
      extra_port_mappings {
        container_port = 30080
        host_port      = var.app_port
      }
      extra_port_mappings {
        container_port = 30030
        host_port      = var.grafana_port
      }
      extra_port_mappings {
        container_port = 30090
        host_port      = var.prometheus_port
      }
      extra_port_mappings {
        container_port = 30081
        host_port      = var.argocd_port
      }
    }
  }
}

provider "kubernetes" {
  host                   = kind_cluster.lookia.endpoint
  client_certificate     = kind_cluster.lookia.client_certificate
  client_key             = kind_cluster.lookia.client_key
  cluster_ca_certificate = kind_cluster.lookia.cluster_ca_certificate
}

provider "helm" {
  kubernetes {
    host                   = kind_cluster.lookia.endpoint
    client_certificate     = kind_cluster.lookia.client_certificate
    client_key             = kind_cluster.lookia.client_key
    cluster_ca_certificate = kind_cluster.lookia.cluster_ca_certificate
  }
}

# ---------- 2. Registre d'images local ----------
resource "docker_image" "registry" {
  name         = "registry:2"
  keep_locally = true
}

resource "docker_container" "registry" {
  name    = local.registry_name
  image   = docker_image.registry.image_id
  restart = "always"

  ports {
    internal = 5000
    external = var.registry_port
    ip       = "127.0.0.1"
  }

  # Même réseau Docker que les nœuds kind
  networks_advanced {
    name = "kind"
  }

  depends_on = [kind_cluster.lookia]
}

# Annonce le registre local au cluster (convention kind / KEP-1755)
resource "kubernetes_config_map" "local_registry_hosting" {
  metadata {
    name      = "local-registry-hosting"
    namespace = "kube-public"
  }
  data = {
    "localRegistryHosting.v1" = <<-YAML
      host: "localhost:${var.registry_port}"
      help: "https://kind.sigs.k8s.io/docs/user/local-registry/"
    YAML
  }
}

# ---------- 3. Namespace et secrets de l'application ----------
resource "random_password" "db" {
  length  = 24
  special = false
}

resource "random_password" "db_root" {
  length  = 24
  special = false
}

resource "random_password" "grafana_db" {
  length  = 24
  special = false
}

resource "random_password" "grafana_admin" {
  length  = 16
  special = false
}

# Clé de chiffrement Laravel (APP_KEY) : 32 octets aléatoires en base64
resource "random_id" "app_key" {
  byte_length = 32
}

resource "kubernetes_namespace" "lookia" {
  metadata {
    name = "lookia"
    labels = {
      "app.kubernetes.io/part-of" = "lookia"
    }
  }
}

# Mots de passe de l'infrastructure (MariaDB, Grafana)
resource "kubernetes_secret" "infra" {
  metadata {
    name      = "lookia-secrets"
    namespace = kubernetes_namespace.lookia.metadata[0].name
  }
  data = {
    DB_PASSWORD            = random_password.db.result
    DB_ROOT_PASSWORD       = random_password.db_root.result
    GRAFANA_DB_PASSWORD    = random_password.grafana_db.result
    GRAFANA_ADMIN_PASSWORD = random_password.grafana_admin.result
  }
}

# Variables secrètes de Laravel (chargées par envFrom dans le backend et les workers)
resource "kubernetes_secret" "app" {
  metadata {
    name      = "lookia-app-secrets"
    namespace = kubernetes_namespace.lookia.metadata[0].name
  }
  data = merge(var.app_secrets, {
    APP_KEY        = "base64:${random_id.app_key.b64_std}"
    DB_PASSWORD    = random_password.db.result
    ADMIN_EMAIL    = var.admin_email
    ADMIN_PASSWORD = var.admin_password
  })
}

# ---------- 4. ArgoCD ----------
resource "helm_release" "argocd" {
  name             = "argocd"
  repository       = "https://argoproj.github.io/argo-helm"
  chart            = "argo-cd"
  version          = var.argocd_chart_version
  namespace        = "argocd"
  create_namespace = true
  wait             = true
  timeout          = 900

  values = [yamlencode({
    configs = {
      # Interface en HTTP sur le cluster local
      params = { "server.insecure" = true }
    }
    server = {
      service = {
        type         = "NodePort"
        nodePortHttp = 30081
      }
    }
    dex = { enabled = false }
  })]
}

# Accès au dépôt Git s'il est privé
resource "kubernetes_secret" "argocd_repository" {
  count = var.git_token != "" ? 1 : 0

  metadata {
    name      = "lookia-repository"
    namespace = "argocd"
    labels = {
      "argocd.argoproj.io/secret-type" = "repository"
    }
  }
  data = {
    type     = "git"
    url      = var.git_repository_url
    username = var.git_username
    password = var.git_token
  }

  depends_on = [helm_release.argocd]
}

# Application ArgoCD « lookia » : synchronisation automatique de devops/ (GitOps)
resource "helm_release" "lookia_application" {
  name       = "lookia-application"
  repository = "https://argoproj.github.io/argo-helm"
  chart      = "argocd-apps"
  version    = var.argocd_apps_chart_version
  namespace  = "argocd"

  values = [yamlencode({
    applications = {
      lookia = {
        namespace = "argocd"
        project   = "default"
        source = {
          repoURL        = var.git_repository_url
          targetRevision = var.git_branch
          path           = "devops"
        }
        destination = {
          server    = "https://kubernetes.default.svc"
          namespace = kubernetes_namespace.lookia.metadata[0].name
        }
        syncPolicy = {
          automated = {
            prune    = true
            selfHeal = true
          }
          retry = {
            limit   = 10
            backoff = { duration = "30s", factor = 2, maxDuration = "5m" }
          }
        }
      }
    }
  })]

  depends_on = [
    helm_release.argocd,
    kubernetes_secret.infra,
    kubernetes_secret.app,
    kubernetes_secret.argocd_repository,
    docker_container.registry,
  ]
}
