import type { NextConfig } from "next";
import type { webpack as WebpackTypes } from "next/dist/compiled/webpack/webpack";
const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  webpack(config, { isServer, dev, webpack }) {
    if (!isServer) {
      // Webpack otherwise waits two minutes before rejecting a stalled chunk.
      config.output.chunkLoadTimeout = 10_000;
      if (!dev) config.plugins.push({
        apply(compiler: WebpackTypes.Compiler) {
          compiler.hooks.thisCompilation.tap("ScenePreloadManifest", (compilation: WebpackTypes.Compilation) => {
            compilation.hooks.processAssets.tap({ name: "ScenePreloadManifest", stage: webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT }, () => {
              const files = new Set<string>();
              const isScene = (module: WebpackTypes.Module): boolean =>
                String(module.resource || "").replace(/\\/g, "/").endsWith("/src/components/library-scene.tsx") ||
                Boolean(module.modules && Array.from(module.modules).some(isScene));
              for (const module of compilation.modules) {
                if (!isScene(module)) continue;
                for (const chunk of compilation.chunkGraph.getModuleChunksIterable(module)) {
                  for (const group of chunk.groupsIterable) {
                    for (const dependency of group.chunks) {
                      for (const file of dependency.files) if (file.endsWith(".js")) files.add(file);
                    }
                  }
                }
              }
              if (!files.size) throw new Error("Could not identify the library scene chunks for preloading.");
              compilation.emitAsset("static/scene-preload.json", new webpack.sources.RawSource(JSON.stringify([...files].sort())));
            });
          });
        },
      });
    }
    return config;
  },
};
export default nextConfig;
