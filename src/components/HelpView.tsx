"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";
import type { Lang } from "@/i18n/dict";

type Section = {
  id: string;
  icon: string;
  title: string;
  /** Each step is one line; `tip` lines render as a highlighted note. */
  steps: string[];
  tips?: string[];
};

const CONTENT: Record<Lang, { title: string; intro: string; toc: string; sections: Section[] }> = {
  zh: {
    title: "使用帮助",
    intro:
      "旅行 AA 帮你和朋友记录旅行中的每一笔花费，自动算出谁该给谁转多少钱。下面按使用顺序介绍。",
    toc: "目录",
    sections: [
      {
        id: "account",
        icon: "👤",
        title: "注册与登录",
        steps: [
          "邮箱：在登录页切到「邮箱」→「注册新账号」，填邮箱、昵称和密码（至少 6 位），点「注册并登录」。不需要验证码。",
          "用户名：如果管理员给了你一个用户名（如 yqf），在「用户名」标签输入它。第一次登录时会让你设置密码，以后用这个密码登录。",
          "GitHub：点「使用 GitHub 登录」，授权后自动创建账号。",
          "登录后点右上角头像进入「设置」，可以改昵称、改密码、切换语言。",
        ],
        tips: [
          "朋友拉你进群时是按「用户名」搜索的，在设置页能看到自己的 @用户名，发给他们即可。",
          "邮箱注册的账号忘记密码暂时无法自助找回，请记好密码。",
        ],
      },
      {
        id: "group",
        icon: "🧳",
        title: "创建旅行群组",
        steps: [
          "在首页「我的旅行」点「+ 新建旅行」。",
          "填写目的地、开始和结束日期（可不填），选择默认币种（之后每笔账默认用它，单笔可改）。",
          "点「创建」进入群组。群组标题就是目的地和日期，任何成员都可以点「✎ 修改标题」随时修改。",
        ],
      },
      {
        id: "invite",
        icon: "🔗",
        title: "邀请朋友入群",
        steps: [
          "进入群组 →「成员」标签。",
          "方式一：复制「邀请链接」发给朋友，对方打开并登录后自动入群。",
          "方式二：把「邀请码」告诉朋友，对方在首页底部「输入邀请码加入」。",
          "方式三：在「搜索用户名添加」里输入对方的用户名，点「添加」直接拉进来（对方需要已注册）。",
        ],
        tips: [
          "创建者可以「重新生成」邀请码，旧链接会失效。",
          "有没结清的账时不能退群或被移除，先把账结清就行。",
        ],
      },
      {
        id: "expense",
        icon: "✍️",
        title: "记一笔账",
        steps: [
          "在群组里点底部的「+ 记一笔」。",
          "填写说明（如晚饭、打车）、金额和币种。",
          "付款人默认是你；如果是别人付的，可以替他记，在「付款人」里选他。",
          "选择日期。",
          "选择分摊方式：「均分」——勾选参与的人，平均分；「自定义金额」——给每个人填各自的金额，合计必须等于总金额。",
          "点「提交」。",
        ],
        tips: ["均分除不尽时，多出的一分钱会分给排在前面的人，保证合计正好等于总额。"],
      },
      {
        id: "scan",
        icon: "📷",
        title: "拍照 / 截图识别",
        steps: [
          "在「记一笔」页面点「拍照 / 截图识别」，选择小票照片或微信 / 支付宝支付截图。",
          "识别完成后会自动填入金额、日期和商户；如果识别出多个数字，点选正确的那个。",
          "核对无误后再提交。",
        ],
        tips: ["识别在你的手机浏览器里完成，图片不会上传。截图越清晰、越完整，识别越准。"],
      },
      {
        id: "batch",
        icon: "⊞",
        title: "批量添加多笔",
        steps: [
          "在「账单」标签点右上角「⊞ 批量添加」，或在「记一笔」页面顶部点「试试批量添加」。",
          "先设好默认的付款人、日期、币种和参与人，下面每一笔都会用这套设置。",
          "粘贴文字：每行写一笔「说明 金额」，例如「晚饭 400」；在行里加 @用户名 表示这笔是谁付的，例如「打车 86 @wyk」。点「识别并添加」。",
          "批量识别截图：一次选多张截图，每张生成一笔。",
          "某一笔不一样，点它的「调整」单独修改付款人、日期、币种或参与人。",
          "确认底部合计无误后，点「提交 N 笔」。",
        ],
        tips: [
          "批量添加只支持均分；需要自定义金额的账单请单独「记一笔」。",
          "有一笔填错时整批都不会保存，页面会直接跳到出错的那一行。",
        ],
      },
      {
        id: "balance",
        icon: "💰",
        title: "看谁该给谁多少钱",
        steps: [
          "进入群组默认就是「余额」标签。",
          "每一行是你和一位朋友之间的总账：「你需要转给 X」（红色）或「X 需要转给你」（绿色）。",
          "你欠他的和他欠你的会自动相减，只显示最后的净额；下面的小字显示应收和应付各多少。",
          "不同币种分开显示，不做汇率换算。",
          "「群组概览」里能看到每个人一共垫付了多少、应该分摊多少。",
        ],
      },
      {
        id: "settle",
        icon: "✅",
        title: "结清账目",
        steps: [
          "转账后，欠钱的人在「余额」页点「我已转账」，对方会看到「待确认」，点「确认收到」后两人之间的账全部结清；没收到可以点「没收到」。",
          "收款的人也可以直接点「已收到，标记结清」，立即结清。",
          "也可以按单笔结清：打开某笔账单，付款人或记录人给某个人打勾表示这份已收到，或点「整笔标记结清」。",
          "所有账都结清后，余额页会显示「全部结清 🎉」。",
        ],
      },
      {
        id: "edit",
        icon: "✏️",
        title: "修改与删除",
        steps: [
          "只有记这笔账的人可以修改或删除它：打开账单 → 底部「编辑」或「删除」。",
          "一笔账只要有人结清过，就不能再修改或删除；先在账单里取消勾选，就能编辑了。",
          "群组创建者可以在「成员」页删除整个群组。",
        ],
      },
      {
        id: "faq",
        icon: "❓",
        title: "常见问题",
        steps: [
          "人民币和日元都显示 ¥？——人民币带两位小数（¥12.00），日元没有小数（¥1,200）。",
          "日元或韩元填了小数提示金额格式不对？——这些币种没有小数，请填整数。",
          "朋友搜不到？——确认对方已经注册，并用他的 @用户名 搜索（不是昵称）。",
          "看不到某个群？——只有群成员能看到群组和账单，请让成员邀请你。",
        ],
      },
    ],
  },
  en: {
    title: "Help",
    intro:
      "Trip Split records every shared cost on a trip and works out who should pay whom. Here's how to use it, step by step.",
    toc: "Contents",
    sections: [
      {
        id: "account",
        icon: "👤",
        title: "Sign up & sign in",
        steps: [
          "Email: on the sign-in page open “Email” → “Create account”, enter your email, a display name and a password (6+ characters), then “Create account & sign in”. No verification code.",
          "Username: if you were given a username (e.g. yqf), enter it on the “Username” tab. On your first sign-in you set a password; use it from then on.",
          "GitHub: tap “Sign in with GitHub” and authorize — your account is created automatically.",
          "Tap your avatar (top right) to open Settings: change your display name, password or language.",
        ],
        tips: [
          "Friends add you by username. You can find your @username in Settings — send it to them.",
          "Email accounts can't reset a forgotten password yourself yet, so keep it safe.",
        ],
      },
      {
        id: "group",
        icon: "🧳",
        title: "Create a trip",
        steps: [
          "On “My trips”, tap “+ New trip”.",
          "Enter the destination, start and end dates (optional) and the default currency (each expense can still pick its own).",
          "Tap “Create”. The title is the destination and dates — any member can change it with “✎ Edit title”.",
        ],
      },
      {
        id: "invite",
        icon: "🔗",
        title: "Invite friends",
        steps: [
          "Open the trip → “Members” tab.",
          "Option 1: copy the invite link and send it. Your friend opens it, signs in, and joins.",
          "Option 2: share the invite code. Your friend enters it under “Join with an invite code” on the home page.",
          "Option 3: type their username under “Add by username” and tap “Add” (they must have an account).",
        ],
        tips: [
          "The creator can regenerate the code; old links stop working.",
          "Members with unsettled balances can't leave or be removed until they settle.",
        ],
      },
      {
        id: "expense",
        icon: "✍️",
        title: "Add an expense",
        steps: [
          "In a trip, tap “+ Add expense” at the bottom.",
          "Enter a description (dinner, taxi…), the amount and currency.",
          "“Paid by” defaults to you — pick someone else if you're recording for them.",
          "Pick the date.",
          "Choose how to split: “Equally” — tick who took part; “Custom amounts” — enter each person's amount (must add up to the total).",
          "Tap “Submit”.",
        ],
        tips: [
          "When it doesn't divide evenly, leftover cents go to the first people so the total is always exact.",
        ],
      },
      {
        id: "scan",
        icon: "📷",
        title: "Scan a receipt or screenshot",
        steps: [
          "On “Add expense”, tap “Scan receipt / screenshot” and pick a receipt photo or a WeChat / Alipay payment screenshot.",
          "The amount, date and merchant are filled in; if several numbers are found, tap the right one.",
          "Check everything, then submit.",
        ],
        tips: [
          "Recognition runs in your browser — the image is never uploaded. Clear, complete screenshots work best.",
        ],
      },
      {
        id: "batch",
        icon: "⊞",
        title: "Add many at once",
        steps: [
          "On the “Expenses” tab tap “⊞ Batch add” (or the link at the top of “Add expense”).",
          "Set the default payer, date, currency and participants — every row uses them.",
          "Paste text: one expense per line, “description amount”, e.g. “Dinner 400”. Add @username for the payer, e.g. “Taxi 86 @wyk”. Tap “Add lines”.",
          "Scan several screenshots: pick multiple images, one expense each.",
          "If one row is different, tap “Adjust” to change its payer, date, currency or participants.",
          "Check the total at the bottom, then tap “Submit N”.",
        ],
        tips: [
          "Batch add splits equally; add custom-split expenses one at a time.",
          "If any row is invalid nothing is saved, and the page jumps to that row.",
        ],
      },
      {
        id: "balance",
        icon: "💰",
        title: "See who owes whom",
        steps: [
          "A trip opens on the “Balances” tab.",
          "Each row is your total with one friend: “You owe X” (red) or “X owes you” (green).",
          "What you owe them and what they owe you are netted into one number; the small print shows both sides.",
          "Each currency is shown separately — nothing is converted.",
          "“Group overview” shows how much each person paid and how much was theirs.",
        ],
      },
      {
        id: "settle",
        icon: "✅",
        title: "Settle up",
        steps: [
          "After transferring, the payer taps “I've paid”. The other person sees it pending and taps “Confirm” — everything between the two of you is settled. “Not received” sends it back.",
          "The person receiving can also tap “Received — mark settled” to settle right away.",
          "Or settle per expense: open an expense; the payer or the person who added it ticks each share as received, or taps “Mark whole expense settled”.",
          "When everything is settled the Balances tab says “All settled 🎉”.",
        ],
      },
      {
        id: "edit",
        icon: "✏️",
        title: "Edit & delete",
        steps: [
          "Only the person who added an expense can edit or delete it: open it → “Edit” or “Delete”.",
          "Once any share is settled the expense is locked; untick it first to edit.",
          "The trip creator can delete the whole trip from the “Members” tab.",
        ],
      },
      {
        id: "faq",
        icon: "❓",
        title: "FAQ",
        steps: [
          "CNY and JPY both show ¥? — CNY has two decimals (¥12.00), JPY has none (¥1,200).",
          "“Invalid amount” for JPY or KRW? — these currencies have no decimals; enter a whole number.",
          "Can't find a friend? — make sure they've signed up and search their @username, not their display name.",
          "Can't see a trip? — only members can see a trip; ask a member to invite you.",
        ],
      },
    ],
  },
};

export function HelpView() {
  const { lang, t } = useI18n();
  const c = CONTENT[lang];
  return (
    <div className="space-y-4">
      <Link href="/" className="text-sm text-stone-500 hover:text-stone-800">
        ← {t("myTrips")}
      </Link>
      <div>
        <h1 className="text-2xl font-bold">{c.title}</h1>
        <p className="mt-1 text-sm text-stone-600">{c.intro}</p>
      </div>

      <nav className="card">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-400">{c.toc}</p>
        <ol className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
          {c.sections.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-brand-700 hover:underline">
                {i + 1}. {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {c.sections.map((s, i) => (
        <section key={s.id} id={s.id} className="card scroll-mt-20">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
            <span>{s.icon}</span>
            {i + 1}. {s.title}
          </h2>
          <ol className="space-y-2.5">
            {s.steps.map((step, j) => (
              <li key={j} className="flex gap-3 text-sm leading-relaxed">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                  {j + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          {s.tips && (
            <div className="mt-3 space-y-1 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
              {s.tips.map((tip, j) => (
                <p key={j}>💡 {tip}</p>
              ))}
            </div>
          )}
        </section>
      ))}

      <a href="#" className="block text-center text-sm text-stone-500">
        ↑
      </a>
    </div>
  );
}
