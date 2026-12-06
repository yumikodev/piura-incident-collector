# Piura Incident Collector

Recolector de noticias de acceso público publicadas por medios de Piura. Las
funciones de Supabase guardan publicaciones candidatas, recuperan el contenido
publicado públicamente de cada artículo y aplican reglas para enviar a Piura
Informa las noticias relacionadas con lluvias, inundaciones y otros riesgos o
impactos de desastres.

El sistema clasifica relevancia temática; no verifica la veracidad de una
noticia, no mide la gravedad de un evento y no reemplaza los avisos de las
autoridades. La ausencia de una noticia tampoco significa que no haya riesgo.

## Fuentes

- [El Tiempo Piura](https://eltiempo.pe/categoria/local/)
- [El Regional Piura](https://elregionalpiura.com.pe/index.php/region-piura/)
- [La Hora](https://lahora.pe/categoria/local/)

Los artículos seleccionados se envían a la API de ingesta de
[Piura Informa](https://piurainforma.vercel.app/). Se transmite el titular, la
bajada, metadatos, ubicación y resultados de clasificación; el cuerpo completo
se usa durante el filtrado, pero no se conserva en la tabla ni se envía a esa
API.

## Flujo de datos

1. Un invocador externo envía `POST` a `scrape-eltiempo`, `scrape-elregional` o
   `scrape-lahora`.
2. El adaptador de la fuente extrae publicaciones del listado. El scraper hace
   `upsert` en `public.articles` con estado `PENDING`; `external_id` evita
   insertar duplicados.
3. `articles-handler` toma hasta 20 artículos pendientes y obtiene el contenido
   detallado de cada URL. Procesa hasta cinco solicitudes en paralelo.
4. El filtro puntúa las palabras clave del título, la bajada y el cuerpo.
   También detecta ubicaciones dentro de esos textos.
5. Se envían a la API externa los incidentes aceptados. Los aceptados por la API
   pasan a `PROCESSED`; los descartados, rechazados por la API o cuyo detalle no
   pudo obtenerse pasan a `IGNORED`.
6. `garbage-collector` elimina registros cuya creación sea anterior a siete
   días.

Si la API externa falla como solicitud, la función responde con error y no
completa las actualizaciones de estado de esa ejecución. Las llamadas
programadas o webhooks que disparan estas funciones se configuran fuera de este
repositorio.

## Arquitectura

```text
piura-incident-collector/
├── .gitignore
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── package.json
├── pnpm-lock.yaml
├── README.md
└── supabase/
    ├── .gitignore
    ├── config.jsonc
    ├── migrations/
    │   └── 20261201161008_create_articles_table.sql
    └── functions/
        ├── deno.json
        ├── deno.lock
        ├── articles-handler/
        │   └── index.ts
        ├── garbage-collector/
        │   └── index.ts
        ├── scrape-elregional/
        │   └── index.ts
        ├── scrape-eltiempo/
        │   └── index.ts
        ├── scrape-lahora/
        │   └── index.ts
        └── shared/
            ├── adapters/
            │   ├── adapters.ts
            │   ├── modules/
            │   │   ├── el-regional-piura.ts
            │   │   ├── el-tiempo.ts
            │   │   └── la-hora.ts
            │   ├── post-details.ts
            │   ├── scrape-news.ts
            │   └── shared.ts
            ├── constants/
            │   ├── keywords.ts
            │   └── resources.ts
            ├── entities/
            │   └── article-entity.ts
            ├── guards/
            │   ├── internal-access-guard.ts
            │   └── scraper-job-guard.ts
            ├── pipelines/
            │   ├── ingestion-pipe.ts
            │   └── scraper-pipe.ts
            ├── services/
            │   └── ingestion-api.ts
            ├── types/
            │   ├── adapter-types.ts
            │   ├── ingestion-api-types.ts
            │   ├── keyword-types.ts
            │   └── scraper-types.ts
            └── utils/
                ├── data-filters.ts
                ├── date-parse.ts
                └── text-parse.ts
```

### Scrapers y adaptadores

Cada Edge Function de scraping llama a `scrapeNews` con el adaptador de su
medio. Los adaptadores implementan `ScraperAdapter` y separan los selectores y
detalles propios de cada sitio. `adapters.ts` registra los adaptadores
disponibles; `post-details.ts` elige uno según el dominio del enlace.

`shared.ts` contiene utilidades comunes para descargar y analizar HTML con
`node-html-parser`, recoger bloques de texto, normalizar texto y resolver URLs e
imágenes. El parseo de fechas está centralizado en `utils/date-parse.ts`. Cuando
cambia la estructura de un sitio, normalmente solo es necesario ajustar su
módulo en `adapters/modules/`.

### Persistencia e ingesta

La migración en `supabase/migrations/` crea `public.articles`. Sus campos
incluyen el identificador de origen (`external_id`, único), metadatos de la
publicación, URL y estado. Los estados que administra el flujo son:

| Estado      | Significado                                                        |
| ----------- | ------------------------------------------------------------------ |
| `PENDING`   | Publicación guardada por un scraper y pendiente de procesar.       |
| `PROCESSED` | Incidente enviado y aceptado por la API de ingesta.                |
| `IGNORED`   | Publicación descartada, rechazada o no procesable en la ejecución. |

`articles-handler` delega el trabajo en `pipelines/ingestion-pipe.ts`. El
servicio `services/ingestion-api.ts` serializa los incidentes y llama a
`https://piurainforma.vercel.app/api/ingestion/articles`. La fecha se transmite
como `yyyy-MM-dd` o `null`; el cuerpo del artículo no forma parte del contrato
de ingesta.

### Filtro y ubicaciones

Las reglas están en
[keywords.ts](supabase/functions/shared/constants/keywords.ts) y el filtro en
[data-filters.ts](supabase/functions/shared/utils/data-filters.ts). El texto se
normaliza a minúsculas y sin diacríticos; las coincidencias se buscan con
Aho-Corasick y límites de palabra.

- Las categorías positivas tienen un peso propio: hidrología e inundaciones, y
  desastres geológicos/costeros pesan `4`; lluvias y Fenómeno El Niño pesan `3`;
  impactos en servicios y epidemias posteriores a lluvias pesan `2`.
- Cada patrón positivo detectado aporta el peso de su categoría. Las palabras
  negativas restan `5`.
- El puntaje total y el del encabezado (título y bajada) deben alcanzar `3`.
- También se requiere una señal distinta de El Niño en el encabezado, o una
  coincidencia de El Niño en el título. Así, una mención incidental en la bajada
  no basta por sí sola.
- Las ubicaciones se buscan en título, bajada y cuerpo usando `PIURA_LOCATIONS`.
  Si no se encuentra ninguna, se asigna `piura`.
- El cuerpo permanece en memoria hasta terminar la puntuación y la detección de
  ubicaciones; se omite del objeto `FilteredIncident`.

Las categorías y coincidencias sirven para explicar por qué una publicación pasó
el filtro; no son una evaluación de la gravedad del evento.

### Acceso a las funciones

Las cinco funciones tienen `verify_jwt` deshabilitado en
`supabase/config.jsonc`; por eso cada llamada entrante debe llevar el token
secreto en `x-cron-secret`. No se envía como `Authorization: Bearer`.

| Función                                                 | Encabezado requerido                 | Variable de entorno que valida |
| ------------------------------------------------------- | ------------------------------------ | ------------------------------ |
| `scrape-eltiempo`, `scrape-elregional`, `scrape-lahora` | `x-cron-secret: <token del scraper>` | `CRON_SCRAPER_SECRET`          |
| `articles-handler`, `garbage-collector`                 | `x-cron-secret: <token interno>`     | `INTERNAL_EDGE_SECRET`         |

Son dos secretos distintos, además de `INGESTION_API_TOKEN`, que se usa
exclusivamente en la solicitud saliente a Piura Informa como
`Authorization: Bearer <INGESTION_API_TOKEN>`. El entorno de Supabase
proporciona `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` a las funciones.

Las tres variables secretas de la aplicación están declaradas en
`edge_runtime.secrets` de `supabase/config.jsonc`. Si falta el encabezado, el
token no coincide o la variable no está configurada, la función responde `403`.
Las solicitudes que no sean `POST` responden `405`.

## Requisitos

- Node.js y pnpm para los scripts y el CLI de Supabase.
- Deno instalado localmente, versión 2.x con la API global `Temporal`
  disponible. El recolector de basura usa `Temporal.Now.zonedDateTimeISO()` para
  calcular la antigüedad de los registros.
- Docker para levantar el entorno local de Supabase.

La versión principal del runtime de Edge Functions también está configurada como
Deno 2 en `supabase/config.jsonc`. Comprueba la instalación local antes de
trabajar:

```bash
deno --version
deno eval 'console.log(Temporal.Now.zonedDateTimeISO().toString())'
```

El segundo comando debe imprimir una fecha y zona horaria. Las dependencias y el
mapa de imports de Deno están en `supabase/functions/deno.json` y
`supabase/functions/deno.lock`; la CLI de Supabase se instala mediante
`package.json`.

## Desarrollo local

Instala dependencias e inicia Supabase:

```bash
pnpm install
pnpm start
```

Para que las Edge Functions locales reciban los secretos, crea `supabase/.env`
(está excluido de Git) con valores de desarrollo:

```dotenv
CRON_SCRAPER_SECRET=...
INTERNAL_EDGE_SECRET=...
INGESTION_API_TOKEN=...
```

`CRON_SCRAPER_SECRET` protege las tres llamadas de scraping;
`INTERNAL_EDGE_SECRET` protege la ingesta y la limpieza; `INGESTION_API_TOKEN`
autentica la solicitud saliente a Piura Informa. Supabase provee las variables
`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` para el runtime local.

Sirve las funciones usando el archivo de entorno:

```bash
pnpm supabase functions serve --env-file supabase/.env
```

No compartas ni versionés secretos reales.

Las rutas locales son:

```text
http://127.0.0.1:54321/functions/v1/scrape-eltiempo
http://127.0.0.1:54321/functions/v1/scrape-elregional
http://127.0.0.1:54321/functions/v1/scrape-lahora
http://127.0.0.1:54321/functions/v1/articles-handler
http://127.0.0.1:54321/functions/v1/garbage-collector
```

Ejemplo para disparar un scraper:

```bash
curl -i -X POST \
  -H "x-cron-secret: $CRON_SCRAPER_SECRET" \
  http://127.0.0.1:54321/functions/v1/scrape-eltiempo
```

Para recolectar publicaciones de La Hora, usa el mismo secreto del scraper:

```bash
curl -i -X POST \
  -H "x-cron-secret: $CRON_SCRAPER_SECRET" \
  http://127.0.0.1:54321/functions/v1/scrape-lahora
```

Para procesar los pendientes o ejecutar la limpieza, usa el otro secreto:

```bash
curl -i -X POST \
  -H "x-cron-secret: $INTERNAL_EDGE_SECRET" \
  http://127.0.0.1:54321/functions/v1/articles-handler
```

La ruta `garbage-collector` usa también `INTERNAL_EDGE_SECRET`. En producción,
el programador externo debe enviar el mismo encabezado con el token configurado
para la función invocada.

## Comandos

| Comando                 | Acción                                               |
| ----------------------- | ---------------------------------------------------- |
| `pnpm start`            | Inicia Supabase local.                               |
| `pnpm stop`             | Detiene Supabase local.                              |
| `pnpm supabase`         | Ejecuta el CLI de Supabase.                          |
| `pnpm functions:serve`  | Sirve las Edge Functions sin argumentos adicionales. |
| `pnpm functions:deploy` | Despliega las Edge Functions.                        |
| `pnpm db:push`          | Aplica cambios de esquema al proyecto remoto.        |
| `pnpm db:diff`          | Genera un diff del esquema `public`.                 |

Para revisar formato y tipos de una función:

```bash
deno fmt --check supabase/functions
deno check --config supabase/functions/deno.json supabase/functions/articles-handler/index.ts
```

`package.json` no define actualmente un script `test`.

## Despliegue

Configura en el proyecto de Supabase los secretos `CRON_SCRAPER_SECRET`,
`INTERNAL_EDGE_SECRET` e `INGESTION_API_TOKEN`, además de aplicar la migración
de la tabla. Luego despliega:

```bash
pnpm supabase secrets set \
  CRON_SCRAPER_SECRET=... \
  INTERNAL_EDGE_SECRET=... \
  INGESTION_API_TOKEN=...
pnpm functions:deploy
```

Los nombres de las funciones y sus entrypoints están declarados en
[config.jsonc](supabase/config.jsonc). Configura el programador externo para
invocar los scrapers y los procesos de ingesta y limpieza, enviando el
encabezado de secreto adecuado.

## Cómo contribuir: crear un adapter

Para integrar un medio nuevo:

1. Añade su URL de listado en
   `supabase/functions/shared/constants/resources.ts`.
2. Crea `supabase/functions/shared/adapters/modules/<medio>.ts` e implementa
   `ScraperAdapter`:
   - `scrape()` extrae del listado los metadatos mínimos y devuelve
     `ScrapedPost[]`.
   - `matchesUrl(url)` reconoce los enlaces del dominio del medio.
   - `getPostDetails(postUrl)` recupera título, bajada, autor, fecha y bloques
     del cuerpo (`ArticleContent`).
3. Usa las utilidades de `supabase/functions/shared/adapters/shared.ts` para
   descargar y analizar la página con `node-html-parser`, recoger texto, limpiar
   campos y resolver URLs; mantén los selectores específicos en el adapter.
4. Registra el adapter en `supabase/functions/shared/adapters/adapters.ts`.
   `post-details.ts` usa ese registro para recuperar los detalles del artículo
   según su dominio.
5. Crea `supabase/functions/scrape-<medio>/index.ts`, llama a
   `scrapeNews(adapter)` y delega la persistencia en `runScraperPipeline`.
6. Declara el nuevo nombre y entrypoint en `supabase/config.jsonc`. La función
   debe usar el guard de scraping y el encabezado `x-cron-secret`.
7. Comprueba los tipos y ejecuta localmente el scraper. Revisa que la URL, el ID
   de origen, los metadatos y la fecha se extraigan correctamente.

## Limitaciones

- El scraping depende del HTML y los selectores actuales de cada fuente.
- La clasificación es heurística: puede producir falsos positivos o descartar
  noticias relevantes.
- Las fuentes, Supabase y la API receptora deben estar disponibles para
  completar el flujo.
- La función de limpieza borra artículos con más de siete días de antigüedad.
- Este repositorio no incluye el frontend de Piura Informa ni configura el
  programador externo.

## Créditos

- **Piura Informa** es un agregador público y gratuito desarrollado por
  [@bryanvivancos](https://github.com/bryanvivancos) como una iniciativa
  comunitaria y sin fines comerciales. Su código está disponible en
  [`bryanvivancos/piurainforma`](https://github.com/bryanvivancos/piurainforma)
  y su aplicación de producción está en
  [piurainforma.vercel.app](https://piurainforma.vercel.app/).
- Piura Informa presenta los titulares de medios locales con atribución y enlace
  a la publicación original. Las noticias pertenecen a sus medios respectivos;
  este proyecto solo recopila datos publicados públicamente, procesa los
  metadatos y el contenido permitido para clasificar y envía los incidentes
  relevantes.
- Este proyecto es independiente de
  [`piurainforma`](https://github.com/bryanvivancos/piurainforma) y no forma
  parte de ese repositorio. Se comunica mediante el endpoint protegido de
  ingesta que define la aplicación de Piura Informa.

## Propósito y uso responsable

Este proyecto fue desarrollado con fines humanitarios como parte de la
iniciativa ciudadano-tecnológica **Norte Tech Solidario**, articulada por
profesionales de GDG Piura y otras ciudades del Perú. Su objetivo es apoyar la
detección temprana y difusión responsable de incidentes y riesgos en Piura a
través de [Piura Informa](https://piurainforma.vercel.app/) y su difusión en
[Alerta Piura](https://alertapiura.com).

Alerta Piura fue impulsado por Yirai en colaboración con GDG Piura como un
portal que reúne plataformas, mapas, campañas solidarias y contactos de
emergencia. La plataforma presenta a Piura Informa como una herramienta que
centraliza noticias y permite contrastar reportes ciudadanos con fuentes
periodísticas originales. Esta relación se documenta en el artículo
[«Alerta Piura: conoce las seis iniciativas digitales…»](https://infomercado.pe/norte-tech-solidario-plataformas-digitales-lluvias-piura/),
publicado por Infomercado.

El software se entrega como soporte informativo y no reemplaza las
comunicaciones de las autoridades, la verificación periodística ni las
respuestas de emergencia. Quienes reutilicen el proyecto son responsables de
usarlo de forma lícita, respetar los derechos de las fuentes, los términos de
sus sitios y las leyes de protección de datos aplicables. El proyecto no
autoriza ni respalda usos maliciosos, discriminatorios, engañosos o que puedan
poner en riesgo a las personas o comunidades.

## Licencia

Este proyecto está distribuido bajo la [Licencia MIT](LICENSE). MIT es una
licencia permisiva: permite usar, modificar y distribuir el código, pero no
impide por sí sola usos indebidos ni ofrece garantías. La licencia completa
contiene la exención de responsabilidad legal y los términos aplicables.
