# GL.iNet

Monitor and control your GL.iNet travel routers from Gladys, over your local network.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **GL.iNet** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and fill in:

- **Router address**: the IP address or name of the router on your network (GL.iNet default: `192.168.8.1`).
- **Username**: `root` on GL.iNet firmware.
- **Admin password**: the password of the router web interface.
- **Refresh interval**: how often the router is read (one minute minimum).

Use **Test the connection** to check the address and the password. Everything stays on your local network: no cloud account is needed.

## Usage

Open the **Discovery** tab and add the router. It gives you the number of connected clients, the CPU temperature, the memory usage, the uptime, and two switches to turn the 2.4 GHz and 5 GHz Wi-Fi on or off. If the router cannot be reached, the integration shows it in its status.

The readings are based on the GL.iNet 4.x firmware API; a value your model does not report is simply not shown.

## Scenes and dashboards

- **Triggers**: _Client connected_ and _Client disconnected_ fire when a device joins or leaves the router network. You can filter on the router and on the MAC address of the client (lowercase), and use the client name, MAC and IP address in the scene.
- **Actions**: _Refresh the router_, _Turn a Wi-Fi band on or off_ and _Reboot the router_.
- **Widget**: _Router status_ shows the clients, the memory, the temperature, the connection, the model, the firmware and the Wi-Fi state, with a refresh button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-gl-inet/issues).
