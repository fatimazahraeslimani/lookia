// Pipeline CI/CD de LOOKIA.
//
//  1. Tests         : PHPUnit (backend) et Oxlint + Vitest (frontend), en parallèle, dans des conteneurs
//  2. Base (Liquibase) : le changelog s'applique sur une MariaDB vierge et donne exactement
//                      le même schéma que les migrations Laravel (contrôle de dérive)
//  3. Images Docker : backend et frontend, étiquetées <n° de build>-<commit>
//  4. Publication   : envoi des images au registre (localhost:5001, créé par Terraform)
//  5. Déploiement   : mise à jour de devops/kustomization.yaml et push Git -> ArgoCD déploie (GitOps)
//
// Prérequis Jenkins : client Docker (image devops/jenkins), identifiants « github-credentials »
// (nom d'utilisateur + jeton GitHub) pour l'étape de déploiement.

pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
        timeout(time: 60, unit: 'MINUTES')
    }

    parameters {
        booleanParam(name: 'PUSH_IMAGES', defaultValue: true, description: 'Envoyer les images au registre')
        booleanParam(name: 'DEPLOY', defaultValue: true, description: 'Déployer via ArgoCD (commit de la nouvelle version dans Git)')
        string(name: 'DEPLOY_BRANCH', defaultValue: 'main', description: 'Branche suivie par ArgoCD')
    }

    environment {
        REGISTRY = 'localhost:5001'
        GIT_CREDENTIALS = 'github-credentials'
        LIQUIBASE_IMAGE = 'liquibase/liquibase:4.28'
        MARIADB_IMAGE = 'mariadb:10.11'
    }

    stages {
        stage('Préparation') {
            steps {
                script {
                    env.SHORT_SHA = sh(returnStdout: true, script: 'git rev-parse --short HEAD').trim()
                    env.TAG = "${env.BUILD_NUMBER}-${env.SHORT_SHA}"
                    env.CI_ID = "lookia-ci-${env.BUILD_NUMBER}"
                    // Les commits de déploiement faits par Jenkins lui-même ne relancent pas tout le pipeline
                    def message = sh(returnStdout: true, script: 'git log -1 --pretty=%B').trim()
                    env.SKIP_CI = message.contains('[ci skip]') ? 'true' : 'false'
                    currentBuild.description = env.SKIP_CI == 'true' ? 'Commit de déploiement : rien à faire' : "Version ${env.TAG}"
                }
                sh 'rm -rf reports && mkdir -p reports'
            }
        }

        stage('Tests') {
            when { environment name: 'SKIP_CI', value: 'false' }
            parallel {
                stage('Backend : PHPUnit') {
                    steps {
                        sh '''
                            docker build --target test -t lookia-backend-test:$TAG backend
                            docker rm -f $CI_ID-phpunit 2>/dev/null || true
                            docker run --name $CI_ID-phpunit lookia-backend-test:$TAG
                        '''
                    }
                    post {
                        always {
                            sh 'docker cp $CI_ID-phpunit:/reports/. reports/ || true; docker rm -f $CI_ID-phpunit || true'
                        }
                    }
                }
                stage('Frontend : Oxlint + Vitest') {
                    steps {
                        sh '''
                            docker build --target test -t lookia-frontend-test:$TAG frontend
                            docker rm -f $CI_ID-vitest 2>/dev/null || true
                            docker run --name $CI_ID-vitest lookia-frontend-test:$TAG
                        '''
                    }
                    post {
                        always {
                            sh 'docker cp $CI_ID-vitest:/reports/. reports/ || true; docker rm -f $CI_ID-vitest || true'
                        }
                    }
                }
            }
        }

        stage('Base de données : Liquibase') {
            when { environment name: 'SKIP_CI', value: 'false' }
            steps {
                sh '''
                    docker network create $CI_ID
                    docker run -d --name $CI_ID-db --network $CI_ID \
                        -e MARIADB_ROOT_PASSWORD=ci -e MARIADB_DATABASE=lookia \
                        $MARIADB_IMAGE --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
                    for i in $(seq 1 60); do
                        docker exec $CI_ID-db healthcheck.sh --connect --innodb_initialized && break
                        sleep 2
                    done
                    docker exec $CI_ID-db mariadb -uroot -pci \
                        -e "CREATE DATABASE lookia_laravel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"

                    echo "1) Liquibase applique le changelog sur la base « lookia »"
                    docker create --name $CI_ID-lb-update --network $CI_ID $LIQUIBASE_IMAGE \
                        --search-path=/liquibase/changelog --changelog-file=db.changelog-master.yaml \
                        --url=jdbc:mariadb://$CI_ID-db:3306/lookia --username=root --password=ci update
                    docker cp devops/liquibase/changelog/. $CI_ID-lb-update:/liquibase/changelog/
                    docker start -a $CI_ID-lb-update

                    echo "2) Laravel ne doit rien avoir à migrer sur la base créée par Liquibase"
                    LARAVEL="docker run --rm --network $CI_ID -e DB_CONNECTION=mysql -e DB_HOST=$CI_ID-db -e DB_PORT=3306 -e DB_USERNAME=root -e DB_PASSWORD=ci"
                    $LARAVEL -e DB_DATABASE=lookia lookia-backend-test:$TAG php artisan migrate --pretend --force | tee reports/laravel-migrate-check.txt
                    grep -q "Nothing to migrate" reports/laravel-migrate-check.txt

                    echo "3) Les migrations Laravel et le changelog Liquibase donnent le même schéma"
                    $LARAVEL -e DB_DATABASE=lookia_laravel lookia-backend-test:$TAG php artisan migrate --force
                    docker create --name $CI_ID-lb-diff --network $CI_ID $LIQUIBASE_IMAGE \
                        --url=jdbc:mariadb://$CI_ID-db:3306/lookia --username=root --password=ci \
                        --reference-url=jdbc:mariadb://$CI_ID-db:3306/lookia_laravel --reference-username=root --reference-password=ci \
                        "--exclude-objects=(?i)databasechangelog.*" --changelog-file=/tmp/drift.yaml diff-changelog
                    docker start -a $CI_ID-lb-diff
                    if docker cp $CI_ID-lb-diff:/tmp/drift.yaml reports/liquibase-drift.yaml 2>/dev/null; then
                        echo "ÉCART entre les migrations Laravel et le changelog Liquibase :"
                        cat reports/liquibase-drift.yaml
                        exit 1
                    fi
                    echo "Schémas identiques."
                '''
            }
        }

        stage('Images Docker') {
            when { environment name: 'SKIP_CI', value: 'false' }
            steps {
                sh '''
                    docker build --target production --build-arg APP_VERSION=$TAG \
                        -t $REGISTRY/lookia-backend:$TAG -t $REGISTRY/lookia-backend:latest backend
                    docker build --target production \
                        -t $REGISTRY/lookia-frontend:$TAG -t $REGISTRY/lookia-frontend:latest frontend
                '''
            }
        }

        stage('Publication des images') {
            when {
                allOf {
                    environment name: 'SKIP_CI', value: 'false'
                    expression { params.PUSH_IMAGES }
                }
            }
            steps {
                sh '''
                    for image in lookia-backend lookia-frontend; do
                        docker push $REGISTRY/$image:$TAG
                        docker push $REGISTRY/$image:latest
                    done
                '''
            }
        }

        stage('Déploiement (ArgoCD)') {
            when {
                allOf {
                    environment name: 'SKIP_CI', value: 'false'
                    expression { params.PUSH_IMAGES && params.DEPLOY }
                }
            }
            steps {
                withCredentials([usernamePassword(credentialsId: env.GIT_CREDENTIALS, usernameVariable: 'GIT_USER', passwordVariable: 'GIT_TOKEN')]) {
                    sh '''
                        # Nouvelle version des images dans le manifeste suivi par ArgoCD
                        sed -i -E "s/^([[:space:]]*newTag:).*/\\1 \\"$TAG\\"/" devops/kustomization.yaml
                        sed -i -E "s/^([[:space:]]*- APP_VERSION=).*/\\1$TAG/" devops/kustomization.yaml
                        git diff --stat devops/kustomization.yaml

                        git config user.name "Jenkins LOOKIA"
                        git config user.email "jenkins@lookia.local"
                        git add devops/kustomization.yaml
                        git commit -m "deploy: LOOKIA $TAG [ci skip]"
                        REPO=$(git config --get remote.origin.url | sed -E 's#^https?://([^@]*@)?##')
                        git push "https://$GIT_USER:$GIT_TOKEN@$REPO" HEAD:$DEPLOY_BRANCH
                    '''
                }
                echo "ArgoCD synchronise automatiquement l'application « lookia » sur la version ${env.TAG}."
            }
        }
    }

    post {
        always {
            junit allowEmptyResults: true, testResults: 'reports/*-junit.xml'
            script {
                if (fileExists('reports/phpunit-coverage.xml')) {
                    recordCoverage(tools: [[parser: 'COBERTURA', pattern: 'reports/phpunit-coverage.xml']])
                }
            }
            archiveArtifacts allowEmptyArchive: true, artifacts: 'reports/**'
            sh '''
                docker rm -f $CI_ID-db $CI_ID-lb-update $CI_ID-lb-diff 2>/dev/null || true
                docker network rm $CI_ID 2>/dev/null || true
                docker rmi lookia-backend-test:$TAG lookia-frontend-test:$TAG 2>/dev/null || true
            '''
        }
        success {
            echo "LOOKIA ${env.TAG} : pipeline réussi."
        }
    }
}
