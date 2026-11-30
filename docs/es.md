# Too Good To Go

Siga en Gladys los packs sorpresa de sus tiendas favoritas de **Too Good To Go**: packs disponibles, precio, franja de recogida, y escenas que le avisan en cuanto vuelve a haber un pack.

La integración usa el servicio en línea de Too Good To Go (se necesita conexión a internet) con su cuenta de la aplicación. Too Good To Go no publica una API oficial: la integración habla con la API de la aplicación móvil, como la integración de Home Assistant.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Too Good To Go** y pulse **Instalar**.
3. Espere a que el contenedor arranque: la integración aparece en la lista.

## Inicio de sesión

1. Abra la pestaña **Configuración** de la integración, introduzca el **correo electrónico** de su cuenta de Too Good To Go y **guarde**.
2. Pulse **Enviar el correo de inicio de sesión**. Too Good To Go le envía un correo con un enlace y un código PIN.
3. Puede:
   - abrir el correo **en un ordenador** (no en el teléfono con la aplicación, que abriría la aplicación) y pulsar el enlace: la integración lo detecta en dos minutos;
   - o escribir el **código PIN** del correo en **Confirmar el código PIN**.
4. El estado de la integración pasa a «conectado». La sesión se conserva: no hace falta volver a iniciar sesión tras un reinicio.

**Probar la conexión** vuelve a leer sus favoritos y muestra cuántos hay. **Cerrar sesión** olvida la sesión.

## Opciones

- **Otros ids de packs a seguir**: ids de packs a seguir sin marcarlos como favoritos, separados por comas. El id termina el enlace para compartir un pack (`share.toogoodtogo.com/item/<id>`).
- **Intervalo de actualización**: 300 segundos por defecto, 120 como mínimo. Too Good To Go bloquea los clientes que consultan demasiado: si el estado indica «Limitado», aumente el intervalo.
- **Zona horaria**: la de las franjas de recogida (`Europe/Paris` por defecto).

## Dispositivos

Abra la pantalla **Descubrimiento** de la integración: cada tienda favorita (y cada pack seguido) aparece como un dispositivo. Añada los que le interesen. Cada dispositivo tiene (nombres de las funciones en inglés, renombrables en Gladys):

- **Packs disponibles** (`Bags available`): el número de packs restantes (0 = agotado);
- **Precio** (`Price`) y **Valor original** (`Original value`) del pack;
- **Franja de recogida** (`Pickup window`): por ejemplo `18:00–18:30` hoy, o `2026-12-01 18:00–18:30` otro día.

Una tienda marcada como favorita más tarde en la aplicación aparece en Descubrimiento en la siguiente actualización.

## Escenas y paneles

**Disparadores** (tarjeta «Too Good To Go» del editor de escenas):

- **Packs sorpresa disponibles**: una tienda seguida que no tenía packs vuelve a ofrecerlos. Filtro: la tienda (opcional). Variables: nombre de la tienda, número de packs, precio, moneda, franja de recogida, enlace al pack — por ejemplo para enviar «3 packs en Panadería García, 18:00–18:30».
- **Packs sorpresa agotados**: una tienda seguida ya no tiene packs. Variable: nombre de la tienda.
- **Se requiere iniciar sesión en Too Good To Go**: Too Good To Go rechazó la sesión, las tiendas ya no se actualizan. Variable: el motivo.

La primera lectura tras un arranque no dispara nada: sirve de punto de partida.

**Acciones**:

- **Actualizar las tiendas de Too Good To Go**: lee los favoritos enseguida. Resultados: número de tiendas seguidas, de tiendas con packs y de packs en total.
- **Leer los packs de una tienda**: el último estado conocido de una tienda (nombre, packs, precio, moneda, franja, enlace), para usarlo en un mensaje.

**Widget «Favoritos de Too Good To Go»**: el número de tiendas con packs y de packs disponibles, la lista de tiendas (primero las que tienen packs) con franja de recogida, precio y enlace a la aplicación, el estado de la cuenta, la hora de la última lectura y un botón **Actualizar**. Ajuste: mostrar solo las tiendas con packs.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-too-good-to-go/issues).
