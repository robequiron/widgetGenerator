import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { bundleSchemas, externalFiles } from '../core/schema-bundle';
import { JsonSchema } from '../models/schema.model';

/**
 * Carga un esquema repartido en varios ficheros y lo devuelve unido en uno.
 * Sigue los "$ref" a otros ficheros (relativos al que los referencia),
 * también los que haya dentro de esos ficheros.
 *
 * Requiere HttpClientModule en la aplicación.
 */
@Injectable({ providedIn: 'root' })
export class SchemaLoaderService {
  constructor(private readonly http: HttpClient) {}

  async load(url: string): Promise<JsonSchema> {
    // El parámetro evita que el navegador sirva versiones en caché al editar los ficheros.
    const version = String(Date.now());
    const get = (target: URL): Promise<JsonSchema> =>
      firstValueFrom(this.http.get<JsonSchema>(target.href, { params: { t: version } })).catch(err => {
        throw new Error(`No se pudo cargar ${target.pathname}: ${err?.message ?? err}`);
      });

    const mainUrl = new URL(url, document.baseURI);
    const main = await get(mainUrl);

    const files: Record<string, JsonSchema> = {};
    const pending = externalFiles(main).map(name => ({ name, from: mainUrl }));
    while (pending.length) {
      const { name, from } = pending.shift()!;
      if (name in files) continue;
      const fileUrl = new URL(name, from);
      files[name] = await get(fileUrl);
      externalFiles(files[name]).forEach(next => pending.push({ name: next, from: fileUrl }));
    }

    return bundleSchemas(main, files);
  }
}
