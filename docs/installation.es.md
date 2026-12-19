# Instalar Ferrykeep MPC

[Volver al README](../README.md)

## Instalar la extensión en Chrome

1. En GitHub, selecciona **Code → Download ZIP** y descomprime el archivo.
2. Abre `chrome://extensions` en Chrome y activa el **Modo de desarrollador**.
3. Haz clic en **Cargar descomprimida** y selecciona la carpeta `extension`.
4. Abre una conversación en ChatGPT, Claude o Gemini. Haz clic en **Ferrykeep MPC**, elige el destino y revisa el borrador antes de enviarlo.

El uso local no requiere cuenta ni servidor. La interfaz de la extensión está en turco. **Proje kaydı** abre los registros del proyecto, **Proje hafızası** abre su memoria y **Ortak MCP hafızası** abre las opciones de publicación.

## Opcional: compartir la memoria del proyecto

1. Sigue la [guía del servidor](../README.md#optional-shared-project-memory) para desplegar tu propio servicio HTTPS en Cloudflare Workers.
   En la raíz del repositorio, ejecuta `npm ci`, copia `wrangler.example.toml` a `wrangler.toml` y define el nombre del Worker y su origen HTTPS. Crea el archivo de secretos fuera del repositorio según la guía principal. Después ejecuta `npx wrangler login` y `npx wrangler deploy --strict --secrets-file /path/to/private/secrets.json`.
2. Abre `/account` en tu servidor. Crea una cuenta, guarda la clave de acceso y crea un proyecto. Guarda sus claves de publicación y autorización del conector.
3. En la extensión de Chrome, abre **Proje hafızası → Ortak MCP hafızası**, introduce el origen HTTPS y la clave de publicación y publica el proyecto local.
4. En ChatGPT, Claude o Gemini, añade un conector OAuth personalizado con la dirección `https://YOUR-HOST/mcp`. Si se solicita, selecciona el registro dinámico. Introduce la clave de autorización del proyecto solo en la pantalla de Ferrykeep.
5. En una conversación nueva, pídele al asistente que lea la decisión vigente o busque un archivo guardado. El permiso es de solo lectura y se limita al proyecto seleccionado.
