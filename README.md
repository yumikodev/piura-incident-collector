# Piura Incident Collector

Piura Incident Collector es un recolector automatizado de noticias regionales orientado a identificar incidentes relacionados con desastres, lluvias, emergencias y afectación de servicios en la región Piura.

El proyecto obtiene publicaciones de medios locales, extrae su contenido relevante, clasifica cada noticia según palabras clave y ubicaciones geográficas, y envía los resultados a una API externa de ingesta.

Actualmente consume noticias de:

- [El Regional Piura](https://elregionalpiura.com.pe/index.php/region-piura/)
- [El Tiempo Piura](https://eltiempo.pe/categoria/local/)

## Relación con Piura Informa

Este repositorio es el componente recopilador del proyecto complementario [Piura Informa](https://piurainforma.vercel.app/). Piura Informa reúne en una interfaz pública las noticias regionales sobre lluvias, inundaciones y otras emergencias de la región Piura.

El flujo compartido entre ambos proyectos es el siguiente:

1. Este recolector revisa los medios configurados y identifica publicaciones relevantes.
2. Las noticias procesadas se envían a la API de ingesta de Piura Informa.
3. La plataforma publica el titular y atribuye el contenido al medio original, enlazando a la nota completa.

La plataforma se describe a sí misma como un agregador de noticias, no como un verificador automático de su veracidad. La relevancia calculada indica la relación temática con los temas monitoreados, pero no mide la gravedad real del incidente.

### Temas que alimenta este recolector

La clasificación actual está orientada a:

- clima y lluvias;
- Fenómeno El Niño;
- inundaciones e hidrología;
- huaicos, deslizamientos, oleaje y otros desastres geológicos o costeros;
- servicios e infraestructura;
- salud y epidemias posteriores a lluvias.

Las coincidencias positivas pueden registrar varias categorías para una misma noticia. Las palabras negativas también ayudan a reducir publicaciones ajenas al alcance del proyecto.

### Uso responsable de los datos

Piura Informa no presenta una noticia como verificada por el hecho de provenir de un medio reconocido. Tampoco interpreta la ausencia de noticias como ausencia de riesgo en una zona.

Para un evento real, contribuciones y cambios deben tener presente que:

- el titular, imagen o extracto publicado pertenece al medio fuente;
- el contenido completo no se reproduce en la plataforma salvo autorización del medio;
- la fecha mostrada corresponde a la fecha informada por el medio y se presenta junto con la hora de Perú;
- ante una emergencia prevalecen las indicaciones de las autoridades;
- los canales oficiales incluyen INDECI, SENAMHI y el COER Piura.

## Qué hace el proyecto

El flujo general es el siguiente:

1. Una función de Supabase recibe una petición `POST`.
2. El adaptador de la fuente descarga la página de listados.
3. HTMLRewriter extrae título, enlace, imagen, fecha y otros metadatos.
4. La noticia candidata se descarga para obtener su cuerpo completo y detalles adicionales.
5. Las reglas compartidas normalizan el texto, calculan una puntuación de relevancia y descartan señales negativas.
6. Se detectan provincias, distritos y zonas de Piura presentes en la noticia.
7. Las noticias relevantes se ordenan por fecha y se envían a la API de ingesta.

Una ejecución sin coincidencias relevantes responde correctamente sin realizar una llamada de ingesta.

## Estructura del repositorio

```text
piura-incident-collector/
├── package.json                 # Scripts y dependencia de la CLI de Supabase
├── pnpm-lock.yaml
└── supabase/
    ├── config.jsonc             # Configuración local y despliegue de Supabase
    ├── .env                     # Secretos locales; no debe versionarse
    └── functions/
        ├── deno.json            # Import map y dependencias Deno
        ├── scrape-elRegional/   # Edge Function de El Regional Piura
        │   └── index.ts
        ├── scrape-elTiempo/     # Edge Function de El Tiempo Piura
        │   └── index.ts
        └── shared/
            ├── pipeline.ts      # Validación HTTP y llamada a la API de ingesta
            ├── scrape-news.ts   # Coordinación de scraping, filtros y detalles
            ├── adapters/
            │   ├── adapters.ts  # Registro compartido de adaptadores
            │   ├── post-details.ts
            │   ├── shared.ts    # Utilidades para leer HTML
            │   └── modules/     # Adaptadores específicos por medio
            ├── constants/
            │   ├── keywords.ts  # Categorías, pesos y ubicaciones
            │   └── resources.ts # URLs de las páginas fuente
            ├── types/           # Contratos internos y del API de ingesta
            └── utils/
                ├── data-filters.ts
                ├── date-parse.ts
                └── text-parse.ts
```

## Arquitectura principal

### Edge Functions

Cada medio tiene una Edge Function independiente:

- `scrape-elRegional`: ejecuta el adaptador de El Regional Piura.
- `scrape-elTiempo`: ejecuta el adaptador de El Tiempo Piura.

Las funciones comparten `runIngestionPipeline`, que:

- admite únicamente peticiones `POST`;
- rechaza con `403` un encabezado `x-supabase-webhook-source` distinto de `scraper-job`;
- ejecuta el scraping;
- construye el lote de artículos;
- envía los datos a `https://piurainforma.vercel.app/api/ingestion/articles`;
- autentica la petición con `INGESTION_API_TOKEN`;
- devuelve el número de artículos procesados o el error ocurrido.

Las funciones están configuradas con JWT externo deshabilitado para permitir su ejecución mediante webhooks o tareas programadas.

### Adaptadores

Cada adaptador implementa `ScraperAdapter`:

```ts
interface ScraperAdapter {
  scrape(): Promise<ScrapedPost[]>;
  matchesUrl(url: URL): boolean;
  getPostDetails(postUrl: string): Promise<ArticleContent>;
}
```

El adaptador proporciona:

- `scrape`: datos obtenidos de la página de listados;
- `matchesUrl`: asociación de una URL con el medio;
- `getPostDetails`: título, fecha, autor, líder y cuerpo de una noticia.

Las utilidades compartidas usan `HTMLRewriter` para recorrer el HTML sin cargar todo el documento en estructuras de datos adicionales.

### Clasificación y relevancia

La clasificación se realiza sobre el título y el líder de la noticia:

- las reglas positivas se encuentran en `KEYWORD_RULES`;
- cada categoría tiene un peso propio;
- una coincidencia en una palabra clave suma su peso;
- las palabras negativas restan cinco puntos;
- el umbral mínimo actual es tres puntos;
- las coincidencias positivas se registran como categorías y palabras clave.

El sistema detecta ubicaciones normalizando el título, líder y cuerpo. Si no encuentra una ubicación conocida, asigna `piura` como ubicación predeterminada.

Los artículos se ordenan primero por fecha de publicación descendente y luego por identificador numérico como desempate.

## Requisitos

- Node.js
- pnpm
- Docker, para iniciar los servicios locales de Supabase
- Acceso a la API externa de ingesta

El CLI de Supabase se instala como dependencia de desarrollo del proyecto.

## Configuración local

Instale las dependencias:

```bash
pnpm install
```

Configure el secreto necesario para la API de ingesta:

```bash
# supabase/.env
INGESTION_API_TOKEN=tu_token
```

No escriba ni haga commits con tokens reales. `supabase/.env` ya está excluido por [supabase/.gitignore](supabase/.gitignore).

Inicie Supabase localmente:

```bash
pnpm start
```

Sirva las Edge Functions:

```bash
pnpm functions:serve
```

Las rutas locales suelen tener el formato:

```text
http://127.0.0.1:54321/functions/v1/scrape-elRegional
http://127.0.0.1:54321/functions/v1/scrape-elTiempo
```

Ejecute una función manualmente:

```bash
curl -i -X POST \
  -H "x-supabase-webhook-source: scraper-job" \
  http://127.0.0.1:54321/functions/v1/scrape-elRegional
```

Una respuesta exitosa contiene, por ejemplo:

```json
{
  "ok": true,
  "processed": 12
}
```

Las respuestas de error no exponen el stack completo y incluyen un mensaje junto con el estado HTTP `500`.

## Scripts disponibles

| Comando | Acción |
| --- | --- |
| `pnpm start` | Inicia Supabase local |
| `pnpm stop` | Detiene Supabase local |
| `pnpm supabase` | Ejecuta el CLI de Supabase |
| `pnpm functions:serve` | Sirve las Edge Functions localmente |
| `pnpm functions:deploy` | Despliega las Edge Functions |

## Despliegue

Antes de desplegar, configure el secreto remoto `INGESTION_API_TOKEN` en el proyecto de Supabase.

Ejemplo:

```bash
pnpm supabase secrets set INGESTION_API_TOKEN=tu_token
pnpm functions:deploy
```

La configuración de despliegue y las entradas de las funciones están definidas en [supabase/config.jsonc](supabase/config.jsonc).

## Cómo contribuir

### Añadir una nueva fuente

1. Cree un módulo en `supabase/functions/shared/adapters/modules/`.
2. Implemente `ScraperAdapter`.
3. Defina selectores de la página de listados y de la página del artículo.
4. Registre el adaptador en `adapters.ts`.
5. Cree una Edge Function en `supabase/functions/scrape-miFuente/index.ts`.
6. Añada la función a `supabase/config.jsonc`.
7. Añada la URL base a `constants/resources.ts`.
8. Ejecute el scraper localmente y revise que identifique, describa y ordene correctamente los resultados.

Use `resolveUrl` y `resolveImageUrl` para convertir enlaces relativos en URLs absolutas. Mantenga los selectores dentro del adaptador del medio y reutilice las utilidades compartidas.

### Ajustar clasificación

Las reglas se pueden modificar en [supabase/functions/shared/constants/keywords.ts](supabase/functions/shared/constants/keywords.ts):

- agregue palabras a una categoría existente;
- cree una categoría nueva con su peso;
- ajuste palabras negativas;
- amplíe `PIURA_LOCATIONS` para reconocer nuevas zonas;
- compruebe primero coincidencias simples y falsos positivos.

Al cambiar el umbral o los pesos, considere mantener el parámetro `minScore` explícito y documentar los casos utilizados para validar el comportamiento.

### Convenciones

- mantenga la lógica específica de cada medio dentro de su adaptador;
- reutilice utilidades para limpieza, fechas y URLs;
- preserve los nombres y contratos de los tipos existentes;
- use nombres claros en inglés o español de forma consistente según el código cercano;
- no haga commits de archivos `.env`, tokens o datos locales de Supabase;
- valide cambios HTTP, fechas y textos antes de enviarlos a producción.

## Dependencias y limitaciones

- El scraping depende de la estructura HTML actual de cada periódico.
- Un cambio de selector puede exigir actualizar el adaptador correspondiente.
- No existe todavía una suite automatizada de pruebas en el repositorio.
- La API receptora y su modelo de datos no forman parte de este proyecto.
- La disponibilidad de las fuentes externas puede afectar o detener una ejecución.

Para cambios estructurales en los selectores, las reglas de clasificación o el contrato de ingesta, conviene incluir pruebas manuales reproducibles en la descripción del pull request.

