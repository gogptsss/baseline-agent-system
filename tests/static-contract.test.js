import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

describe('static source contract', () => {
  it('uses the Vite entry, relative build base, required metadata, and real 50s media', async () => {
    const index = await readFile(path.join(root, 'index.html'), 'utf8');
    const app = await readFile(path.join(root, 'src/App.jsx'), 'utf8');
    const config = await readFile(path.join(root, 'vite.config.js'), 'utf8');
    const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));

    expect(index).toContain('src="/src/main.jsx"');
    expect(app).toContain('src="./assets/baseline_50s_trailer.mp4"');
    expect(app).toContain('50s · 概念预告');
    expect(index).toContain('property="og:image"');
    expect(index).toContain('/assets/social-preview.jpg');
    expect(index).toContain('rel="canonical"');
    expect(config).toContain("base: './'");
    expect(pkg.scripts).toEqual(expect.objectContaining({
      dev: expect.any(String),
      build: expect.any(String),
      test: expect.any(String),
      check: expect.any(String),
    }));
    expect(pkg.devDependencies).toEqual(expect.objectContaining({
      vite: expect.any(String),
      vitest: expect.any(String),
    }));
  });

  it('reads both displayed versions from VERSION.yaml', async () => {
    const metadata = parse(await readFile(path.join(root, 'VERSION.yaml'), 'utf8'));
    const versionSource = await readFile(path.join(root, 'src/lib/version.js'), 'utf8');
    const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));

    expect(versionSource).toContain('VERSION.yaml?raw');
    expect(versionSource).toContain('metadata.components.site');
    expect(pkg.version).toBe(String(metadata.version));
  });

  it('avoids strong efficacy wording, remote APIs, persistence, and uploads', async () => {
    const sourceFiles = (await readdir(path.join(root, 'src'), { recursive: true }))
      .filter((file) => /\.(js|jsx|css)$/.test(file));
    const sources = await Promise.all(
      sourceFiles.map((file) => readFile(path.join(root, 'src', file), 'utf8')),
    );
    const source = sources.join('\n');

    expect(source).not.toMatch(/三合一终局系统|每次有效/);
    expect(source).not.toMatch(/fetch\s*\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB/);
    expect(source).not.toMatch(/type\s*=\s*["']file["']/);
  });
});
