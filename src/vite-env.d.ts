/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Yandex Tiles API key; enables the «Яндекс» base layer when set at build time. */
  readonly VITE_YANDEX_MAPS_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
