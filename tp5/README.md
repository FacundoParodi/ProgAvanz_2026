# TP5 — Flybondi Dev Challenge (Vacaciones para Nelsona)

Aplicación web Fullstack mínima con **0 dependencias externas (`0` paquetes npm)** para resolver el desafío oficial [`flybondi/dev-challenge`](https://github.com/flybondi/dev-challenge): ayudar a Nelsona (65 años, jubilada, presupuesto de `$800` ida y vuelta) a descubrir en muy pocos clics **a dónde puede viajar, cuánto sale, qué día y por cuánto tiempo**, contemplando también si pueden acompañarla Víctor, Valentina y Adriana (1 a 4 personas).

## Requisitos

- **Node.js 20+** (probado en Node `v24`).
- No requiere `npm install` ni `node_modules`.

## Cómo ejecutar

Desde la carpeta `tp5/`:

```bash
node server.js
# o
npm start
```

Luego abrir en el navegador: **http://localhost:3000**

## Cómo ejecutar las pruebas automatizadas

```bash
node --test
# o
npm test
```

Las pruebas utilizan exclusivamente los módulos nativos `node:test` y `node:assert/strict` y cubren:
- Borde exacto de `$800.00` con centavos enteros (sin errores IEEE-754).
- Regla cronológica `vuelta.date > ida.date` y cálculo exacto de noches/días en UTC (`Date.UTC`).
- Validación defensiva de registros sucios y `availability === 0`.
- Presupuesto por persona vs. tope grupal (`groupCap`) y fallback de las 3 opciones más baratas cercanas.
- Contrato HTTP real de `GET /api/trips`, validación `400 Bad Request`, tipos MIME y protección contra *path traversal*.

## Estructura del proyecto

```text
tp5/
├── server.js                  # Servidor HTTP nativo (node:http): expone GET /api/trips y sirve public/
├── dataset.json               # Copia local del dataset oficial de flybondi/dev-challenge (1.035 tramos)
├── package.json               # Scripts start/test, type: module, 0 dependencias
├── README.md                  # Esta documentación
├── src/                       # Ejecución exclusiva en backend (no expuesto al navegador)
│   ├── domain/
│   │   └── flightSearch.js    # Lógica pura: sanitización, centavos, Map por ruta, early exit y fallback
│   ├── data/
│   │   └── airports.js        # Diccionario IATA (EPA, COR, BRC, MDZ, etc.) con fallback seguro
│   └── utils/
│       └── formatters.js      # Parseo seguro YYYY-MM-DD / ISO-8601 en UTC y formato de precios/fechas
├── public/                    # Activos estáticos servidos por node:http
│   ├── index.html             # Pantalla única accesible
│   ├── main.js                # Cliente VanillaJS (ES Modules) que consulta GET /api/trips
│   ├── ui/
│   │   └── homeView.js        # Renderizado seguro (createElement/textContent, sin innerHTML)
│   └── styles/
│       └── main.css           # CSS puro responsivo de alto contraste
└── tests/
    └── flightSearch.test.js   # Pruebas unitarias e integración HTTP con node:test
```

## Contrato de API (`GET /api/trips`)

| Parámetro | Valores válidos | Por defecto | Descripción |
|---|---|---|---|
| `origin` | `ALL` o código IATA de 3 letras (`EPA`, `COR`, `BRC`, `MDZ`) | `ALL` | Filtra el aeropuerto de salida. |
| `passengers` | Entero `1` a `4` | `1` | Exige `availability >= passengers` en ambos tramos. |
| `groupCap` | `true` \| `false` | `false` | `false`: tope `$800` por persona. `true`: tope `$800` para todo el grupo. |
| `tag` | `Sierras`, `Montaña`, `Mar`, `Ciudad` o vacío | `""` | Filtro opcional por tipo de paisaje del destino. |
| `sort` | `price` \| `nights` \| `date` | `price` | Ordena destinos y opciones internas por menor precio, más noches o fecha más cercana. |

Cualquier parámetro fuera de rango responde `400 Bad Request` con mensaje descriptivo en JSON.

## Decisiones clave (resumen de `/grill-me`)

- **0 dependencias externas:** `node:http` nativo + HTML/CSS/ES Modules nativos + `node:test`.
- **Frontera limpia backend/frontend:** el servidor carga `dataset.json` una sola vez en memoria al arrancar, calcula las rutas y devuelve DTOs enriquecidos listos para renderizar, sin exponer `src/` ni `dataset.json`.
- **UX para Nelsona y Valentina:** resultados visibles con 0 clics al abrir, tarjetas agrupadas por destino respondiendo las 4 preguntas clave y despliegue en 1 clic de todas las fechas y asientos libres.
- **Reproducibilidad:** se muestran todas las fechas presentes en `dataset.json` sin filtrar por reloj del sistema y se respeta el símbolo `$` literal del enunciado.
