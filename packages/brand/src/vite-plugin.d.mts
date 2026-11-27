import type { Plugin } from 'vite';

export declare function paperloopBrandIcons(): Plugin;

export declare const BRAND_ICON_LINKS: ReadonlyArray<{
  readonly rel: string;
  readonly href: string;
  readonly sizes?: string;
  readonly type?: string;
}>;
