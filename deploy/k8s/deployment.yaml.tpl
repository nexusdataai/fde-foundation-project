# FDE Foundation (Incident Copilot) — K8s manifest. Placeholders filled by deploy/deploy.sh.
apiVersion: v1
kind: Namespace
metadata:
  name: __NAMESPACE__
  labels:
    app.kubernetes.io/name: incident-copilot
    app.kubernetes.io/part-of: nexus
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: __STACK_PREFIX__-config
  namespace: __NAMESPACE__
  labels:
    app.kubernetes.io/name: incident-copilot
data:
  UVICORN_HOST: "0.0.0.0"
  UVICORN_PORT: "8100"
  CORS_ORIGINS: "*"
  RUNBOOKS_DIR: "/app/data/runbooks"
  POSTGRES_DSN: "__POSTGRES_DSN__"
  REDIS_URL: "__REDIS_URL__"
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: __STACK_PREFIX__-backend
  namespace: __NAMESPACE__
  labels:
    app: __STACK_PREFIX__-backend
    app.kubernetes.io/name: incident-copilot
    app.kubernetes.io/component: server
spec:
  replicas: 1
  selector:
    matchLabels:
      app: __STACK_PREFIX__-backend
  template:
    metadata:
      labels:
        app: __STACK_PREFIX__-backend
        app.kubernetes.io/component: server
    spec:
      containers:
        - name: api
          image: __API_IMAGE__
          imagePullPolicy: IfNotPresent
          ports:
            - name: http
              containerPort: 8100
          envFrom:
            - configMapRef:
                name: __STACK_PREFIX__-config
          readinessProbe:
            httpGet:
              path: /health
              port: http
            initialDelaySeconds: 10
            periodSeconds: 10
          livenessProbe:
            httpGet:
              path: /health
              port: http
            initialDelaySeconds: 20
            periodSeconds: 20
          resources:
            requests:
              cpu: 100m
              memory: 256Mi
            limits:
              cpu: "1"
              memory: 512Mi
---
apiVersion: v1
kind: Service
metadata:
  name: __STACK_PREFIX__-backend-svc
  namespace: __NAMESPACE__
  labels:
    app.kubernetes.io/name: incident-copilot
    app.kubernetes.io/component: server
spec:
  type: ClusterIP
  selector:
    app: __STACK_PREFIX__-backend
  ports:
    - name: http
      port: 8100
      targetPort: http
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: __STACK_PREFIX__-frontend
  namespace: __NAMESPACE__
  labels:
    app: __STACK_PREFIX__-frontend
    app.kubernetes.io/name: incident-copilot
    app.kubernetes.io/component: ui
spec:
  replicas: 1
  selector:
    matchLabels:
      app: __STACK_PREFIX__-frontend
  template:
    metadata:
      labels:
        app: __STACK_PREFIX__-frontend
        app.kubernetes.io/component: ui
    spec:
      containers:
        - name: ui
          image: __UI_IMAGE__
          imagePullPolicy: IfNotPresent
          ports:
            - name: http
              containerPort: 8080
          readinessProbe:
            httpGet:
              path: /
              port: http
            initialDelaySeconds: 5
            periodSeconds: 10
          livenessProbe:
            httpGet:
              path: /
              port: http
            initialDelaySeconds: 10
            periodSeconds: 20
          resources:
            requests:
              cpu: 50m
              memory: 128Mi
            limits:
              cpu: 300m
              memory: 256Mi
---
apiVersion: v1
kind: Service
metadata:
  name: __STACK_PREFIX__-frontend-svc
  namespace: __NAMESPACE__
  labels:
    app.kubernetes.io/name: incident-copilot
    app.kubernetes.io/component: ui
spec:
  type: ClusterIP
  selector:
    app: __STACK_PREFIX__-frontend
  ports:
    - name: http
      port: 8080
      targetPort: http