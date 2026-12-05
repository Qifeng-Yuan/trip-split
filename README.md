# 🧳 Trip Split · 旅行 AA

和朋友一起旅行的记账 AA 小工具。中英文双语，手机优先。
A small bilingual (中文 / English) expense-splitting app for trips with friends.

**Stack:** Next.js 16 (App Router, React 19) · REST API route handlers · PostgreSQL (Neon) + Drizzle ORM · Auth.js v5 · Tailwind CSS v4 · Tesseract.js (in-browser OCR)

---

> 📱 还有**微信小程序版**（大陆可直接使用），代码和上线步骤见 [`miniprogram-app/`](./miniprogram-app/README.md)。

## 功能 Features

|              |                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **登录**     | 三种方式：① GitHub 登录（任何人）② 邮箱 + 密码注册（任何人，不需要验证码，注册后直接登录）③ 白名单用户名（默认 `yqf / wyk / zyf / hkw`），**首次登录时自己设置密码**    |
| **群组**     | 标题 = 目的地 + 起止日期，任何成员可改；每个群有默认币种                                                                                                                |
| **拉人**     | 搜索用户名直接添加，或分享邀请链接 / 邀请码                                                                                                                             |
| **记账**     | 付款人默认自己，也可以替别人记；每笔可选币种（不做汇率换算）                                                                                                            |
| **分摊**     | 选参与人均分（余数分给前几位，保证加总精确）或自定义每人金额（加总必须等于总额）                                                                                        |
| **批量添加** | 一次记多笔：统一设默认付款人 / 日期 / 币种 / 参与人，单笔可调整；支持粘贴文字（每行「说明 金额」，可加 `@用户名` 指定付款人）和一次识别多张截图；全部校验通过才一起保存 |
| **识图**     | 拍照 / 截图 → 浏览器内 Tesseract.js 识别中英文 → 预填金额、日期、商户 → 核对后提交（图片不上传）                                                                        |
| **余额**     | 每个币种分别计算，与每个人两两轧差：「我要转给 X 多少 / X 要转给我多少」                                                                                                |
| **结清**     | ① 发布者或付款人按人打勾 ② 整笔一次打勾 ③ 欠款方点「我已转账」→ 收款方确认后，两人间所有未结明细一起结清；收款方也可直接点「已收到」                                    |

## 结算规则 How settling works

- 每笔账单拆成「分摊明细」（每个参与者一行）。付款人自己的那份不算欠款。
- **未结清**的明细才计入余额；被「我已转账」覆盖、待确认的明细暂时不计入，单独显示在「待确认」里。
- 两人之间按币种轧差：A 欠 B ¥100、B 欠 A ¥30 → 显示 A 需转给 B ¥70。确认后这些明细（双向）全部标记为已结清。
- 账单一旦有明细被结清或处于待确认，就**不能再修改或删除**（先取消勾选即可）。
- 只有发布者能修改 / 删除账单；发布者和付款人都能打勾。
- 有未结清账目的成员不能退群或被移除。

## 本地开发 Local development

需要 Node 20+ 和一个 Postgres 数据库（本地或 Neon 都行）。

```bash
npm install
cp .env.example .env          # 填 DATABASE_URL / AUTH_SECRET 等
npm run db:migrate            # 建表
npm run dev                   # http://localhost:3000
```

GitHub 登录是可选的：不填 `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` 时登录页只显示用户名登录。

常用命令：

```bash
npm test            # 单元测试（分摊、轧差、金额、OCR 解析）
npm run lint        # ESLint
npm run typecheck   # tsc
npm run db:generate # 修改 src/db/schema.ts 后生成新迁移
```

## 部署到 Vercel + Neon

1. **Neon**：在 [neon.tech](https://neon.tech) 新建项目，或在 Vercel 项目的 _Storage_ 里一键添加 Neon（会自动注入 `DATABASE_URL` 和 `DATABASE_URL_UNPOOLED`）。
2. **Vercel**：_Add New → Project_ → 导入 `trip-split` 仓库，框架选 Next.js（默认）。
3. **GitHub OAuth App**：GitHub → Settings → Developer settings → OAuth Apps → New
   - Homepage URL：`https://<你的域名>.vercel.app`
   - Authorization callback URL：`https://<你的域名>.vercel.app/api/auth/callback/github`
4. 在 Vercel → Settings → Environment Variables 填：

   | 变量                                    | 说明                                          |
   | --------------------------------------- | --------------------------------------------- |
   | `DATABASE_URL`                          | Neon 连接串（pooled）                         |
   | `DATABASE_URL_UNPOOLED`                 | Neon 直连串（迁移用）                         |
   | `AUTH_SECRET`                           | `openssl rand -base64 32`                     |
   | `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | 第 3 步拿到的                                 |
   | `ALLOWED_USERNAMES`                     | `yqf,wyk,zyf,hkw`（以后加人改这里再重新部署） |

5. 部署。构建命令 `npm run build` 会先跑 `drizzle-kit migrate` 自动建表 / 升级表结构。

## 项目结构 Project layout

```
src/
  app/
    api/            REST 后端（route handlers）
    (app)/          需要登录的页面
    login/ join/    登录页、邀请链接落地页
  components/       React 客户端组件（group/、expense/ …）
  db/               Drizzle schema + 连接
  server/           业务逻辑（groups / expenses / settlements）
  lib/              纯函数：金额、分摊、轧差、OCR 解析、校验
  i18n/             中英文字典 + Provider
drizzle/            SQL 迁移
miniprogram-app/    微信小程序版（原生小程序 + 云开发）
scripts/            构建脚本（小程序共享代码）
tests/              Vitest 单元测试
```

## API 一览

| Method               | Path                              | 说明                                                                             |
| -------------------- | --------------------------------- | -------------------------------------------------------------------------------- |
| GET / POST           | `/api/groups`                     | 我的群组 / 新建                                                                  |
| GET / PATCH / DELETE | `/api/groups/:id`                 | 详情 / 改标题 / 删除（创建者）                                                   |
| POST                 | `/api/groups/:id/members`         | 按用户名加人                                                                     |
| DELETE               | `/api/groups/:id/members/:userId` | 退群 / 移除                                                                      |
| POST                 | `/api/groups/:id/invite`          | 重新生成邀请码                                                                   |
| POST                 | `/api/join/:code`                 | 通过邀请码加入                                                                   |
| GET / POST           | `/api/groups/:id/expenses`        | 账单列表 / 新建                                                                  |
| GET / PUT / DELETE   | `/api/expenses/:id`               | 账单详情 / 修改 / 删除                                                           |
| POST                 | `/api/groups/:id/expenses/batch`  | 批量新建 `{ expenses: [...] }`，最多 50 笔，全部成功或全部失败，出错时返回 `row` |
| POST                 | `/api/expenses/:id/settle`        | 打勾 `{ userId?, settled }`，不带 userId = 整笔                                  |
| GET                  | `/api/groups/:id/balances`        | 我的两两余额、群组概览、待确认、记录                                             |
| POST                 | `/api/groups/:id/settlements`     | 「我已转账」/「已收到」`{ counterpartId, currency }`                             |
| POST                 | `/api/settlements/:id`            | `{ action: confirm \| reject \| cancel }`                                        |
| GET                  | `/api/users?q=`                   | 搜索用户                                                                         |

## 贡献 Contributing

见 [CONTRIBUTING.md](./CONTRIBUTING.md)。
