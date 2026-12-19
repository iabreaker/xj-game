import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

// 将各用例需要的真实 store 与 Pinia 打入同一个模块，避免临时文件及重复的 Pinia 实例。
export function loadGame(entry) {
  const contents = "export { createPinia, setActivePinia } from 'pinia';\n" + entry;
  const build = buildSync({
    stdin: { contents, resolveDir: root, loader: 'ts' },
    absWorkingDir: root, platform: 'node', format: 'cjs', bundle: true, write: false,
  });
  const mod = { exports: {} };
  const execute = new Function('require', 'module', 'exports', build.outputFiles[0].text);
  execute(createRequire(import.meta.url), mod, mod.exports);
  return mod.exports;
}
