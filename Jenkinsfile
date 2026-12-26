pipeline {
    agent any

    parameters {
        string(name: 'DOCKER_HUB_USER', defaultValue: 'traskiloner', description: 'Usuario u Organización de Docker Hub')
        string(name: 'REPO_BACKEND', defaultValue: 'recetario-backend', description: 'Repositorio de Docker Hub para el Backend')
        string(name: 'REPO_FRONTEND', defaultValue: 'recetario-frontend', description: 'Repositorio de Docker Hub para el Frontend')
    }

    environment {
        DOCKER_HUB_USER = "${params.DOCKER_HUB_USER ?: 'traskiloner'}"
        REPO_BACKEND = "${params.REPO_BACKEND ?: 'recetario-backend'}"
        REPO_FRONTEND = "${params.REPO_FRONTEND ?: 'recetario-frontend'}"
        DOCKER_HUB_CREDS_ID = 'docker-hub-credentials'
    }

    stages {
        stage('Preparar Entorno') {
            steps {
                script {
                    sh 'git rev-parse --short HEAD > commit_sha.txt'
                    env.COMMIT_SHA = readFile('commit_sha.txt').trim()
                    echo "Construyendo Recetario para el Commit SHA: ${env.COMMIT_SHA}"
                }
            }
        }

        stage('Compilar y Etiquetar Imágenes') {
            steps {
                script {
                    def targetTag = env.TAG_NAME ?: env.COMMIT_SHA

                    echo 'Construyendo imagen del Backend...'
                    sh "docker build -t ${DOCKER_HUB_USER}/${REPO_BACKEND}:${targetTag} -t ${DOCKER_HUB_USER}/${REPO_BACKEND}:latest -f backend/Dockerfile ."

                    echo 'Construyendo imagen del Frontend...'
                    sh "docker build -t ${DOCKER_HUB_USER}/${REPO_FRONTEND}:${targetTag} -t ${DOCKER_HUB_USER}/${REPO_FRONTEND}:latest -f frontend/Dockerfile ."
                }
            }
        }

        stage('Subir a Docker Hub') {
            steps {
                withCredentials([usernamePassword(credentialsId: env.DOCKER_HUB_CREDS_ID, usernameVariable: 'DOCKER_USER', passwordVariable: 'DOCKER_PASS')]) {
                    sh 'echo $DOCKER_PASS | docker login -u $DOCKER_USER --password-stdin'
                }

                script {
                    def targetTag = env.TAG_NAME ?: env.COMMIT_SHA

                    sh "docker push ${DOCKER_HUB_USER}/${REPO_BACKEND}:${targetTag}"
                    sh "docker push ${DOCKER_HUB_USER}/${REPO_FRONTEND}:${targetTag}"
                    sh "docker push ${DOCKER_HUB_USER}/${REPO_BACKEND}:latest"
                    sh "docker push ${DOCKER_HUB_USER}/${REPO_FRONTEND}:latest"
                }
            }
        }

        stage('Limpieza Local') {
            steps {
                script {
                    def targetTag = env.TAG_NAME ?: env.COMMIT_SHA
                    sh "docker rmi ${DOCKER_HUB_USER}/${REPO_BACKEND}:${targetTag} || true"
                    sh "docker rmi ${DOCKER_HUB_USER}/${REPO_BACKEND}:latest || true"
                    sh "docker rmi ${DOCKER_HUB_USER}/${REPO_FRONTEND}:${targetTag} || true"
                    sh "docker rmi ${DOCKER_HUB_USER}/${REPO_FRONTEND}:latest || true"
                }
            }
        }
    }

    post {
        always {
            cleanWs()
        }
    }
}
