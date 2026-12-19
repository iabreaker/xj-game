import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

/**
 * 玄鉴仙族·问道 — Vite 配置
 *
 * V3.9.1 启动脚本修复（三处，都是「服务在跑却打不开」的常见根因）：
 *  ① `server.host: '127.0.0.1'`——原先只监听 `localhost`，本机解析为 IPv6 `::1`，
 *     于是 `127.0.0.1` 连不通、内嵌预览/curl 等一律报「无法连接」。
 *     显式绑 IPv4 回环，让预览面板、curl、浏览器三者口径一致。
 *     （不要写 `host: true` / `0.0.0.0`——那会把开发服务器暴露到局域网。）
 *  ② `strictPort: true`——端口被占用时**直接报错**，不再静默换端口。
 *     端口漂移正是「命令说启动成功、你却打不开」的头号元凶。
 *  ③ `open: false`——`open: true` 会在启动后尝试拉起系统浏览器，
 *     在无桌面/沙箱环境下会拖慢甚至卡住启动流程；访问地址由 `npm run dev` 打印。
 *
 *  【V3.30 · 两个构建目标，同一份源码】
 *  本项目的交付渠道有两条，对「产物形态」的要求**相反**，故用 `mode` 分流：
 *    · **网页/发布**（默认 mode）：要求分包——首屏只加载必需代码，面板按需 import()。
 *    · **离线单文件**（`--mode offline`）：要求**单 chunk**——离线包把入口脚本内联进 HTML，
 *      file:// 下任何外部请求（含 `import("./MapView-x.js")` 这类动态分块）都会被 CORS 硬拦。
 *      ⇒ 该目标必须开 `inlineDynamicImports`，把所有懒加载分块内联回单一脚本。
 *  ⚠ 漏了这一步的后果是**静默的**：网页版一切正常，离线包首屏也能开，
 *    但玩家一点「舆图 / 修炼 / 背包」就白屏（动态 import 拉不到文件）。
 *    `npm run check:offline` 会以内联脚本 `vm` 编译失败的形式抓出来。
 */
export default defineConfig(({ mode }) => {
  /** 离线单文件目标：所有动态 import 内联进单一 chunk */
  const singleChunk = mode === 'offline';
  return {
    plugins: [vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    build: {
      emptyOutDir: false,   // 避免沙箱 safe-delete trash 批量确认导致 build 中断
      rollupOptions: {
        output: singleChunk
          ? { inlineDynamicImports: true }
          : {
            /**
             * 只拆框架层（vue + pinia），让业务改动的哈希不失效、缓存命中率提升。
             * ⚠ 不要按目录机械拆（如把 data/ 与 engine/ 各拆一块）——它们互相引用，
             *   会造成循环 chunk 与更多请求数，反而变慢。真正的首屏收益来自 `App.vue`
             *   的面板懒加载，分包配置本身只为缓存服务。
             */
            manualChunks: {
              vendor: ['vue', 'pinia'],
            },
          },
      },
    },
    test: {
      environment: 'node'
    },
    // 开发服务器：显式 IPv4 回环 + 固定端口 + 不自动开浏览器
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      open: false,
    },
    // 预览服务器（npm run preview）：同一套口径
    preview: {
      host: '127.0.0.1',
      port: 4173,
      strictPort: true,
      open: false,
    },
  };
});
