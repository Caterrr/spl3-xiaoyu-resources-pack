# 穿搭分享码

Cloudflare Pages 项目为 `ikaqr`，生产环境 D1 绑定 `DB` 指向 `ink-foil-codes`。首次部署先执行 `schema.sql`，并在绑定生效后部署 Worker。项目根目录执行以下命令，将生成目录连同一个静态 `index.html` 打包后，通过 Pages Direct Upload 发布。

```sh
npx esbuild share-codes/worker.mjs --bundle --format=esm --target=es2022 --outfile=dist-codes/_worker.js
```

码与穿搭快照一经创建即保持对应。迁移前导出 D1 数据库，保留 `ikaqr.pages.dev` 的解析入口。展页地址在 Worker 的 `viewer` 常量中。

每个来源每五分钟最多新增 20 套穿搭。查找、扫码及复用已有记录不占生成额度。服务不可用时，闪卡页面仍支持携带穿搭数据的旧二维码。
