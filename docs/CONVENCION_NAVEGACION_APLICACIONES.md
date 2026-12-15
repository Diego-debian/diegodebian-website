# Convención de navegación de aplicaciones DiegoDebian

Cada aplicación tiene dos destinos distintos en el encabezado:

- El logotipo corporativo DiegoDebian enlaza siempre a `/`, raíz del sitio. El enlace debe ser absoluto desde la raíz, para que el destino no dependa de la ruta del editor.
- El acceso compacto con icono de casa enlaza a la página de presentación de esa aplicación, por ejemplo `/herramientas/keychain-studio/`.

Las acciones propias del editor mantienen su función: **Nuevo proyecto** inicia el flujo de creación o restablecimiento existente, y **Atrás** conserva la navegación entre pasos. Si la aplicación ya protege cambios sin guardar, el nuevo acceso a la raíz debe dejar que esa protección actúe antes de abandonar el editor.

Al añadir una aplicación, revisar ambos destinos en su editor y en la presentación local, tanto en escritorio como en móvil. No usar `#inicio`, `./` ni otros destinos relativos en el logotipo corporativo.
