# 发布到 npm

本仓库包含两个独立的 DSH 插件包，各自发版、互不影响：

| 目录 | 包名 | 当前版本 |
|---|---|---|
| `dsh-continue` | `@haoze-evolluling/dsh-continue` | `0.1.0` |
| `dsh-rollback` | `@haoze-evolluling/dsh-rollback` | `0.1.0` |

两个包均已发布到 npm（`latest` 指向 `0.1.0`），可直接安装：

```sh
dsh plugin --profile <name> add @haoze-evolluling/dsh-continue
dsh plugin --profile <name> add @haoze-evolluling/dsh-rollback
```

`0.1.0` 在本机 DSH `0.3.0-rc.4` 上完整试装并验证了主要行为，测毕已还原 profile。之后的发布从 **版本号** 一节开始。

## 前置条件

- npm 账号 `haoze-evolluling`（与 scope 同名），已开启 2FA。
- DSH 版本满足 manifest 的 `engines.dsh`：两包均为 `^0.3.0-rc.4`，接受整个 `0.3` 线、拒绝 `0.4`。DSH 升到 `0.4` 前须先放宽范围，否则装不上，装了也会在 profile 启动时被跳过。

## 首次发布流程

新增包或首次上线时，每个包各走一遍，顺序固定：

```powershell
npm login   # 只需一次

cd C:\Users\leeha\DSH-plugins
npm test    # 根目录依次跑两个包的测试

cd dsh-continue
npm test
npm publish --dry-run
npm publish

cd ..\dsh-rollback
npm test
npm publish --dry-run
npm publish
```

`test/` 不在 `files` 白名单里，tarball 不含测试。`publishConfig.access: public` 已写入 manifest，无需再加 `--access public`。

## 版本号

日常发版在包目录内执行；两个包独立发版，只改要发布的那个：

```powershell
cd dsh-continue     # 或 dsh-rollback
npm test
npm version patch   # 或 minor / major；会改 package.json 并打 tag（如 v0.1.1）
npm publish
git push --follow-tags
```

两个包的版本号独立，但 `npm version` 默认给整个仓库打同名 `v*` tag。若两包版本号可能重合，用 `--tag-version-prefix` 带上包名区分，例如 `npm version patch --tag-version-prefix 'dsh-continue@'`。

## 改包名时的连带项

以下三处必须同步，否则 Host 能装上、浏览器端却不加载：

1. `cordis.patch.yml` 插入行的 `name`
2. `client.js` 中 `window.__ModuleLoader__.load({ id: ... })` 的 `id`（须等于包名）
3. `dsh-continue/client.js` 中 `Symbol.for('<包名>/menu-row')`

## 注意

- 不要提交带 `_authToken` 的 `.npmrc`，它属于用户凭据。
- 无 scope 的 `dsh-continue`、`dsh-rollback` 名字已被他人占用，与本仓库无关。