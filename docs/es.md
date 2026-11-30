# Texecom

Siga su central de alarma Texecom Premier / Premier Elite en Gladys, en su red local: las zonas (detectores) y el armado de las áreas, en tiempo real. Sin nube, sin cuenta.

## Requisitos

- Una central Texecom Premier o Premier Elite con un módulo **ComIP** o **SmartCom** conectado a su red.
- El puerto de comunicación del módulo configurado en **Crestron System** (menú de instalador de la central, normalmente lo hace su instalador). Un SmartCom ya usado por la aplicación Texecom Connect no puede servir a Gladys al mismo tiempo.
- Una dirección IP fija para el módulo (reserva DHCP en su router).

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Texecom** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Dirección IP del módulo**: la dirección del ComIP / SmartCom, por ejemplo `192.168.1.50`.
- **Puerto**: `10001` por defecto en un ComIP.
- **Áreas**: las áreas a seguir, separadas por comas, con la forma `número:nombre`, por ejemplo `1:Casa, 2:Garaje`.
- **Zonas**: las zonas a seguir, con la forma `número:nombre:tipo`, por ejemplo `1:Puerta principal:opening, 2:Pasillo:motion, 3:Cocina:smoke`. El tipo es `motion` (movimiento), `opening` (apertura), `smoke` (humo), `leak` (fuga de agua) o `vibration`; `motion` si se omite.

La central solo envía números: Gladys muestra los nombres y tipos indicados aquí. Guarde y haga clic en **Probar la conexión**: la integración indica si la central responde y qué áreas están armadas.

## Dispositivos

Abra la pestaña **Descubrimiento** y añada los dispositivos:

- **Área**: _Armed_ (1 cuando está armada, también durante el retardo de entrada y la alarma), _Intruder alarm_ (1 durante una alarma) y _Status_, un texto entre `disarmed`, `arming`, `armed`, `entry` y `alarm`.
- **Zona**: la detección (movimiento, humo, fuga, vibración: 1 al detectar; apertura: 1 cerrada, 0 abierta) y _Tamper_ (1 en caso de sabotaje).

Todos los valores son de solo lectura y se actualizan en cuanto la central informa de un cambio: úselos en sus escenas. Una zona muestra su primer valor en su primer cambio tras la conexión.

## Escenas y paneles

### Disparadores de escena

En el editor de escenas, la integración añade cinco disparadores. Cada filtro es opcional: si se deja vacío, acepta todo.

- **Estado de un área Texecom cambiado**: un área se arma, se desarma, entra en retardo de salida o de entrada, o pasa a alarma. Filtros: el área, el nuevo estado (`disarmed`, `arming`, `armed`, `entry`, `alarm`). Variables: nombre y número del área, estado nuevo y anterior, número del usuario que armó o desarmó.
- **Alarma Texecom disparada**: un área pasa a alarma de intrusión. Filtro: el área. Variables: nombre y número del área.
- **Zona Texecom cambiada**: una zona se activa, vuelve al reposo o señala un sabotaje. Filtros: la zona, el nuevo estado (`secure`, `active`, `tamper`). Variables: nombre, número y tipo de detector de la zona, estado nuevo y anterior.
- **Código o llave Texecom usados**: un usuario se identifica en un teclado. Filtros: el número de usuario, el método (código o llave). Variables: número de usuario, método.
- **Conexión con la central Texecom cambiada**: la conexión con la central se pierde o se restablece. Filtro: perdida o restablecida. Variables: estado de la conexión, dirección del módulo.

El estado que la central anuncia justo después de una conexión no dispara nada: solo lo hacen los cambios reales.

### Acción de escena

**Actualizar la central Texecom** pide a la central el estado de sus áreas y lo pasa a las acciones siguientes: _Central respondió_, _Número de áreas armadas_, _Áreas armadas_, _Alarma en curso_, _Áreas en alarma_ y, si ha elegido un área, _Estado del área_. Una central que no responde no hace fallar la escena: compruebe _Central respondió_.

### Widget del panel

El widget **Central Texecom** muestra la conexión, el estado de cada área, el número de áreas armadas, de zonas activas y de sabotajes, los nombres de las zonas activas y un botón **Actualizar** que vuelve a pedir el estado de las áreas a la central.

## Límites

- Solo supervisión: armar y desarmar desde Gladys no está soportado (igual que la integración de Home Assistant).
- El ComIP atiende a un solo cliente a la vez.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-texecom/issues).
