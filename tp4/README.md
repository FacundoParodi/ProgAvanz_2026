# Trabajo Práctico 4 — SPA en VanillaJS (Lanzamientos de SpaceX)

Single Page Application (SPA) desarrollada con **VanillaJS**, **Vite** y **CSS puro** para listar lanzamientos de SpaceX y consultar el detalle técnico de cada vuelo.

## Aclaración importante sobre la API utilizada

El enlace indicado originalmente en la consigna (`https://api.spacexdata.com/v5/launches`) **no se encuentra disponible** (responde `HTTP 522` debido a que el proyecto comunitario `r-spacex/SpaceX-API` fue archivado y su servidor de origen permanece caído).

Para cumplir exactamente la misma función sin depender de datos locales estáticos, se utiliza la API REST pública y activa **Launch Library 2 (The Space Devs)** en su servidor de desarrollo oficial (gratuito, sin API key, sin límite estricto de peticiones y con CORS habilitado):

- **Listado paginado de SpaceX (`lsp__id=121`):** `https://lldev.thespacedevs.com/2.3.0/launches/?lsp__id=121&limit=20&offset=0`
- **Detalle por ID:** `https://lldev.thespacedevs.com/2.3.0/launches/<id>/`

### Mapeo de campos respecto a la consigna

| Dato pedido en la consigna | Campo en Launch Library 2 (`v2.3.0`) |
|---|---|
| Nombre en Home | `name` |
| Imagen pequeña en Home | `image.thumbnail_url` (fallback `image.image_url` / placeholder) |
| Imagen de la nave en Detail | `image.image_url` (fallback `image.thumbnail_url` / placeholder) |
| Fallas si las hubo | `failreason` y estado `status.name` (`"Sin fallas registradas"` si no hubo) |
| Campo de detalle | `mission.description` (`"Sin descripción disponible para este lanzamiento"` si es nulo) |
| Número de vuelo | `agency_launch_attempt_count` |
| Fecha y hora de despegue | `net` (formateada a la hora local del navegador con `Intl.DateTimeFormat`) |

## Arquitectura del proyecto

```text
tp4/
├── index.html                 # Shell HTML única con <div id="app"> y entrada /src/main.js
├── package.json               # Scripts de desarrollo, build y preview con Vite
├── .gitignore                 # Excluye node_modules/, dist/ y notas locales
└── src/
    ├── main.js                # Punto de entrada: importa CSS e inicializa el router
    ├── router/
    │   └── router.js          # Enrutador del lado del cliente por Hash (#/, #/page/:n, #/launch/:id)
    ├── services/
    │   └── spacexApi.js       # Consumo de Launch Library 2 con timeout, validación HTTP y caché en memoria
    ├── views/
    │   ├── homeView.js        # Grilla de cards clickeables, badges de estado y paginación clásica (20/pág.)
    │   └── detailView.js      # Vista de detalle completo del lanzamiento seleccionado
    ├── utils/
    │   └── formatters.js      # Funciones puras para fechas, estados, fallas, textos nulos y placeholders
    └── styles/
        └── main.css           # CSS puro con variables, CSS Grid, Flexbox y diseño responsivo
```

## Requisitos y comandos

Requiere **Node.js 18+** y **npm**.

```bash
# 1. Instalar dependencias (solo Vite)
npm install

# 2. Iniciar servidor de desarrollo local
npm run dev

# 3. Generar build de producción en dist/
npm run build

# 4. Previsualizar el build de producción
npm run preview
```
