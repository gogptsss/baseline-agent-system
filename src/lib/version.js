import { parse } from 'yaml';
import versionSource from '../../VERSION.yaml?raw';

const metadata = parse(versionSource);

if (!metadata?.version || !metadata?.components?.site) {
  throw new Error('VERSION.yaml must define version and components.site.');
}

export const releaseVersion = String(metadata.version);
export const siteVersion = String(metadata.components.site);
export const releaseDate = String(metadata.date);
