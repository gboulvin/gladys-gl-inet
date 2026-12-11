# GL.iNet

Supervisa y controla tus routers de viaje GL.iNet desde Gladys, en tu red local.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **GL.iNet** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** y rellene:

- **Dirección del router**: la dirección IP o el nombre del router en su red (por defecto en GL.iNet: `192.168.8.1`).
- **Usuario**: `root` en el firmware de GL.iNet.
- **Contraseña de administrador**: la de la interfaz web del router.
- **Intervalo de actualización**: con qué frecuencia se lee el router (mínimo un minuto).

El botón **Probar la conexión** comprueba la dirección y la contraseña. Todo permanece en su red local: no hace falta ninguna cuenta en la nube.

## Uso

Abra la pestaña **Descubrimiento** y añada el router. Ofrece el número de clientes conectados, la temperatura de la CPU, el uso de memoria, el tiempo de actividad y dos interruptores para activar o apagar el Wi-Fi de 2,4 GHz y 5 GHz. Si no se puede alcanzar el router, la integración lo indica en su estado.

Las lecturas se basan en la API del firmware GL.iNet 4.x; un valor que su modelo no proporciona simplemente no se muestra.

## Escenas y paneles

- **Disparadores**: _Cliente conectado_ y _Cliente desconectado_ se activan cuando un dispositivo entra o sale de la red del router. Puede filtrar por router y por dirección MAC del cliente (en minúsculas), y usar el nombre, la MAC y la IP del cliente en la escena.
- **Acciones**: _Actualizar el router_, _Activar o apagar una banda Wi-Fi_ y _Reiniciar el router_.
- **Widget**: _Estado del router_ muestra los clientes, la memoria, la temperatura, la conexión, el modelo, el firmware y el estado del Wi-Fi, con un botón de actualización.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-gl-inet/issues).
