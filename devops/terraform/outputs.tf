output "lookia_url" {
  description = "Application LOOKIA."
  value       = "http://localhost:${var.app_port}"
}

output "grafana_url" {
  description = "Grafana (utilisateur admin)."
  value       = "http://localhost:${var.grafana_port}"
}

output "prometheus_url" {
  value = "http://localhost:${var.prometheus_port}"
}

output "argocd_url" {
  description = "Interface ArgoCD (utilisateur admin)."
  value       = "http://localhost:${var.argocd_port}"
}

output "argocd_admin_password_command" {
  description = "Commande pour afficher le mot de passe initial d'ArgoCD."
  value       = "kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath=\"{.data.password}\" | base64 -d"
}

output "registry" {
  description = "Registre d'images où Jenkins pousse les images."
  value       = "localhost:${var.registry_port}"
}

output "grafana_admin_password" {
  description = "Mot de passe admin de Grafana (terraform output -raw grafana_admin_password)."
  value       = random_password.grafana_admin.result
  sensitive   = true
}

output "kubeconfig_context" {
  value = "kind-${var.cluster_name}"
}
