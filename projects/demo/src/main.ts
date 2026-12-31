import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import { AppModule } from './app/app.module';
import { applyTheme, loadDarkMode } from './app/theme.utils';

// Antes de arrancar, para que la página no salga primero en claro.
applyTheme(loadDarkMode());

platformBrowserDynamic()
  .bootstrapModule(AppModule)
  .catch(err => console.error(err));
