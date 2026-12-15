# Impresión térmica de pedidos — PRISMAR SUITE

Documentación técnica independiente del módulo de impresión térmica de pedidos de **PRISMAR SUITE**. Describe la arquitectura, las tecnologías del navegador, los protocolos Bluetooth, el formato del ticket, los requisitos de hardware y software, los límites conocidos y los puntos que deben considerarse al adaptar la solución a otra impresora.

> **Alcance y precisión:** este documento se actualizó el **14-12-2026** con los resultados de las pruebas remotas de impresión térmica Bluetooth y el **15-12-2026** para reflejar el QR individual por pedido (cambia solo el contenido codificado; el protocolo y la representación no cambian). Resume el comportamiento documentado y probado para la impresora **MPT-II**. No sustituye una inspección del código fuente ni una nueva prueba física. Cuando un dato no aparece en la documentación de origen, se indica expresamente en vez de asumirlo.

---

## 1. Resumen ejecutivo

PRISMAR SUITE imprime pedidos desde el navegador, directamente a una impresora térmica Bluetooth, sin aplicación intermediaria, sin programa de escritorio propio y sin un backend de impresión.

La implementación utiliza dos APIs web distintas según la plataforma:

| Plataforma | API web | Transporte Bluetooth | Perfil / servicio | Estado documentado |
|---|---|---|---|---|
| Windows | Web Serial API | Bluetooth Classic | SPP / RFCOMM | Impresión física validada con Google Chrome |
| Android | Web Bluetooth API | Bluetooth Low Energy | GATT | Impresión física validada con Google Chrome para Android |
| Apple (entorno probado) | No disponible en los navegadores probados | — | — | El navegador indicó incompatibilidad con Google Chrome, Safari y Brave |

La impresora probada es una **MPT-II**. El ticket se prepara para papel de **58 mm**, con un ancho lógico de **384 puntos** y **32 columnas** usando fuente de impresora `12x24`.

El sistema genera un modelo común del ticket que alimenta tanto la vista previa como la serialización ESC/POS. Por lo tanto, la vista previa representa el contenido que se envía a la impresora, en lugar de mantener dos diseños independientes.

### Características principales

- Impresión directa desde el navegador mediante Bluetooth.
- Windows utiliza Web Serial API con Bluetooth Classic SPP/RFCOMM; Android utiliza Web Bluetooth API con BLE/GATT.
- Comandos ESC/POS enviados como bytes, sin una librería de impresión ESC/POS de terceros.
- Vista previa del ticket de 58 mm antes de imprimir.
- Encabezado gráfico generado con Canvas y convertido a raster monocromo para la impresora.
- QR generado localmente; no depende de un servicio externo.
- Codificación CP850 para caracteres de texto, con tratamiento explícito de caracteres españoles.
- La conexión se libera al finalizar el envío, también ante cancelación, error o cierre del modal.
- La impresión no crea ni modifica registros del pedido.

---

## 2. Arquitectura general

```text
PRISMAR SUITE (/pedidos)
        |
        | Usuario selecciona «Imprimir pedido»
        v
Modal de impresión
        |
        +---- Datos del pedido ya disponibles en la aplicación
        |
        +---- Modelo común del ticket
        |        |
        |        +---- Vista previa HTML/CSS
        |        |
        |        +---- Serialización de bytes ESC/POS
        |                  |
        |                  +---- Windows: Web Serial API
        |                  |       Bluetooth Classic SPP / RFCOMM
        |                  |
        |                  +---- Android: Web Bluetooth API
        |                          Bluetooth LE / GATT
        |
        +---- Canvas del encabezado y QR
```

La comunicación con la impresora ocurre desde el navegador del dispositivo que está usando la aplicación. Supabase, PostgreSQL y las Edge Functions no intervienen en el transporte Bluetooth ni reciben el trabajo de impresión.

El hosting de Cloudflare Workers sirve la aplicación web y proporciona el contexto HTTPS requerido por las APIs utilizadas. La impresión no requiere desplegar una función de servidor específica ni cambiar la base de datos.

---

## 3. Tecnologías utilizadas

### 3.1 Tecnologías de la aplicación relacionadas con la impresión

| Tecnología | Uso |
|---|---|
| React 19.3.1 | Interfaz del módulo Pedidos, modal de impresión y estado de la experiencia de impresión |
| TypeScript 6.0.3 | Tipado del proyecto y de los datos de la aplicación |
| Vite 8.4.2 | Desarrollo y compilación de la SPA |
| Web Serial API | Comunicación desde Google Chrome en Windows con un dispositivo Bluetooth Classic que expone SPP/RFCOMM |
| Web Bluetooth API | Comunicación desde Google Chrome en Android con un periférico Bluetooth LE mediante GATT |
| ESC/POS | Lenguaje de comandos enviado a la impresora en forma de bytes |
| HTML Canvas API | Renderizado del encabezado gráfico del comprobante y generación de su imagen raster |
| `qrcode-generator` 1.5.2 | Generación de la matriz QR que se presenta en la vista previa |
| HTML/CSS | Presentación de la vista previa con proporción de papel térmico de 58 mm |
| JavaScript `Uint8Array` / flujos del navegador | Preparación y transmisión del contenido binario a través de las APIs web |

**No se incorporó una librería de impresión ESC/POS.** Los comandos ESC/POS se construyen directamente en la aplicación. La dependencia `qrcode-generator` se utiliza para dibujar el QR en la vista previa; el QR enviado a la impresora se genera con comandos ESC/POS nativos.

### 3.2 Tecnologías que no participan directamente en el envío a la impresora

- **Supabase Auth:** controla el acceso de los usuarios a PRISMAR SUITE, no la conexión Bluetooth.
- **PostgreSQL / PostgREST:** almacenan los pedidos y sus líneas. La impresión consume los datos que ya tiene la aplicación.
- **Supabase Edge Functions:** la función administrativa `admin-users` no participa en la impresión.
- **Cloudflare Workers:** publica los assets de la aplicación. No procesa ni retransmite el ticket.
- **GitHub Actions:** automatiza el despliegue de la aplicación, no el trabajo de impresión en el dispositivo del usuario.

---

## 4. Requisitos de la impresora térmica

### 4.1 Impresora validada

- Modelo utilizado en las pruebas: **MPT-II**.
- Conectividad utilizada: Bluetooth.
- En Windows: debe exponer un servicio Bluetooth Classic **SPP/RFCOMM** compatible con Web Serial.
- En Android: debe exponer un servicio Bluetooth Low Energy **GATT** con el servicio que espera la implementación.
- Debe aceptar los comandos ESC/POS que envía el sistema.
- Para reproducir el formato actual, debe utilizar papel térmico de 58 mm y admitir el ancho de impresión previsto.

La documentación disponible confirma pruebas físicas con la MPT-II. **No confirma pruebas con otras marcas o modelos.** Que otra impresora tenga Bluetooth o use papel de 58 mm no garantiza que sea compatible.

### 4.2 Formato físico y de impresión

| Parámetro | Valor documentado |
|---|---|
| Ancho de papel | 58 mm |
| Ancho lógico de impresión | 384 puntos |
| Fuente de impresora considerada | FontType `12x24` |
| Columnas de texto | 32 |
| Ajuste de texto | Se realiza en la aplicación antes del envío |
| Corte de línea | No se delega a la impresora; el texto se adapta previamente a 32 columnas |
| Imagen del encabezado | Raster monocromo ESC/POS |
| QR | Comandos QR nativos ESC/POS |
| Codificación de texto | CP850, seleccionada mediante `ESC t 2` |

La relación entre 384 puntos y 32 columnas corresponde a 12 puntos horizontales por carácter, de acuerdo con la fuente `12x24` utilizada por la implementación.

### 4.3 Compatibilidad con otras impresoras

Para adaptar la solución a otro modelo no basta con cambiar el nombre mostrado en el modal. Hay que verificar, como mínimo:

1. Que la impresora ofrezca el transporte Bluetooth requerido por la plataforma (SPP/RFCOMM en Windows o BLE/GATT en Android).
2. Que el servicio Bluetooth y las características de escritura sean accesibles desde la API correspondiente.
3. Que acepte el flujo de bytes ESC/POS que construye la aplicación.
4. Que soporte los comandos utilizados para texto, raster monocromo y QR.
5. Que los parámetros de velocidad, tamaño de bloque y pausas sean adecuados para ese dispositivo.
6. Que la codificación CP850 y el ancho físico del papel produzcan una impresión correcta.

Una impresora puede ser Bluetooth y, aun así, no ser compatible: puede trabajar solo por BLE, solo por SPP, utilizar UUID GATT distintos, requerir otra característica de escritura o interpretar un dialecto ESC/POS diferente.

---

## 5. Requisitos de navegador, sistema operativo y conexión

### 5.1 Requisitos comunes

- Acceder a PRISMAR SUITE mediante **HTTPS**. Las APIs utilizadas requieren un contexto seguro.
- Usar un navegador que implemente la API elegida para esa plataforma.
- Tener Bluetooth habilitado en el dispositivo y la impresora encendida, con batería y dentro del alcance.
- Iniciar la conexión mediante una acción explícita del usuario (por ejemplo, pulsar **Conectar impresora**). El navegador muestra su selector nativo y solicita autorización.
- Seleccionar el dispositivo correcto cuando el navegador presente el selector.
- Mantener la impresora disponible durante la transferencia.
- No tener otro host conectado si la MPT-II ya está siendo utilizada por otro equipo.

La aplicación no solicita una dirección MAC ni mantiene una base de datos propia de identificadores Bluetooth. La autorización y los dispositivos permitidos se administran mediante los mecanismos del navegador.

### 5.2 Matriz de plataformas probadas

| Entorno | Navegador probado | API | Protocolo | Resultado documentado |
|---|---|---|---|---|
| Laptop principal con Windows | Google Chrome | Web Serial | Bluetooth Classic SPP/RFCOMM | Funcionando |
| Laptop antigua con Windows 10 | Google Chrome actualizado | Web Serial | Bluetooth Classic SPP/RFCOMM | Funcionando (antes de actualizar Chrome el selector de puertos serie no mostraba dispositivos) |
| Tablet Android | Google Chrome | Web Bluetooth | Bluetooth LE/GATT | Funcionando |
| Teléfono móvil Android | Google Chrome | Web Bluetooth | Bluetooth LE/GATT | Funcionando |
| Entorno Apple probado (dispositivo y versión no especificados) | Google Chrome, Safari y Brave | No disponible | — | El navegador indicó incompatibilidad |
| Microsoft Edge, Firefox y otros navegadores | No probados | — | — | Sin datos de prueba |
| Otros dispositivos Windows o Android | No probados | — | — | Sin datos de prueba |

Las pruebas satisfactorias de compatibilidad remota se realizaron exclusivamente con **Google Chrome** en cuatro equipos concretos: dos laptops Windows (una con Windows 10 actualizada) y dos dispositivos Android (tablet y teléfono). No se afirma compatibilidad universal con todos los dispositivos Windows o Android.

En el entorno Apple probado, Google Chrome, Safari y Brave indicaron incompatibilidad con la funcionalidad utilizada. Es una limitación observada en ese entorno, no una afirmación sobre todos los dispositivos o versiones Apple sin pruebas adicionales. La compatibilidad depende del soporte que cada plataforma y navegador ofrece a las APIs web necesarias para la comunicación serie Bluetooth (Web Serial API con Bluetooth Classic RFCOMM/SPP y Web Bluetooth API con BLE/GATT, según la implementación existente).

No se documentaron versiones mínimas exactas de Chrome. Por ello, no se debe interpretar esta tabla como garantía para cualquier versión antigua: se refiere a los entornos usados en las pruebas del proyecto. En la laptop antigua con Windows 10, actualizar Google Chrome resolvió el problema de detección en el selector de puertos serie.

### 5.3 Contexto seguro y permisos

Web Serial y Web Bluetooth están restringidas a contextos seguros, normalmente HTTPS en un sitio publicado. Además, el acceso al dispositivo debe partir de una interacción del usuario y de la autorización que gestiona el navegador.

El entorno de desarrollo local puede tener reglas de contexto seguro especiales según el origen utilizado. Para probar el comportamiento real, debe usarse un origen compatible y comprobar que la API esté disponible.

---

## 6. Implementación de Windows: Web Serial + Bluetooth Classic SPP

### 6.1 Por qué se eligió esta vía

En Windows, las pruebas físicas mostraron que Web Serial podía seleccionar y utilizar el puerto Bluetooth SPP de la MPT-II. En cambio, las pruebas con Web Bluetooth evidenciaron incompatibilidades con el comportamiento GATT de esta impresora en ese entorno.

Esta decisión se basa en las pruebas realizadas con la impresora disponible. No significa que SPP sea universalmente mejor que BLE ni que Web Serial sea la solución correcta para todas las impresoras.

### 6.2 Identificador del perfil SPP

La implementación utiliza el identificador Bluetooth Classic SPP/RFCOMM:

```text
00001101-0000-1000-8000-00805f9b34fb
```

El selector se solicita mediante Web Serial permitiendo ese Bluetooth Service Class ID con `allowedBluetoothServiceClassIds`.

### 6.3 Parámetros de transmisión documentados

| Parámetro | Valor |
|---|---|
| API | Web Serial API |
| Transporte | Bluetooth Classic SPP / RFCOMM |
| Service Class ID permitido | `00001101-0000-1000-8000-00805f9b34fb` |
| Velocidad | 9600 baudios |
| Tamaño de bloque | 256 bytes |
| Pausa entre bloques | 30 ms |
| Salida | Flujo de bytes ESC/POS |
| Cierre | Liberar el writer y cerrar el puerto al finalizar |

La comunicación se realiza mediante el flujo de escritura del puerto serie. La aplicación escribe los bytes en bloques y respeta las pausas configuradas para la impresora probada.

### 6.4 Consideraciones

- El dispositivo debe estar disponible para Windows mediante Bluetooth Classic SPP/RFCOMM.
- El usuario selecciona el puerto desde el diálogo nativo del navegador.
- El puerto se abre con la velocidad documentada de 9600 baudios.
- Al terminar, se libera el bloqueo del writer y se cierra el puerto.
- Los parámetros anteriores son los validados con la MPT-II; no deben asumirse como universales para todos los equipos.

---

## 7. Implementación de Android: Web Bluetooth + BLE/GATT

### 7.1 Por qué se eligió esta vía

En Android se eligió Web Bluetooth porque las pruebas físicas validaron la comunicación con la MPT-II mediante Bluetooth Low Energy y GATT. Web Serial no es el mecanismo utilizado por esta implementación para Android.

### 7.2 Filtro de dispositivo y servicio GATT

El dispositivo se busca mediante un prefijo de nombre:

```js
filters: [{ namePrefix: 'MPT' }]
```

El servicio BLE documentado es:

```text
000018f0-0000-1000-8000-00805f9b34fb
```

**Importante:** el filtro `namePrefix: 'MPT'` limita los dispositivos que aparecen en el selector a aquellos cuyo nombre comienza por `MPT`. Por tanto, la búsqueda Android actual no es completamente genérica para cualquier marca o nombre Bluetooth.

### 7.3 Descubrimiento de características y escritura

Una vez conectado al servidor GATT:

1. Se descubren las características disponibles mediante `getCharacteristics()`.
2. Se identifica una característica que admita escritura.
3. Si la característica soporta `writeWithoutResponse`, se utiliza `writeValueWithoutResponse()`.
4. En caso contrario, se utiliza `writeValueWithResponse()`.
5. La conexión se desconecta al terminar el envío.

No se documenta una UUID de característica fija. La implementación validada descubre las características y utiliza la capacidad de escritura disponible, en lugar de asumir una UUID concreta.

### 7.4 Parámetros de transmisión documentados

| Parámetro | Valor |
|---|---|
| API | Web Bluetooth API |
| Transporte | Bluetooth Low Energy |
| Modelo de comunicación | GATT |
| Filtro de nombre | Prefijo `MPT` |
| Servicio GATT | `000018f0-0000-1000-8000-00805f9b34fb` |
| Descubrimiento | `getCharacteristics()` |
| Escritura preferida | `writeValueWithoutResponse()` si está soportado |
| Escritura alternativa | `writeValueWithResponse()` |
| Tamaño de bloque | 20 bytes |
| Pausa entre bloques | 25 ms |
| Cierre | Desconexión GATT al terminar |

### 7.5 Consideraciones

- El dispositivo debe anunciar el servicio GATT esperado y permitir escritura en alguna de sus características.
- El nombre anunciado debe coincidir con el prefijo `MPT` para aparecer con el filtro actual.
- La UUID del servicio no debe confundirse con la UUID de una característica: la implementación no fija una UUID de característica en la documentación disponible.
- Los bloques de 20 bytes y las pausas de 25 ms corresponden a la configuración validada, no a una regla universal de BLE.
- Al finalizar se desconecta el servidor GATT.

---

## 8. Diferencias entre Bluetooth Classic SPP y Bluetooth LE/GATT

Aunque ambos son Bluetooth, no son el mismo protocolo ni se acceden con la misma API web.

| Característica | Bluetooth Classic SPP | Bluetooth LE / GATT |
|---|---|---|
| Uso en PRISMAR SUITE | Windows | Android |
| API del navegador | Web Serial | Web Bluetooth |
| Modelo | Puerto serie virtual / RFCOMM | Servicios y características GATT |
| Identificación clave | Service Class ID SPP | UUID del servicio y características |
| Escritura | Stream de bytes del puerto | Escritura de características GATT |
| Parámetro de esta implementación | 9600 baudios, bloques 256 B | Bloques 20 B, pausas de 25 ms |
| Selección | Selector de puerto serie del navegador | Selector de dispositivo Bluetooth del navegador |

No se puede sustituir una API por la otra sin cambiar el mecanismo de conexión y adaptar el descubrimiento y la transmisión.

---

## 9. Lenguaje ESC/POS y construcción del ticket

### 9.1 Qué es ESC/POS en este proyecto

ESC/POS es el conjunto de comandos que la aplicación transforma en bytes y envía a la impresora para controlar la impresión. La aplicación no envía una página web ni un PDF al dispositivo: construye un flujo de datos de impresión con texto, imágenes y comandos específicos de la impresora.

No se incorporó una librería ESC/POS. La serialización se realiza en el código de PRISMAR SUITE.

### 9.2 Contenido del comprobante

El ticket contiene:

1. Encabezado gráfico PRISMAR CONFECCIONES.
2. Teléfono de contacto.
3. QR individual del pedido: enlace público a su vista `/pedido/:id`.
4. Número de pedido `PED-…`.
5. Nombre del cliente.
6. Teléfono del cliente.
7. Fecha de entrega.
8. Empresa o colegio, cuando corresponde.
9. Detalle de productos.
10. Total del pedido.
11. Pie del comprobante.

No se imprimen medidas internas, abonos, anticipos ni saldos.

### 9.3 Ajuste a 32 columnas

Todo el contenido textual se adapta en la aplicación al ancho de 32 columnas antes de enviarse.

- Los nombres extensos de productos se dividen respetando palabras.
- La división no debe perder caracteres.
- Cada línea de producto conserva su identidad independiente.
- El importe de cada línea se presenta en una línea separada, alineada a la derecha.

Ejemplo de descripción de producto:

```text
2x FALDA MEZCLILLA (TALLA M)
```

Cada registro de `pedido_items` se imprime como una línea independiente. Si se agregó dos veces el mismo producto, no se fusionan las líneas: cada una conserva su cantidad, precio y medidas.

Los pedidos históricos que no tengan el campo `cantidad` se representan como una unidad (`1`) sin que la impresión tenga que migrar esos registros.

### 9.4 Total

El total impreso corresponde al total oficial que ya entrega el listado del módulo Pedidos, calculado por la base de datos como suma de precio por cantidad.

La impresión no introduce una segunda fórmula de total ni vuelve a calcularlo de manera independiente.

---

## 10. Encabezado gráfico y Canvas

El encabezado se construye una sola vez usando la API nativa **HTML Canvas**.

| Parámetro | Valor documentado |
|---|---|
| Dimensiones del canvas | 384 × 84 píxeles |
| Icono | Icono Dress |
| Texto principal | `PRISMAR`, negrita, 34 px |
| Texto secundario | `CONFECCIONES`, negrita, 18 px |
| Salida para impresora | Raster monocromo ESC/POS |

El mismo canvas sirve como fuente para la vista previa y para generar los bytes de imagen raster que se envían a la impresora. Así se evita mantener un logotipo para pantalla y otro diferente para el papel.

---

## 11. Codificación de texto y caracteres españoles

La implementación utiliza la página de códigos **CP850** y selecciona esa tabla en la impresora mediante:

```text
ESC t 2
```

El código incluye un mapa explícito para los caracteres relevantes del español, entre ellos:

- Vocales acentuadas.
- `ñ` y `Ñ`.
- `ü` y `Ü`.
- `¿` y `¡`.

Los caracteres que no se pueden representar se sustituyen por `?` de forma determinista.

**No se envía el texto del ticket como UTF-8 mediante `TextEncoder`.** Los bytes se preparan conforme a CP850 para que la impresora interprete correctamente los caracteres admitidos por esa página de códigos.

Al adaptar el sistema a otra impresora, se debe confirmar qué páginas de códigos admite el firmware y si interpreta el comando de selección de CP850 de la misma manera.

---

## 12. Código QR

El ticket incluye un QR individual que apunta a la vista pública del pedido correspondiente:

```text
https://prismar-suite.jorqware.workers.dev/pedido/{id}
```

El `{id}` es el UUID real de `public.pedidos.id` del pedido impreso; nunca se usa el número visible `PED-…` ni un identificador fijo. La URL se construye en `ticket-model.ts` (`crearUrlQrPedido`) a partir del pedido que alimenta el modelo del ticket, por lo que la vista previa y el documento enviado a la impresora comparten exactamente el mismo contenido. La dirección base aparece una sola vez.

Si el pedido no tiene un UUID válido no se genera ningún QR (tampoco uno genérico): el ticket muestra el aviso «QR NO DISPONIBLE: PEDIDO SIN IDENTIFICADOR VÁLIDO».

Configuración documentada:

| Parámetro | Valor |
|---|---|
| Tipo | QR Model 2 |
| Corrección de errores | Nivel M |
| Tamaño del módulo | 6 |
| Vista previa | `qrcode-generator` 1.5.2 |
| Impresión | Comandos QR nativos ESC/POS |
| Servicio externo | No se utiliza |
| Contenido | URL pública del pedido (`/pedido/{id}`) |
| Datos privados del pedido | No se incluyen en el QR |

La librería `qrcode-generator` genera la matriz para representarla en pantalla. Para imprimir, la aplicación construye los comandos QR nativos que entiende la impresora, con el mismo contenido. El QR no contiene el nombre, teléfono, productos, importes ni número del pedido: solo la URL pública con su UUID. La URL completa ocupa 86 caracteres y cabe en el mismo comando ESC/POS sin cambiar el tamaño de módulo ni la distribución del ticket.

---

## 13. Vista previa frente a impresión real

La vista previa imita la salida física:

- Fondo blanco y texto negro.
- Ancho equivalente a papel de 58 mm.
- Distribución textual de 32 columnas.
- Sin tarjetas ni decoración adicional dentro del papel.
- Encabezado basado en el mismo Canvas que usa la impresión.
- QR del pedido basado en la misma URL y la misma matriz que se envía a imprimir.
- Contenido recorrido desde el mismo modelo lógico de ticket que se serializa a ESC/POS.

El objetivo es que la vista previa sea una representación fiel del ticket enviado, no una versión alternativa diseñada de manera independiente.

La representación en pantalla no puede garantizar por sí sola la densidad, contraste, alineación mecánica ni calidad final del papel. Esos factores dependen también del cabezal, papel, batería, configuración y firmware de la impresora.

---

## 14. Ciclo de conexión e impresión

El flujo normal documentado es:

1. El usuario abre **Imprimir pedido** desde el menú de acciones de un pedido en `/pedidos`.
2. El modal construye y muestra la vista previa.
3. El usuario pulsa **Conectar impresora**.
4. La aplicación comprueba la API disponible para el entorno y abre el selector nativo correspondiente.
5. El usuario autoriza y selecciona la impresora.
6. La aplicación abre el canal adecuado: puerto serie SPP en Windows o conexión GATT en Android.
7. El botón de impresión solo se habilita al existir una conexión válida.
8. Los bytes ESC/POS se envían en bloques con las pausas previstas para la plataforma.
9. Al terminar se libera el recurso de escritura y se cierra el puerto o se desconecta GATT.
10. El mismo cierre se aplica ante error, cancelación o cierre del modal.

La implementación evita acciones simultáneas de impresión para no enviar trabajos concurrentes por la misma conexión.

### Confirmación de impresión

La API permite saber si el envío de bytes se completó a través del canal de comunicación. Eso **no demuestra que el papel haya salido físicamente**.

Por ejemplo, la transmisión puede terminar aunque la impresora se quede sin papel, tenga un problema mecánico o no produzca una salida legible. El modal debe comunicar el envío de datos, no asegurar que el papel se imprimió correctamente cuando la API no puede verificarlo.

---

## 15. Restricción de un solo host

La MPT-II utilizada admite un host activo a la vez, según las pruebas documentadas.

Por ello:

- Desconectar el computador antes de imprimir desde Android.
- Desconectar Android antes de imprimir desde el computador.
- Si una conexión anterior quedó activa, cerrar la conexión o apagar y volver a encender la impresora puede ser necesario para recuperarla.

No se debe asumir que la impresora puede recibir trabajos simultáneos desde Windows y Android.

---

## 16. Compatibilidad y límites conocidos

### 16.1 Límites confirmados por la documentación del proyecto

- La prueba física se realizó con la MPT-II; no existe una matriz de otras impresoras probadas.
- Windows utiliza Web Serial y Bluetooth Classic SPP.
- Android utiliza Web Bluetooth y BLE/GATT.
- Android filtra por nombres que comienzan con `MPT` y por el servicio GATT documentado.
- Pruebas remotas del 14-12-2026: Google Chrome funcionó en laptop Windows, laptop Windows 10 (tras actualizar Chrome), tablet Android y teléfono Android. En la laptop antigua, una versión desactualizada de Chrome no mostró dispositivos en el selector de puertos serie.
- Entorno Apple probado: Google Chrome, Safari y Brave indicaron incompatibilidad. No se probaron todos los dispositivos ni versiones Apple.
- Microsoft Edge, Firefox y otros navegadores no fueron probados.
- La detección de plataforma combina `navigator.userAgentData?.mobile` con una alternativa basada en `navigator.userAgent`, y comprueba la disponibilidad de la API correspondiente.
- Si la API requerida no está disponible, el modal informa **No compatible** y no prueba mecanismos alternativos automáticamente.
- La impresora admite un solo host activo a la vez.
- El resultado de la API confirma el envío de bytes, no la impresión física.

### 16.2 No confundir compatibilidad del navegador con compatibilidad de la impresora

Que Chrome permita Web Serial o Web Bluetooth no garantiza que una impresora cualquiera funcione. Deben coincidir el tipo de Bluetooth, el perfil o servicio, las características de escritura y el conjunto de comandos que interpreta el firmware.

### 16.3 Nombre real de la impresora: diferencia importante entre APIs

Las APIs no exponen la información del dispositivo de la misma manera:

- **Web Bluetooth:** el objeto `BluetoothDevice` dispone de la propiedad `name`, que puede devolver el nombre legible del dispositivo BLE seleccionado. Puede no estar disponible en todos los casos, por lo que el código debe contemplar un valor vacío o nulo.
- **Web Serial:** `SerialPort.getInfo()` devuelve datos identificativos del puerto, como identificadores USB cuando corresponden y el Service Class ID Bluetooth cuando es RFCOMM. No ofrece una propiedad estándar equivalente a `BluetoothDevice.name` para obtener el nombre comercial legible de la impresora Bluetooth Classic.

Por eso, no se debe asumir que es posible mostrar el nombre comercial real de la impresora en Windows usando únicamente la información estándar de Web Serial. En Android, Web Bluetooth sí dispone de `BluetoothDevice.name`. Si se necesita el nombre real en Windows, debe estudiarse un mecanismo adicional compatible con el navegador y el sistema operativo; no debe reemplazarse por un nombre fijo y presentarse como si fuera el nombre detectado.

**Estado según el README fuente:** la documentación original describe la identificación de las conexiones y los estados del modal, pero no acredita que el nombre real de la impresora ya se esté mostrando dinámicamente en ambas plataformas. Ese comportamiento debe verificarse en el código y probarse físicamente antes de considerarlo implementado.

---

## 17. Requisitos para adaptar a una impresora distinta

Antes de cambiar el modelo objetivo, se recomienda recopilar esta información del fabricante o del manual técnico:

| Dato que se debe confirmar | Motivo |
|---|---|
| Modelo exacto y firmware | Determinar capacidades y diferencias del protocolo |
| Bluetooth Classic SPP/RFCOMM | Necesario para el camino Web Serial de Windows |
| Bluetooth LE / GATT | Necesario para el camino Web Bluetooth de Android |
| UUID del servicio GATT | Permite descubrir el servicio correcto en Android |
| UUID y propiedades de la característica de escritura | Permite transmitir bytes al dispositivo BLE |
| ESC/POS y comandos soportados | Confirma compatibilidad con texto, imágenes y QR |
| Página de códigos | Confirma el tratamiento de CP850 y caracteres españoles |
| Ancho de papel y puntos imprimibles | Permite adaptar 58 mm / 384 puntos / 32 columnas |
| Velocidad serie | Permite configurar el puerto SPP correctamente |
| MTU o tamaño máximo de escritura BLE | Permite ajustar el tamaño de bloque BLE |
| Pausas o ritmo de escritura recomendado | Evita saturar el buffer de recepción |
| Un solo host o conexiones múltiples | Define cómo administrar el uso desde distintos equipos |
| Método para consultar el nombre del dispositivo | Determina si puede mostrarse una identificación legible y real |

No se debe cambiar el filtro de nombre, UUID de servicio, velocidad, tamaño de bloque ni pausas sin una prueba de comunicación con el nuevo equipo.

---

## 18. Pruebas recomendadas

### 18.1 Prueba básica de conectividad

- [ ] Impresora encendida y con batería suficiente.
- [ ] Bluetooth habilitado en el equipo.
- [ ] Impresora visible o disponible para el sistema operativo.
- [ ] Sitio abierto mediante HTTPS.
- [ ] Navegador compatible con la API correspondiente.
- [ ] El usuario pulsa el botón de conexión y selecciona el dispositivo.
- [ ] La aplicación identifica que existe una conexión válida.

### 18.2 Prueba de impresión

- [ ] Encabezado legible y centrado según el diseño.
- [ ] QR completo y escaneable.
- [ ] Número de pedido legible.
- [ ] Nombre y teléfono del cliente correctos.
- [ ] Fecha de entrega y empresa/colegio correctos.
- [ ] Productos y tallas correctos.
- [ ] Cantidades correctas, sin fusionar líneas repetidas.
- [ ] Nombres largos ajustados sin pérdida de caracteres.
- [ ] Acentos, `ñ`, `ü`, `¿` y `¡` impresos correctamente.
- [ ] Total coincidente con el total de la aplicación.
- [ ] Papel alineado y sin columnas cortadas.

### 18.3 Prueba de cierre y recuperación

- [ ] El puerto o GATT se cierra después de imprimir.
- [ ] El recurso se libera si ocurre un error.
- [ ] Cancelar el selector no deja el modal en estado conectado.
- [ ] Cerrar el modal libera la conexión activa.
- [ ] No se permiten dos envíos simultáneos.
- [ ] Se puede reconectar e imprimir un segundo pedido.
- [ ] La impresora no queda ocupada por otro host.

### 18.4 Prueba de compatibilidad

Cada combinación nueva debe probarse de forma independiente. No se debe asumir que el resultado obtenido en Chrome para Windows se replica en Android, iOS, Safari, Firefox u otro fabricante de impresora. Los resultados del 14-12-2026 cubren cuatro equipos concretos (dos laptops Windows y dos dispositivos Android) con Google Chrome; el entorno Apple probado indicó incompatibilidad con Chrome, Safari y Brave; Microsoft Edge, Firefox y otros dispositivos no fueron probados.

---

## 19. Diagnóstico de problemas frecuentes

| Síntoma | Posible causa | Qué comprobar |
|---|---|---|
| El modal indica «No compatible» | La API necesaria no está disponible en ese navegador o entorno | Navegador, sistema operativo, HTTPS y `navigator.serial` / `navigator.bluetooth` |
| La impresora no aparece en Windows | No está disponible como Bluetooth Classic SPP/RFCOMM o no está visible para el selector | Emparejamiento del sistema, servicio SPP y UUID permitido |
| El selector de puertos serie no muestra dispositivos en Windows | Google Chrome desactualizado o sin soporte para la API utilizada | Actualizar Google Chrome; en la laptop antigua con Windows 10 la detección funcionó tras actualizarlo |
| La impresora no aparece en Android | No coincide el prefijo `MPT`, el servicio BLE no está anunciado o Bluetooth está deshabilitado | Nombre anunciado, UUID GATT y estado Bluetooth |
| Se conecta, pero no imprime | Característica incorrecta, protocolo no compatible, velocidad o ritmo de escritura inadecuado | Perfil, servicio, característica y parámetros de transmisión |
| Aparecen caracteres incorrectos | Incompatibilidad con CP850 o selección de página de códigos | Soporte del firmware para `ESC t 2` y mapa de caracteres |
| El ticket sale cortado | Ancho, fuente o columnas distintas a las esperadas | Papel de 58 mm, 384 puntos, FontType 12x24 y ajuste a 32 columnas |
| El QR no se puede leer | Contraste, tamaño, configuración ESC/POS o calidad de impresión | Matriz, módulo 6, papel, cabezal y comandos QR |
| La segunda plataforma no puede conectar | La impresora sigue ocupada por el primer host | Desconectar completamente el otro equipo |
| La aplicación informa envío, pero no sale papel | El canal aceptó los bytes, pero la impresora tuvo un problema físico | Papel, batería, tapa, cabezal y estado del dispositivo |

---

## 20. Seguridad, privacidad y backend

- El navegador muestra un selector nativo y solicita autorización antes de permitir la conexión.
- La aplicación no solicita ni almacena una dirección MAC propia.
- La conexión se libera después del envío y al cerrar o cancelar el flujo.
- El QR contiene la URL pública de la vista del pedido (`/pedido/{id}`) con el UUID del pedido; no codifica nombre, teléfono, productos ni importes. Esa vista sigue protegida por sesión y rol en la aplicación.
- La impresora recibe únicamente el contenido necesario para imprimir el comprobante.
- El envío se realiza desde el cliente web hacia la impresora local; no se transmite a través de una Edge Function.
- La impresión no crea, edita ni elimina pedidos o líneas en PostgreSQL.
- No se requiere una clave secreta de Supabase para imprimir.

La seguridad de los datos del módulo Pedidos sigue dependiendo de Supabase Auth, RLS y los controles de base de datos del proyecto. El mecanismo Bluetooth no reemplaza esos controles.

---

## 21. Dependencias y cambios de infraestructura

### Dependencia específica de la impresión

```text
qrcode-generator 1.5.2
```

Uso: generar la matriz del QR del pedido en la vista previa.

### APIs nativas del navegador

```text
Web Serial API
Web Bluetooth API
HTML Canvas API
Streams API / WritableStream
```

Estas APIs forman parte de las capacidades del navegador; no son paquetes npm que deban instalarse por separado.

### Infraestructura

La impresión no requiere:

- Una Edge Function nueva.
- Una ruta de API de backend para imprimir.
- Una tabla adicional en PostgreSQL.
- Cambios de RLS.
- Un servidor local de impresión.
- Un programa intermediario instalado en Windows.
- Una aplicación Android nativa.
- Una librería npm ESC/POS.

El sitio debe servirse mediante HTTPS para utilizar las APIs de dispositivo. El despliegue documentado en Cloudflare Workers cubre el hosting web y el contexto seguro.

---

## 22. Fuentes técnicas oficiales

Estas referencias complementan la documentación del proyecto y describen las APIs web mencionadas:

- [MDN — Web Serial API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API): API para comunicarse con puertos serie y dispositivos Bluetooth que exponen un puerto serie, incluido SPP.
- [MDN — `Serial.requestPort()`](https://developer.mozilla.org/en-US/docs/Web/API/Serial/requestPort): selector de puerto, filtros, permisos y activación del usuario.
- [Chrome for Developers — Serial over Bluetooth on the web](https://developer.chrome.com/blog/serial-over-bluetooth/): comunicación Web Serial con dispositivos Bluetooth Classic mediante RFCOMM/SPP.
- [MDN — Web Bluetooth API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API): comunicación con periféricos Bluetooth Low Energy.
- [MDN — `BluetoothDevice.name`](https://developer.mozilla.org/en-US/docs/Web/API/BluetoothDevice/name): propiedad que expone el nombre legible de un dispositivo Web Bluetooth.
- [MDN — `SerialPort.getInfo()`](https://developer.mozilla.org/en-US/docs/Web/API/SerialPort/getInfo): información identificativa que expone Web Serial para el puerto.

---

## 23. Información que debe acompañar una solicitud de soporte

Cuando se reporte un problema o se solicite compatibilidad con otra impresora, conviene entregar:

```text
Modelo exacto de impresora:
Versión de firmware (si se conoce):
Sistema operativo y versión:
Navegador y versión:
URL usada (confirmar HTTPS):
API utilizada (Web Serial o Web Bluetooth):
Tipo de Bluetooth (Classic SPP o BLE/GATT):
UUID de servicio (si es BLE):
UUID y propiedades de característica de escritura (si es BLE):
Velocidad serie (si es SPP):
Ancho de papel:
Comandos ESC/POS soportados:
Página de códigos disponible:
Descripción del problema:
Mensaje de error exacto:
Resultado de una prueba de impresión:
```

---

## 24. Estado y advertencias finales

La implementación descrita está validada físicamente con la MPT-II en los entornos indicados: Google Chrome sobre Windows mediante Web Serial (laptop principal y laptop con Windows 10 tras actualizar Chrome) y Google Chrome sobre Android mediante Web Bluetooth (tablet y teléfono). En el entorno Apple probado, Google Chrome, Safari y Brave indicaron incompatibilidad; no se generaliza a todos los dispositivos Apple. Microsoft Edge, Firefox y otros entornos no fueron probados.

No debe presentarse como una solución universal para cualquier impresora térmica Bluetooth. La compatibilidad depende del perfil Bluetooth, el servicio GATT, las características de escritura, el dialecto ESC/POS y los parámetros de transmisión del equipo.

Tampoco debe asumirse que las dos APIs permiten obtener el mismo nivel de información del dispositivo. En particular, Web Bluetooth ofrece `BluetoothDevice.name`, mientras que Web Serial no expone un nombre comercial Bluetooth equivalente en `SerialPort.getInfo()`.

Para ampliar la compatibilidad a otra impresora se requiere documentación del fabricante y pruebas físicas específicas, sin alterar los parámetros actuales basándose únicamente en similitudes de marca, nombre o tamaño de papel.
