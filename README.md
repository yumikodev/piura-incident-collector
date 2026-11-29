# Piura Incident Collector

Colecciona noticias de incidentes y desastres de medios locales de Piura, aplica reglas heurísticas de relevancia y ubica los lugares mencionados dentro de la región.

El proyecto es actualmente un proceso de consola: obtiene las páginas públicas de dos diarios, extrae sus titulares y artículos, filtra los contenidos relevantes y muestra en pantalla un arreglo de incidentes.

## Objetivo y alcance

Fuentes configuradas:

- El Tiempo (`https://eltiempo.pe/categoria/local/`)
- El Regional Piura (`https://elregionalpiura.com.pe/index.php/region-piura`)

El proceso identifica texto relacionado con:

- lluvias y clima;
- fenómeno El Niño;
- inundaciones e hidrología;
- huaicos, deslizamientos y otros desastres geológicos o costeros;
- impactos en servicios e infraestructura;
- enfermedades asociadas a lluvias.

No usa base de datos, cola de trabajos, caché ni API HTTP propia. Tampoco modifica ni guarda las noticias consultadas.

## Requisitos

- Node.js compatible con las APIs globales de `fetch` (`node:18` o posterior recomendado).
- pnpm. El proyecto declara `pnpm@12.23.0`.
- Conexión a Internet para consultar los sitios periódicos.

Las dependencias principales son:

- `cheerio`: carga y consulta del HTML;
- `date-fns`: comparación y análisis de fechas;
- `tsx`: ejecución de TypeScript;
- `typescript`: soporte de tipos y validación.

## Instalación y ejecución

```bash
corepack enable
pnpm install
pnpm dev
```

El script `dev` ejecuta `tsx --watch src/index.ts`. `tsx --watch` mantiene el proceso activo y lo reinicia al modificar archivos.

Punto de entrada:

```ts
import { scrapeNews } from "./scrapers/scrape-news";

const posts = await scrapeNews();
console.log(posts);
```

No existe actualmente un script de producción, de compilación, de pruebas ni de lint. La salida está pensada para ejecutarse directamente con `tsx`.

## Flujo de ejecución

```text
src/index.ts
  -> scrapeNews()
  -> scraperAdapters.map(adapter.scrape())
  -> scrape de El Tiempo y El Regional Piura en paralelo
  -> unión de los resultados
  -> filterDisasterPosts()
  -> filtrado por título y bajada
  -> fetchPostDetails() para cada incidente con URL
  -> extracción del cuerpo completo
  -> recuperación y enriquecimiento de título, fecha, autor y bajada
  -> matchPostLocations() sobre título, bajada y cuerpo
  -> sortPostsByNewest()
  -> console.log()
```

La extracción inicial se hace en paralelo entre fuentes. El procesamiento posterior de los detalles es secuencial.

## Estructura del proyecto

```text
src/
├── index.ts                 # Punto de entrada y salida por consola
├── constants/
│   ├── keywords.ts          # Categorías, palabras positivas, exclusiones y ubicaciones
│   └── resources.ts         # URLs de las listas principales
├── scrapers/
│   ├── adapters.ts          # Contrato y registro de adaptadores
│   ├── el-tiempo.ts         # Scraper específico de El Tiempo
│   ├── el-regional-piura.ts # Scraper específico de El Regional Piura
│   ├── post-details.ts       # Resuelve y obtiene el detalle según el dominio
│   ├── scrape-news.ts        # Orquesta scraping, filtros y orden
│   └── shared.ts             # Utilidades comunes de HTML y normalización
├── types/
│   └── posts.ts             # Contratos principales de datos
└── utils/
    ├── data-filters.ts       # Puntaje, exclusiones, ubicaciones y orden
    ├── date-parse.ts         # Conversión de textos de fecha a Date
    └── text-parse.ts        # Limpieza y normalización de texto
```

Archivos de configuración:

- `package.json`: dependencias y script `dev`.
- `pnpm-workspace.yaml`: permite el uso del esbuild incluido en pnpm.
- `pnpm-lock.yaml`: versiones exactas resueltas.
- `.gitignore`: excluye `node_modules/`.

## Modelo de datos

Las interfaces están en [`src/types/posts.ts`](src/types/posts.ts).

### `ScrapedPost`

Representa una publicación extraída de la página de listado.

```ts
interface ScrapedPost {
  id: string;
  data: {
    image: string;
    title: string;
    published: Date | null;
    author: string;
    leader: string;
    postUrl: string;
  };
}
```

Significado de los campos:

- `id`: identificador del artículo. El Regional usa el número encontrado en la URL; El Tiempo usa el `id` del HTML o el índice del listado.
- `image`: URL absoluta de la imagen; puede ser una cadena vacía.
- `title`: título publicado en el listado o recuperado del artículo.
- `published`: fecha de publicación normalizada o `null`.
- `author`: autor recuperado del detalle de la noticia. Si el medio no lo expone, conserva el valor obtenido al listar.
- `leader`: bajada o resumen del detalle. Si el detalle no lo expone, conserva el valor visible en el listado.
- `postUrl`: URL absoluta de la noticia.

### `ArticleContent`

Representa el detalle completo de una publicación.

```ts
interface ArticleContent {
  title: string;
  published: Date | null;
  author: string;
  leader: string;
  body: BodyBlock[];
}

interface BodyBlock {
  type: "text" | "subtitle";
  value: string;
}
```

El cuerpo conserva elementos seleccionados como párrafos/listas y subtítulos:

- `p`, `li` -> `text`;
- `h2`, `h3` -> `subtitle`.

### `FilteredIncident`

Es la forma final devuelta por `scrapeNews()`:

```ts
interface FilteredIncident extends ScrapedPost {
  relevanceScore: number;
  matchedCategories: string[];
  matchedKeywords: string[];
  locations: string[];
}
```

- `relevanceScore`: puntaje acumulado por coincidencias positivas menos penalizaciones negativas.
- `matchedCategories`: categorías detectadas, sin duplicados.
- `matchedKeywords`: patrones encontrados, sin duplicados.
- `locations`: nombres normalizados encontrados en el título, bajada y cuerpo.

Ejemplo representativo basado en una ejecución real:

```json
{
  "id": "post-1290625",
  "relevanceScore": 7,
  "matchedCategories": ["CLIMA_LLUVIAS", "INUNDACIONES_HIDROLOGIA"],
  "matchedKeywords": ["lluvias", "cuencas ciegas"],
  "locations": [
    "piura",
    "castilla",
    "veintiseis de octubre",
    "lagunas",
    "el chilcal",
    "ignacio merino"
  ],
  "data": {
    "image": "https://media.eltiempo.pe/wp-content/uploads/2026/11/piura-lluvia-4-400x250.webp",
    "title": "Más de 340 cuencas ciegas y puntos críticos representan un riesgo",
    "published": "2026-11-28T00:00:00.000Z",
    "author": "",
    "leader": "Piura, cada temporada de lluvias pone en evidencia uno de los mayores problemas urbanos de la región: las llamadas...",
    "postUrl": "https://eltiempo.pe/local/mas-de-340-cuencas-ciegas-y-puntos-criticos-representan-un-riesgo/"
  }
}
```

El output proporcionado por una ejecución real también ha mostrado resultados como:

- **UNP resultó afectada por el diluvio: suspendieron clases**, con puntaje `10`, categorías de clima e inundaciones, y ubicación `piura`.
- **Catacaos cumple tres días sin agua: EPS Grau señala que apertura de buzones agravó la emergencia**, con puntaje `10`, ubicación `catacaos` y coincidencias de servicios e infraestructura.
- **Diluvios paralizan el comercio y cuestan S/ 290 millones al día**, con puntaje `3` y ubicaciones como `piura`, `castilla`, `catacaos`, `el alto` y `centro de piura`.

El puntaje final puede variar según los patrones presentes en el título y la bajada de cada nota. La consola puede imprimir `...` al seguir los datos o truncar visualmente partes extensas; el arreglo devuelto por `scrapeNews()` conserva la estructura descrita en este README.

## Clasificación de relevancia

Las reglas están en [`src/constants/keywords.ts`](src/constants/keywords.ts).

`KEYWORD_RULES` agrupa patrones por categoría y peso:

| Categoría | Peso por coincidencia |
| --- | ---: |
| `CLIMA_LLUVIAS` | 3 |
| `FENOMENO_NINO` | 3 |
| `INUNDACIONES_HIDROLOGIA` | 4 |
| `DESASTRES_GEOLOGICOS_COSTEROS` | 4 |
| `IMPACTO_SERVICIOS_INFRAESTRUCTURA` | 2 |
| `EPIDEMIAS_POST_LLUVIA` | 2 |

El filtro de [`src/utils/data-filters.ts`](src/utils/data-filters.ts):

1. concatena título y bajada;
2. normaliza a minúsculas y elimina tildes;
3. usa expresiones con límites de palabra para buscar cada patrón;
4. suma el peso por cada patrón coincidente;
5. resta `5` por cada palabra negativa encontrada;
6. conserva el artículo si el puntaje final es mayor o igual a `3`.

La coincidencia positiva puede acumular el peso varias veces si aparecen varios patrones en la misma categoría.

`NEGATIVE_KEYWORDS` contiene textos usados para evitar errores de clasificación, como noticias policiales, accidentes de tránsito o temas políticos.

## Ubicaciones

`PIURA_LOCATIONS` contiene provincias, distritos, barrios, urbanizaciones y zonas costeras de la región.

La ubicación se busca primero en el título y la bajada. Después de descargar el detalle, se vuelve a calcular usando también todos los bloques del cuerpo. La comparación:

- elimina tildes;
- convierte signos a espacios;
- exige coincidencia delimitada por espacios;
- elimina duplicados.

El resultado es una lista de nombres tal como están declarados en `PIURA_LOCATIONS`. Por ejemplo, “Tambo Grande” y “tambogrande” pueden aparecer como entradas independientes porque son patrones diferentes.

## Fechas

`parsePublishedDate()` admite:

- ISO con año-mes-día, por ejemplo `2026-01-15`;
- formatos ingleses con nombre de mes;
- formatos españoles con día y mes;
- formatos españoles con `de`, por ejemplo `15 de enero de 2026`.

Las fechas españolas se convierten a UTC a medianoche. Si no se reconoce el formato, el valor queda como `null`.

Al ordenar:

1. las publicaciones con fecha se presentan antes que las que tienen `null`;
2. se ordenan de la fecha más reciente a la más antigua;
3. si son del mismo día, se desempata por el ID numérico mayor.

## Adaptadores

Cada fuente implementa `ScraperAdapter`:

```ts
interface ScraperAdapter {
  scrape(): Promise<ScrapedPost[]>;
  matchesUrl(url: URL): boolean;
  getPostDetails(postUrl: string): Promise<ArticleContent>;
}
```

Los adaptadores se registran en [`src/scrapers/adapters.ts`](src/scrapers/adapters.ts). `fetchPostDetails()` usa `matchesUrl()` para elegir el adaptador según el hostname.

`loadPage()` usa `fetch()` y lanza un error si el sitio responde con un estado no exitoso.

### El Tiempo

- listado: `#main-content div[data-columns] article`;
- título: `.entry-title`;
- URL: `.entry-title a`;
- imagen: `.et_pb_image_container a img[data-lazy-src]`;
- fecha: `p.post-meta`;
- bajada: `.post-content-inner`;
- detalle: `h1`, `.et_pb_post_content`;

### El Regional Piura

- listado: `#t3-content [itemprop='blogPost'] article`;
- título: `header.article-header h2.article-title a`;
- URL: el enlace del título;
- imagen: `.article-intro .item-image img`;
- fecha: `aside.article-aside time`;
- autor: `aside.article-aside .createdby [itemprop='name']`;
- bajada: `section.article-intro p`;
- detalle: `h1.article-title`, `blockquote.article-intro p` y `section.article-content`.

## Agregar una fuente

1. Crear un adaptador en `src/scrapers/`.
2. Implementar `scrape()`, `matchesUrl()` y `getPostDetails()`.
3. Reutilizar las funciones de [`src/scrapers/shared.ts`](src/scrapers/shared.ts):
   - `loadPage()`;
   - `getCleanText()`;
   - `resolveUrl()`;
   - `resolveImageUrl()`;
   - `extractBodyBlocks()`;
   - `createScrapedPost()`.
4. Registrar el adaptador en `scraperAdapters`.
5. Añadir la URL principal a `src/constants/resources.ts`.
6. Ejecutar `pnpm dev` y revisar que:
   - todas las URLs sean absolutas;
   - las fechas sean `Date | null`;
   - el cuerpo no contenga textos vacíos;
   - la fuente coincida correctamente en `matchesUrl()`.

## Cambiar las reglas de clasificación

Modificar `KEYWORD_RULES`, `NEGATIVE_KEYWORDS` o `PIURA_LOCATIONS` en [`src/constants/keywords.ts`](src/constants/keywords.ts).

Tener en cuenta:

- los patrones se buscan con límites de palabra;
- no se deben incluir tildes en `normalize()` porque el texto se compara después de quitar diacríticos;
- el peso puede hacer que una coincidencia superficial alcance el umbral mínimo;
- las reglas negativas restan `5` por coincidencia;
- `filterDisasterPosts()` acepta el segundo parámetro `minScore`, cuyo valor predeterminado es `3`.

Ejemplo de llamada alternativa:

```ts
filterDisasterPosts(posts, 5);
```

## Convenciones técnicas

- TypeScript con módulos ES (`"type": "module"`).
- Uso de `fetch` global y Cheerio.
- URLs resueltas con `new URL(value, baseUrl)`.
- HTML limpiado mediante `.text()` y espacios normalizados.
- Texto de filtros normalizado a minúsculas sin tildes.
- Separadores de importación actuales con tabulación en algunos módulos; mantener el estilo local al editar.
- No hay serialización personalizada: `console.log()` usa la representación de objetos de Node, por lo que las fechas se mostrarán como objetos `Date` en la consola.

## Errores habituales

### El programa no obtiene noticias

- comprobar la conexión a Internet;
- comprobar que las URLs de las fuentes siguen disponibles;
- revisar si el sitio respondió con HTML nuevo o bloqueó la solicitud.

### No aparecen artículos filtrados

- el texto se evalúa sobre título y bajada antes de descargar el cuerpo;
- el puntaje debe ser al menos `3`;
- las palabras negativas pueden reducir el puntaje;
- validar que los patrones estén sin tildes y coincidan con palabras completas.

### Una fecha es `null`

- imprimir el texto recibido por el selector;
- extender `parsePublishedDate()` con el formato exacto;
- asegurarse de que el selector no incluya texto adicional.

### Las ubicaciones son incorrectas o incompletas

- comprobar si el lugar está declarado en `PIURA_LOCATIONS`;
- recordar que los patrones usan coincidencia exacta por espacios;
- añadir la variante necesaria si el medio usa otra denominación.

### Cambió el diseño de una fuente

- inspeccionar el HTML actual;
- actualizar los selectores del adaptador correspondiente;
- conservar el contrato `ScrapedPost` y `ArticleContent`.
