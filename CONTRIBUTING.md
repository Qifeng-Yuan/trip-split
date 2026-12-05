# 仓库规范 Contributing

保持简单：小步提交、PR 合并、CI 绿了再合。

## 分支 Branches

- `main` 永远可部署，Vercel 自动部署 `main`。
- 新工作从 `main` 拉分支，命名 `类型/简短描述`：
  - `feat/receipt-crop`、`fix/balance-rounding`、`docs/deploy-guide`、`chore/deps`
- 每个 PR 会有 Vercel Preview 链接，可以在手机上先试。

## 提交信息 Commits

使用 [Conventional Commits](https://www.conventionalcommits.org/)，中英文都可以：

```
feat: 支持按比例分摊
fix(balances): 修复日元金额显示小数
docs: 补充 Neon 配置步骤
```

常用类型：`feat` `fix` `refactor` `docs` `test` `chore` `style`。

## Pull Request

- 一个 PR 做一件事；标题同样用 Conventional Commits 格式。
- 合并方式：**Squash and merge**。
- 合并前：CI（lint + typecheck + test + build）通过，至少自测一遍改动的页面。

## 代码约定 Code conventions

- **金额一律用整数最小单位**（分 / cent，日元无小数），字段名以 `Minor` 结尾；只在显示时格式化（`src/lib/money.ts`）。
- **不做汇率换算**：余额永远按币种分开算。
- 业务规则放在 `src/server/`，纯计算放在 `src/lib/` 并写单元测试；route handler 只做鉴权、校验、调用。
- 输入用 zod 校验（`src/lib/validators.ts`）；API 错误返回 `{ error: "snake_case_code" }`，前端在 `src/i18n/dict.ts` 的 `errorMessages` 里翻译。
- **所有界面文字都走 i18n**：在 `dict.ts` 里同时加中文和英文（TypeScript 会检查英文是否漏了 key）。
- 改表结构：改 `src/db/schema.ts` → `npm run db:generate` → 提交生成的 `drizzle/` 迁移文件。不要手改已合并的迁移。
- 小程序（`miniprogram-app/`）与网页版共用 `src/lib` 的纯函数：修改后运行 `npm run mp:shared` 重新生成并一起提交（CI 会检查）。
- 格式化：Prettier（`npm run format`），2 空格缩进。

## 密钥 Secrets

`.env` 不入库，新增环境变量时同步更新 `.env.example` 和 README 的部署表格。
